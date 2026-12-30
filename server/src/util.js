import { fail, readSession, HttpError } from './security.js';
import { db, tx } from './db.js';

export const DEFAULTS = {
  loyaltyStep: 100000,
  loyaltyPer: 10,
  giftPoints: 100,
  incentiveStep: 100000,
  incentivePer: 1,
  pointValue: 1000,
  maxCashierDiscount: 5,
  countryCode: '91',
  taxInclusive: true,
  excludeTaxFromPoints: false,
  allowZeroStock: false,
  allowNegativePoints: false,
  autoSendBill: false,
  waPhoneId: '',
  waBillTemplate: '',
  waOfferTemplate: '',
  waGiftTemplate: '',
  waLanguage: 'en',
};
export const settingsOf = (shop) => ({ ...DEFAULTS, ...shop.settings });

export const ROLES = {
  all: ['owner', 'manager', 'cashier', 'stock'],
  sell: ['owner', 'manager', 'cashier'],
  stock: ['owner', 'manager', 'stock'],
  manage: ['owner', 'manager'],
  owner: ['owner'],
};

export async function loadUser(req) {
  const s = await readSession(req.cookies.sid);
  if (!s?.user_id) fail('Please sign in', 401);
  const user = await db.one('SELECT * FROM users WHERE id=$1 AND active', [s.user_id]);
  if (!user) fail('Please sign in', 401);
  const shop = await db.one('SELECT * FROM shops WHERE id=$1', [user.shop_id]);
  if (shop.status !== 'active') fail('This shop account is suspended. Contact your software provider.', 403);
  if (shop.license_expires && shop.license_expires < new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))
    fail('Your licence has expired. Contact your software provider.', 403);
  return { user, shop };
}

/** Authenticated shop route: role check, one transaction per request, reply only after commit. */
export const route = (roles, fn) => async (req, res, next) => {
  try {
    const { user, shop } = await loadUser(req);
    if (user.must_change_password) fail('Change your password first', 403);
    if (!roles.includes(user.role)) fail('Your role does not allow this', 403);
    const after = [];
    const out = await tx(shop.id, (q) =>
      fn({
        req,
        res,
        q,
        user,
        shop,
        settings: settingsOf(shop),
        body: req.body || {},
        after,
        audit: (action, entity, details = {}) =>
          q('INSERT INTO audit_logs(shop_id,user_id,action,entity,details) VALUES($1,$2,$3,$4,$5)', [
            shop.id,
            user.id,
            action,
            entity,
            JSON.stringify(details),
          ]),
      }),
    );
    for (const job of after) job().catch((e) => console.error('background job failed', e.message));
    if (!res.headersSent) res.json(out ?? { ok: true });
  } catch (e) {
    next(e);
  }
};

export const str = (v, label, { max = 120, optional = false } = {}) => {
  const s = String(v ?? '').trim();
  if (!s && !optional) fail(`${label} is required`);
  if (s.length > max) fail(`${label} is too long`);
  return s;
};
export const int = (v, label, { min = 0, max = 1e11 } = {}) => {
  const n = Number(v);
  if (v === '' || v === null || v === undefined || !Number.isInteger(n) || n < min || n > max) fail(`${label} is not valid`);
  return n;
};
export const phone = (v) => {
  const p = String(v ?? '')
    .replace(/\D/g, '')
    .slice(-10);
  if (p.length !== 10) fail('Enter a 10 digit mobile number');
  return p;
};
export const email = (v) => {
  const e = String(v ?? '')
    .trim()
    .toLowerCase();
  if (!e) return null;
  if (e.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) fail('Enter a valid email address');
  return e;
};
export const found = (row, what) => {
  if (!row) throw new HttpError(404, `${what} not found`);
  return row;
};

export function ean13() {
  const base = '29' + Array.from({ length: 10 }, () => Math.floor(Math.random() * 10)).join('');
  const sum = [...base].reduce((a, d, i) => a + Number(d) * (i % 2 ? 3 : 1), 0);
  return base + ((10 - (sum % 10)) % 10);
}
