// "Pay with PayPal" on the cart page, paid straight into the shop's own PayPal business account (not through Stripe,
// whose PayPal option waits weeks for PayPal's approval). Same cart, prices, order numbers and order path as stripe.js.
//
// 1. POST /paypal/checkout   The cart page sends the cart (as for /checkout). It is priced from the site's own list
//                            (stripe.js readCart), a PayPal order is made for that amount, and the page sends the
//                            buyer to PayPal to log in and approve it (address and payment chosen there).
// 2. POST /paypal/capture    PayPal brings the buyer back to /order-complete/?pp=1&token=<PayPal order id>, and that
//                            page asks for the payment to be taken. First the address PayPal gives must be in the
//                            zone the cart charged shipping for (Europe or the rest of the world): if not, nothing is
//                            taken and the buyer is sent back to the cart to choose the right one. A card PayPal
//                            declines sends the buyer back to PayPal to choose another way to pay. Once taken, the
//                            order goes the same way as a Stripe one (stripe.js placeOrder: MarketCenter, emails,
//                            the owner's page). Asking again (a reload) gives the same answer; nothing is taken twice.
// 3. Every 15 minutes        A payment PayPal holds for review (PENDING, e.g. a bank transfer) is checked again and
//                            the order placed once PayPal completes it (sendDuePaypal).
// Owner: /admin?key=…&paypal=1 says whether the keys work and which mode they are.
//
// Secrets (Cloudflare, never in this repository): PAYPAL_CLIENT_ID and PAYPAL_SECRET, from developer.paypal.com >
// Apps & Credentials (Live). Sandbox keys work too (found automatically): sandbox orders are only checked by
// MarketCenter (dry run) and marked TEST, like Stripe test orders.

import { readCart, placeOrder, catalog, COUNTRIES, details, s, site } from './stripe.js';
import { records } from './records.js';

const DAY = 86400;
const LIVE = 'https://api-m.paypal.com', SANDBOX = 'https://api-m.sandbox.paypal.com';
const PENDING = 'paypal:pending';
const cents = (n) => Math.round(Number(n) * 100);
const usd = (c) => ({ currency_code: 'USD', value: (c / 100).toFixed(2) });

/* ---------- PayPal's API ---------- */

let tokenCache = null;
// An access token for the keys in Cloudflare; live first, then sandbox (PAYPAL_ENV = live|sandbox fixes it).
async function token(env) {
  const id = env.PAYPAL_CLIENT_ID, secret = env.PAYPAL_SECRET;
  if (!id || !secret) return null;
  if (tokenCache && tokenCache.id === id && tokenCache.exp > Date.now()) return tokenCache;
  const bases = env.PAYPAL_ENV === 'sandbox' ? [SANDBOX] : env.PAYPAL_ENV === 'live' ? [LIVE] : [LIVE, SANDBOX];
  for (const base of bases) {
    const r = await fetch(base + '/v1/oauth2/token', { method: 'POST', body: 'grant_type=client_credentials',
      headers: { Authorization: 'Basic ' + btoa(id + ':' + secret), 'Content-Type': 'application/x-www-form-urlencoded' } });
    if (!r.ok) continue;
    const j = await r.json();
    tokenCache = { id, base, sandbox: base === SANDBOX, token: j.access_token, exp: Date.now() + Math.max(60, (j.expires_in || 3600) - 300) * 1000 };
    return tokenCache;
  }
  return null;
}
async function paypal(env, method, path, body, headers) {
  const t = await token(env);
  if (!t) return { ok: false, status: 503, data: null, sandbox: false };
  const r = await fetch(t.base + path, { method, body: body ? JSON.stringify(body) : undefined,
    headers: Object.assign({ Authorization: 'Bearer ' + t.token, 'Content-Type': 'application/json' }, headers || {}) });
  let data = null;
  try { data = await r.json(); } catch (e) { data = null; }
  return { ok: r.ok, status: r.status, data, sandbox: t.sandbox };
}
const issue = (d) => ((d && d.details) || [])[0] ? d.details[0].issue : (d && d.name) || '';
const approveLink = (o) => ((o && o.links) || []).find((l) => l.rel === 'payer-action' || l.rel === 'approve');

async function readBody(req, max) {
  const text = await req.text();
  if (text.length > max) return { error: 'size' };
  try { return { b: JSON.parse(text) }; } catch (e) { return { error: 'json' }; }
}

/* ---------- 1. Opening PayPal ---------- */

