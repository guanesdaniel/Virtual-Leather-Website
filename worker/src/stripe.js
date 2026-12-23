// Stripe checkout for virtualleather.net (used when the site's src/config.json has "checkout": "stripe").
//
// 1. POST /checkout          The cart page (site/assets/js/cart.js) sends the cart. Every line is priced here from the
//                            site's own price list (catalog.json, published by tools/build.mjs), never from the browser,
//                            shipping is added by the rules in that list (Europe or the rest of the world), and Stripe
//                            opens its checkout page (card, Apple Pay, Google Pay, PayPal, Klarna: whatever is switched
//                            on in the Stripe Dashboard). The cart, with each design's ref and the device's key for it,
//                            is kept for 3 days under the checkout's id.
// 2. GET /checkout/status    The thank-you page asks whether the payment went through (and shows the order number).
// 3. POST /stripe/webhook    Stripe tells us (signed) when an order is paid: it goes through the same path as the Ecwid
//                            orders (MarketCenter, review invite, owner's order email), and the customer gets a
//                            confirmation and the owner the full order by email. A checkout left unpaid for 24 hours
//                            becomes an "abandoned cart" on the owner's page (and an email to the owner if the buyer
//                            typed an email). A declined card, from this checkout or Ecwid's (same Stripe account), is
//                            emailed to the owner 20 minutes later unless the buyer paid meanwhile (sendDueDeclines).
// 4. Owner's page            /admin?key=…&stripe=1 (is it set up), &stripe=setup (connects the webhook: once per
//                            Stripe mode, test and live), &shop=1 (the latest orders), &carts=1 (abandoned carts).
//
// Secret (Cloudflare, never in this repository): STRIPE_SECRET_KEY (test key sk_test_/rk_test_ while testing, then the
// live one). The webhook's signing secret is made by &stripe=setup and kept in KV (or set STRIPE_WEBHOOK_SECRET).
// Test-mode orders are only checked by MarketCenter (dry run), never made, and get no review email.

import { records } from './records.js';

const DAY = 86400;
// The notices Stripe sends to /stripe/webhook (set by &stripe=setup).
const EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed',
  'checkout.session.expired', 'payment_intent.payment_failed', 'payment_intent.succeeded'];
const API = 'https://api.stripe.com/v1/';
const DESC = 'Description For Personalization';
const REF = /\bVL-[A-Z0-9]{4,8}\b/;
const EXTRA_IDS = [619483308, 688211109, 619498559];
// The countries Stripe's checkout can ship to (Stripe's list, without Russia and Belarus). If Stripe ever refuses one,
// the refused codes are dropped and the checkout tried again (see open()).
export const COUNTRIES = ('AC AD AE AF AG AI AL AM AO AQ AR AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BZ CA ' +
  'CD CF CG CH CI CK CL CM CN CO CR CV CW CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FO FR GA GB GD GE GF GG GH ' +
  'GI GL GM GN GP GQ GR GS GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IS IT JE JM JO JP KE KG KH KI KM KN KR KW KY KZ ' +
  'LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MK ML MM MN MO MQ MR MS MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP ' +
  'NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PY QA RE RO RS RW SA SB SC SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX ' +
  'SZ TA TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VN VU WF WS XK YE YT ZA ZM ZW').split(' ');

export const s = (v, n) => String(v == null ? '' : v).slice(0, n);
const squash = (v) => String(v).replace(/\s+/g, ' ').trim().toLowerCase();
export const site = (env) => String(env.SITE_URL || 'https://virtualleather.net').replace(/\/+$/, '');
const modeOf = (env) => (/^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY || '') ? 'live' : /^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY || '') ? 'test' : null);
export const money = (n) => '$' + (Math.round(n * 100) % 100 ? n.toFixed(2) : String(Math.round(n)));
export const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- The price list ---------- */

