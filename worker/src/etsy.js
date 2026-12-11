// Etsy orders to MarketCenter (Juan Miguel's "modo Guanes", automatic part). See worker/README.md, "Etsy orders".
//
// Etsy buyers don't use the website's designers, so an Etsy order reaches MarketCenter without engravings in mm: the
// product (apron style, knife roll, backpack, duffle bag, extras), its leathers when the listing has colour options,
// the buyer's personalization and note, and the shipping address. It goes in like a website order, waiting for the
// owner's "sí del cliente" (clientApproved false), and the owner completes the design in the portal.
//
// 1. The owner connects the shop once: /etsy/connect?key=ADMIN_KEY sends them to Etsy to press "Allow" (OAuth 2 with
//    PKCE, read-only scope transactions_r); Etsy sends them back to /etsy/callback, and the tokens are kept in KV
//    ("etsy:auth"). The access token is renewed with the refresh token when it runs out (every hour), which keeps the
//    connection alive as long as the cron runs (Etsy drops an unused refresh token after 90 days).
// 2. Every 15 minutes (ETSY_AUTO = "1"), the paid Etsy orders made since the shop was connected are read, and each new
//    one is sent once (DRY_RUN and V2_LIVE as for website orders). An order with nothing MarketCenter makes (a tote,
//    a luggage tag...) is only logged ("etsy-skipped").
// 3. The owner's page: &etsy=list (the latest paid Etsy orders, without names or addresses), &etsy=<receipt id> (that
//    order as MarketCenter would get it, a dry run), and &live=1 to send it for real.
//
// The API key comes from the same Etsy app as the website's reviews: the Worker secrets ETSY_API_KEY (and
// ETSY_SHARED_SECRET, if kept apart), copied from the GitHub secrets by .github/workflows/worker.yml.

const SHOP_ID = '27365538';   // VirtualLeatherShop
const API = 'https://openapi.etsy.com/v3/application';
const TOKEN_URL = 'https://api.etsy.com/v3/public/oauth/token';
const CONNECT_URL = 'https://www.etsy.com/oauth/connect';
const SCOPE = 'transactions_r';
const DAY = 86400;

// The Etsy key as the website's review script reads it (tools/etsy-reviews.mjs): paste slips tidied, and
// "keystring:shared_secret" for the x-api-key header; the OAuth client id is the keystring alone.
const INVISIBLE = /[\s­᠎​-‏‪-‮⁠-⁤﻿]+/g;
const tidy = (v) => String(v || '').replace(INVISIBLE, '').replace(/^['"]+|['"]+$/g, '');
function keyOf(env) {
  let key = tidy(env.ETSY_API_KEY);
  const secret = tidy(env.ETSY_SHARED_SECRET);
  if (key && secret && !key.includes(':')) key += ':' + secret;
  return { header: key, client: key.split(':')[0] };
}
const redirectOf = (env) => (env.WORKER_URL || 'https://vl-orders.virtualleather.workers.dev').replace(/\/+$/, '') + '/etsy/callback';
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));

/* ---------- 1. Connecting the shop ---------- */

export async function etsyConnect(env) {
  const k = keyOf(env);
  if (!k.client) return page('The Etsy key is missing', 'The Worker has no ETSY_API_KEY yet. It is copied from the GitHub secrets when the Worker is deployed.', 500);
  const verifier = random(48), state = random(18);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  await env.DESIGNS.put('etsy:state:' + state, verifier, { expirationTtl: 900 });
  const u = new URL(CONNECT_URL);
  Object.entries({ response_type: 'code', redirect_uri: redirectOf(env), scope: SCOPE, client_id: k.client, state,
    code_challenge: challenge, code_challenge_method: 'S256' }).forEach(([a, b]) => u.searchParams.set(a, b));
  return Response.redirect(u.toString(), 302);
}

