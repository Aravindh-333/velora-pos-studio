
import { Router } from 'express';
import { db, tx } from '../db.js';
import {
  attempt,
  startSession,
  readSession,
  securityEvent,
  verifyTotp,
  strongPassword,
  hashPassword,
  sha256,
  fail,
} from '../security.js';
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

const validMoney = (value) => {
  const amount = Number(value);

  if (!Number.isFinite(amount) || amount < 0 || amount > 100000000) {
    fail('Enter a valid plan price in rupees');
  }

  return Math.round(amount * 100);
};

// --------------------------------------------------
// VENDOR AUTHENTICATION
// --------------------------------------------------

vendor.post(
  '/login',
  loginLimit,
  handle(async (req, res) => {
    const loginId = str(req.body.loginId, 'Login ID').toLowerCase();

    const v = await db.one(
      'SELECT * FROM vendor_users WHERE login_id=$1',
      [loginId],
    );

    await attempt(req, 'vendor_users', v, req.body.password, {
      loginId: 'vendor:' + loginId,
    });

    const step = verifyTotp(
      v.totp_secret,
      req.body.otp,
      v.last_totp_step,
    );

    if (!step) {
      await securityEvent(req, 'vendor_otp_failed', {
        severity: 'high',
        loginId,
      });

      await db(
        `UPDATE vendor_users
         SET locked_until = now() + interval '1 minute'
         WHERE id=$1`,
        [v.id],
      );

      fail('Wrong authenticator code. Wait a minute and try again.', 401);
    }

    await db(
      'UPDATE vendor_users SET last_totp_step=$2 WHERE id=$1',
      [v.id, step],
    );

    await startSession(res, { vendorId: v.id });
    await securityEvent(req, 'vendor_login_ok', { loginId });
  }),
);

vendor.post(
  '/logout',
  handle(async (req, res) => {
    if (req.cookies.vsid) {
      await db(
        'DELETE FROM sessions WHERE token_hash=$1',
        [sha256(req.cookies.vsid)],
      );
    }

    res.clearCookie('vsid', { path: '/' });
  }),
);

// --------------------------------------------------
// DASHBOARD
// --------------------------------------------------

vendor.get(
  '/dashboard',
  guarded(async () => {
    const shops = await db.one(`
      SELECT
        COUNT(*)::int AS total_shops,
        COUNT(*) FILTER (WHERE status='active')::int AS active_shops,
        COUNT(*) FILTER (WHERE status='suspended')::int AS suspended_shops
      FROM shops
    `);

    const subscriptions = await db.one(`
      SELECT
        COUNT(*) FILTER (WHERE status='active')::int AS active_subscriptions,
        COUNT(*) FILTER (WHERE status='pending')::int AS pending_subscriptions,
        COUNT(*) FILTER (WHERE status='expired')::int AS expired_subscriptions
      FROM shop_subscriptions
    `);

    const revenue = await db.one(`
      SELECT
        COALESCE(SUM(amount_paise) FILTER (
          WHERE status='paid'
        ), 0)::text AS total_paid_paise,

        COALESCE(SUM(amount_paise) FILTER (
          WHERE status='paid'
          AND paid_at >= date_trunc('month', now())
        ), 0)::text AS monthly_paid_paise

      FROM payment_transactions
    `);

    return {
      shops,
      subscriptions,
      revenue,
    };
  }),
);

// --------------------------------------------------
// SHOP MANAGEMENT
// --------------------------------------------------

vendor.get(
  '/shops',
  guarded(() =>
    db(`
      SELECT
        s.id,
        s.code,
        s.name,
        s.status,
        s.license_expires,
        s.created_at,
        COUNT(u.id)::int AS users,
        MAX(u.last_login) AS last_login
      FROM shops s
      LEFT JOIN users u ON u.shop_id=s.id
      GROUP BY s.id
      ORDER BY s.id
    `),
  ),
);

vendor.get(
  '/events',
  guarded(() =>
    db(`
      SELECT
        e.*,
        s.code AS shop
      FROM security_events e
      LEFT JOIN shops s ON s.id=e.shop_id
      ORDER BY e.id DESC
      LIMIT 300
    `),
  ),
);

