// Integration tests against a real PostgreSQL. Needs TEST_ADMIN_URL (a superuser on an EMPTY throwaway database)
// and TEST_DATABASE_URL (the restricted app user on the same database).
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBill, autoRate, allocate, pointsFor } from '../../shared/pricing.js';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || '';
process.env.APP_SECRET = 'test-secret';
process.env.LOGIN_RATE_LIMIT = '1000';
const enabled = Boolean(process.env.TEST_DATABASE_URL && process.env.TEST_ADMIN_URL);

test('GST slab: 5% up to Rs 2,500 taxable per piece, 18% above', () => {
  assert.equal(autoRate(262500, true), 5);
  assert.equal(autoRate(262600, true), 18);
  assert.equal(autoRate(250000, false), 5);
  assert.equal(autoRate(250100, false), 18);
});
test('bill discount is split without losing a paisa', () => {
  assert.equal(
    allocate(100, [1, 1, 1]).reduce((a, b) => a + b),
    100,
  );
  const b = computeBill(
    [
      { price: 99900, qty: 3, taxRate: null },
      { price: 45000, qty: 1, taxRate: null },
    ],
    10001,
  );
  assert.equal(b.discount, 10001);
  assert.equal(b.total, b.lines.reduce((a, l) => a + l.total, 0) + b.roundOff);
  assert.equal(b.total % 100, 0);
});
test('points: 10 for every Rs 1,000', () => {
  assert.deepEqual(
    [99999, 100000, 199999, 200000].map((a) => pointsFor(a, 100000, 10)),
    [0, 10, 10, 20],
  );
});