export async function etsyCallback(env, url, log) {
  const state = url.searchParams.get('state') || '', code = url.searchParams.get('code') || '';
  if (url.searchParams.get('error')) return page('Not connected', 'Etsy said: ' + esc(url.searchParams.get('error_description') || url.searchParams.get('error')) + '. You can try again from the link you were given.', 400);
  const verifier = state && await env.DESIGNS.get('etsy:state:' + state);
  if (!verifier || !code) return page('Not connected', 'This link has run out (it works for 15 minutes). Please open the connect link again.', 400);
  await env.DESIGNS.delete('etsy:state:' + state);
  const res = await tokenCall(env, { grant_type: 'authorization_code', client_id: keyOf(env).client, redirect_uri: redirectOf(env), code, code_verifier: verifier });
  if (!res.ok) {
    await log(env, 'etsy-error', { where: 'connect', status: res.status, error: res.error });
    return page('Not connected', 'Etsy refused the connection (' + esc(res.error) + '). Please send this message to Claude.', 502);
  }
  const old = await env.DESIGNS.get('etsy:auth', 'json');
  // Orders are read from the moment the shop is first connected, so older orders aren't sent again.
  await saveAuth(env, res.data, old && old.since ? old.since : Math.floor(Date.now() / 1000));
  await log(env, 'etsy-connected', { scope: SCOPE });
  return page('Etsy is connected', 'New paid Etsy orders now go to Juan Miguel\'s portal, like website orders. You can close this page.');
}

async function tokenCall(env, params) {
  const r = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) });
  let data = null;
  try { data = await r.json(); } catch (e) { data = null; }
  return { ok: r.ok && data && data.access_token, status: r.status, data, error: (data && (data.error_description || data.error)) || 'HTTP ' + r.status };
}
async function saveAuth(env, d, since) {
  await env.DESIGNS.put('etsy:auth', JSON.stringify({ access: d.access_token, refresh: d.refresh_token,
    expiresAt: Date.now() + (Number(d.expires_in) || 3600) * 1000, since }));
}
// A valid access token, renewed when it has (nearly) run out; null when the shop isn't connected (or not any more).
async function accessToken(env, log) {
  const auth = await env.DESIGNS.get('etsy:auth', 'json');
  if (!auth || !auth.refresh) return null;
  if (auth.access && auth.expiresAt - 120000 > Date.now()) return auth.access;
  const res = await tokenCall(env, { grant_type: 'refresh_token', client_id: keyOf(env).client, refresh_token: auth.refresh });
  if (!res.ok) {
    await log(env, 'etsy-error', { where: 'token', status: res.status, error: res.error });
    if (res.status === 400 || res.status === 401) await env.DESIGNS.put('etsy:auth', JSON.stringify({ since: auth.since, lost: new Date().toISOString() }));
    return null;
  }
  await saveAuth(env, res.data, auth.since);
  return res.data.access_token;
}
async function etsyGet(env, path, log) {
  const token = await accessToken(env, log);
  if (!token) return { status: 401, error: 'not connected' };
  const r = await fetch(API + path, { headers: { 'x-api-key': keyOf(env).header, Authorization: 'Bearer ' + token } });
  let data = null;
  try { data = await r.json(); } catch (e) { data = null; }
  return r.ok ? { status: 200, data } : { status: r.status, error: (data && (data.error || data.error_description)) || 'HTTP ' + r.status };
}

/* ---------- 2. An Etsy order as MarketCenter's order ---------- */

const color = (v) => {
  const t = String(v || '').toLowerCase();
  return /black|negro/.test(t) ? 'black' : /tan|light|honey|natural|claro|miel/.test(t) ? 'tan' : /brown|chocolate|cognac|marr|caf/.test(t) ? 'brown' : null;
};
// What MarketCenter makes from an Etsy listing title (Etsy titles change, so by words, not listing ids):
// { apron: style } | { item: product } | { extra: kind } | null (not made there, or not recognised).
// The product is the one the title names first: "Leather Bottle Opener for Apron" is an opener, "BBQ Apron with
// Bottle Opener" an apron.
const FIRST = [['apron', /\baprons?\b/], ['item', /knife|backpack|rucksack|duffle|duffel|weekender|gym bag|travel bag|holdall/],
  ['extra', /bottle opener|opener|\bwings?\b|dubbin|grease|leather (care|wax|balm|conditioner)/]];
