import { Router } from 'express';
import ExcelJS from 'exceljs';
import { route, ROLES, int, str } from '../util.js';
import { fail } from '../security.js';

export const reports = Router();
const TZ = `AT TIME ZONE 'Asia/Kolkata'`;
const day = (col) => `(${col} ${TZ})::date`;
const range = (col) => `${day(col)} BETWEEN $1 AND $2`;
const rs = (expr, label) => `round((COALESCE(${expr},0))/100.0, 2) AS "${label}"`;

const REPORTS = {
  attendance: `SELECT s.code AS "Code", s.name AS "Name", s.designation AS "Designation",
    count(*) FILTER (WHERE a.status='present')::int AS "Present", count(*) FILTER (WHERE a.status='half')::int AS "Half days",
    count(*) FILTER (WHERE a.status='leave')::int AS "Leave", count(*) FILTER (WHERE a.status='absent')::int AS "Absent",
    round(COALESCE(sum(extract(epoch FROM a.check_out - a.check_in))/3600, 0)::numeric, 1) AS "Hours worked"
    FROM salesmen s LEFT JOIN attendance a ON a.salesman_id=s.id AND a.day BETWEEN $1 AND $2 GROUP BY s.id ORDER BY s.code`,
  stockbook: `WITH m AS (SELECT ${day('at')} d, type, qty, unit_cost FROM stock_movements)
    SELECT m.d AS "Date", COALESCE(sum(qty) FILTER (WHERE type IN ('opening','receive')),0)::int AS "Pieces purchased",
    ${rs("sum(qty*unit_cost) FILTER (WHERE type IN ('opening','receive'))", 'Purchase value')},
    COALESCE(-sum(qty) FILTER (WHERE type='sale'),0)::int AS "Sold", COALESCE(sum(qty) FILTER (WHERE type='customer_return'),0)::int AS "Returned by customers",
    COALESCE(-sum(qty) FILTER (WHERE type='damage'),0)::int AS "Damaged", COALESCE(-sum(qty) FILTER (WHERE type='supplier_return'),0)::int AS "Sent to supplier",
    COALESCE(sum(qty) FILTER (WHERE type IN ('add','remove')),0)::int AS "Count adjustments",
    (SELECT sum(qty)::int FROM m x WHERE x.d <= m.d) AS "Closing stock" FROM m WHERE m.d BETWEEN $1 AND $2 GROUP BY m.d ORDER BY m.d`,
  bills: `SELECT to_char(b.at ${TZ}, 'YYYY-MM-DD HH24:MI') AS "Date & time", b.invoice_no AS "Invoice", c.name AS "Customer", c.phone AS "Mobile", s.name AS "Salesman", u.full_name AS "Cashier",
    ${rs('b.gross', 'Gross')}, ${rs('b.discount', 'Discount')}, ${rs('b.tax', 'Tax')}, ${rs('b.total', 'Total')}, ${rs('b.refunded', 'Refunded')}, b.status AS "Status"
    FROM bills b LEFT JOIN customers c ON c.id=b.customer_id LEFT JOIN salesmen s ON s.id=b.salesman_id JOIN users u ON u.id=b.cashier_id WHERE ${range('b.at')} ORDER BY b.id`,
  customers: `SELECT c.name AS "Customer", c.phone AS "Mobile", c.place AS "Place", c.points AS "Points", count(b.id)::int AS "Bills", ${rs('sum(b.total-b.refunded)', 'Spent')},
    to_char(c.created_at ${TZ}, 'YYYY-MM-DD') AS "Added on" FROM customers c LEFT JOIN bills b ON b.customer_id=c.id
    WHERE $1::date IS NOT NULL AND $2::date IS NOT NULL GROUP BY c.id ORDER BY c.name`,
  daily: `WITH d AS (SELECT generate_series($1::date, $2::date, '1 day')::date AS d),
    s AS (SELECT ${day('at')} d, count(*) bills, sum(gross) gross, sum(discount) discount, sum(total) total, sum(tax) tax FROM bills WHERE ${range('at')} GROUP BY 1),
    r AS (SELECT ${day('at')} d, sum(refund) refund, sum(tax) tax FROM returns WHERE ${range('at')} GROUP BY 1)
    SELECT d.d AS "Date", COALESCE(s.bills,0) AS "Bills", ${rs('s.gross', 'Gross')}, ${rs('s.discount', 'Discounts')}, ${rs('r.refund', 'Returns')},
      ${rs('COALESCE(s.total,0)-COALESCE(r.refund,0)', 'Net sales')}, ${rs('COALESCE(s.tax,0)-COALESCE(r.tax,0)', 'Tax')}
    FROM d LEFT JOIN s ON s.d=d.d LEFT JOIN r ON r.d=d.d WHERE s.d IS NOT NULL OR r.d IS NOT NULL ORDER BY d.d`,
  products: `SELECT i.name AS "Product", i.size AS "Size", i.color AS "Colour", sum(i.qty - i.returned_qty)::int AS "Units",
    ${rs('sum(i.total * (i.qty - i.returned_qty) / i.qty)', 'Sales')}, ${rs('sum((i.total - i.tax) * (i.qty - i.returned_qty) / i.qty - i.cost * (i.qty - i.returned_qty))', 'Margin')}
    FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE ${range('b.at')} GROUP BY 1,2,3 ORDER BY 4 DESC, 5 DESC`,
  inventory: `SELECT p.name AS "Product", p.category AS "Category", v.size AS "Size", v.color AS "Colour", v.sku AS "SKU", v.barcode AS "Barcode",
    v.stock AS "Stock", ${rs('v.stock*v.cost', 'Stock value (cost)')}, ${rs('v.stock*v.price', 'Stock value (selling)')},
    CASE WHEN v.stock <= v.low_stock THEN 'LOW' ELSE '' END AS "Alert" FROM variants v JOIN products p ON p.id=v.product_id
    WHERE v.active AND $1::date IS NOT NULL AND $2::date IS NOT NULL ORDER BY v.stock`,
  loyalty: `SELECT c.name AS "Customer", c.phone AS "Mobile", c.place AS "Place", c.points AS "Points balance",
    COALESCE(sum(l.delta) FILTER (WHERE l.delta>0 AND ${range('l.at')}),0)::int AS "Earned", COALESCE(-sum(l.delta) FILTER (WHERE l.delta<0 AND ${range('l.at')}),0)::int AS "Used"
    FROM customers c LEFT JOIN points_ledger l ON l.customer_id=c.id GROUP BY c.id ORDER BY c.points DESC`,
  salesmen: `SELECT s.code AS "Code", s.name AS "Salesman", count(b.id)::int AS "Bills", ${rs('sum(b.total-b.refunded)', 'Net sales')},
    ${rs('avg(b.total-b.refunded)', 'Average bill')}, COALESCE(sum(b.salesman_points),0)::int AS "Points", ${rs('sum(b.salesman_points*b.point_value)', 'Incentive')}
    FROM salesmen s LEFT JOIN bills b ON b.salesman_id=s.id AND ${range('b.at')} GROUP BY s.id ORDER BY 4 DESC`,
  cashiers: `SELECT u.full_name AS "Cashier", count(b.id)::int AS "Bills", ${rs('sum(b.total)', 'Billed')}, ${rs('sum(b.discount)', 'Discounts')}
    FROM users u JOIN bills b ON b.cashier_id=u.id AND ${range('b.at')} GROUP BY u.id ORDER BY 3 DESC`,
  payments: `SELECT method AS "Method", ${rs('sum(received)', 'Received')}, ${rs('sum(refunded)', 'Refunded')}, ${rs('sum(received)-sum(refunded)', 'Net')} FROM (
    SELECT p.method, p.amount received, 0 refunded FROM payments p JOIN bills b ON b.id=p.bill_id WHERE ${range('b.at')}
    UNION ALL SELECT method, 0, refund FROM returns WHERE ${range('at')}) x GROUP BY method ORDER BY method`,
  tax: `SELECT rate AS "GST %", ${rs('sum(taxable)', 'Taxable value')}, ${rs('sum(tax)/2.0', 'CGST')}, ${rs('sum(tax)/2.0', 'SGST')}, ${rs('sum(tax)', 'Total tax')} FROM (
    SELECT i.tax_rate rate, (i.total - i.tax) * (i.qty - i.returned_qty) / i.qty taxable, i.tax * (i.qty - i.returned_qty) / i.qty::numeric tax
    FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE ${range('b.at')}) x GROUP BY rate ORDER BY rate`,
};

