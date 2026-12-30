import express, { Router } from 'express';
import crypto from 'node:crypto';
import { route, ROLES, str, int } from '../util.js';
import { fail } from '../security.js';
import { pool } from '../db.js';
import { queue, deliver, connected } from '../whatsapp.js';

export const offers = Router();

offers.post(
  '/campaigns',
  route(ROLES.manage, async ({ q, body, shop, settings, audit, after }) => {
    const name = str(body.name, 'Campaign name'),
      message = str(body.message, 'Message', { max: 900 });
    const where =
      {
        all: 'true',
        inactive: `NOT EXISTS (SELECT 1 FROM bills b WHERE b.customer_id=c.id AND b.at > now() - make_interval(days => $1))`,
        recent: `EXISTS (SELECT 1 FROM bills b WHERE b.customer_id=c.id AND b.at > now() - make_interval(days => $1))`,
        gift: 'c.points >= $1',
      }[body.audience] || fail('Choose who gets it');
    const param = body.audience === 'gift' ? settings.giftPoints : int(body.days ?? 60, 'Days', { min: 1, max: 3650 });
    const list = await q(
      `SELECT name, phone FROM customers c WHERE whatsapp_opt_in AND ${where} ORDER BY id LIMIT 2000`,
      body.audience === 'all' ? [] : [param],
    );
    if (!list.length) fail('No customers who agreed to WhatsApp match this choice');
    const poster = typeof body.poster === 'string' && body.poster.startsWith('data:image/jpeg;base64,') ? body.poster : null;
    const c = await q.one('INSERT INTO campaigns(shop_id,name,message,audience) VALUES($1,$2,$3,$4) RETURNING id', [
      shop.id,
      name,
      message,
      body.audience,
    ]);
    const logs = [];
    for (const x of list)
      logs.push(
        await queue(q, shop, { kind: 'offer', name: x.name, phone: x.phone, campaignId: c.id, body: message.replaceAll('{name}', x.name) }),
      );
    await audit('campaign', 'whatsapp', { name, recipients: list.length });
    after.push(() => deliver(shop, logs, { poster }));
    return { count: list.length, connected: connected(shop) };
  }),
);

offers.get(
  '/messages',
  route(ROLES.manage, ({ q }) =>
    q(`SELECT m.*, c.name AS campaign FROM message_logs m LEFT JOIN campaigns c ON c.id=m.campaign_id ORDER BY m.id DESC LIMIT 500`),
  ),
);
offers.post(
  '/messages/:id/sent',
  route(ROLES.sell, ({ q, req }) =>
    q(`UPDATE message_logs SET status='sent manually' WHERE id=$1 AND status='manual'`, [int(req.params.id, 'Message')]),
  ),
);

// Delivery receipts from Meta. Signature is verified with the Meta app secret.
export const webhook = Router();
webhook.get('/', (req, res) =>
  process.env.WA_VERIFY_TOKEN && req.query['hub.verify_token'] === process.env.WA_VERIFY_TOKEN
    ? res.type('text').send(String(req.query['hub.challenge']))
    : res.sendStatus(403),
);
webhook.post('/', express.raw({ type: 'application/json', limit: '1mb' }), async (req, res, next) => {
  try {
    const secret = process.env.WA_APP_SECRET,
      got = Buffer.from(String(req.headers['x-hub-signature-256'] || ''));
    const want = Buffer.from(
      'sha256=' +
        crypto
          .createHmac('sha256', secret || '')
          .update(req.body)
          .digest('hex'),
    );
    if (!secret || got.length !== want.length || !crypto.timingSafeEqual(got, want)) return res.sendStatus(403);
    const statuses = (JSON.parse(req.body).entry || []).flatMap((e) => e.changes || []).flatMap((c) => c.value?.statuses || []);
    const shops = (await pool.query('SELECT id FROM shops')).rows;
    const { tx } = await import('../db.js');
    for (const st of statuses)
      for (const s of shops) await tx(s.id, (q) => q('UPDATE message_logs SET status=$2 WHERE wa_id=$1', [st.id, st.status]));
    res.sendStatus(200);
  } catch (e) {
    next(e);
  }
});