let catalogCache = null;
export async function catalog(env) {
  if (catalogCache && Date.now() - catalogCache.at < 300000) return catalogCache.data;
  const r = await fetch(site(env) + '/assets/data/catalog.json', { cf: { cacheTtl: 300 } });
  if (!r.ok) throw new Error('catalog ' + r.status);
  const data = await r.json();
  if (!data || !data.products) throw new Error('catalog empty');
  catalogCache = { at: Date.now(), data };
  return data;
}
// A line's price in dollars: the product's, or its size's (the knife roll), matched as the site matches them.
function linePrice(p, options) {
  const size = options.Size || options.size;
  if (size && p.choices) {
    const k = Object.keys(p.choices).find((c) => { const a = squash(c), b = squash(size); return a.startsWith(b) || b.startsWith(a); });
    if (k) return Number(p.choices[k]);
  }
  return Number(p.price);
}
// Shipping for the order: the zone's rate when something in it ships as a parcel (unless the order reaches freeOver),
// plus the small-order charge: under shipping.freeFrom, the difference up to it (so every order pays at least
// freeFrom), else the first shipping.smallOrder { under, add } the subtotal is under. Same as cart.js.
export function smallOrderFee(cat, subtotal) {
  const S = cat.shipping || {}, from = Number(S.freeFrom) || 0;
  if (from > 0) return Math.max(0, Math.round((from - subtotal) * 100) / 100);
  const t = (S.smallOrder || []).find((r) => subtotal < Number(r.under));
  return t ? Number(t.add) || 0 : 0;
}
export function shippingFor(cat, zone, subtotal, ships) {
  const z = (cat.shipping || {})[zone] || { rate: 0 };
  if (!ships) return 0;
  const rate = z.freeOver != null && subtotal >= Number(z.freeOver) ? 0 : Number(z.rate) || 0;
  // With freeFrom, every order totals at least freeFrom: shipping is the zone rate or the difference, whichever is more
  // (Europe: a $135 order pays $15; a $40 order pays $110, like everywhere else).
  if (Number((cat.shipping || {}).freeFrom) > 0) return Math.max(rate, smallOrderFee(cat, subtotal));
  return rate + smallOrderFee(cat, subtotal);
}
// The second-item offer (src/config.json "secondItem", published in the price list): dollars off once per order, for
// two aprons, or an apron with one of its ids (knife roll, backpack, duffle), or two of those. Same as cart.js.
export function offerFor(cat, lines) {
  const O = cat.secondItem || {}, ids = (O.ids || []).map(String);
  let aprons = 0, others = 0;
  for (const l of lines) {
    if ((cat.products[l.id] || {}).group === 'aprons') aprons += l.qty;
    else if (ids.includes(String(l.id))) others += l.qty;
  }
  return Math.max(0, aprons >= 2 ? Number(O.apron) || 0 : aprons + others >= 2 ? Number(O.other) || 0 : 0);
}
// The lines Stripe's page shows. Stripe takes no negative lines, so the offer comes off one piece of the last line it
// can (an apron when it's the second-apron offer), shown on its own with the reason. The order itself (rec) keeps
// its lines whole and the offer apart.
export function payLines(cat, lines, discount) {
  if (!discount) return lines;
  const ids = ((cat.secondItem || {}).ids || []).map(String), apron = (l) => (cat.products[l.id] || {}).group === 'aprons';
  const aprons = lines.filter(apron).reduce((t, l) => t + l.qty, 0);
  const at = lines.map((l, i) => (aprons >= 2 ? apron(l) : ids.includes(String(l.id))) ? i : -1).reduce((a, i) => Math.max(a, i), -1);
  return lines.flatMap((l, i) => i !== at ? [l] : [
    ...(l.qty > 1 ? [Object.assign({}, l, { qty: l.qty - 1 })] : []),
    Object.assign({}, l, { qty: 1, price: l.price - discount, offer: `Second-item offer: ${money(discount)} off` })]);
}
// What the customer sees under a line on Stripe's page: its leathers, size and design ref.
export function details(options) {
  const out = [];
  Object.keys(options).forEach((k) => {
    if (/colou?r/i.test(k) || /^size$/i.test(k)) out.push(String(options[k]).replace('Tanned or Light Brown', 'Tan').replace('Tanned (Light Brown)', 'Tan'));
  });
  const m = REF.exec(Object.values(options).join(' '));
  if (m) out.push('design ' + m[0]);
  return out.join(' · ').slice(0, 300);
}

/* ---------- Stripe's API ---------- */

// Stripe takes form fields, with nested names: line_items[0][price_data][currency]=usd.
function form(obj, prefix, out) {
  out = out || new URLSearchParams();
  Object.keys(obj).forEach((k) => {
    const v = obj[k], key = prefix ? `${prefix}[${k}]` : k;
    if (v == null) return;
    if (typeof v === 'object') form(v, key, out);
    else out.append(key, String(v));
  });
  return out;
}
async function stripe(env, method, path, params) {
  const r = await fetch(API + path, { method, headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY,
    'Content-Type': 'application/x-www-form-urlencoded' }, body: params ? form(params).toString() : undefined });
  let j = null;
  try { j = await r.json(); } catch (e) { j = null; }
  return { ok: r.ok, status: r.status, data: j };
}

/* ---------- 1. Opening the checkout ---------- */

function newOrderId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', a = new Uint8Array(6);
  crypto.getRandomValues(a);
  return 'WEB-' + [...a].map((b) => chars[b % chars.length]).join('');
}

// The cart a page sent ({ items, keys, zone, files, notes, owner }), every line priced from the site's own price list.
// Used by both checkouts (Stripe here, PayPal in paypal.js). Returns { error } or the priced cart, with rec: what is
// kept under the checkout's id until it's paid.
export async function readCart(env, b) {
  const cat = await catalog(env);
  const lines = [];
  for (const it of (Array.isArray(b.items) ? b.items : []).slice(0, 30)) {
    const id = s(it && it.id, 20), p = cat.products[id];
    if (!p) return { error: 'product ' + id };
    const options = {};
    Object.keys(it.options && typeof it.options === 'object' ? it.options : {}).slice(0, 15).forEach((k) => { options[s(k, 80)] = s(it.options[k], 4000); });
    const price = linePrice(p, options);
    if (!(price > 0)) return { error: 'price ' + id };
    lines.push({ id, name: p.name, price, qty: Math.max(1, Math.min(50, parseInt(it.quantity, 10) || 1)), options, ships: !!p.ships, main: p.main == null ? !!p.ships : !!p.main, image: p.image });
  }
  if (!lines.length) return { error: 'empty' };
  // Extras and add-ons (opener, wings, grease, keyring) are sold only with an apron, bag or case.
  if (!lines.some((l) => l.main)) return { error: 'add-on only' };
  const zone = b.zone === 'europe' ? 'europe' : 'world';
  const subtotal = lines.reduce((t, l) => t + l.price * l.qty, 0);
  const shipping = shippingFor(cat, zone, subtotal, lines.some((l) => l.ships));
  const discount = offerFor(cat, lines);
  const europe = ((cat.shipping || {}).europeCountries || []).filter((c) => COUNTRIES.includes(c));
  const countries = zone === 'europe' ? europe : COUNTRIES.filter((c) => !europe.includes(c));
  const orderId = newOrderId();
  const proof = lines.some((l) => l.ships);   // aprons, bags and cases are engraved to order; extras alone get no proof
  const days = zone === 'europe' ? [7, 11] : [5, 9];   // a working day for the proof, 1-3 to make, 3-5 to the US (+2 elsewhere)
  const keys = {};
  Object.keys(b.keys && typeof b.keys === 'object' ? b.keys : {}).slice(0, 30).forEach((ref) => {
    if (/^VL-[A-Z0-9]{4,8}$/.test(ref) && /^[0-9a-f]{32}$/.test(String(b.keys[ref]))) keys[ref] = String(b.keys[ref]);
  });
  const rec = { orderId, zone, lines, subtotal, shipping, discount, keys, files: s(b.files, 4000), notes: s(b.notes, 1000), owner: !!b.owner, at: new Date().toISOString() };
  return { lines, pay: payLines(cat, lines, discount), zone, subtotal, shipping, discount, countries, europe, orderId, proof, days, rec };
}

