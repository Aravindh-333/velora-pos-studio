// Email one-time codes: "sign in with a code" and "forgot password".
import { Router } from 'express';
import crypto from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { db } from '../db.js';
import { startSession, securityEvent, strongPassword, hashPassword, fail } from '../security.js';
import { str } from '../util.js';
import { required } from '../env.js';
import { sendCode, canSendCodes } from '../mail.js';

export const otpRoutes = Router();
const limit = rateLimit({
  windowMs: 15 * 60e3,
  limit: Number(process.env.LOGIN_RATE_LIMIT || 20),
  message: { error: 'Too many attempts. Wait a few minutes.' },
});
const handle = (fn) => (req, res, next) =>
  fn(req, res)
    .then((out) => res.json(out ?? { ok: true }))
    .catch(next);
const hashCode = (userId, code) => crypto.createHmac('sha256', required('APP_SECRET')).update(`${userId}:${code}`).digest('hex');

async function findAccount(body) {
  const code = str(body.shopCode, 'Shop code', { max: 30 }).toUpperCase();
  const loginId = str(body.loginId, 'Login ID', { max: 40 }).toLowerCase();
  const shop = await db.one("SELECT * FROM shops WHERE code=$1 AND status='active'", [code]);
  const user = shop && (await db.one('SELECT * FROM users WHERE shop_id=$1 AND login_id=$2 AND active', [shop.id, loginId]));
  return { shop, user, loginId };
}

const purposeOf = (value) => (value === 'login' || value === 'reset' ? value : fail('Unknown request'));

// The reply is the same whether or not the account exists, so nobody can discover login IDs here.
otpRoutes.post(
  '/otp/request',
  limit,
  handle(async (req) => {
    if (!canSendCodes()) fail('Email is not set up on this server. Ask the shop owner to reset your password.', 503);
    const purpose = purposeOf(req.body.purpose);
    const { shop, user, loginId } = await findAccount(req.body);
    if (!user?.email) return;
    const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
    // At most one email a minute and ten a day per account, so codes cannot be guessed by asking again and again.
    const saved = await db.one(
      `INSERT INTO otps(user_id,purpose,code_hash,expires_at) VALUES($1,$2,$3, now() + interval '10 minutes')
     ON CONFLICT (user_id,purpose) DO UPDATE SET code_hash=$3, attempts=0, expires_at=now() + interval '10 minutes', sent_at=now(),
       sends = CASE WHEN otps.window_start < now() - interval '1 day' THEN 1 ELSE otps.sends + 1 END,
       window_start = CASE WHEN otps.window_start < now() - interval '1 day' THEN now() ELSE otps.window_start END
     WHERE otps.sent_at < now() - interval '1 minute' AND (otps.sends < 10 OR otps.window_start < now() - interval '1 day')
     RETURNING user_id`,
      [user.id, purpose, hashCode(user.id, code)],
    );
    if (!saved) return;
    await securityEvent(req, `otp_sent_${purpose}`, { shopId: shop.id, loginId });
    // Not awaited: the response time must not reveal whether an email was sent.
    sendCode({ to: user.email, code, purpose, shopName: shop.name }).catch((e) => console.error('email failed:', e.message));
  }),
);

async function consume(req, purpose) {
  const { shop, user, loginId } = await findAccount(req.body);
  const wrong = async () => {
    await securityEvent(req, 'otp_failed', { shopId: shop?.id ?? null, loginId, severity: 'warn' });
    fail('That code is wrong or has expired', 401);
  };
  if (!user) await wrong();
  // Count the attempt first, so parallel guesses cannot get more than five tries.
  const row = await db.one(
    'UPDATE otps SET attempts=attempts+1 WHERE user_id=$1 AND purpose=$2 AND expires_at>now() AND attempts<5 RETURNING code_hash',
    [user.id, purpose],
  );
  const given = hashCode(user.id, String(req.body.code || ''));
  if (!row || !crypto.timingSafeEqual(Buffer.from(row.code_hash), Buffer.from(given))) await wrong();
  const used = await db.one('DELETE FROM otps WHERE user_id=$1 AND purpose=$2 AND code_hash=$3 RETURNING user_id', [
    user.id,
    purpose,
    given,
  ]);
  if (!used) await wrong();
  return { shop, user, loginId };
}

otpRoutes.post(
  '/otp/login',
  limit,
  handle(async (req, res) => {
    const { shop, user, loginId } = await consume(req, 'login');
    if (user.must_change_password) fail('This login has a temporary password. Use "Forgot password" to set your own.', 403);
    await db('UPDATE users SET last_login=now(), failed_attempts=0, locked_until=NULL WHERE id=$1', [user.id]);
    await startSession(res, { userId: user.id });
    await securityEvent(req, 'login_ok_otp', { shopId: shop.id, loginId });
    const { profile } = await import('./auth.js');
    return profile(user, shop);
  }),
);

otpRoutes.post(
  '/otp/reset',
  limit,
  handle(async (req) => {
    strongPassword(req.body.password); // checked first so a weak password does not burn the code
    const { shop, user, loginId } = await consume(req, 'reset');
    await db('UPDATE users SET password_hash=$2, must_change_password=false, failed_attempts=0, locked_until=NULL WHERE id=$1', [
      user.id,
      await hashPassword(req.body.password),
    ]);
    await db('DELETE FROM sessions WHERE user_id=$1', [user.id]);
    await securityEvent(req, 'password_reset_by_email', { shopId: shop.id, loginId, severity: 'warn' });
  }),
);
