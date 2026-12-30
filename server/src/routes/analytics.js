// Data for the interactive dashboard. Figures respect the date range and the category / staff filters.
import { Router } from 'express';
import { route, ROLES } from '../util.js';

export const analytics = Router();
const TZ = `AT TIME ZONE 'Asia/Kolkata'`;
const DAY = 86400e3;
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const iso = (t) => new Date(t).toISOString().slice(0, 10);

// One row per sold line, net of returned pieces. $1,$2 = dates, $3 = category or '', $4 = staff id or 0.
const LINES = `WITH lines AS (
  SELECT b.id AS bill_id, b.at ${TZ} AS at, b.customer_id, b.salesman_id, i.name,
    COALESCE(NULLIF(p.category,''),'Other') AS category,
    (i.qty - i.returned_qty) AS qty,
    round(i.total::numeric * (i.qty - i.returned_qty) / i.qty) AS sales,
    round((i.total - i.tax)::numeric * (i.qty - i.returned_qty) / i.qty) - i.cost * (i.qty - i.returned_qty) AS profit,
    i.discount
  FROM bill_items i JOIN bills b ON b.id=i.bill_id JOIN variants v ON v.id=i.variant_id JOIN products p ON p.id=v.product_id
  WHERE (b.at ${TZ})::date BETWEEN $1 AND $2
    AND ($3 = '' OR COALESCE(NULLIF(p.category,''),'Other') = $3)
    AND ($4 = 0 OR b.salesman_id = $4))`;

const KPIS = `SELECT COALESCE(sum(sales),0) AS sales, COALESCE(sum(profit),0) AS profit, COALESCE(sum(qty),0)::int AS units,
  count(DISTINCT bill_id)::int AS bills, COALESCE(sum(discount),0) AS discounts, count(DISTINCT customer_id)::int AS customers FROM lines`;

analytics.get(
  '/analytics',
  route(ROLES.manage, async ({ q, req, user }) => {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    let to = isDate(req.query.to) ? req.query.to : today;
    let from = isDate(req.query.from) ? req.query.from : iso(Date.parse(to) - 29 * DAY);
    if (from > to) [from, to] = [to, from];
    if (Date.parse(to) - Date.parse(from) > 1095 * DAY) from = iso(Date.parse(to) - 1095 * DAY);
    const days = (Date.parse(to) - Date.parse(from)) / DAY + 1;
    const params = [from, to, String(req.query.category || '').slice(0, 120), Number.parseInt(req.query.staff, 10) || 0];
    const previous = [iso(Date.parse(from) - days * DAY), iso(Date.parse(from) - DAY), params[2], params[3]];
    const unit = days > 92 ? 'month' : 'day';
    const lines = (sql, values = params) => q(`${LINES} ${sql}`, values);

    const out = {
      from,
      to,
      unit,
      kpi: (await lines(KPIS))[0],
      previous: (await lines(KPIS, previous))[0],
      trend: await lines(`, buckets AS (SELECT DISTINCT date_trunc('${unit}', d) AS b FROM generate_series($1::date, $2::date, '1 day') d)
      SELECT to_char(b.b,'${unit === 'day' ? 'DD Mon' : 'Mon YY'}') AS label, COALESCE(sum(l.sales),0) AS sales, COALESCE(sum(l.profit),0) AS profit
      FROM buckets b LEFT JOIN lines l ON date_trunc('${unit}', l.at) = b.b GROUP BY b.b ORDER BY b.b`),
      // A chart is not narrowed by its own filter, so the other choices stay clickable.
      categories: await lines('SELECT category AS name, sum(sales) AS value FROM lines GROUP BY 1 HAVING sum(sales)>0 ORDER BY 2 DESC', [
        from,
        to,
        '',
        params[3],
      ]),
      products: await lines(
        'SELECT name, sum(qty)::int AS units, sum(sales) AS value FROM lines GROUP BY 1 HAVING sum(qty)>0 ORDER BY 3 DESC LIMIT 8',
      ),
      staff: await lines(
        'SELECT s.id, s.name, sum(l.sales) AS value FROM lines l JOIN salesmen s ON s.id=l.salesman_id GROUP BY s.id HAVING sum(l.sales)>0 ORDER BY 3 DESC LIMIT 8',
        [from, to, params[2], 0],
      ),
      hours: await lines(
        'SELECT extract(isodow FROM at)::int AS dow, extract(hour FROM at)::int AS hour, count(DISTINCT bill_id)::int AS bills FROM lines GROUP BY 1,2',
      ),
      payments: await lines(
        'SELECT method AS name, sum(amount) AS value FROM payments WHERE bill_id IN (SELECT bill_id FROM lines) GROUP BY 1 ORDER BY 2 DESC',
      ),
      loyalty: (
        await lines(`SELECT count(DISTINCT l.customer_id) FILTER (WHERE (c.created_at ${TZ})::date >= $1)::int AS new,
      count(DISTINCT l.customer_id) FILTER (WHERE (c.created_at ${TZ})::date < $1)::int AS returning
      FROM lines l JOIN customers c ON c.id=l.customer_id`)
      )[0],
      // Stock and attendance describe the shop right now, so the date range does not apply to them.
      stock: await q(
        `SELECT COALESCE(NULLIF(p.category,''),'Other') AS name, sum(v.stock)::int AS units, sum(v.stock*v.price) AS value
      FROM variants v JOIN products p ON p.id=v.product_id WHERE v.active AND ($1='' OR COALESCE(NULLIF(p.category,''),'Other')=$1) GROUP BY 1 ORDER BY 3 DESC`,
        [params[2]],
      ),
      stockHealth: await q.one(`SELECT count(*) FILTER (WHERE stock > low_stock)::int AS healthy,
      count(*) FILTER (WHERE stock > 0 AND stock <= low_stock)::int AS low, count(*) FILTER (WHERE stock <= 0)::int AS out FROM variants WHERE active`),
      attendance: await q.one(`SELECT (SELECT count(*)::int FROM salesmen WHERE active) AS staff,
      count(*) FILTER (WHERE status IN ('present','half'))::int AS present, count(*) FILTER (WHERE status='leave')::int AS leave
      FROM attendance WHERE day = (now() ${TZ})::date`),
    };

    // Profit is for the owner's eyes only.
    if (user.role !== 'owner') {
      delete out.kpi.profit;
      delete out.previous.profit;
      out.trend.forEach((row) => delete row.profit);
    }
    return out;
  }),
);