test('API end to end', { skip: !enabled && 'set TEST_DATABASE_URL and TEST_ADMIN_URL' }, async (t) => {
  const { migrate } = await import('../scripts/setup.js');
  await migrate(process.env.TEST_ADMIN_URL, process.env.TEST_DATABASE_URL);
  const { createApp } = await import('../src/app.js');
  const { tx, db, pool } = await import('../src/db.js');
  const sec = await import('../src/security.js');
  const { createShop } = await import('../src/routes/vendor.js');
  const run = Date.now().toString(36).toUpperCase().slice(-6);
  const server = createApp().listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.close();
    await pool.end();
  });

  function client() {
    let cookie = '';
    const call = async (method, url, body, expect = 200) => {
      const r = await fetch(base + '/api' + url, {
        method,
        headers: { 'content-type': 'application/json', 'x-pos': '1', cookie },
        body: body && JSON.stringify(body),
      });
      const set = r.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      const data = r.headers.get('content-type')?.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer());
      assert.equal(r.status, expect, `${method} ${url} -> ${r.status} ${JSON.stringify(data).slice(0, 200)}`);
      return data;
    };
    return call;
  }
  async function shopOwner(code) {
    await tx(null, (q) => createShop(q, { code, name: code, ownerLogin: 'owner', ownerName: 'Owner', ownerPassword: 'Temp12345' }));
    const c = client();
    await c('POST', '/auth/login', { shopCode: code, loginId: 'owner', password: 'Temp12345' });
    await c('GET', '/variants', null, 403); // must change temporary password first
    await c('POST', '/auth/password', { current: 'Temp12345', next: 'Better12345' });
    return c;
  }

  const owner = await shopOwner('A' + run),
    other = await shopOwner('B' + run);
  const item = await owner('POST', '/variants', {
    name: 'Oxford Shirt',
    brand: 'Acme',
    category: 'Shirts',
    size: 'M',
    color: 'Blue',
    cost: 60000,
    price: 100000,
    stock: 20,
  });
  await owner('POST', '/salesmen', { name: 'Ravi' });
  const [salesman] = await owner('GET', '/salesmen');
  const customer = await owner('POST', '/customers', { name: '=Kumar', phone: '98765 43210', place: 'Chennai', whatsapp_opt_in: true });
  const sale = (extra = {}) => ({
    requestKey: crypto.randomUUID(),
    items: [{ variantId: item.id, qty: 2 }],
    customerId: customer.id,
    salesmanId: salesman.id,
    payments: [
      { method: 'cash', amount: 100000 },
      { method: 'upi', amount: 100000 },
    ],
    ...extra,
  });
  const stock = async () => (await owner('GET', '/variants'))[0].stock;
  let bill;

  await t.test('bill reduces stock and adds points', async () => {
    const body = sale();
    bill = await owner('POST', '/bills', body);
    assert.equal(bill.total, 200000);
    assert.equal(bill.points, 20);
    assert.equal(bill.salesman_points, 2);
    assert.equal(await stock(), 18);
    const again = await owner('POST', '/bills', body); // double click / network retry
    assert.equal(again.id, bill.id);
    assert.equal(await stock(), 18);
  });
  await t.test('wrong payment and overselling are rejected with nothing saved', async () => {
    await owner('POST', '/bills', sale({ payments: [{ method: 'cash', amount: 1 }] }), 400);
    await owner('POST', '/bills', sale({ items: [{ variantId: item.id, qty: 50 }], payments: [{ method: 'cash', amount: 5000000 }] }), 409);
    assert.equal(await stock(), 18);
    assert.equal((await owner('GET', '/bills')).length, 1);
  });
  await t.test('simultaneous sales never oversell', async () => {
    const one = () => fetchStatus(sale({ items: [{ variantId: item.id, qty: 10 }], payments: [{ method: 'card', amount: 1000000 }] }));
    async function fetchStatus(b) {
      try {
        await owner('POST', '/bills', b);
        return 200;
      } catch (e) {
        return /409/.test(e.message) ? 409 : e.message;
      }
    }
    assert.deepEqual((await Promise.all([one(), one()])).sort(), [200, 409]);
    assert.equal(await stock(), 8);
  });
  await t.test('return restocks and takes back points', async () => {
    const after = await owner('POST', `/bills/${bill.id}/return`, {
      items: [{ id: bill.items[0].id, qty: 1 }],
      reason: 'size',
      method: 'cash',
    });
    assert.equal(after.refunded, 100000);
    assert.equal(after.points, 10);
    assert.equal(await stock(), 9);
    await owner('POST', `/bills/${bill.id}/return`, { items: [{ id: bill.items[0].id, qty: 2 }], reason: 'x', method: 'cash' }, 400);
  });
  await t.test('gift redemption uses points', async () => {
    await owner('POST', '/gifts', { name: 'Belt', points_cost: 100, stock: 1, cost: 5000 });
    const [gift] = await owner('GET', '/gifts');
    const r = await owner('POST', `/gifts/${gift.id}/redeem`, { phone: customer.phone });
    assert.equal(r.points, 10); // 10 left on bill one + 100 from the 10-shirt bill - 100
    await owner('POST', `/gifts/${gift.id}/redeem`, { phone: customer.phone }, 400);
  });
  await t.test('cashier limits', async () => {
    await owner('POST', '/users', { login_id: 'cash', full_name: 'Cash', role: 'cashier', password: 'Temp12345' });
    const c = client();
    await c('POST', '/auth/login', { shopCode: 'A' + run, loginId: 'cash', password: 'Temp12345' });
    await c('POST', '/auth/password', { current: 'Temp12345', next: 'Cashier123' });
    await c(
      'POST',
      '/bills',
      sale({ items: [{ variantId: item.id, qty: 1 }], billDiscount: 20000, payments: [{ method: 'cash', amount: 80000 }] }),
      403,
    );
    await c(
      'POST',
      '/bills',
      sale({ items: [{ variantId: item.id, qty: 1 }], billDiscount: 5000, payments: [{ method: 'cash', amount: 95000 }] }),
    );
    await c('GET', '/users', null, 403);
    await c('GET', '/money', null, 403);
    await c('POST', '/variants', { name: 'x', cost: 1, price: 1 }, 403);
    assert.equal((await c('GET', '/variants'))[0].cost, undefined);
  });
  await t.test('another shop cannot see or touch this data', async () => {
    assert.equal((await other('GET', '/variants')).length, 0);
    assert.equal((await other('GET', '/customers')).length, 0);
    await other('GET', `/bills/${bill.id}`, null, 404);
    await other('GET', `/scan/${item.barcode}`, null, 404);
    await other('POST', '/stock', { variantId: item.id, type: 'add', qty: 5 }, 409);
    await other('POST', '/bills', sale(), 404);
    assert.equal((await db('SELECT * FROM customers')).length, 0); // no shop context: database returns nothing
  });
  await t.test('reports, exports, money and dashboard', async () => {
    for (const type of [
      'daily',
      'stockbook',
      'attendance',
      'bills',
      'customers',
      'products',
      'inventory',
      'loyalty',
      'salesmen',
      'cashiers',
      'payments',
      'tax',
    ]) {
      assert.ok((await owner('GET', `/reports/${type}`)).length, type);
      assert.ok((await owner('GET', `/reports/${type}?format=xlsx`)).length > 1000);
    }
    assert.match((await owner('GET', '/reports/loyalty?format=csv')).toString(), /"'=Kumar"/);
    await owner('GET', '/reports/toString', null, 404);
    await owner('POST', '/expenses', { category: 'Rent', amount: 100000, spent_on: new Date().toISOString().slice(0, 10) });
    const money = await owner('GET', '/money');
    assert.equal(
      money.months.reduce((a, m) => a + m.expenses, 0),
      100000,
    );
    assert.ok((await owner('GET', '/dashboard')).today.bills >= 3);
  });
  await t.test('campaign, settings and audit', async () => {
    const r = await owner('POST', '/campaigns', { name: 'Pongal', message: 'Hi {name}', audience: 'all' });
    assert.equal(r.count, 1);
    assert.equal(r.connected, false);
    await owner('PUT', '/settings', { name: 'New Name', settings: { maxCashierDiscount: 10 }, waToken: 'abc' });
    assert.equal((await owner('GET', '/auth/me')).shop.name, 'New Name');
    assert.ok((await owner('GET', '/audit')).length > 3);
  });
  await t.test('email code: reset password and sign in, single use, five tries', async () => {
    const logged = [];
    const original = console.log;
    console.log = (line) => logged.push(String(line));
    t.after(() => {
      console.log = original;
    });
    const code = () => logged.at(-1).match(/code (\d{6})/)[1];
    const c = client();
    await owner('POST', '/auth/email', { email: `o${run}@example.com`, current: 'wrong' }, 400);
    await owner('POST', '/auth/email', { email: `o${run}@example.com`, current: 'Better12345' });
    const who = { shopCode: 'A' + run, loginId: 'owner' };
    await c('POST', '/auth/otp/request', { shopCode: 'A' + run, loginId: 'nobody', purpose: 'login' });
    assert.equal(logged.length, 0);
    await c('POST', '/auth/otp/request', { ...who, purpose: 'login' });
    const first = code();
    await c('POST', '/auth/otp/request', { ...who, purpose: 'login' }); // inside one minute: no second email
    assert.equal(logged.length, 1);
    await c('POST', '/auth/otp/login', { ...who, code: first });
    await c('GET', '/auth/me');
    await c('POST', '/auth/otp/login', { ...who, code: first }, 401);
    await c('POST', '/auth/otp/request', { ...who, purpose: 'reset' });
    const reset = code();
    const wrong = reset === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) await c('POST', '/auth/otp/reset', { ...who, code: wrong, password: 'Newpass12345' }, 401);
    await c('POST', '/auth/otp/reset', { ...who, code: reset, password: 'Newpass12345' }, 401);
    await db("UPDATE otps SET sent_at = now() - interval '2 minutes'");
    await c('POST', '/auth/otp/request', { ...who, purpose: 'reset' });
    await c('POST', '/auth/otp/reset', { ...who, code: code(), password: 'Newpass12345' });
    await owner('GET', '/variants', null, 401); // old sessions end after a reset
    await owner('POST', '/auth/login', { ...who, password: 'Newpass12345' });

    // The daily limit: after ten codes, no more are sent until the next day.
    await c('POST', '/auth/otp/request', { ...who, purpose: 'login' });
    const sent = logged.length;
    await db("UPDATE otps SET sends = 10, sent_at = now() - interval '2 minutes'");
    await c('POST', '/auth/otp/request', { ...who, purpose: 'login' });
    assert.equal(logged.length, sent);
    await db("UPDATE otps SET window_start = now() - interval '2 days'");
    await c('POST', '/auth/otp/request', { ...who, purpose: 'login' });
    assert.equal(logged.length, sent + 1);
  });
  await t.test('attendance check in, check out and manual marking', async () => {
    assert.equal((await owner('POST', '/attendance/punch', { code: 'sm001' })).action, 'in');
    await owner('POST', '/attendance/punch', { code: 'SM001' }, 409);
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    await owner('PUT', '/attendance', { staffId: salesman.id, day: today, status: 'present', checkIn: '09:00', checkOut: '18:00' });
    await owner('PUT', '/attendance', { staffId: salesman.id, day: today, status: 'present', checkIn: '18:00', checkOut: '09:00' }, 400);
    assert.equal((await owner('GET', '/attendance')).records.length, 1);
    assert.equal((await other('GET', '/attendance')).records.length, 0);
    await other('PUT', '/attendance', { staffId: salesman.id, day: today, status: 'absent' }, 404);
  });
  await t.test('dashboard analytics with filters', async () => {
    const all = await owner('GET', '/analytics');
    assert.ok(all.kpi.sales > 0 && all.categories[0].name === 'Shirts');
    assert.equal(all.trend.length, 30);
    const narrowed = await owner('GET', '/analytics?category=Nothing&staff=999999');
    assert.equal(narrowed.kpi.sales, 0);
    assert.equal(narrowed.products.length, 0);
    assert.equal((await owner('GET', '/analytics?from=2020-01-01&to=bad')).unit, 'month');
  });
  await t.test('lockout after wrong passwords, and requests without the header are blocked', async () => {
    const c = client();
    for (let i = 0; i < 5; i++) await c('POST', '/auth/login', { shopCode: 'B' + run, loginId: 'owner', password: 'nope' }, 401);
    await c('POST', '/auth/login', { shopCode: 'B' + run, loginId: 'owner', password: 'Better12345' }, 429);
    const r = await fetch(base + '/api/auth/logout', { method: 'POST' });
    assert.equal(r.status, 403);
  });
  await t.test('vendor needs password and authenticator code', async () => {
    const secret = sec.newTotpSecret();
    await db('INSERT INTO vendor_users(login_id,password_hash,totp_secret) VALUES($1,$2,$3)', [
      'v' + run.toLowerCase(),
      await sec.hashPassword('Vendor12345'),
      secret,
    ]);
    const v = client();
    await v('GET', '/vendor/shops', null, 401);
    await v('POST', '/vendor/login', { loginId: 'v' + run, password: 'Vendor12345', otp: sec.totp(secret) });
    const shops = await v('GET', '/vendor/shops');
    assert.ok(shops.length >= 2);
    assert.ok((await v('GET', '/vendor/events')).some((e) => e.kind === 'login_failed'));
    await v('GET', '/customers', null, 401);
    const shopA = shops.find((s) => s.code === 'A' + run);
    const shopB = shops.find((s) => s.code === 'B' + run);

    assert.ok(shopA, 'Shop A must exist');
    assert.ok(shopB, 'Shop B must exist');

    // Subscription plans
    const plans = await v('GET', '/vendor/plans');
    assert.ok(Array.isArray(plans));

    const plan = await v('POST', '/vendor/plans', {
      name: 'Test Plan ' + run,
      billingCycle: 'monthly',
      priceRupees: 599,
      durationDays: 30,
    });

    assert.equal(Number(plan.price_paise), 59900);

    // Update subscription plan
    const updated = await v(
      'PATCH',
      `/vendor/plans/${plan.id}`,
      { priceRupees: 699 },
    );

    assert.equal(Number(updated.price_paise), 69900);

    // Assign subscription
    const subscription = await v(
      'POST',
      '/vendor/subscriptions',
      {
        shopId: shopA.id,
        planId: plan.id,
      },
    );

    assert.equal(subscription.shop_id, shopA.id);
    assert.equal(subscription.plan_id, plan.id);
    assert.equal(subscription.status, 'pending');

    // Duplicate subscription must return HTTP 409
    await v(
      'POST',
      '/vendor/subscriptions',
      {
        shopId: shopA.id,
        planId: plan.id,
      },
      409,
    );

    // Subscription history
    const subscriptions = await v('GET', '/vendor/subscriptions');
    assert.ok(subscriptions.some((s) => s.id === subscription.id));

    // Payment history
    const payments = await v('GET', '/vendor/payments');
    assert.ok(Array.isArray(payments));

    // Revenue report
    const revenue = await v('GET', '/vendor/revenue');
    assert.ok('total_revenue_paise' in revenue);
    assert.ok('successful_payments' in revenue);

    // Deactivate plan
    const deactivated = await v(
      'PATCH',
      `/vendor/plans/${plan.id}`,
      { active: false },
    );

    assert.equal(deactivated.active, false);

    // Inactive plan must be rejected
    await v(
      'POST',
      '/vendor/subscriptions',
      {
        shopId: shopB.id,
        planId: plan.id,
      },
      404,
    );
    await v('PATCH', `/vendor/shops/${shops.find((s) => s.code === 'A' + run).id}`, { status: 'suspended' });
    await owner('GET', '/variants', null, 401);
  });
});
