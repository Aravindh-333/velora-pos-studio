// The software vendor's console. It manages licences and sees security events only.
// It never sets a shop context, so row level security hides all customer and sales data from it.
import { Router } from 'express';
import { db, tx } from '../db.js';
import { attempt, startSession, readSession, securityEvent, verifyTotp, strongPassword, hashPassword, sha256, fail } from '../security.js';
import { str, int, email } from '../util.js';
import { loginLimit } from './auth.js';

export const vendor = Router();
const handle = (fn) => (req, res, next) =>
  fn(req, res)
    .then((out) => res.json(out ?? { ok: true }))
    .catch(next);
const guarded = (fn) =>
  handle(async (req, res) => {
    const s = await readSession(req.cookies.vsid);
    if (!s?.vendor_id) fail('Vendor sign in required', 401);
    return fn(req, res);
  });

vendor.post(
  '/login',
  loginLimit,
  handle(async (req, res) => {
    const loginId = str(req.body.loginId, 'Login ID').toLowerCase();
    const v = await db.one('SELECT * FROM vendor_users WHERE login_id=$1', [loginId]);
    await attempt(req, 'vendor_users', v, req.body.password, { loginId: 'vendor:' + loginId });
    const step = verifyTotp(v.totp_secret, req.body.otp, v.last_totp_step);
    if (!step) {
      await securityEvent(req, 'vendor_otp_failed', { severity: 'high', loginId });
      await db(`UPDATE vendor_users SET locked_until = now() + interval '1 minute' WHERE id=$1`, [v.id]);
      fail('Wrong authenticator code. Wait a minute and try again.', 401);
    }
    await db('UPDATE vendor_users SET last_totp_step=$2 WHERE id=$1', [v.id, step]);
    await startSession(res, { vendorId: v.id });
    await securityEvent(req, 'vendor_login_ok', { loginId });
  }),
);
vendor.post(
  '/logout',
  handle(async (req, res) => {
    if (req.cookies.vsid) await db('DELETE FROM sessions WHERE token_hash=$1', [sha256(req.cookies.vsid)]);
    res.clearCookie('vsid', { path: '/' });
  }),
);

vendor.get(
  '/shops',
  guarded(() =>
    db(`SELECT s.id, s.code, s.name, s.status, s.license_expires, s.created_at,
  count(u.id)::int AS users, max(u.last_login) AS last_login FROM shops s LEFT JOIN users u ON u.shop_id=s.id GROUP BY s.id ORDER BY s.id`),
  ),
);
vendor.get(
  '/events',
  guarded(() => db(`SELECT e.*, s.code AS shop FROM security_events e LEFT JOIN shops s ON s.id=e.shop_id ORDER BY e.id DESC LIMIT 300`)),
);

export async function createShop(q, { code, name, ownerLogin, ownerName, ownerPassword, ownerEmail, expires }) {
  code = str(code, 'Shop code', { max: 20 }).toUpperCase();
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) fail('Shop code: 3-20 letters or numbers');
  strongPassword(ownerPassword);
  if (await q.one('SELECT 1 FROM shops WHERE code=$1', [code])) fail('Shop code already used');
  const shop = await q.one('INSERT INTO shops(code,name,license_expires) VALUES($1,$2,$3) RETURNING id', [
    code,
    str(name, 'Shop name'),
    expires || null,
  ]);
  await q(`INSERT INTO users(shop_id,login_id,full_name,role,password_hash,email) VALUES($1,$2,$3,'owner',$4,$5)`, [
    shop.id,
    str(ownerLogin, 'Owner login', { max: 40 }).toLowerCase(),
    str(ownerName, 'Owner name'),
    await hashPassword(ownerPassword),
    email(ownerEmail),
  ]);
  return shop;
}
vendor.post(
  '/shops',
  guarded(async (req) => {
    await tx(null, (q) => createShop(q, req.body));
    await securityEvent(req, 'shop_created');
  }),
);

vendor.patch(
  '/shops/:id',
  guarded(async (req) => {
    const id = int(req.params.id, 'Shop');
    const status = req.body.status;
    if (status && !['active', 'suspended'].includes(status)) fail('Bad status');
    await db(
      'UPDATE shops SET status=COALESCE($2,status), license_expires=CASE WHEN $3 THEN $4::date ELSE license_expires END WHERE id=$1',
      [id, status || null, 'expires' in req.body, req.body.expires || null],
    );
    if (status === 'suspended') await db('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE shop_id=$1)', [id]);
    await securityEvent(req, 'shop_updated', { shopId: id });
  }),
);

vendor.post(
  '/shops/:id/reset-owner',
  guarded(async (req) => {
    const id = int(req.params.id, 'Shop');
    strongPassword(req.body.password);
    const u = await db.one(
      `UPDATE users SET password_hash=$2, must_change_password=true, active=true, failed_attempts=0, locked_until=NULL
    WHERE id=(SELECT id FROM users WHERE shop_id=$1 AND role='owner' ORDER BY id LIMIT 1) RETURNING id`,
      [id, await hashPassword(req.body.password)],
    );
    if (!u) fail('Owner not found', 404);
    await db('DELETE FROM sessions WHERE user_id=$1', [u.id]);
    await securityEvent(req, 'owner_password_reset_by_vendor', { shopId: id, severity: 'high' });
  }),
);
