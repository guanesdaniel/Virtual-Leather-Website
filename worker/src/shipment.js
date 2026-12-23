// POST /shipment: the workshop's portal tells us a parcel was shipped, so the buyer gets the tracking number
// (shipped.js), or delivered, so the review email can go REVIEW_DAYS_AFTER_DELIVERY days later (reviews.js
// markDelivered) without the owner tapping "Delivered".
//
// The portal signs each call: header x-mc-timestamp (Unix seconds) and x-mc-signature "v1=<hex>", the HMAC-SHA256 of
// "<timestamp>.<raw body>" with the shared secret MC_SHIPMENT_SECRET (a Cloudflare secret, never in the repo).
// Body: { v: 1, event: "delivered", id, shop, orderId, index, ref, mcCode, tracking, carrier, deliveredAt } (event
// "shipped": shippedAt instead of deliveredAt), no customer details. The portal retries every hour for 24 hours until it gets a 2xx, so the same id can arrive more
// than once: each id is handled once. Only website orders (shop "ecwid") have a review invite; Etsy buyers are never
// asked, so an Etsy delivery is noted and nothing else happens.
import { markDelivered } from './reviews.js';
import { handleShipped, shippedDelivered } from './shipped.js';

const DAY = 86400;
const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function verifySignature(secret, ts, sig, body, nowSec) {
  if (!secret || !/^\d{10}$/.test(ts || '') || Math.abs(nowSec - Number(ts)) > 300) return false;
  const hex = String(sig || '').startsWith('v1=') ? String(sig).slice(3) : '';
  if (!/^[0-9a-f]{64}$/.test(hex)) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const mac = new Uint8Array(hex.match(/../g).map((h) => parseInt(h, 16)));
  // verify() compares in constant time.
  return crypto.subtle.verify('HMAC', key, mac, new TextEncoder().encode(`${ts}.${body}`));
}

export async function shipmentEndpoint(req, env, ctx, log) {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  // No secret yet: a 503 makes the portal try again every hour for a day, so nothing is lost while it's added.
  if (!env.MC_SHIPMENT_SECRET) return json({ error: 'not set up' }, 503);
  const body = await req.text();
  if (body.length > 4000) return json({ error: 'too big' }, 413);
  const ok = await verifySignature(env.MC_SHIPMENT_SECRET, req.headers.get('x-mc-timestamp'), req.headers.get('x-mc-signature'), body, Date.now() / 1000);
  if (!ok) return json({ error: 'signature' }, 401);
  let ev;
  try { ev = JSON.parse(body); } catch (e) { return json({ error: 'json' }, 400); }
  const handle = ev && ev.event === 'shipped' ? handleShipped : handleDelivered;
  ctx.waitUntil(handle(env, ev, log).catch((e) => log(env, 'error', { where: 'shipment', error: String(e.message || e) })));
  return json({ ok: true });
}

// The invite is filed under the website's order number. An order of more than 4 aprons went to the portal as
// "<order>-2", "<order>-3"…, so those parts point back to the same invite.
export async function handleDelivered(env, ev, log) {
  const id = String(ev && ev.id || '').slice(0, 120);
  if (!ev || ev.event !== 'delivered' || !id) return { skipped: 'not a delivery' };
  if (await env.DESIGNS.get('shipment:' + id)) return { skipped: 'seen' };
  await env.DESIGNS.put('shipment:' + id, '1', { expirationTtl: 30 * DAY });
  const orderId = String(ev.orderId || '').slice(0, 40);
  const shop = String(ev.shop || '').slice(0, 10);
  const at = /^\d{4}-\d{2}-\d{2}/.test(String(ev.deliveredAt || '')) ? String(ev.deliveredAt).slice(0, 25) : null;
  const note = { orderId, shop, index: Number(ev.index) || 0, carrier: String(ev.carrier || '').slice(0, 20), deliveredAt: at };
  let inv = null;
  if (shop === 'ecwid' && /^[A-Za-z0-9-]{1,40}$/.test(orderId)) {
    await shippedDelivered(env, orderId, ev.tracking);
    const base = orderId.replace(/-\d{1,2}$/, '');
    for (const o of base === orderId ? [orderId] : [orderId, base]) {
      if (await env.DESIGNS.get('invite:' + o)) { inv = await markDelivered(env, o, at ? at.slice(0, 10) + 'T18:00:00Z' : null); note.invite = o; break; }
    }
  }
  note.reviewEmailAfter = inv && inv.sendAfter || null;
  await log(env, 'delivered', note);
  return note;
}