export async function paypalCheckout(req, env, h, deps) {
  const { json, log } = deps;
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: Object.assign({ 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' }, h) });
  if (req.method !== 'POST') return json({ error: 'method' }, 405, h);
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_SECRET) return json({ error: 'not set up' }, 503, h);
  const { b, error } = await readBody(req, 131072);
  if (error) return json({ error }, 400, h);
  const c = await readCart(env, b);
  if (c.error) return json({ error: c.error }, 400, h);
  // PayPal checks that the lines add up to the total, to the cent.
  const itemCents = c.lines.reduce((t, l) => t + cents(l.price) * l.qty, 0), shipCents = cents(c.shipping), offCents = cents(c.discount);
  const base = site(env);
  const r = await paypal(env, 'POST', '/v2/checkout/orders', {
    intent: 'CAPTURE',
    purchase_units: [{
      reference_id: c.orderId, custom_id: c.orderId, invoice_id: c.orderId, description: 'Virtual Leather order ' + c.orderId,
      amount: Object.assign(usd(itemCents + shipCents - offCents), { breakdown: Object.assign({ item_total: usd(itemCents), shipping: usd(shipCents) },
        offCents ? { discount: usd(offCents) } : {}) }),
      items: c.lines.map((l) => Object.assign({ name: s(l.name + (l.options.Size ? ' (' + String(l.options.Size).split(':')[0] + ')' : ''), 127),
        quantity: String(l.qty), unit_amount: usd(cents(l.price)), category: 'PHYSICAL_GOODS', sku: s(l.id, 127) },
        details(l.options) ? { description: s(details(l.options), 127) } : {}))
    }],
    payment_source: { paypal: { experience_context: { brand_name: 'Virtual Leather', shipping_preference: 'GET_FROM_FILE',
      user_action: 'PAY_NOW', landing_page: 'NO_PREFERENCE', return_url: base + '/order-complete/?pp=1', cancel_url: base + '/cart/' } } }
  }, { 'PayPal-Request-Id': 'create-' + c.orderId });
  const link = approveLink(r.data);
  if (!r.ok || !r.data || !r.data.id || !link) {
    await (deps.noisyLog || log)(env, 'error', { where: 'paypal checkout', orderId: c.orderId, status: r.status, error: s(issue(r.data) || (r.data && r.data.message), 200) });
    return json({ error: 'paypal' }, 502, h);
  }
  await records(env).put('ppcheckout:' + r.data.id, c.rec, 3 * DAY);
  return json({ url: link.href, orderId: c.orderId }, 200, h);
}

/* ---------- 2. Taking the payment (the thank-you page) ---------- */

function ppAddress(o) {
  const sh = ((o.purchase_units || [])[0] || {}).shipping || {}, a = sh.address || {};
  return { name: (sh.name && sh.name.full_name) || '', street: [a.address_line_1, a.address_line_2].filter(Boolean).join(', '),
    city: a.admin_area_2 || '', state: a.admin_area_1 || '', postal: a.postal_code || '', country: a.country_code || '' };
}
// What the order needs from PayPal's order: the buyer and where it goes.
function buyerOf(o) {
  const p = o.payer || {}, n = p.name || {};
  return { email: p.email_address || '', name: [n.given_name, n.surname].filter(Boolean).join(' '),
    phone: (p.phone && p.phone.phone_number && p.phone.phone_number.national_number) || '', addr: ppAddress(o) };
}
const captureOf = (o) => ((((o && o.purchase_units) || [])[0] || {}).payments || {}).captures || [];

const owed = (rec) => (rec.subtotal || 0) + (rec.shipping || 0) - (rec.discount || 0);
// The answer the thank-you page shows (the same as Stripe's /checkout/status).
const answer = (rec, buyer) => ({ paid: true, orderId: rec.orderId, email: buyer.email, country: buyer.addr.country,
  total: owed(rec), shipping: rec.shipping || 0, proof: rec.lines.some((l) => l.ships),
  items: rec.lines.map((l) => ({ id: l.id, name: l.name, price: l.price, qty: l.qty })) });

async function place(env, ctx, id, rec, buyer, cap, sandbox, deps) {
  await placeOrder(env, ctx, { once: 'paid:pp:' + id, rec, session: id, test: sandbox, orderId: rec.orderId,
    email: buyer.email, name: buyer.name, phone: buyer.phone, addr: buyer.addr,
    total: cap.amount ? Number(cap.amount.value) : owed(rec), shipping: rec.shipping || 0,
    payBy: 'PayPal', payId: cap.id, payLink: `https://www.${sandbox ? 'sandbox.' : ''}paypal.com/activity/payment/${cap.id}` }, deps);
  const a = answer(rec, buyer);
  await env.DESIGNS.put('ppdone:' + id, JSON.stringify(a), { expirationTtl: 30 * DAY });
  return a;
}

export async function paypalCapture(req, env, ctx, h, deps) {
  const { json, log } = deps;
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: Object.assign({ 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' }, h) });
  if (req.method !== 'POST') return json({ error: 'method' }, 405, h);
  const { b, error } = await readBody(req, 2048);
  if (error) return json({ error }, 400, h);
  const id = String((b && b.token) || '');
  if (!/^[A-Z0-9]{10,40}$/.test(id)) return json({ error: 'id' }, 400, h);
  const done = await env.DESIGNS.get('ppdone:' + id, 'json');
  if (done) return json(done, 200, h);
  const rec = await records(env).get('ppcheckout:' + id);
  if (!rec) return json({ error: 'unknown' }, 404, h);
  const g = await paypal(env, 'GET', '/v2/checkout/orders/' + id);
  if (!g.ok || !g.data) return json({ error: 'unknown' }, 404, h);
  let o = g.data;
  const buyer = buyerOf(o);
  if (o.status !== 'COMPLETED') {
    if (o.status !== 'APPROVED') { const l = approveLink(o); return json(l ? { retry: l.href } : { error: 'not approved' }, 200, h); }
    // Shipping was charged for the zone chosen in the cart: the address has to be in it (and somewhere we ship).
    const cat = await catalog(env), europe = (cat.shipping || {}).europeCountries || [], country = buyer.addr.country;
    if (country && (!COUNTRIES.includes(country) || europe.includes(country) !== (rec.zone === 'europe'))) {
      await log(env, 'paypal-wrong-zone', { orderId: rec.orderId, zone: rec.zone, country });
      return json({ zone: rec.zone, country, ships: COUNTRIES.includes(country), europe: europe.includes(country) }, 200, h);
    }
    const r = await paypal(env, 'POST', '/v2/checkout/orders/' + id + '/capture', {}, { 'PayPal-Request-Id': 'capture-' + id });
    if (!r.ok) {
      const why = issue(r.data);
      if (why === 'INSTRUMENT_DECLINED' || why === 'PAYER_ACTION_REQUIRED') {
        await log(env, 'paypal-declined', { orderId: rec.orderId, issue: why });
        const l = approveLink(r.data) || approveLink(o);
        return json(l ? { retry: l.href } : { error: 'declined' }, 200, h);
      }
      if (why !== 'ORDER_ALREADY_CAPTURED') {
        await log(env, 'error', { where: 'paypal capture', orderId: rec.orderId, status: r.status, issue: s(why, 80) });
        return json({ error: 'paypal' }, 502, h);
      }
      const again = await paypal(env, 'GET', '/v2/checkout/orders/' + id);
      if (!again.ok || !again.data) return json({ error: 'paypal' }, 502, h);
      o = again.data;
    } else o = r.data;
  }
  const cap = captureOf(o)[0];
  if (!cap) return json({ error: 'paypal' }, 502, h);
  if (cap.status === 'COMPLETED') return json(await place(env, ctx, id, rec, buyerOf(o).email ? buyerOf(o) : buyer, cap, g.sandbox, deps), 200, h);
  if (cap.status === 'PENDING') {
    // Held by PayPal (a bank payment, or a review): placed when it completes (sendDuePaypal).
    const list = ((await env.DESIGNS.get(PENDING, 'json')) || []).filter((x) => x.id !== id);
    list.push({ id, capture: cap.id, at: Date.now(), sandbox: g.sandbox, buyer });
    await env.DESIGNS.put(PENDING, JSON.stringify(list.slice(-50)), { expirationTtl: 30 * DAY });
    await log(env, 'paypal-pending', { orderId: rec.orderId, reason: s((cap.status_details || {}).reason, 60) });
    return json({ waiting: true, orderId: rec.orderId }, 200, h);
  }
  await log(env, 'paypal-declined', { orderId: rec.orderId, status: cap.status });
  const l = approveLink(o);
  return json(l ? { retry: l.href } : { error: 'declined' }, 200, h);
}

/* ---------- 3. Payments PayPal held back ---------- */

export async function sendDuePaypal(env, ctx, deps) {
  const list = (await env.DESIGNS.get(PENDING, 'json')) || [];
  if (!list.length) return;
  const keep = [];
  for (const p of list) {
    const r = await paypal(env, 'GET', '/v2/payments/captures/' + p.capture);
    const st = r.ok && r.data ? r.data.status : '';
    const rec = await records(env).get('ppcheckout:' + p.id);
    if (st === 'COMPLETED' && rec) { await place(env, ctx, p.id, rec, p.buyer, r.data, p.sandbox, deps); continue; }
    if (st === 'DECLINED' || st === 'FAILED' || !rec) { await deps.log(env, 'paypal-failed', { id: p.id, status: st || 'cart gone' }); continue; }
    if (Date.now() - p.at < 30 * DAY * 1000) keep.push(p);
  }
  await env.DESIGNS.put(PENDING, JSON.stringify(keep), { expirationTtl: 30 * DAY });
}

/* ---------- The owner's page ---------- */

export async function paypalAdmin(env) {
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_SECRET) return { paypal: 'not set up: add PAYPAL_CLIENT_ID and PAYPAL_SECRET in Cloudflare' };
  tokenCache = null;
  const t = await token(env);
  const pending = (await env.DESIGNS.get(PENDING, 'json')) || [];
  return t ? { paypal: 'ok', mode: t.sandbox ? 'sandbox (test orders)' : 'live', heldByPayPal: pending.length }
    : { paypal: 'PayPal refused these keys: check PAYPAL_CLIENT_ID and PAYPAL_SECRET (Live) in Cloudflare' };
}