export function kindOf(title) {
  const t = String(title || '').toLowerCase();
  const first = FIRST.map(([k, re]) => { const m = re.exec(t); return [k, m ? m.index : Infinity]; }).sort((a, b) => a[1] - b[1])[0];
  if (first[1] === Infinity) return null;
  if (/apron wings?\b|apron shoulder/.test(t)) return { extra: 'wings' };   // "Leather Apron Wings" is the extra
  if (first[0] === 'apron') {
    if (/waist|half apron|utility belt/.test(t)) return null;
    if (/split|forg|blacksmith|tattoo|weld|farrier|smith\b/.test(t)) return { apron: 'split' };
    if (/barber|salon|hair|stylist|groom/.test(t)) return { apron: 'barber' };
    if (/wood|carpent|workshop/.test(t)) return { apron: 'wood' };
    if (/pattern|patchwork|two[- ]tone/.test(t)) return { apron: 'bbqpattern' };
    if (/bbq|grill|beer|pitmaster|smoker|barbecue/.test(t)) return { apron: 'bbq' };
    if (/simple|chef|kitchen|cook|bak/.test(t)) return { apron: 'simple' };
    return { apron: 'bbq', guessed: true };
  }
  if (first[0] === 'extra') {
    if (/opener/.test(t)) return { extra: 'opener' };
    if (/\bwings?\b/.test(t)) return { extra: 'wings' };
    return { extra: 'grease' };
  }
  if (/knife (roll|case|bag)|chef.{0,12}roll|knife.{0,20}(roll|case)/.test(t)) return { item: 'estuche' };
  if (/backpack|rucksack/.test(t)) return { item: 'maletin-14' };
  if (/duffle|duffel|weekender|gym bag|travel bag|holdall/.test(t)) return { item: 'maleta-mediana' };
  return null;
}
function optionsOf(tr) {
  return (tr.variations || []).map((v) => ({ name: String(v.formatted_name || ''), value: String(v.formatted_value || '') }))
    .filter((v) => v.name && v.value);
}
// The leathers from the listing's options: the main one ("Primary color", "Color"...) and the accessory one
// ("Secondary color", "Straps"...).
function leathers(opts) {
  let main = null, acc = null;
  opts.forEach((o) => {
    const n = o.name.toLowerCase(), c = color(o.value);
    if (!c || /personali/.test(n)) return;
    // One option for both ("Main Color & Secondary Color: Black with Brown"): the first colour is the main one.
    const both = o.value.split(/\s+(?:with|and|&|\+|y|con)\s+|\s*[\/,]\s*/i).map(color).filter(Boolean);
    if (both.length >= 2 && (/(main|primary|body).*(second|accent|strap)|&|\band\b/.test(n) || /\bwith\b/i.test(o.value))) {
      main = main || both[0]; acc = acc || both[1];
      return;
    }
    if (/second|accent|strap|pocket|detail|accessor|trim/.test(n)) acc = acc || c;
    else if (/colou?r|leather|primary|main/.test(n)) main = main || c;
  });
  return { main, acc };
}