const dates = (req) => {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const ok = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : today);
  const from = ok(req.query.from),
    to = ok(req.query.to);
  if (Date.parse(to) - Date.parse(from) > 1100 * 864e5) fail('Choose a range of up to 3 years');
  return [from, to];
};

reports.get(
  '/reports/:type',
  route(ROLES.manage, async ({ q, req, res, shop, audit }) => {
    const sql = Object.hasOwn(REPORTS, req.params.type) ? REPORTS[req.params.type] : fail('Unknown report', 404);
    const [from, to] = dates(req);
    const rows = await q(sql, [from, to]);
    const format = req.query.format;
    if (!format) return rows;
    await audit('export', 'report', { type: req.params.type, format, from, to });
    const cols = rows[0] ? Object.keys(rows[0]) : ['No data'];
    // Stop spreadsheet formula injection from names typed by users.
    const safe = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : (v ?? ''));
    const file = `${shop.code}-${req.params.type}-${from}-to-${to}`;
    if (format === 'xlsx') {
      const wb = new ExcelJS.Workbook(),
        ws = wb.addWorksheet(req.params.type);
      ws.columns = cols.map((c) => ({ header: c, key: c, width: Math.max(14, c.length + 4) }));
      rows.forEach((r) => ws.addRow(Object.fromEntries(cols.map((c) => [c, safe(r[c])]))));
      ws.getRow(1).font = { bold: true };
      res.attachment(`${file}.xlsx`).send(Buffer.from(await wb.xlsx.writeBuffer()));
    } else {
      const cell = (v) => `"${String(safe(v)).replaceAll('"', '""')}"`;
      res
        .attachment(`${file}.csv`)
        .send('\uFEFF' + [cols, ...rows.map((r) => cols.map((c) => r[c]))].map((r) => r.map(cell).join(',')).join('\r\n'));
    }
  }),
);

