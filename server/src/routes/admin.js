import { Router } from 'express';
import { route, ROLES, str, int, found, email, DEFAULTS } from '../util.js';
import { fail, strongPassword, hashPassword, encrypt, securityEvent } from '../security.js';

export const admin = Router();
const ROLE_LIST = ['manager', 'cashier', 'stock'];

admin.get(
  '/users',
  route(ROLES.owner, ({ q, shop }) =>
    q('SELECT id, login_id, full_name, email, role, active, last_login FROM users WHERE shop_id=$1 ORDER BY id', [shop.id]),
  ),
);
admin.post(
  '/users',
  route(ROLES.owner, async ({ q, body, shop, audit }) => {
    const login = str(body.login_id, 'Login ID', { max: 40 }).toLowerCase();
    const role = ROLE_LIST.includes(body.role) ? body.role : fail('Choose a role');
    strongPassword(body.password);
    if (await q.one('SELECT 1 FROM users WHERE shop_id=$1 AND login_id=$2', [shop.id, login])) fail('Login ID already used', 409);
    await q('INSERT INTO users(shop_id,login_id,full_name,role,password_hash,email) VALUES($1,$2,$3,$4,$5,$6)', [
      shop.id,
      login,
      str(body.full_name, 'Full name'),
      role,
      await hashPassword(body.password),
      email(body.email),
    ]).catch((e) => {
      if (e.code === '23505') fail('Email already used by another login', 409);
      throw e;
    });
    await audit('create', 'user', { login, role });
  }),
);
admin.patch(
  '/users/:id',
  route(ROLES.owner, async ({ q, req, body, shop, user, audit, after }) => {
    const id = int(req.params.id, 'User');
    const target = found(await q.one('SELECT * FROM users WHERE id=$1 AND shop_id=$2', [id, shop.id]), 'User');
    if (target.role === 'owner') fail('The owner account cannot be disabled or reset here');
    if (body.password) {
      strongPassword(body.password);
      await q('UPDATE users SET password_hash=$2, must_change_password=true, failed_attempts=0, locked_until=NULL WHERE id=$1', [
        id,
        await hashPassword(body.password),
      ]);
    }
    if ('email' in body) {
      await q('UPDATE users SET email=$2 WHERE id=$1', [id, email(body.email)]).catch((e) => {
        if (e.code === '23505') fail('Email already used by another login', 409);
        throw e;
      });
      await q('DELETE FROM otps WHERE user_id=$1', [id]);
    }
    if (typeof body.active === 'boolean') await q('UPDATE users SET active=$2 WHERE id=$1', [id, body.active]);
    await q('DELETE FROM sessions WHERE user_id=$1', [id]);
    await audit('update', 'user', { login: target.login_id, active: body.active, passwordReset: Boolean(body.password) });
    after.push(() => securityEvent(req, 'user_changed', { shopId: shop.id, loginId: user.login_id }));
  }),
);

admin.put(
  '/settings',
  route(ROLES.owner, async ({ q, body, shop, audit }) => {
    const logo = body.logo || null;
    if (logo && (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(logo) || logo.length > 400000))
      fail('Logo must be a small PNG or JPG');
    const s = {},
      inp = body.settings || {};
    for (const [k, def] of Object.entries(DEFAULTS)) {
      const v = inp[k] ?? shop.settings[k] ?? def;
      s[k] = typeof def === 'boolean' ? Boolean(v) : typeof def === 'number' ? int(v, k) : String(v).trim().slice(0, 100);
    }
    if (s.maxCashierDiscount > 100) fail('Discount % cannot be above 100');
    if (!/^\d{1,4}$/.test(s.countryCode)) fail('Country code must be digits');
    if (s.waPhoneId && !/^\d+$/.test(s.waPhoneId)) fail('WhatsApp phone number ID must be digits');
    await q('UPDATE shops SET name=$2,address=$3,phone=$4,gstin=$5,footer=$6,logo=$7,settings=$8 WHERE id=$1', [
      shop.id,
      str(body.name, 'Shop name'),
      str(body.address, 'Address', { optional: true, max: 300 }),
      str(body.phone, 'Phone', { optional: true, max: 30 }),
      str(body.gstin, 'GSTIN', { optional: true, max: 15 }).toUpperCase(),
      str(body.footer, 'Footer', { optional: true, max: 200 }),
      logo,
      JSON.stringify(s),
    ]);
    if (body.waToken) await q('UPDATE shops SET wa_token_enc=$2 WHERE id=$1', [shop.id, encrypt(String(body.waToken).trim())]);
    await audit('update', 'settings', {});
  }),
);

admin.get(
  '/audit',
  route(ROLES.owner, ({ q }) =>
    q(
      'SELECT a.id, a.at, a.action, a.entity, a.details, u.full_name AS "user" FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 200',
    ),
  ),
);
