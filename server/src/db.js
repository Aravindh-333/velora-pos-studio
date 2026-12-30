import pg from 'pg';
import { required } from './env.js';
pg.types.setTypeParser(20, Number); // BIGINT (paise) stays well inside safe integer range
pg.types.setTypeParser(1700, Number); // NUMERIC (sums)
pg.types.setTypeParser(1082, (v) => v); // DATE as text, no timezone shifting

export const pool = new pg.Pool({ connectionString: required('DATABASE_URL'), max: 20 });
const wrap = (client) => {
  const q = async (sql, params) => (await client.query(sql, params)).rows;
  q.one = async (sql, params) => (await q(sql, params))[0];
  return q;
};
export const db = wrap(pool);

/** Run fn in one transaction. With shopId set, row level security limits every query to that shop. */
export async function tx(shopId, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (shopId) await client.query("SELECT set_config('app.shop_id', $1, true)", [String(shopId)]);
    const out = await fn(wrap(client));
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}
