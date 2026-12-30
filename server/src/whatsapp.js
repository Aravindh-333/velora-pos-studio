// WhatsApp Business Cloud API. Without credentials, messages are logged as "manual" and the app opens wa.me links.
import { tx } from './db.js';
import { decrypt } from './security.js';
import { settingsOf } from './util.js';

const API = 'https://graph.facebook.com/v23.0';
export const connected = (shop) => Boolean(shop.wa_token_enc && settingsOf(shop).waPhoneId);

export async function queue(q, shop, { kind, name, phone, body, campaignId = null }) {
  return q.one(`INSERT INTO message_logs(shop_id,campaign_id,kind,name,phone,body,status) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [
    shop.id,
    campaignId,
    kind,
    name,
    phone,
    body,
    connected(shop) ? 'queued' : 'manual',
  ]);
}

async function call(url, token, init) {
  const r = await fetch(url, {
    ...init,
    headers: { authorization: `Bearer ${token}`, ...init.headers },
    signal: AbortSignal.timeout(20000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error?.message || `WhatsApp error ${r.status}`);
  return data;
}

/** Sends queued messages using approved templates. Template body has one variable: the message text. */
export async function deliver(shop, logs, { poster } = {}) {
  const queued = logs.filter((l) => l?.status === 'queued');
  if (!queued.length) return;
  const s = settingsOf(shop),
    token = decrypt(shop.wa_token_enc);
  let mediaId;
  if (poster) {
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('file', new Blob([Buffer.from(poster.split(',')[1], 'base64')], { type: 'image/jpeg' }), 'offer.jpg');
    mediaId = (await call(`${API}/${s.waPhoneId}/media`, token, { method: 'POST', body: form, headers: {} }).catch(() => ({}))).id;
  }
  for (const log of queued) {
    const template = { bill: s.waBillTemplate, offer: s.waOfferTemplate, gift: s.waGiftTemplate }[log.kind];
    let status = 'sent',
      error = null,
      waId = null;
    try {
      if (!template) throw new Error(`No ${log.kind} template set in Settings`);
      if (poster && log.kind === 'offer' && !mediaId) throw new Error('Poster upload failed');
      const components = [{ type: 'body', parameters: [{ type: 'text', text: log.body.replace(/\s*\n\s*/g, ' | ').slice(0, 900) }] }];
      if (mediaId && log.kind === 'offer') components.unshift({ type: 'header', parameters: [{ type: 'image', image: { id: mediaId } }] });
      const data = await call(`${API}/${s.waPhoneId}/messages`, token, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: s.countryCode + log.phone,
          type: 'template',
          template: { name: template, language: { code: s.waLanguage }, components },
        }),
      });
      waId = data.messages?.[0]?.id;
    } catch (e) {
      status = 'failed';
      error = e.message.slice(0, 200);
    }
    await tx(shop.id, (q) => q('UPDATE message_logs SET status=$2, error=$3, wa_id=$4 WHERE id=$1', [log.id, status, error, waId]));
  }
}