reports.get(
  '/dashboard',
  route(ROLES.manage, async ({ q }) => {
    const today = `${day('at')} = ${day('now()')}`;
    return {
      today: await q.one(`SELECT (SELECT count(*)::int FROM bills WHERE ${today}) AS bills,
      (SELECT COALESCE(sum(total),0) FROM bills WHERE ${today}) - (SELECT COALESCE(sum(refund),0) FROM returns WHERE ${today}) AS net,
      (SELECT COALESCE(sum(i.qty-i.returned_qty),0)::int FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE ${day('b.at')} = ${day('now()')}) AS units,
      (SELECT COALESCE(sum(discount),0) FROM bills WHERE ${today}) AS discounts,
      (SELECT COALESCE(sum(refund),0) FROM returns WHERE ${today}) AS returns,
      (SELECT COALESCE(sum(qty),0)::int FROM stock_movements WHERE type IN ('receive','opening') AND ${today}) AS received,
      (SELECT COALESCE(sum(stock),0)::int FROM variants WHERE active) AS in_stock,
      (SELECT count(*)::int FROM customers WHERE ${day('created_at')} = ${day('now()')}) AS new_customers,
      (SELECT COALESCE(sum(points),0)::int FROM customers) AS points_owed`),
      low: await q(
        `SELECT p.name, v.size, v.color, v.stock FROM variants v JOIN products p ON p.id=v.product_id WHERE v.active AND v.stock<=v.low_stock ORDER BY v.stock LIMIT 8`,
      ),
      trend:
        await q(`SELECT to_char(d,'DD Mon') AS label, COALESCE((SELECT sum(total-refunded) FROM bills WHERE ${day('at')}=d::date),0) AS value
      FROM generate_series(${day('now()')} - 13, ${day('now()')}, '1 day') d`),
      payments: await q(
        `SELECT p.method AS label, sum(p.amount) AS value FROM payments p JOIN bills b ON b.id=p.bill_id WHERE ${day('b.at')}=${day('now()')} GROUP BY 1`,
      ),
      top: await q(
        `SELECT i.name AS label, sum(i.qty-i.returned_qty)::int AS value FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE b.at > now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 5`,
      ),
      sellers: await q(
        `SELECT s.name AS label, sum(b.total-b.refunded) AS value FROM bills b JOIN salesmen s ON s.id=b.salesman_id WHERE b.at > now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 5`,
      ),
    };
  }),
);