export async function createShop(
  q,
  { code, name, ownerLogin, ownerName, ownerPassword, ownerEmail, expires },
) {
  code = str(code, 'Shop code', { max: 20 }).toUpperCase();

  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) {
    fail('Shop code: 3-20 letters or numbers');
  }

  strongPassword(ownerPassword);

  if (await q.one('SELECT 1 FROM shops WHERE code=$1', [code])) {
    fail('Shop code already used');
  }

  const shop = await q.one(
    `INSERT INTO shops(code,name,license_expires)
     VALUES($1,$2,$3)
     RETURNING id`,
    [
      code,
      str(name, 'Shop name'),
      expires || null,
    ],
  );

  await q(
    `INSERT INTO users(
      shop_id,login_id,full_name,role,password_hash,email
    )
    VALUES($1,$2,$3,'owner',$4,$5)`,
    [
      shop.id,
      str(ownerLogin, 'Owner login', { max: 40 }).toLowerCase(),
      str(ownerName, 'Owner name'),
      await hashPassword(ownerPassword),
      email(ownerEmail),
    ],
  );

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

    if (status && !['active', 'suspended'].includes(status)) {
      fail('Bad status');
    }

    await db(
      `UPDATE shops
       SET status=COALESCE($2,status),
           license_expires=CASE
             WHEN $3 THEN $4::date
             ELSE license_expires
           END
       WHERE id=$1`,
      [
        id,
        status || null,
        'expires' in req.body,
        req.body.expires || null,
      ],
    );

    if (status === 'suspended') {
      await db(
        `DELETE FROM sessions
         WHERE user_id IN (
           SELECT id FROM users WHERE shop_id=$1
         )`,
        [id],
      );
    }

    await securityEvent(req, 'shop_updated', { shopId: id });
  }),
);

vendor.post(
  '/shops/:id/reset-owner',
  guarded(async (req) => {
    const id = int(req.params.id, 'Shop');

    strongPassword(req.body.password);

    const u = await db.one(
      `UPDATE users
       SET password_hash=$2,
           must_change_password=true,
           active=true,
           failed_attempts=0,
           locked_until=NULL
       WHERE id=(
         SELECT id
         FROM users
         WHERE shop_id=$1 AND role='owner'
         ORDER BY id
         LIMIT 1
       )
       RETURNING id`,
      [id, await hashPassword(req.body.password)],
    );

    if (!u) fail('Owner not found', 404);

    await db(
      'DELETE FROM sessions WHERE user_id=$1',
      [u.id],
    );

    await securityEvent(
      req,
      'owner_password_reset_by_vendor',
      { shopId: id, severity: 'high' },
    );
  }),
);

// --------------------------------------------------
// SUBSCRIPTION PLAN MANAGEMENT
// --------------------------------------------------

vendor.get(
  '/plans',
  guarded(() =>
    db(`
      SELECT
        id,
        name,
        billing_cycle,
        price_paise,
        duration_days,
        active,
        created_at
      FROM subscription_plans
      ORDER BY id
    `),
  ),
);

vendor.post(
  '/plans',
  guarded(async (req) => {
    const name = str(req.body.name, 'Plan name', { max: 100 });

    const billingCycle = str(
      req.body.billingCycle,
      'Billing cycle',
      { max: 20 },
    );

    if (!['monthly', 'yearly'].includes(billingCycle)) {
      fail('Billing cycle must be monthly or yearly');
    }

    const pricePaise = validMoney(req.body.priceRupees);

    const durationDays = int(
      req.body.durationDays,
      'Duration',
      { min: 1, max: 3650 },
    );

    const plan = await db.one(
      `INSERT INTO subscription_plans(
        name,billing_cycle,price_paise,duration_days
      )
      VALUES($1,$2,$3,$4)
      RETURNING *`,
      [name, billingCycle, pricePaise, durationDays],
    );

    await securityEvent(req, 'subscription_plan_created', {
      planId: plan.id,
    });

    return plan;
  }),
);

vendor.patch(
  '/plans/:id',
  guarded(async (req) => {
    const id = int(req.params.id, 'Plan');

    const current = await db.one(
      'SELECT * FROM subscription_plans WHERE id=$1',
      [id],
    );

    if (!current) fail('Plan not found', 404);

    const name =
      req.body.name === undefined
        ? current.name
        : str(req.body.name, 'Plan name', { max: 100 });

    const billingCycle =
      req.body.billingCycle === undefined
        ? current.billing_cycle
        : str(req.body.billingCycle, 'Billing cycle', { max: 20 });

    if (!['monthly', 'yearly'].includes(billingCycle)) {
      fail('Billing cycle must be monthly or yearly');
    }

    const pricePaise =
      req.body.priceRupees === undefined
        ? current.price_paise
        : validMoney(req.body.priceRupees);

    const durationDays =
      req.body.durationDays === undefined
        ? current.duration_days
        : int(req.body.durationDays, 'Duration', {
            min: 1,
            max: 3650,
          });

    const active =
      req.body.active === undefined
        ? current.active
        : req.body.active;

    if (typeof active !== 'boolean') {
      fail('Active must be true or false');
    }

    const updated = await db.one(
      `UPDATE subscription_plans
       SET name=$2,
           billing_cycle=$3,
           price_paise=$4,
           duration_days=$5,
           active=$6
       WHERE id=$1
       RETURNING *`,
      [id, name, billingCycle, pricePaise, durationDays, active],
    );

    await securityEvent(req, 'subscription_plan_updated', {
      planId: id,
    });

    return updated;
  }),
);

