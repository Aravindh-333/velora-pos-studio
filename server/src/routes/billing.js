import { Router } from 'express';
import { computeBill, pointsFor, rupees } from '../../../shared/pricing.js';
import { route, ROLES, str, int, found } from '../util.js';
import { fail } from '../security.js';
import { moveStock } from './catalog.js';
import { queue, deliver } from '../whatsapp.js';

export const billing = Router();
const METHODS = ['cash', 'upi', 'card'];

billing.get(
  '/scan/:code',
  route(ROLES.all, async ({ q, req }) => {
    const code = req.params.code.trim();
    const item = await q.one(
      `SELECT v.id, p.name, p.tax_rate, v.size, v.color, v.sku, v.barcode, v.price, v.stock FROM variants v JOIN products p ON p.id=v.product_id
    WHERE v.active AND (v.barcode=$1 OR upper(v.sku)=upper($1))`,
      [code],
    );
    if (item) return { type: 'item', item };
    const salesman = await q.one('SELECT id, code, name FROM salesmen WHERE active AND upper(code)=upper($1)', [code]);
    if (salesman) return { type: 'salesman', salesman };
    const m = code.match(/^(?:CU)?(\d{10})$/i);
    const customer = m && (await q.one('SELECT id, name, phone, place, points FROM customers WHERE phone=$1', [m[1]]));
    if (customer) return { type: 'customer', customer };
    fail(`Nothing found for "${code.slice(0, 40)}"`, 404);
  }),
);