// Profit and loss. Sales are counted without GST because GST belongs to the government.
reports.get(
  '/money',
  route(ROLES.owner, async ({ q, req }) => {
    const year = int(req.query.year || new Date().getFullYear(), 'Year', { min: 2020, max: 2100 });
    const month = (col) => `extract(month FROM ${col})::int`,
      inYear = (col) => `extract(year FROM ${col})=$1`;
    const by = async (sql) => Object.fromEntries((await q(sql, [year])).map((r) => [r.m, r.v]));
    const sum = (expr, table, col) => by(`SELECT ${month(col)} m, sum(${expr}) v FROM ${table} WHERE ${inYear(col)} GROUP BY 1`);
    const local = `at ${TZ}`;
    const sales = await sum('total - tax', 'bills', local),
      back = await sum('refund - tax', 'returns', local);
    const cogs = await by(
      `SELECT ${month(`b.at ${TZ}`)} m, sum(i.cost*i.qty) v FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE ${inYear(`b.at ${TZ}`)} GROUP BY 1`,
    );
    const restocked = await sum('cost_restocked', 'returns', local);
    const invested = await by(`SELECT ${month(local)} m, sum(qty * unit_cost) v FROM stock_movements
    WHERE type IN ('opening','receive','supplier_return') AND ${inYear(local)} GROUP BY 1`);
    const losses = await by(
      `SELECT ${month(local)} m, sum(-qty * unit_cost) v FROM stock_movements WHERE type IN ('damage','remove') AND ${inYear(local)} GROUP BY 1`,
    );
    const expenses = await sum('amount', 'expenses', 'spent_on');
    const incentive = await sum('salesman_points * point_value', 'bills', local);
    const gifts = await sum('cost', 'redemptions', local);
    const months = Array.from({ length: 12 }, (_, i) => {
      const m = i + 1,
        g = (o) => o[m] || 0;
      const net = g(sales) - g(back),
        goods = g(cogs) - g(restocked),
        other = g(expenses) + g(incentive) + g(gifts) + g(losses);
      return {
        month: m,
        sales: net,
        goods,
        expenses: g(expenses),
        incentive: g(incentive),
        gifts: g(gifts),
        losses: g(losses),
        profit: net - goods - other,
        invested: g(invested) + g(expenses),
      };
    });
    return {
      year,
      months,
      list: await q('SELECT * FROM expenses WHERE extract(year FROM spent_on)=$1 ORDER BY spent_on DESC, id DESC', [year]),
    };
  }),
);
reports.post(
  '/expenses',
  route(ROLES.owner, async ({ q, body, shop, audit }) => {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(body.spent_on) ? body.spent_on : fail('Choose a date');
    await q('INSERT INTO expenses(shop_id,category,note,amount,spent_on) VALUES($1,$2,$3,$4,$5)', [
      shop.id,
      str(body.category, 'Category'),
      str(body.note, 'Note', { optional: true }),
      int(body.amount, 'Amount', { min: 1 }),
      date,
    ]);
    await audit('create', 'expense', { amount: body.amount });
  }),
);
reports.delete(
  '/expenses/:id',
  route(ROLES.owner, async ({ q, req, audit }) => {
    await q('DELETE FROM expenses WHERE id=$1', [int(req.params.id, 'Expense')]);
    await audit('delete', 'expense', { id: req.params.id });
  }),
);