// Details buyers often type into the personalization box or their note: height, weight, phone, email. Each comes
// back as text the Worker already reads (wearer() in index.js turns the height and weight into cm and kg), or ''
// when it isn't clear (a height or weight needs its unit, except a height in metres like 1.79). The text itself
// always stays in the description, so nothing is lost.
export function detailsIn(text) {
  const t = String(text || ''), low = t.toLowerCase().replace(/[’′]/g, "'").replace(/[”″]/g, '"');
  let m, height = '', weight = '';
  if ((m = /\b([12])\s*m\s*(\d{2})\b/.exec(low))) height = m[1] + '.' + m[2];                           // 1m79
  // 1.79 m, or 1,79 after a word like height or tall (a bare 1.99 could be anything).
  else if ((m = /\b([12][.,]\d{1,2})\s*(m|mt|mts|meters?|metres?)?\b(?![.,]?\d)/.exec(low)) && (m[2] || /height|tall|altura|mide|estatura/.test(low)) &&
    Number(m[1].replace(',', '.')) >= 1.4 && Number(m[1].replace(',', '.')) <= 2.2) height = m[1].replace(',', '.');
  else if ((m = /\b(1[2-9]\d|2[0-4]\d)\s*(?:cm|cms|centimet(?:er|re)s?)\b/.exec(low))) height = m[1] + ' cm';  // 179 cm
  else if ((m = /\b([4-7])\s*(?:'|ft|feet|foot)\s*(?:(\d{1,2}(?:[.,]5)?)\s*(?:"|''|in|inch|inches)?)?/.exec(low))) height = m[1] + "'" + (m[2] ? m[2] + '"' : '');
  if ((m = /\b(\d{2,3}(?:[.,]\d)?)\s*-?\s*(kg|kgs|kilos?|kilograms?|lb|lbs|pounds?)\b/.exec(low))) weight = m[1].replace(',', '.') + ' ' + (/^(lb|pound)/.test(m[2]) ? 'lb' : 'kg');
  else if ((m = /\b(\d{1,2})\s*-?\s*(?:st|stone)s?\b\s*(\d{1,2})?/.exec(low))) weight = m[1] + ' st' + (m[2] ? ' ' + m[2] + ' lb' : '');
  // A phone, only when it clearly is one (the owner: when unsure, leave it out; it stays in the note anyway): 9 to 15
  // digits starting with + or 0, or any such number after the word phone, tel, cell, mobile or WhatsApp.
  let phone = '';
  const said = /phone|tel\b|tel[eé]fono|cell|mobile|movil|móvil|whats/i.test(t);
  for (const c of t.match(/\+?\(?\d[\d\s().-]{7,20}\d/g) || []) {
    const digits = c.replace(/\D/g, ''), v = c.trim();
    if (digits.length >= 9 && digits.length <= 15 && (/^\+|^\(?0/.test(v) || said)) { phone = v; break; }
  }
  const e = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.exec(t);
  return { height, weight, phone, email: e ? e[0] : '' };
}

// { order, skipped: [titles] }: order is null when nothing in it is made at MarketCenter.
export function etsyOrder(r) {
  const aprons = [], items = [], extras = [], skipped = [];
  const receipt = String(r.receipt_id);
  (r.transactions || []).forEach((tr) => {
    const kind = kindOf(tr.title), opts = optionsOf(tr), qty = Math.max(1, Math.min(12, Number(tr.quantity) || 1));
    if (!kind) { skipped.push(String(tr.title || '').slice(0, 120)); return; }
    const { main, acc } = leathers(opts);
    const perso = opts.filter((o) => /personali/i.test(o.name)).map((o) => o.value).join(' / ');
    const rest = opts.filter((o) => !/personali/i.test(o.name)).map((o) => o.name + ': ' + o.value).join('; ');
    if (kind.extra) {
      const x = { kind: kind.extra };
      if (kind.extra !== 'grease' && main) x.color = main;
      x.qty = qty;
      extras.push(x);
      return;
    }
    const description = ['Etsy order ' + receipt + ': ' + String(tr.title || '').slice(0, 200),
      rest && 'Options: ' + rest,
      perso ? 'Personalization: ' + perso : 'Personalization: none given',
      'Design not made yet: the buyer\'s logo, if any, is in the Etsy messages.',
      kind.guessed && 'Apron style guessed from the title: please check.'].filter(Boolean).join('\n').slice(0, 4000);
    const ref = 'ETSY-' + String(tr.transaction_id || receipt);
    if (kind.apron) {
      const d = detailsIn(perso);
      aprons.push({ ref, qty, style: kind.apron, main, acc, extras: { wings: null, opener: null, grease: false },
        height: d.height || null, weight: d.weight || null, spots: [], description });
    } else {
      const it = { ref, product: kind.item, qty, main, spots: [], description };
      if (acc) it.acc = acc;
      if (kind.item === 'estuche') {
        const s = opts.map((o) => o.value.toLowerCase()).join(' ');
        it.size = /large|grande|\bl\b/.test(s) ? 'large' : /small|pequeñ|\bs\b/.test(s) ? 'small' : 'medium';
      }
      items.push(it);
    }
  });
  if (!aprons.length && !items.length && !extras.length) return { order: null, skipped };
  // Only extras (opener, wings, grease): added to this buyer's latest apron order there (addons.js).
  const extrasOnly = !aprons.length && !items.length;
  // With one apron, a height or weight given only in the buyer's note is that apron's.
  const note = detailsIn(r.message_from_buyer);
  if (aprons.length === 1) { aprons[0].height = aprons[0].height || note.height || null; aprons[0].weight = aprons[0].weight || note.weight || null; }
  // The phone and email: Etsy's own (the email, when Etsy shares it), else what the buyer typed.
  const typed = [r.message_from_buyer].concat((r.transactions || []).map((tr) => optionsOf(tr).filter((o) => /personali/i.test(o.name)).map((o) => o.value).join(' / ')))
    .map(detailsIn);
  const phone = (typed.find((d) => d.phone) || {}).phone || '', email = String(r.buyer_email || '') || (typed.find((d) => d.email) || {}).email || '';
  const notes = [r.message_from_buyer && 'Buyer\'s note on Etsy: ' + r.message_from_buyer,
    skipped.length && 'Also in this Etsy order (not sent): ' + skipped.join('; ')].filter(Boolean).join('\n').slice(0, 2000);
  const order = { orderId: receipt, shop: 'etsy', paymentStatus: 'PAID', receivedAt: new Date((r.created_timestamp || Date.now() / 1000) * 1000).toISOString(),
    shipTo: { name: String(r.name || '').slice(0, 120), street: [r.first_line, r.second_line].filter(Boolean).join(', ').slice(0, 240),
      city: String(r.city || '').slice(0, 120), state: String(r.state || '').slice(0, 80), postal: String(r.zip || '').slice(0, 30),
      country: String(r.country_iso || '').slice(0, 4), phone: phone.slice(0, 40), email: email.slice(0, 160) },
    notes, items: [], extras: [], direct: { aprons, items, extras } };
  // The Etsy buyer, so extras they buy later on their own find this order.
  if (r.buyer_user_id) order.buyer = 'etsy:' + r.buyer_user_id;
  return { order, skipped, extrasOnly };
}

/* ---------- 3. Reading new orders, and the owner's page ---------- */

const receiptsPath = (since, limit) => '/shops/' + SHOP_ID + '/receipts?was_paid=true&was_canceled=false&limit=' + limit +
  (since ? '&min_created=' + since : '') + '&sort_on=created&sort_order=desc';

// Every 15 minutes: the paid orders made since the shop was connected, each sent once.
export async function pollEtsy(env, sendOrder, log) {
  if (env.ETSY_AUTO !== '1' || !keyOf(env).client) return;
  const auth = await env.DESIGNS.get('etsy:auth', 'json');
  if (!auth || !auth.refresh) return;
  const res = await etsyGet(env, receiptsPath(auth.since - 60, 25), log);
  if (res.status !== 200) { if (res.status !== 401) await log(env, 'etsy-error', { where: 'orders', status: res.status, error: res.error }); return; }
  // Oldest first, so an apron order is in before extras the same buyer bought after it.
  const list = ((res.data && res.data.results) || []).slice().sort((a, b) => (a.created_timestamp || 0) - (b.created_timestamp || 0));
  for (const r of list) {
    const id = 'etsy-' + r.receipt_id;
    if ((r.created_timestamp || 0) < auth.since - 60) continue;   // made before the shop was connected
    if (await env.DESIGNS.get('etsy:seen:' + r.receipt_id)) continue;
    await env.DESIGNS.put('etsy:seen:' + r.receipt_id, '1', { expirationTtl: 400 * DAY });
    const { order, skipped } = etsyOrder(r);
    if (!order) { await log(env, 'etsy-skipped', { orderId: id, items: skipped }); continue; }
    await env.DESIGNS.put('order:' + id, JSON.stringify(order), { expirationTtl: 60 * DAY });
    await sendOrder(env, id, {});
  }
}

// &etsy=list | &etsy=<receipt id> [&live=1] [&again=1]
export async function etsyAdmin(env, url, sendOrder, log) {
  const which = url.searchParams.get('etsy');
  const auth = await env.DESIGNS.get('etsy:auth', 'json');
  const status = { connected: !!(auth && auth.refresh), auto: env.ETSY_AUTO === '1', since: auth && auth.since ? new Date(auth.since * 1000).toISOString() : null,
    connect: (env.WORKER_URL || '') + '/etsy/connect?key=<your admin key>', lost: auth && auth.lost || undefined };
  if (!status.connected) return Object.assign(status, { error: 'Etsy is not connected yet: open the connect link.' });
  if (which === 'list' || which === '') {
    const res = await etsyGet(env, receiptsPath(0, 10), log);
    if (res.status !== 200) return Object.assign(status, { error: res.error, httpStatus: res.status });
    const orders = await Promise.all(((res.data && res.data.results) || []).map(async (r) => ({
      receipt: String(r.receipt_id), paidOn: new Date((r.created_timestamp || 0) * 1000).toISOString().slice(0, 10), country: r.country_iso,
      items: (r.transactions || []).map((t) => ({ title: String(t.title || '').slice(0, 90), qty: t.quantity, goesAs: kindOf(t.title) || 'not sent' })),
      sent: !!(await env.DESIGNS.get('sent:etsy-' + r.receipt_id)) })));
    return Object.assign(status, { tip: 'Add &etsy=<receipt> to see one as Juan Miguel would get it (nothing is created), then &live=1 to send it.', orders });
  }
  if (!/^\d{4,15}$/.test(which)) return { error: 'etsy=list, or etsy=<the Etsy order (receipt) number>' };
  const res = await etsyGet(env, '/shops/' + SHOP_ID + '/receipts/' + which, log);
  if (res.status !== 200) return { error: res.error, httpStatus: res.status };
  const { order, skipped } = etsyOrder(res.data);
  if (!order) return { receipt: which, error: 'Nothing in this order is made at MarketCenter.', items: skipped };
  const id = 'etsy-' + which, live = url.searchParams.get('live') === '1';
  await env.DESIGNS.put('order:' + id, JSON.stringify(order), { expirationTtl: 60 * DAY });
  if (live) await env.DESIGNS.put('etsy:seen:' + which, '1', { expirationTtl: 400 * DAY });
  const out = await sendOrder(env, id, { live, dryRun: !live, again: url.searchParams.get('again') === '1', v2: true });
  // What was sent (without the address), so the owner can see it as MarketCenter gets it.
  out.sentAs = { aprons: order.direct.aprons, items: order.direct.items, extras: order.direct.extras, notes: order.notes, shipTo: order.shipTo.country,
    phone: order.shipTo.phone ? 'found' : 'none', email: order.shipTo.email ? 'found' : 'none' };
  return out;
}

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function page(title, text, status) {
  return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) +
    '</title><body style="font:18px/1.5 system-ui,sans-serif;max-width:34em;margin:3em auto;padding:0 16px"><h1>' + esc(title) + '</h1><p>' + text + '</p>',
    { status: status || 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
