import { Router } from 'express';
import { route, ROLES, str, int, found, ean13 } from '../util.js';
import { fail } from '../security.js';

export const catalog = Router();

export async function moveStock(q, shopId, variantId, type, qty, reason, userId, allowNegative = false) {
  const v = await q.one(
    `UPDATE variants SET stock = stock + $2 WHERE id=$1 AND ($3 OR $2 >= 0 OR stock + $2 >= 0) RETURNING stock, cost, sku`,
    [variantId, qty, allowNegative],
  );
  if (!v) {
    const cur = await q.one('SELECT sku, stock FROM variants WHERE id=$1', [variantId]);
    fail(cur ? `Not enough stock for ${cur.sku}: only ${cur.stock} left` : 'Item not found', 409);
  }
  await q('INSERT INTO stock_movements(shop_id,variant_id,type,qty,stock_after,unit_cost,reason,user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', [
    shopId,
    variantId,
    type,
    qty,
    v.stock,
    v.cost,
    reason,
    userId,
  ]);
  return v.stock;
}

const listSql = `SELECT v.id, v.product_id, p.name, p.brand, p.category, p.tax_rate, v.size, v.color, v.sku, v.barcode, v.cost, v.price,
  v.stock, v.low_stock, v.active FROM variants v JOIN products p ON p.id=v.product_id
  WHERE v.active AND p.active AND ($1 = '' OR concat_ws(' ', p.name, p.brand, p.category, v.sku, v.barcode, v.color, v.size) ILIKE '%'||$1||'%')
  ORDER BY p.name, v.color, v.size LIMIT 1000`;

catalog.get(
  '/variants',
  route(ROLES.all, async ({ q, req, user }) => {
    const rows = await q(listSql, [String(req.query.search || '').replace(/[%_\\]/g, '\\$&')]);
    if (user.role === 'cashier') rows.forEach((r) => delete r.cost);
    return rows;
  }),
);

const readVariant = (b) => ({
  size: str(b.size, 'Size', { optional: true, max: 20 }),
  color: str(b.color, 'Colour', { optional: true, max: 30 }),
  cost: int(b.cost, 'Cost price'),
  price: int(b.price, 'Selling price'),
  low: int(b.low_stock ?? 5, 'Low stock level'),
});
const taxRate = (v) => (v === '' || v === null || v === undefined ? null : int(v, 'Tax %', { max: 40 }));
const unique = (e) => {
  if (e.code === '23505') fail('That SKU or barcode is already used', 409);
  throw e;
};

catalog.post(
  '/variants',
  route(ROLES.stock, async ({ q, body, shop, user, audit }) => {
    const x = readVariant(body);
    const name = str(body.name, 'Product name'),
      brand = str(body.brand, 'Brand', { optional: true }),
      category = str(body.category, 'Category', { optional: true });
    let product = await q.one('SELECT id FROM products WHERE active AND lower(name)=lower($1) AND lower(brand)=lower($2)', [name, brand]);
    product ??= await q.one('INSERT INTO products(shop_id,name,brand,category,tax_rate) VALUES($1,$2,$3,$4,$5) RETURNING id', [
      shop.id,
      name,
      brand,
      category,
      taxRate(body.tax_rate),
    ]);
    const barcode = str(body.barcode, 'Barcode', { optional: true, max: 40 }) || ean13();
    const sku =
      str(body.sku, 'SKU', { optional: true, max: 40 }) || `${name.replace(/\W/g, '').slice(0, 4).toUpperCase()}-${barcode.slice(-6)}`;
    const v = await q
      .one(
        'INSERT INTO variants(shop_id,product_id,size,color,sku,barcode,cost,price,low_stock) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id',
        [shop.id, product.id, x.size, x.color, sku, barcode, x.cost, x.price, x.low],
      )
      .catch(unique);
    const opening = int(body.stock ?? 0, 'Opening stock', { max: 1e6 });
    if (opening) await moveStock(q, shop.id, v.id, 'opening', opening, 'Opening stock', user.id);
    await audit('create', 'product', { sku, name });
    return { id: v.id, sku, barcode };
  }),
);

catalog.put(
  '/variants/:id',
  route(ROLES.stock, async ({ q, body, req, audit }) => {
    const id = int(req.params.id, 'Item'),
      x = readVariant(body);
    const v = found(await q.one('SELECT * FROM variants WHERE id=$1', [id]), 'Item');
    await q('UPDATE variants SET size=$2,color=$3,cost=$4,price=$5,low_stock=$6,sku=$7,barcode=$8 WHERE id=$1', [
      id,
      x.size,
      x.color,
      x.cost,
      x.price,
      x.low,
      str(body.sku, 'SKU', { max: 40 }),
      str(body.barcode, 'Barcode', { max: 40 }),
    ]).catch(unique);
    await q('UPDATE products SET name=$2,brand=$3,category=$4,tax_rate=$5 WHERE id=$1', [
      v.product_id,
      str(body.name, 'Product name'),
      str(body.brand, 'Brand', { optional: true }),
      str(body.category, 'Category', { optional: true }),
      taxRate(body.tax_rate),
    ]);
    await audit('update', 'product', { sku: v.sku, oldPrice: v.price, newPrice: x.price });
  }),
);

// Items are archived, never erased, so old bills and reports stay correct. SKU and barcode are released for reuse.
catalog.delete(
  '/variants/:id',
  route(ROLES.stock, async ({ q, req, audit }) => {
    const id = int(req.params.id, 'Item');
    const v = found(
      await q.one(`UPDATE variants SET active=false, sku=sku||'~'||id, barcode=barcode||'~'||id WHERE id=$1 AND active RETURNING sku`, [
        id,
      ]),
      'Item',
    );
    await audit('delete', 'product', { sku: v.sku });
  }),
);

const MOVES = { receive: 1, add: 1, remove: -1, damage: -1, supplier_return: -1 };
catalog.post(
  '/stock',
  route(ROLES.stock, async ({ q, body, shop, user, audit }) => {
    const sign = MOVES[body.type] ?? fail('Choose a stock action');
    const qty = int(body.qty, 'Quantity', { min: 1, max: 1e6 }) * sign;
    const reason = str(body.reason, 'Reason', { optional: sign > 0, max: 200 });
    const id = int(body.variantId, 'Item');
    if (body.type === 'receive' && body.cost !== undefined && body.cost !== '')
      await q('UPDATE variants SET cost=$2 WHERE id=$1', [id, int(body.cost, 'Cost')]);
    const stock = await moveStock(q, shop.id, id, body.type, qty, reason, user.id);
    await audit('stock', body.type, { variantId: id, qty, reason });
    return { stock };
  }),
);

catalog.get(
  '/stock/movements',
  route(ROLES.stock, ({ q }) =>
    q(`SELECT m.id, m.at, m.type, m.qty, m.stock_after, m.reason, p.name, v.size, v.color, u.full_name AS "user"
  FROM stock_movements m JOIN variants v ON v.id=m.variant_id JOIN products p ON p.id=v.product_id LEFT JOIN users u ON u.id=m.user_id ORDER BY m.id DESC LIMIT 200`),
  ),
);
