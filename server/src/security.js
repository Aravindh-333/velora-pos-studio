import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from './db.js';
import { required } from './env.js';

export class HttpError extends Error {
  constructor(status, msg) {
    super(msg);
    this.status = status;
  }
}
export const fail = (msg, status = 400) => {
  throw new HttpError(status, msg);
};

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const hashPassword = (p) => bcrypt.hash(p, 12);
export const checkPassword = (p, h) => bcrypt.compare(p, h);
export function strongPassword(p) {
  if (typeof p !== 'string' || p.length < 8 || p.length > 72 || !/[A-Za-z]/.test(p) || !/\d/.test(p))
    fail('Password must be 8-72 characters with at least one letter and one number');
  return p;
}

const key = () => crypto.createHash('sha256').update(required('APP_SECRET')).digest();
export function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
}
export function decrypt(b64) {
  const b = Buffer.from(b64, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

// TOTP (RFC 6238), works with Google Authenticator / Microsoft Authenticator.
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newTotpSecret = () => Array.from(crypto.randomBytes(32), (b) => B32[b % 32]).join('');
export function totp(secret, step = Math.floor(Date.now() / 30000)) {
  const bits = [...secret].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('');
  const bytes = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', bytes).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
export function verifyTotp(secret, code, lastStep) {
  const now = Math.floor(Date.now() / 30000);
  return [now - 1, now, now + 1].find((s) => s > lastStep && totp(secret, s) === String(code));
}

export async function securityEvent(req, kind, { severity = 'info', shopId = null, loginId = null } = {}) {
  const ip = req.ip,
    ua = String(req.headers['user-agent'] || '').slice(0, 200);
  await db('INSERT INTO security_events(shop_id,kind,severity,login_id,ip,user_agent) VALUES($1,$2,$3,$4,$5,$6)', [
    shopId,
    kind,
    severity,
    loginId && String(loginId).slice(0, 60),
    ip,
    ua,
  ]);
  if (severity === 'high' && process.env.ALERT_WEBHOOK_URL) {
    fetch(process.env.ALERT_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: `POS security alert: ${kind} shop=${shopId} ip=${ip}` }),
    }).catch(() => {});
  }
}

const HOURS = 12,
  IDLE_MIN = 120;
export async function startSession(res, { userId = null, vendorId = null }) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db(`INSERT INTO sessions(token_hash,user_id,vendor_id,expires_at) VALUES($1,$2,$3, now() + interval '${HOURS} hours')`, [
    sha256(token),
    userId,
    vendorId,
  ]);
  res.cookie(vendorId ? 'vsid' : 'sid', token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    maxAge: HOURS * 3600e3,
    path: '/',
  });
}
export async function readSession(token) {
  if (!token) return null;
  return db.one(
    `UPDATE sessions SET last_seen = now() WHERE token_hash=$1 AND expires_at > now()
    AND last_seen > now() - interval '${IDLE_MIN} minutes' RETURNING user_id, vendor_id`,
    [sha256(token)],
  );
}

// Compared against when the login does not exist, so response time does not reveal which logins are real.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

/** Shared login rules: lock after 5 wrong tries for 15 minutes. */
export async function attempt(req, table, account, password, meta) {
  const locked = account?.locked_until && new Date(account.locked_until) > new Date();
  const ok = await checkPassword(String(password || ''), account?.password_hash || DUMMY_HASH);
  if (locked) {
    await securityEvent(req, 'login_while_locked', { ...meta, severity: 'high' });
    fail('Too many wrong attempts. Try again in 15 minutes.', 429);
  }
  if (!account || !ok) {
    let severity = 'warn';
    if (account) {
      const r = await db.one(
        `UPDATE ${table} SET failed_attempts = failed_attempts + 1,
        locked_until = CASE WHEN failed_attempts + 1 >= 5 THEN now() + interval '15 minutes' ELSE locked_until END
        WHERE id=$1 RETURNING failed_attempts`,
        [account.id],
      );
      if (r.failed_attempts >= 5) severity = 'high';
    }
    await securityEvent(req, 'login_failed', { ...meta, severity });
    fail('Wrong login details', 401);
  }
  await db(`UPDATE ${table} SET failed_attempts=0, locked_until=NULL WHERE id=$1`, [account.id]);
}