// --------------------------------------------------
// SUBSCRIPTION MANAGEMENT
// --------------------------------------------------

vendor.get(
  '/subscriptions',
  guarded(() =>
    db(`
      SELECT
        ss.id,
        ss.shop_id,
        s.code AS shop_code,
        s.name AS shop_name,
        ss.plan_id,
        p.name AS plan_name,
        p.billing_cycle,
        p.price_paise,
        ss.status,
        ss.starts_at,
        ss.ends_at,
        ss.auto_renew,
        ss.created_at
      FROM shop_subscriptions ss
      JOIN shops s ON s.id=ss.shop_id
      JOIN subscription_plans p ON p.id=ss.plan_id
      ORDER BY ss.created_at DESC
    `),
  ),
);

vendor.post(
  '/subscriptions',
  guarded(async (req) => {
    const shopId = int(req.body.shopId, 'Shop');
    const planId = int(req.body.planId, 'Plan');

    try {
      return await tx(null, async (q) => {
        const shop = await q.one(
          'SELECT id,status FROM shops WHERE id=$1',
          [shopId],
        );

        if (!shop) fail('Shop not found', 404);

        if (shop.status !== 'active') {
          fail('Cannot assign a subscription to a suspended shop');
        }

        const plan = await q.one(
          'SELECT id,active FROM subscription_plans WHERE id=$1',
          [planId],
        );

        if (!plan || !plan.active) {
          fail('Plan not found or inactive', 404);
        }

        const existing = await q.one(
          `SELECT id FROM shop_subscriptions
           WHERE shop_id=$1
           AND status IN ('pending','active')
           LIMIT 1`,
          [shopId],
        );

        if (existing) {
          fail(
            'This shop already has a pending or active subscription',
            409,
          );
        }

        const subscription = await q.one(
          `INSERT INTO shop_subscriptions(
            shop_id,plan_id,status
          )
          VALUES($1,$2,'pending')
          RETURNING *`,
          [shopId, planId],
        );

        return subscription;
      });
    } catch (error) {
      if (error.code === '23505') {
        fail(
          'This shop already has a pending or active subscription',
          409,
        );
      }

      throw error;
    }
  }),
);

// --------------------------------------------------
// PAYMENT HISTORY
// --------------------------------------------------

vendor.get(
  '/payments',
  guarded(() =>
    db(`
      SELECT
        pt.id,
        pt.shop_id,
        s.code AS shop_code,
        s.name AS shop_name,
        pt.subscription_id,
        pt.provider,
        pt.provider_order_id,
        pt.provider_payment_id,
        pt.amount_paise,
        pt.currency,
        pt.status,
        pt.created_at,
        pt.paid_at
      FROM payment_transactions pt
      JOIN shops s ON s.id=pt.shop_id
      ORDER BY pt.created_at DESC
      LIMIT 1000
    `),
  ),
);

// --------------------------------------------------
// REVENUE SUMMARY
// --------------------------------------------------

vendor.get(
  '/revenue',
  guarded(async () => {
    const summary = await db.one(`
      SELECT
        COUNT(*) FILTER (
          WHERE status='paid'
        )::int AS successful_payments,

        COUNT(*) FILTER (
          WHERE status='failed'
        )::int AS failed_payments,

        COUNT(*) FILTER (
          WHERE status='pending'
        )::int AS pending_payments,

        COALESCE(SUM(amount_paise) FILTER (
          WHERE status='paid'
        ),0)::text AS total_revenue_paise,

        COALESCE(SUM(amount_paise) FILTER (
          WHERE status='paid'
          AND paid_at >= date_trunc('month',now())
        ),0)::text AS current_month_revenue_paise,

        COALESCE(SUM(amount_paise) FILTER (
          WHERE status='paid'
          AND paid_at >= date_trunc('year',now())
        ),0)::text AS current_year_revenue_paise

      FROM payment_transactions
    `);


    return summary;
  }),
);