export async function createCheckout(req, env, h, deps) {
  const { json, log } = deps;
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: Object.assign({ 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' }, h) });
  if (req.method !== 'POST') return json({ error: 'method' }, 405, h);
  if (!env.STRIPE_SECRET_KEY) return json({ error: 'not set up' }, 503, h);
  const text = await req.text();
  if (text.length > 131072) return json({ error: 'size' }, 413, h);
  let b;
  try { b = JSON.parse(text); } catch (e) { return json({ error: 'json' }, 400, h); }
  const c = await readCart(env, b);
  if (c.error) return json({ error: c.error }, 400, h);
  const { pay, zone, shipping, orderId, proof, days } = c;
  let countries = c.countries;
  const base = site(env);
  const params = (allowed) => ({
    mode: 'payment', locale: 'auto', client_reference_id: orderId,
    success_url: base + '/order-complete/?session_id={CHECKOUT_SESSION_ID}', cancel_url: base + '/cart/',
    metadata: { order: orderId, zone }, payment_intent_data: { description: 'Virtual Leather order ' + orderId, metadata: { order: orderId } },
    line_items: pay.map((l) => ({ quantity: l.qty, price_data: { currency: 'usd', unit_amount: Math.round(l.price * 100),
      product_data: Object.assign({ name: s(l.name + (l.options.Size ? ' (' + String(l.options.Size).split(':')[0] + ')' : ''), 250), metadata: { id: l.id } },
        l.offer || details(l.options) ? { description: [l.offer, details(l.options)].filter(Boolean).join(' · ') } : {}, l.image ? { images: [l.image] } : {}) } })),
    phone_number_collection: { enabled: true },
    shipping_address_collection: { allowed_countries: allowed },
    shipping_options: [{ shipping_rate_data: { type: 'fixed_amount', fixed_amount: { amount: Math.round(shipping * 100), currency: 'usd' },
      display_name: shipping ? 'Tracked shipping (FedEx or DHL)' : 'Free tracked shipping (FedEx or DHL)',
      delivery_estimate: { minimum: { unit: 'business_day', value: days[0] }, maximum: { unit: 'business_day', value: days[1] } } } }],
    custom_text: {
      shipping_address: { message: zone === 'europe' ? 'Shipping outside Europe? Go back to your cart and choose "the rest of the world".'
        : 'Shipping to Europe or the UK? Go back to your cart and choose Europe.' },
      submit: { message: proof ? 'You\'ll get a design proof to approve before we make anything.' : 'We\'ll email you the tracking number when your order ships.' }
    },
    after_expiration: { recovery: { enabled: true } }
  });
  let r = await stripe(env, 'POST', 'checkout/sessions', params(countries));
  // A country code Stripe doesn't take: its message lists the ones it does; keep only those and try once more.
  const err = r.data && r.data.error;
  if (!r.ok && err && /allowed_countries/.test(err.param || '') && /one of/.test(err.message || '')) {
    const ok = (err.message.match(/\b[A-Z]{2}\b/g) || []);
    countries = countries.filter((c) => ok.includes(c));
    r = await stripe(env, 'POST', 'checkout/sessions', params(countries));
  }
  if (!r.ok || !r.data || !r.data.url) {
    await (deps.noisyLog || log)(env, 'error', { where: 'stripe checkout', orderId, status: r.status, error: s(r.data && r.data.error && r.data.error.message, 300) });
    return json({ error: 'stripe' }, 502, h);
  }
  await records(env).put('checkout:' + r.data.id, c.rec, 3 * DAY);
  return json({ url: r.data.url, orderId }, 200, h);
}

/* ---------- 2. Did it go through (the thank-you page) ---------- */

export async function checkoutStatus(req, env, url, h, deps) {
  const { json } = deps;
  const id = url.searchParams.get('session_id') || '';
  if (!/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(id) || !env.STRIPE_SECRET_KEY) return json({ error: 'id' }, 400, h);
  const rec = await records(env).get('checkout:' + id);
  const r = await stripe(env, 'GET', 'checkout/sessions/' + id);
  if (!r.ok || !r.data) return json({ error: 'unknown' }, 404, h);
  const cs = r.data, paid = cs.payment_status === 'paid' || cs.payment_status === 'no_payment_required';
  const addr = shipAddress(cs);
  return json({ paid, open: !paid && (cs.status === 'open' || cs.status === 'complete'),
    orderId: (rec && rec.orderId) || (cs.metadata && cs.metadata.order) || '', email: (cs.customer_details || {}).email || '',
    country: addr.country || '', total: (cs.amount_total || 0) / 100, shipping: ((cs.total_details || {}).amount_shipping || 0) / 100,
    proof: rec ? rec.lines.some((l) => l.ships) : true,
    items: rec ? rec.lines.map((l) => ({ id: l.id, name: l.name, price: l.price, qty: l.qty })) : [] }, 200, h);
}

/* ---------- 3. Stripe's notices ---------- */

async function hmacHex(secret, text) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
// Stripe signs each notice: "t=<time>,v1=<HMAC of 't.body'>". Too old (5 minutes) or not matching: refused.
export async function verifySignature(header, body, secrets, now) {
  const parts = String(header || '').split(',').map((p) => p.split('='));
  const t = (parts.find((p) => p[0] === 't') || [])[1];
  const sigs = parts.filter((p) => p[0] === 'v1').map((p) => p[1]);
  if (!t || !sigs.length || Math.abs((now || Date.now()) / 1000 - Number(t)) > 300) return false;
  for (const secret of secrets.filter(Boolean)) {
    const want = await hmacHex(secret, t + '.' + body);
    if (sigs.some((v) => v.length === want.length && [...v].reduce((d, c, i) => d | (c.charCodeAt(0) ^ want.charCodeAt(i)), 0) === 0)) return true;
  }
  return false;
}
async function webhookSecrets(env) {
  const list = [env.STRIPE_WEBHOOK_SECRET];
  for (const m of ['test', 'live']) { const w = await env.DESIGNS.get('stripe:webhook:' + m, 'json'); if (w) list.push(w.secret); }
  return list;
}

export async function stripeWebhook(req, env, ctx, deps) {
  const { json, log } = deps;
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const body = await req.text();
  if (body.length > 262144) return json({ error: 'size' }, 413);
  if (!(await verifySignature(req.headers.get('Stripe-Signature'), body, await webhookSecrets(env)))) {
    // Anyone can post here: only a few of these are written down (index.js noisyLog), never one per request.
    await (deps.noisyLog || log)(env, 'stripe-bad-signature', {});
    return json({ error: 'signature' }, 400);
  }
  const ev = JSON.parse(body), cs = ev.data && ev.data.object;
  if (cs && cs.object === 'payment_intent') { await paymentNotice(env, ev, deps); return json({ ok: true }); }
  if (!cs || cs.object !== 'checkout.session') return json({ ok: true });
  if (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') {
    if (cs.payment_status === 'paid' || cs.payment_status === 'no_payment_required') await fulfil(env, ctx, cs, deps);
    else await log(env, 'stripe-awaiting-payment', { orderId: (cs.metadata || {}).order, method: (cs.payment_method_types || []).join(',') });
  } else if (ev.type === 'checkout.session.async_payment_failed') {
    await log(env, 'stripe-payment-failed', { orderId: (cs.metadata || {}).order });
  } else if (ev.type === 'checkout.session.expired') {
    await abandoned(env, cs, deps);
  }
  return json({ ok: true });
}

function shipAddress(cs) {
  const sd = (cs.collected_information && cs.collected_information.shipping_details) || cs.shipping_details || cs.shipping || {};
  const a = sd.address || {};
  return { name: sd.name || '', street: [a.line1, a.line2].filter(Boolean).join(', '), city: a.city || '', state: a.state || '',
    postal: a.postal_code || '', country: a.country || '' };
}

// The order as the shop page sent Ecwid orders (index.js intakeOrder): each designed product's ref with this
// device's key for it, the apron extras, every product, the address. Then the emails and the owner's list.
async function fulfil(env, ctx, cs, deps) {
  const rec = await records(env).get('checkout:' + cs.id);
  const cd = cs.customer_details || {}, test = cs.livemode === false;
  await placeOrder(env, ctx, { once: 'paid:' + cs.id, rec, session: cs.id, test,
    orderId: (rec && rec.orderId) || (cs.metadata && cs.metadata.order) || ('WEB-' + cs.id.slice(-6).toUpperCase()),
    email: cd.email || '', name: cd.name || '', phone: cd.phone || '', addr: shipAddress(cs),
    total: (cs.amount_total || 0) / 100, shipping: ((cs.total_details || {}).amount_shipping || 0) / 100,
    payBy: 'Stripe', payId: cs.payment_intent || '', payLink: `https://dashboard.stripe.com/${test ? 'test/' : ''}payments/${cs.payment_intent || ''}` }, deps);
}

// A paid order, whichever checkout took it (fulfil above, paypal.js): taken once (Stripe and PayPal can tell us twice),
// sent on like the Ecwid orders, kept for the owner's page, and emailed to the customer and the owner.
export async function placeOrder(env, ctx, p, deps) {
  const { log, intake, sendMail } = deps;
  if (await env.DESIGNS.get(p.once)) return false;
  await env.DESIGNS.put(p.once, '1', { expirationTtl: 30 * DAY });
  if (p.email) await env.DESIGNS.put(mailKey(p.email), String(Date.now()), { expirationTtl: 3 * DAY });
  const rec = p.rec, orderId = p.orderId, test = !!p.test;
  if (await env.DESIGNS.get('shoporder:' + orderId)) return false;
  const addr = p.addr || {};
  const lines = rec ? rec.lines : [];
  const keys = (rec && rec.keys) || {}, items = [], extras = [], products = [];
  const known = (v) => { v = String(v || '').trim(); return /^Not given/i.test(v) ? '' : v; };
  for (const l of lines) {
    const o = l.options || {};
    const size = Object.keys(o).find((k) => /^size$/i.test(k));
    products.push({ id: l.id, name: l.name, qty: l.qty, size: size ? s(o[size], 40) : '' });
    if (EXTRA_IDS.includes(Number(l.id))) {
      const ck = Object.keys(o).find((k) => /colou?r/i.test(k));
      extras.push({ id: Number(l.id), color: ck ? o[ck] : '', qty: l.qty });
      continue;
    }
    const desc = REF.test(o[DESC] || '') ? o[DESC] : Object.values(o).find((v) => REF.test(v)) || '';
    const m = REF.exec(desc);
    if (m && keys[m[0]]) items.push({ ref: m[0], key: keys[m[0]], qty: l.qty, height: known(o['Customer Height']), weight: known(o['Customer Weight']), description: desc });
  }
  // The phone and email Stripe took, or else the ones the customer gave in the designer.
  const given = (re) => { for (const l of lines) for (const k of Object.keys(l.options || {})) { const v = known(l.options[k]); if (re.test(k) && v) return v; } return ''; };
  const email = p.email || given(/e-?mail/i), phone = p.phone || given(/phone/i);
  const b = { orderId, paymentStatus: 'PAID', email, notes: rec ? rec.notes : '', items, extras, products,
    total: p.total, countId: orderId, owner: test || !!(rec && rec.owner),
    shipTo: Object.assign({}, addr, { name: addr.name || p.name || '', phone }) };
  const r = await intake(env, ctx, b, { verified: true, test });
  const order = { orderId, session: p.session || '', paymentIntent: p.payId || '', payBy: p.payBy, payLink: p.payLink, test, paidAt: new Date().toISOString(),
    total: b.total, shipping: p.shipping, discount: (rec && rec.discount) || 0, email, phone, shipTo: b.shipTo,
    lines: lines.map((l) => ({ id: l.id, name: l.name, qty: l.qty, price: l.price, options: l.options, ships: !!l.ships })),
    payer: s(p.name, 80),   // may not be who it's sent to (a gift)
    files: rec ? rec.files : '', notes: b.notes, workshop: r && r.designs != null ? { designs: r.designs, extras: r.extras } : null };
  await env.DESIGNS.put('shoporder:' + orderId, JSON.stringify(order), { expirationTtl: 400 * DAY });
  await log(env, (p.payBy === 'PayPal' ? 'paypal' : 'stripe') + (test ? '-test-order' : '-order'), { orderId, total: b.total, lines: lines.length, designs: items.length });
  ctx.waitUntil(orderEmails(env, order, sendMail, log));
  return order;
}

async function orderEmails(env, o, sendMail, log) {
  if (!env.SMTP2GO_API_KEY) return;
  const tag = o.test ? '[TEST] ' : '';
  const sum = o.lines.map((l) => `${l.qty} × ${l.name}${details(l.options) ? ' (' + details(l.options) + ')' : ''}: ${money(l.price * l.qty)}`);
  if (o.discount) sum.push(`Second-item offer: -${money(o.discount)}`);
  // The customer: what they ordered and what happens next (the proof first).
  if (o.email) {
    const first = s(String(o.shipTo.name || '').split(/\s+/)[0], 40);
    const text = `Hi${first ? ' ' + first : ''},\n\nThank you for your order ${o.orderId} with Virtual Leather!\n\n${sum.join('\n')}\nShipping: ${o.shipping ? money(o.shipping) : 'free'}\nTotal paid: ${money(o.total)} USD\n\n` +
      (o.lines.some((l) => l.ships !== false)
        ? `What happens next:\n1. Within a working day we send you a design proof by email or WhatsApp. Nothing is made until you approve it.\n` +
          `2. If your design has a logo you didn't upload, reply to this email with the file.\n3. Once you approve, it's handmade in 1 to 3 days and shipped with tracking.\n\n`
        : `What happens next: we pack your order and email you the tracking number once it ships.\n\n`) +
      `Shipping to: ${[o.shipTo.name, o.shipTo.street, o.shipTo.city, o.shipTo.state, o.shipTo.postal, o.shipTo.country].filter(Boolean).join(', ')}\n\n` +
      `Questions? Just reply to this email, or WhatsApp us on +44 7552 809738.\n\nDaniel\nVirtual Leather\nhttps://virtualleather.net`;
    const r = await sendMail(env, o.email, tag + `Your Virtual Leather order ${o.orderId}`, text,
      '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1c1714">' + esc(text).replace(/\n/g, '<br>') + '</div>');
    if (!r.ok) await log(env, 'error', { where: 'order confirmation email', orderId: o.orderId, error: r.error });
  }
  // The owner: everything needed to send the proof and check the workshop order.
  if (env.OWNER_EMAIL) {
    const full = o.lines.map((l) => `${l.qty} × ${l.name} — ${money(l.price * l.qty)}\n` + Object.keys(l.options || {}).map((k) => `   ${k}: ${l.options[k]}`).join('\n'));
    const text = `${tag}New website order ${o.orderId}: ${money(o.total)} USD (shipping ${o.shipping ? money(o.shipping) : 'free'})\n\n` +
      `Customer: ${o.shipTo.name}\nEmail: ${o.email || '-'}\nPhone: ${o.phone || '-'}\nShip to: ${[o.shipTo.street, o.shipTo.city, o.shipTo.state, o.shipTo.postal, o.shipTo.country].filter(Boolean).join(', ')}\n\n` +
      full.join('\n\n') + (o.discount ? `\n\nSecond-item offer: -${money(o.discount)}` : '') + (o.files ? `\n\nDesign files: ${o.files}` : '') + (o.notes ? `\n\nCustomer's notes: ${o.notes}` : '') +
      `\n\nWorkshop (MarketCenter): ${o.test ? 'test order, only checked (dry run)' : o.workshop ? `${o.workshop.designs} design(s) and ${o.workshop.extras} extra(s) sent` : 'nothing to send automatically: enter by hand'}.` +
      `\n${o.payBy || 'Stripe'} payment: ${o.payLink || `https://dashboard.stripe.com/${o.test ? 'test/' : ''}payments/${o.paymentIntent}`}`;
    const r = await sendMail(env, env.OWNER_EMAIL, text.split('\n')[0], text, '<pre style="font-family:Arial,sans-serif;font-size:14px;white-space:pre-wrap">' + esc(text) + '</pre>');
    if (!r.ok) await log(env, 'error', { where: 'owner order email', orderId: o.orderId, error: r.error });
  }
}

// A checkout left unpaid (Stripe closes it after 24 hours): kept 60 days for the owner's page, with the email if the
// customer typed one and Stripe's link that reopens the same cart.
async function abandoned(env, cs, deps) {
  const rec = await records(env).get('checkout:' + cs.id);
  const orderId = (rec && rec.orderId) || (cs.metadata && cs.metadata.order) || '';
  if (await env.DESIGNS.get('paid:' + cs.id) || (orderId && await env.DESIGNS.get('shoporder:' + orderId))) return;
  const cd = cs.customer_details || {};
  await records(env).put('cart:' + new Date().toISOString() + ':' + (orderId || cs.id.slice(-8)), {
    at: new Date().toISOString(), orderId, test: cs.livemode === false, email: cd.email || '', name: cd.name || '', phone: cd.phone || '',
    total: (cs.amount_total || 0) / 100, zone: rec ? rec.zone : '', recovery: (cs.after_expiration && cs.after_expiration.recovery && cs.after_expiration.recovery.url) || '',
    lines: rec ? rec.lines.map((l) => ({ name: l.name, qty: l.qty, price: l.price, details: details(l.options) })) : [] }, 60 * DAY);
  if (rec) await records(env).delete('checkout:' + cs.id);
  // The owner hears about it when there's someone to write to (and they haven't paid since with the same email).
  if (cd.email && deps && env.OWNER_EMAIL && env.SMTP2GO_API_KEY && !(await env.DESIGNS.get(mailKey(cd.email)))) {
    const lines = rec ? rec.lines.map((l) => `${l.qty} × ${l.name}${details(l.options) ? ' (' + details(l.options) + ')' : ''}: ${money(l.price * l.qty)}`) : [];
    const recovery = (cs.after_expiration && cs.after_expiration.recovery && cs.after_expiration.recovery.url) || '';
    const text = `${cs.livemode === false ? '[TEST] ' : ''}Unpaid checkout: ${cd.name || cd.email}, ${money((cs.amount_total || 0) / 100)}\n\n` +
      `Customer: ${cd.name || '-'}\nEmail: ${cd.email}\nPhone: ${cd.phone || '-'}\n\n${lines.join('\n') || '(cart not kept)'}\n\n` +
      `They started paying 24 hours ago and didn't finish.` + (recovery ? `\nLink that reopens the same cart (send it to them): ${recovery}` : '') +
      `\n\nAll unpaid checkouts: ${String(env.WORKER_URL || '').replace(/\/+$/, '')}/admin?key=YOUR-KEY&carts=1`;
    const r = await deps.sendMail(env, env.OWNER_EMAIL, text.split('\n')[0], text, '<pre style="font-family:Arial,sans-serif;font-size:14px;white-space:pre-wrap">' + esc(text) + '</pre>');
    if (!r.ok) await deps.log(env, 'error', { where: 'unpaid checkout email', orderId, error: r.error });
  }
}

/* ---------- Declined payments: tell the owner, so a buyer whose bank said no isn't lost ---------- */
//
// Ecwid's checkout and ours both take payments on this Stripe account, so a declined card from either arrives here
// (payment_intent.payment_failed). The decline waits DECLINE_WAIT minutes (the buyer often just tries another card);
// if that payment, or anything paid with the same email, goes through meanwhile, nothing is sent. Otherwise the owner
// gets the order, the buyer's details, the bank's reason and a message ready to send. Kept in one KV key (no listing).

const DECLINE_WAIT = 20 * 60 * 1000;
const PENDING = 'declines:pending';
const REASONS = {
  transaction_not_allowed: 'the bank blocked this kind of payment on the card (often online or international payments)',
  insufficient_funds: 'not enough money on the card',
  do_not_honor: 'the bank refused it without giving a reason',
  generic_decline: 'the bank refused it without giving a reason',
  card_declined: 'the bank refused it',
  expired_card: 'the card has expired',
  incorrect_cvc: 'the security code (CVC) was wrong',
  incorrect_number: 'the card number was wrong',
  card_velocity_exceeded: 'the card hit its spending limit',
  withdrawal_count_limit_exceeded: 'the card hit its spending limit',
  authentication_required: 'the bank wanted the buyer to confirm in their banking app and it wasn\'t done',
  payment_intent_authentication_failure: 'the buyer didn\'t complete the bank\'s confirmation step (3D Secure)',
  currency_not_supported: 'the card can\'t pay in US dollars',
  card_not_supported: 'the card doesn\'t support this kind of payment',
  processing_error: 'a temporary error at the bank',
  try_again_later: 'a temporary error at the bank',
  fraudulent: 'Stripe or the bank suspected fraud',
  lost_card: 'the bank says the card was reported lost',
  stolen_card: 'the bank says the card was reported stolen',
  pickup_card: 'the bank says the card shouldn\'t be used',
};
const SUSPICIOUS = ['fraudulent', 'lost_card', 'stolen_card', 'pickup_card'];
const mailKey = (e) => 'paidemail:' + String(e || '').trim().toLowerCase();

function declineOf(pi) {
  const err = pi.last_payment_error || {}, pm = err.payment_method || {}, bd = pm.billing_details || {}, md = pi.metadata || {};
  const card = pm.card || {};
  const code = err.decline_code || err.code || 'declined';
  return {
    pi: pi.id, at: Date.now(), test: pi.livemode === false, amount: (pi.amount || 0) / 100, currency: String(pi.currency || 'usd').toUpperCase(),
    order: s(md.order || md.order_id || md.orderId || '', 40), shop: md.order ? 'website (Stripe)' : md.order_id || md.purchased_items ? 'website (Ecwid)' : 'Stripe',
    items: s(md.purchased_items || pi.description || '', 400),
    name: s(md.customer_name || bd.name || (pi.shipping || {}).name || '', 80), email: s(md.customer_email || pi.receipt_email || bd.email || '', 120),
    phone: s(bd.phone || (pi.shipping || {}).phone || '', 40),
    code: s(code, 60), reason: REASONS[code] || s(err.message || 'the payment was declined', 200),
    card: [card.brand, card.funding, card.country].filter(Boolean).join(' '), method: pm.type || '',
  };
}

async function readPending(env) { return (await env.DESIGNS.get(PENDING, 'json')) || []; }

// Stripe's payment notices (Ecwid's and ours). A success clears that payment, and marks the email as paid for 3 days.
async function paymentNotice(env, ev, deps) {
  const pi = ev.data.object;
  if (ev.type === 'payment_intent.succeeded') {
    await env.DESIGNS.put('paidpi:' + pi.id, '1', { expirationTtl: 3 * DAY });
    const email = (pi.metadata || {}).customer_email || pi.receipt_email;
    if (email) await env.DESIGNS.put(mailKey(email), String(Date.now()), { expirationTtl: 3 * DAY });
    return;
  }
  if (ev.type !== 'payment_intent.payment_failed') return;
  const d = declineOf(pi);
  const all = await readPending(env);
  const list = all.filter((x) => x.pi !== d.pi), first = all.find((x) => x.pi === d.pi);
  if (first) d.at = first.at;   // the same payment tried again: one email, from the first try, with the latest reason
  list.push(d);
  await env.DESIGNS.put(PENDING, JSON.stringify(list.slice(-50)), { expirationTtl: 7 * DAY });
  await deps.log(env, 'payment-declined', { pi: d.pi, order: d.order, code: d.code, amount: d.amount, test: d.test });
}

// Every 15 minutes (index.js scheduled): the declines old enough, not paid since, go to the owner.
export async function sendDueDeclines(env, deps, now) {
  now = now || Date.now();
  const list = await readPending(env);
  if (!list.length) return;
  const keep = [];
  for (const d of list) {
    if (now - d.at < DECLINE_WAIT) { keep.push(d); continue; }
    const paidSince = await env.DESIGNS.get('paidpi:' + d.pi) || (d.email && Number(await env.DESIGNS.get(mailKey(d.email))) > d.at);
    if (paidSince) { await deps.log(env, 'decline-recovered', { pi: d.pi, order: d.order }); continue; }
    const r = await declineEmail(env, d, deps.sendMail);
    if (!r.ok && now - d.at < DAY * 1000) { keep.push(d); continue; }   // email failed: try again next time, for a day
    await deps.log(env, r.ok ? 'decline-emailed' : 'error', r.ok ? { pi: d.pi, order: d.order } : { where: 'decline email', pi: d.pi, error: r.error });
  }
  await env.DESIGNS.put(PENDING, JSON.stringify(keep), { expirationTtl: 7 * DAY });
}

async function declineEmail(env, d, sendMail) {
  if (!env.OWNER_EMAIL || !env.SMTP2GO_API_KEY) return { ok: true };
  const first = String(d.name || '').split(/\s+/)[0];
  const suspicious = SUSPICIOUS.includes(d.code);
  const what = d.items || (d.order ? 'order ' + d.order : 'their order');
  const note = suspicious ? '' :
    `\n\nMessage ready to send (email or WhatsApp):\n---\nHi${first ? ' ' + first : ''}, it's Daniel from Virtual Leather. I saw your order for ${what} didn't go through: ` +
    `your bank declined the card. Nothing was charged. It usually works with another card, Apple Pay, Google Pay or PayPal, or after a quick OK in your banking app. ` +
    `Here's the shop again: ${site(env)}/shop/ . If anything is unclear, just reply and I'll help.\n---`;
  const text = `${d.test ? '[TEST] ' : ''}Payment declined: ${d.name || d.email || 'a customer'}, ${money(d.amount)} ${d.currency}\n\n` +
    `Where: ${d.shop}${d.order ? ', order ' + d.order : ''}\nWhat: ${what}\nAmount: ${money(d.amount)} ${d.currency}\n` +
    `Customer: ${d.name || '-'}\nEmail: ${d.email || '-'}\nPhone: ${d.phone || '-'}\n` +
    `Why: ${d.reason} (bank code: ${d.code})${d.card ? '\nCard: ' + d.card : ''}\n` +
    `They haven't paid in the ${DECLINE_WAIT / 60000} minutes since.` +
    (suspicious ? '\n\nThis decline points to a possibly stolen card: better not to chase this one.' : note) +
    `\n\nStripe: https://dashboard.stripe.com/${d.test ? 'test/' : ''}payments/${d.pi}`;
  return sendMail(env, env.OWNER_EMAIL, text.split('\n')[0], text, '<pre style="font-family:Arial,sans-serif;font-size:14px;white-space:pre-wrap">' + esc(text) + '</pre>');
}

/* ---------- 4. The owner's page ---------- */

const page = (title, body) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)}</title><style>body{font:15px/1.5 system-ui,sans-serif;margin:20px;color:#1c1714;background:#f6f0e7}
table{border-collapse:collapse;width:100%;background:#fff}td,th{border:1px solid #ddd;padding:8px;text-align:left;vertical-align:top}th{background:#efe6d8}
.t{color:#8b4a1c;font-weight:600}small{color:#666}</style></head><body><h1>${esc(title)}</h1>${body}</body></html>`,
{ headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });

async function latest(env, prefix, n) {
  const list = await env.DESIGNS.list({ prefix, limit: 1000 });
  const names = list.keys.map((k) => k.name).sort().reverse().slice(0, n);
  return (await Promise.all(names.map((k) => env.DESIGNS.get(k, 'json')))).filter(Boolean);
}

export async function stripeAdmin(env, url, deps) {
  const { json } = deps;
  const what = url.searchParams.get('stripe');
  if (what === 'setup') {
    const mode = modeOf(env);
    if (!mode) return json({ error: 'Add the secret STRIPE_SECRET_KEY in Cloudflare first.' });
    const have = await env.DESIGNS.get('stripe:webhook:' + mode, 'json');
    if (have && url.searchParams.get('again') !== '1') {
      // Already connected: make sure it gets every notice this file uses (older connections lacked the payment ones).
      const u = await stripe(env, 'POST', 'webhook_endpoints/' + have.id, { enabled_events: EVENTS });
      return json({ ok: u.ok, mode, webhook: have.id, events: u.ok ? EVENTS.length : undefined, note: u.ok ? 'Already connected; notices updated.' : 'Already connected, but Stripe refused the update: ' + (u.data && u.data.error && u.data.error.message) });
    }
    const r = await stripe(env, 'POST', 'webhook_endpoints', { url: String(env.WORKER_URL || '').replace(/\/+$/, '') + '/stripe/webhook',
      description: 'virtualleather.net orders (order Worker)', enabled_events: EVENTS });
    if (!r.ok || !r.data || !r.data.secret) return json({ error: 'Stripe refused', status: r.status, reply: r.data && r.data.error && r.data.error.message });
    await env.DESIGNS.put('stripe:webhook:' + mode, JSON.stringify({ id: r.data.id, secret: r.data.secret, at: new Date().toISOString() }));
    return json({ ok: true, mode, webhook: r.data.id });
  }
  if (what != null) {
    const mode = modeOf(env), w = mode && await env.DESIGNS.get('stripe:webhook:' + mode, 'json');
    let cat = null;
    try { cat = await catalog(env); } catch (e) { cat = null; }
    return json({ key: mode || 'not set', webhook: w ? w.id : env.STRIPE_WEBHOOK_SECRET ? 'secret set' : 'not connected: open &stripe=setup',
      priceList: cat ? Object.keys(cat.products).length + ' products' : 'not found', shipping: cat ? cat.shipping : null });
  }
  if (url.searchParams.has('carts')) {
    const list = await records(env).latest('cart:', 100);
    return page('Abandoned carts (last 60 days)', list.length ? `<table><tr><th>When</th><th>Customer</th><th>Cart</th><th>Total</th><th>Reopen</th></tr>${list.map((c) =>
      `<tr><td>${esc(c.at.slice(0, 16).replace('T', ' '))}${c.test ? ' <span class="t">TEST</span>' : ''}</td><td>${esc(c.name)}<br>${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '<small>no email typed</small>'}${c.phone ? '<br>' + esc(c.phone) : ''}</td>` +
      `<td>${c.lines.map((l) => `${l.qty} × ${esc(l.name)}${l.details ? ` <small>${esc(l.details)}</small>` : ''}`).join('<br>')}</td><td>${money(c.total || c.lines.reduce((t, l) => t + l.price * l.qty, 0))}</td>` +
      `<td>${c.recovery ? `<a href="${esc(c.recovery)}">checkout link</a><br><small>send it to the customer: it reopens the same cart</small>` : ''}</td></tr>`).join('')}</table>`
      : '<p>No abandoned carts yet. A checkout that isn\'t paid shows here 24 hours later.</p>');
  }
  const list = await latest(env, 'shoporder:', 100);
  // Keys are by order number, not date: newest first by payment time.
  list.sort((a, b) => String(b.paidAt).localeCompare(String(a.paidAt)));
  return page('Website orders', list.length ? `<table><tr><th>Paid</th><th>Order</th><th>Customer</th><th>What</th><th>Total</th></tr>${list.slice(0, 50).map((o) =>
    `<tr><td>${esc(o.paidAt.slice(0, 16).replace('T', ' '))}</td><td>${esc(o.orderId)}${o.test ? ' <span class="t">TEST</span>' : ''}<br><a href="${esc(o.payLink || `https://dashboard.stripe.com/${o.test ? 'test/' : ''}payments/${o.paymentIntent}`)}">${esc(o.payBy || 'Stripe')}</a></td>` +
    `<td>${esc(o.shipTo.name)}<br>${esc(o.email)}<br>${esc(o.phone)}<br><small>${esc([o.shipTo.city, o.shipTo.state, o.shipTo.country].filter(Boolean).join(', '))}</small></td>` +
    `<td>${o.lines.map((l) => `${l.qty} × ${esc(l.name)} <small>${esc(details(l.options))}</small>`).join('<br>')}</td><td>${money(o.total)}</td></tr>`).join('')}</table>`
    : '<p>No website orders yet.</p>');
}