billing.post(
  '/bills',
  route(ROLES.sell, async (ctx) => {
    const { q, body, shop, settings: s, user, audit, after } = ctx;
    const key = str(body.requestKey, 'Request key', { max: 60 });
    // Lock the shop row first: bills of one shop are numbered one at a time, and a double click cannot bill twice.
    await q('SELECT 1 FROM shops WHERE id=$1 FOR UPDATE', [shop.id]);
    const dup = await q.one('SELECT id FROM bills WHERE request_key=$1', [key]);
    if (dup) return billDetail(q, dup.id);

    if (!Array.isArray(body.items) || !body.items.length || body.items.length > 200) fail('Add at least one item');
    const lines = [];
    for (const it of body.items) {
      const v = found(
        await q.one(`SELECT v.*, p.name, p.tax_rate FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id=$1 AND v.active`, [
          int(it.variantId, 'Item'),
        ]),
        'Item',
      );
      const qty = int(it.qty, 'Quantity', { min: 1, max: 10000 });
      const discount = int(it.discount ?? 0, 'Discount', { max: v.price * qty });
      lines.push({
        variantId: v.id,
        name: v.name,
        size: v.size,
        color: v.color,
        cost: v.cost,
        price: v.price,
        qty,
        discount,
        taxRate: v.tax_rate,
      });
    }
    const billDiscount = int(body.billDiscount ?? 0, 'Bill discount');
    const bill = computeBill(lines, billDiscount, { inclusive: s.taxInclusive });
    if (billDiscount > bill.gross) fail('Discount is more than the bill');
    if (user.role === 'cashier' && bill.discount > Math.floor((bill.gross * s.maxCashierDiscount) / 100))
      fail(`Cashiers can give up to ${s.maxCashierDiscount}% discount. Ask a manager to sign in.`, 403);

    const payments = (body.payments || [])
      .filter((p) => p.amount)
      .map((p) => ({
        method: METHODS.includes(p.method) ? p.method : fail('Unknown payment method'),
        amount: int(p.amount, 'Payment amount', { min: 1 }),
      }));
    const paid = payments.reduce((a, p) => a + p.amount, 0);
    if (paid !== bill.total) fail(`Payments (${rupees(paid)}) must equal the total (${rupees(bill.total)})`);

    let customer = null;
    if (body.customerId)
      customer = found(await q.one('SELECT * FROM customers WHERE id=$1 FOR UPDATE', [int(body.customerId, 'Customer')]), 'Customer');
    let salesman = null;
    if (body.salesmanId)
      salesman = found(await q.one('SELECT * FROM salesmen WHERE id=$1 AND active', [int(body.salesmanId, 'Salesman')]), 'Salesman');

    const base = s.excludeTaxFromPoints ? bill.total - bill.tax : bill.total;
    const points = customer ? pointsFor(base, s.loyaltyStep, s.loyaltyPer) : 0;
    const salesmanPoints = salesman ? pointsFor(base, s.incentiveStep, s.incentivePer) : 0;

    const { bill_seq: seq } = await q.one('UPDATE shops SET bill_seq = bill_seq + 1 WHERE id=$1 RETURNING bill_seq', [shop.id]);
    const invoice = `${shop.code}-${String(seq).padStart(6, '0')}`;
    const row = await q.one(
      `INSERT INTO bills(shop_id,invoice_no,request_key,customer_id,salesman_id,cashier_id,inclusive,gross,discount,tax,round_off,total,
    points,salesman_points,loyalty_base_ex_tax,loyalty_step,loyalty_per,incentive_step,incentive_per,point_value)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) RETURNING id`,
      [
        shop.id,
        invoice,
        key,
        customer?.id ?? null,
        salesman?.id ?? null,
        user.id,
        s.taxInclusive,
        bill.gross,
        bill.discount,
        bill.tax,
        bill.roundOff,
        bill.total,
        points,
        salesmanPoints,
        s.excludeTaxFromPoints,
        s.loyaltyStep,
        s.loyaltyPer,
        s.incentiveStep,
        s.incentivePer,
        s.pointValue,
      ],
    );
    for (const l of bill.lines) {
      await q(
        `INSERT INTO bill_items(shop_id,bill_id,variant_id,name,size,color,qty,price,cost,discount,tax_rate,tax,total) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [shop.id, row.id, l.variantId, l.name, l.size, l.color, l.qty, l.price, l.cost, l.discountTotal, l.rate, l.tax, l.total],
      );
      await moveStock(q, shop.id, l.variantId, 'sale', -l.qty, invoice, user.id, s.allowZeroStock);
    }
    for (const p of payments)
      await q('INSERT INTO payments(shop_id,bill_id,method,amount) VALUES($1,$2,$3,$4)', [shop.id, row.id, p.method, p.amount]);

    const logs = [];
    if (customer) {
      if (points) {
        await q('UPDATE customers SET points = points + $2 WHERE id=$1', [customer.id, points]);
        await q('INSERT INTO points_ledger(shop_id,customer_id,delta,reason) VALUES($1,$2,$3,$4)', [shop.id, customer.id, points, invoice]);
      }
      if (customer.whatsapp_opt_in) {
        if (s.autoSendBill)
          logs.push(
            await queue(q, shop, {
              kind: 'bill',
              name: customer.name,
              phone: customer.phone,
              body: `${shop.name}: Bill ${invoice} for ${rupees(bill.total)}. Points earned ${points}, balance ${customer.points + points}. ${shop.footer}`,
            }),
          );
        if (customer.points < s.giftPoints && customer.points + points >= s.giftPoints)
          logs.push(
            await queue(q, shop, {
              kind: 'gift',
              name: customer.name,
              phone: customer.phone,
              body: `${customer.name}, you now have ${customer.points + points} points at ${shop.name}. Visit us to collect your free gift!`,
            }),
          );
      }
    }
    await audit('create', 'bill', { invoice, total: bill.total, discount: bill.discount });
    after.push(() => deliver(shop, logs));
    return billDetail(q, row.id);
  }),
);

async function billDetail(q, id) {
  const bill = found(
    await q.one(
      `SELECT b.*, c.name AS customer, c.phone AS customer_phone, c.points AS customer_points, s.name AS salesman, u.full_name AS cashier
    FROM bills b LEFT JOIN customers c ON c.id=b.customer_id LEFT JOIN salesmen s ON s.id=b.salesman_id JOIN users u ON u.id=b.cashier_id WHERE b.id=$1`,
      [id],
    ),
    'Bill',
  );
  bill.items = await q(
    'SELECT id, name, size, color, qty, price, discount, tax_rate, tax, total, returned_qty FROM bill_items WHERE bill_id=$1 ORDER BY id',
    [id],
  );
  bill.payments = await q('SELECT method, amount FROM payments WHERE bill_id=$1 ORDER BY id', [id]);
  return bill;
}

billing.get(
  '/bills',
  route(ROLES.sell, ({ q, req }) =>
    q(
      `SELECT b.id, b.invoice_no, b.at, b.total, b.refunded, b.status, c.name AS customer, s.name AS salesman, u.full_name AS cashier
  FROM bills b LEFT JOIN customers c ON c.id=b.customer_id LEFT JOIN salesmen s ON s.id=b.salesman_id JOIN users u ON u.id=b.cashier_id
  WHERE $1 = '' OR concat_ws(' ', b.invoice_no, c.name, c.phone) ILIKE '%'||$1||'%' ORDER BY b.id DESC LIMIT 200`,
      [String(req.query.search || '')],
    ),
  ),
);
billing.get(
  '/bills/:id',
  route(ROLES.sell, ({ q, req }) => billDetail(q, int(req.params.id, 'Bill'))),
);

billing.post(
  '/bills/:id/return',
  route(ROLES.manage, async ({ q, req, body, shop, settings: s, user, audit }) => {
    const bill = found(await q.one('SELECT * FROM bills WHERE id=$1 FOR UPDATE', [int(req.params.id, 'Bill')]), 'Bill');
    const reason = str(body.reason, 'Return reason', { max: 200 });
    const method = METHODS.includes(body.method) ? body.method : fail('Choose how you refund');
    const items = await q('SELECT * FROM bill_items WHERE bill_id=$1', [bill.id]);
    let refund = 0,
      tax = 0,
      cost = 0,
      count = 0;
    for (const r of body.items || []) {
      const qty = int(r.qty ?? 0, 'Return quantity');
      if (!qty) continue;
      const it = found(
        items.find((i) => i.id === Number(r.id)),
        'Bill item',
      );
      if (qty > it.qty - it.returned_qty) fail(`Only ${it.qty - it.returned_qty} of ${it.name} can be returned`);
      // Cumulative rounding: returning every piece refunds exactly the line amount.
      const share = (amount) => Math.round((amount * (it.returned_qty + qty)) / it.qty) - Math.round((amount * it.returned_qty) / it.qty);
      refund += share(it.total);
      tax += share(it.tax);
      count += qty;
      it.returned_qty += qty;
      await q('UPDATE bill_items SET returned_qty=$2 WHERE id=$1', [it.id, it.returned_qty]);
      if (r.restock !== false) {
        await moveStock(q, shop.id, it.variant_id, 'customer_return', qty, `${bill.invoice_no}: ${reason}`, user.id, true);
        cost += it.cost * qty;
      }
    }
    if (!count) fail('Choose at least one item to return');
    const full = items.every((i) => i.returned_qty === i.qty);
    refund = full ? bill.total - bill.refunded : Math.min(refund, bill.total - bill.refunded);
    await q('INSERT INTO returns(shop_id,bill_id,refund,tax,cost_restocked,method,reason,user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', [
      shop.id,
      bill.id,
      refund,
      tax,
      cost,
      method,
      reason,
      user.id,
    ]);

    const { tax: taxBack } = await q.one('SELECT COALESCE(sum(tax),0) AS tax FROM returns WHERE bill_id=$1', [bill.id]);
    const left = bill.total - bill.refunded - refund - (bill.loyalty_base_ex_tax ? bill.tax - taxBack : 0);
    let points = bill.customer_id ? pointsFor(left, bill.loyalty_step, bill.loyalty_per) : 0;
    const salesmanPoints = bill.salesman_id ? pointsFor(left, bill.incentive_step, bill.incentive_per) : 0;
    if (bill.customer_id && points < bill.points) {
      const c = await q.one('SELECT points FROM customers WHERE id=$1 FOR UPDATE', [bill.customer_id]);
      let take = bill.points - points;
      if (!s.allowNegativePoints) take = Math.min(take, Math.max(0, c.points));
      await q('UPDATE customers SET points = points - $2 WHERE id=$1', [bill.customer_id, take]);
      await q('INSERT INTO points_ledger(shop_id,customer_id,delta,reason) VALUES($1,$2,$3,$4)', [
        shop.id,
        bill.customer_id,
        -take,
        `Return ${bill.invoice_no}`,
      ]);
    }
    await q('UPDATE bills SET refunded = refunded + $2, points=$3, salesman_points=$4, status=$5 WHERE id=$1', [
      bill.id,
      refund,
      points,
      salesmanPoints,
      full ? 'returned' : 'part returned',
    ]);
    await audit('return', 'bill', { invoice: bill.invoice_no, refund, reason });
    return billDetail(q, bill.id);
  }),
);
