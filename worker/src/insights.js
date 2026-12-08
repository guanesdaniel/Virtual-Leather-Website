// Order insights for the owner (see worker/README.md, "Order emails and the weekly summary").
//
// 1. POST /order (index.js) keeps each website order in the visitor count's Durable Object (stats.js, table
//    "sales"): the Ecwid order number, what was bought, its value and the delivery country. No name, email, address
//    or phone. The shop page also sends the number the visitor count got with "paid" (countId), so the order is
//    matched with where the buyer came from (the "orders" table).
// 2. Every 15 minutes (the cron): each new order, once its "paid" count is in (or after an hour without one), is
//    emailed to OWNER_EMAIL: what was bought, where the buyer came from, their first page, phone or computer, and
//    this month's orders by source so far.
// 3. Monday morning (08:00 UK): a weekly summary of the last 7 days next to the 7 before: orders, visits by source,
//    first pages, the steps from visit to paid, and a few plain notes on what changed and what to look at.
// The owner's own test orders (his browser marked with ?me=on) are left out of both.

import { productLine, ukTime } from './stats.js';
import { sendMail } from './reviews.js';

const AI = ['chatgpt', 'perplexity', 'copilot', 'gemini', 'claude'];
const SOCIAL = ['instagram', 'facebook', 'pinterest', 'reddit', 'tiktok', 'youtube', 'x', 'whatsapp'];
const SEARCH = ['google', 'bing', 'duckduckgo', 'yahoo'];
const WAIT_MIN = 5, GIVE_UP_MIN = 60;

const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => '$' + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const stub = (env) => env.STATS.get(env.STATS.idFromName('all'));

export function sourceName(src) {
  const n = { chatgpt: 'ChatGPT', google: 'Google', bing: 'Bing', perplexity: 'Perplexity', copilot: 'Copilot', gemini: 'Gemini',
    claude: 'Claude', instagram: 'Instagram', facebook: 'Facebook', pinterest: 'Pinterest', reddit: 'Reddit', etsy: 'Etsy',
    whatsapp: 'WhatsApp', direct: 'direct (typed in, a bookmark, or an app that hides it, often the ChatGPT app)', unknown: 'not known' };
  return src ? n[src] || src : 'not counted (the browser blocked the count)';
}
const shortSource = (src) => src ? (src === 'direct' ? 'direct' : sourceName(src)) : 'not counted';

/* ---------- 1. From POST /order ---------- */

export async function noteSale(env, orderId, b) {
  if (!env.STATS) return;
  const products = [];
  for (const p of (Array.isArray(b.products) ? b.products : []).slice(0, 20)) {
    if (!p) continue;
    products.push({ name: s(p.name, 120) || 'product', qty: Math.max(1, Math.min(500, Number(p.qty) || 1)), size: s(p.size, 40) || undefined });
  }
  const status = s(b.paymentStatus, 30).toUpperCase();
  const countId = String(b.countId || orderId).replace(/[^A-Za-z0-9-]/g, '').slice(0, 24);
  await stub(env).addSale({ id: orderId, countId, ts: new Date().toISOString(), total: Math.max(0, Number(b.total) || 0),
    products, country: s((b.shipTo || {}).country, 4).toUpperCase(), paid: status === 'PAID' || status === 'ACCEPTED', owner: !!b.owner });
}

/* ---------- 2 and 3. The cron ---------- */

export async function runInsights(env, scheduledTime, log) {
  if (!env.STATS || !env.OWNER_EMAIL || !env.SMTP2GO_API_KEY || env.ORDER_EMAILS === '0') return;
  await orderEmails(env, scheduledTime, log);
  const uk = ukParts(scheduledTime);
  if (uk.weekday === 'Mon' && uk.hour === 8) await weekly(env, scheduledTime, log);
}

function ukParts(t) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
  const parts = Object.fromEntries(f.formatToParts(new Date(t)).map((p) => [p.type, p.value]));
  return { weekday: parts.weekday, hour: Number(parts.hour) };
}

async function orderEmails(env, now, log) {
  const st = stub(env);
  const since = new Date(now - 3 * 86400000).toISOString();
  const waiting = await st.sales(since, { unsent: true });
  for (const o of waiting.reverse()) {
    const age = (now - Date.parse(o.ts)) / 60000;
    if (o.owner) { await st.markEmailed(o.id); continue; }
    if (age < WAIT_MIN || (!o.source && age < GIVE_UP_MIN)) continue;
    const monthStart = new Date(new Date(now).toISOString().slice(0, 8) + '01T00:00:00Z').toISOString();
    const month = (await st.sales(monthStart)).filter((x) => !x.owner);
    const m = orderEmail(o, month);
    const res = await sendMail(env, env.OWNER_EMAIL, m.subject, m.text, m.html);
    // Marked even when the email fails, so one bad order never blocks the rest or sends twice; the log says so.
    await st.markEmailed(o.id);
    await log(env, res.ok ? 'order-email' : 'order-email-failed', { orderId: o.id, error: res.error || undefined });
  }
}

export function orderEmail(o, month) {
  const what = productLine(o.products) || 'an order';
  const subject = `New order #${o.id} ${money(o.total)}: ${what}, from ${shortSource(o.source)}`;
  const lines = [
    `New website order #${o.id}${o.paid ? '' : ' (awaiting payment)'}, ${ukTime(o.ts)} UK time.`,
    '',
    `What: ${what}`,
    `Value: ${money(o.total)}${o.country ? ` · ships to ${o.country}` : ''}`,
    `Came from: ${sourceName(o.source)}${o.medium ? ` (${o.medium})` : ''}`,
    `First page they saw: ${o.landing || 'not known'}`,
    `Device: ${o.device || 'not known'}`,
    '',
    hint(o)
  ];
  const bySource = {};
  let value = 0;
  for (const x of month) { const k = shortSource(x.source); bySource[k] = (bySource[k] || 0) + 1; value += Number(x.total) || 0; }
  lines.push('', `This month so far: ${month.length} website order${month.length === 1 ? '' : 's'}, ${money(value)}. By source: ` +
    Object.entries(bySource).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') + '.');
  lines.push('', 'Your counter page (admin link with your password, &stats=30) lists every order with its source.');
  const text = lines.join('\n');
  return { subject, text, html: pre(text) };
}

// One plain sentence on what this order says about where sales come from.
function hint(o) {
  const src = o.source, page = o.landing || '';
  if (AI.includes(src)) return `${sourceName(src)} sent this buyer: AI assistants are recommending the shop. Keep product pages full of clear facts (sizes, leather, delivery times).`;
  if (SEARCH.includes(src)) return `Found through ${sourceName(src)} search${page && page !== '/' ? `, straight onto ${page}` : ''}: that page ranks for something buyers search for.`;
  if (SOCIAL.includes(src)) return `${sourceName(src)} brought a sale: that post or link is worth repeating.`;
  if (src === 'etsy') return 'Came over from Etsy: Etsy shoppers are finding the website.';
  if (src === 'direct' && page && page !== '/') return `They opened ${page} directly, with no site in between: usually the ChatGPT app, a shared link or a saved page.`;
  if (src === 'direct') return 'They typed the address or used a bookmark or app link: a returning or recommended customer.';
  if (!src) return 'The buyer\'s browser blocked the visitor count, so the source isn\'t known.';
  return `Came from ${src}: a site that links to us.`;
}

/* ---------- 3. The weekly summary ---------- */

async function weekly(env, now, log) {
  const st = stub(env);
  const today = new Date(now).toISOString().slice(0, 10);
  if (await st.getMeta('weekly') === today) return;
  await st.setMeta('weekly', today);
  const day = (n) => new Date(Date.parse(today) - n * 86400000).toISOString().slice(0, 10);
  const thisFrom = day(7), lastFrom = day(14);
  const rows = (await st.report(lastFrom)).filter((r) => r.day < today);
  const sales = (await st.sales(lastFrom + 'T00:00:00Z')).filter((x) => !x.owner && x.ts.slice(0, 10) < today);
  const m = weeklyEmail(rows, sales, thisFrom, day(1));
  const res = await sendMail(env, env.OWNER_EMAIL, m.subject, m.text, m.html);
  await log(env, res.ok ? 'weekly-email' : 'weekly-email-failed', { error: res.error || undefined });
}

export function weeklyEmail(rows, sales, thisFrom, thisTo) {
  const W = { now: { step: {}, source: {}, landing: {} }, before: { step: {}, source: {}, landing: {} } };
  for (const r of rows) {
    const w = r.day >= thisFrom ? W.now : W.before;
    if (w[r.kind]) w[r.kind][r.key] = (w[r.kind][r.key] || 0) + r.n;
  }
  const now = sales.filter((x) => x.ts.slice(0, 10) >= thisFrom), before = sales.filter((x) => x.ts.slice(0, 10) < thisFrom);
  const sum = (list) => list.reduce((t, x) => t + (Number(x.total) || 0), 0);
  const st = (w, k) => W[w].step[k] || 0;
  const change = (a, b) => (!b ? `${a}` : a === b ? `${a} (same as the week before)` : `${a} (${a > b ? 'up' : 'down'} from ${b})`);
  const nice = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const top = (obj, n) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);
  const group = (obj, names) => names.reduce((t, k) => t + (obj[k] || 0), 0);

  const L = [];
  L.push(`Website week ${nice(thisFrom)} to ${nice(thisTo)}, compared with the 7 days before.`, '');
  L.push(`ORDERS: ${change(now.length, before.length)}, ${money(sum(now))} (week before ${money(sum(before))})`);
  for (const o of now) L.push(`  #${o.id} ${money(o.total)} ${productLine(o.products) || ''} · ${shortSource(o.source)}${o.landing ? ', landed on ' + o.landing : ''}${o.device ? ', ' + o.device : ''}`);
  L.push('', `VISITS: ${change(st('now', 'visit'), st('before', 'visit'))}`);
  for (const [k, n] of top(W.now.source, 8)) L.push(`  ${shortSource(k)}: ${change(n, W.before.source[k] || 0)}`);
  L.push('', 'FIRST PAGE THEY SAW:');
  for (const [k, n] of top(W.now.landing, 6)) L.push(`  ${k}: ${change(n, W.before.landing[k] || 0)}`);
  L.push('', `STEPS: ${st('now', 'visit')} visits > ${st('now', 'design')} designed > ${st('now', 'cart')} added to cart > ${st('now', 'checkout')} checkout > ${st('now', 'paid')} paid`);

  // Plain notes: what changed, and what to look at.
  const notes = [];
  const visits = st('now', 'visit');
  if (visits) notes.push(`Conversion: ${now.length} order${now.length === 1 ? '' : 's'} from ${visits} visits (${(now.length / visits * 100).toFixed(1)}%).`);
  const ai = group(W.now.source, AI), aiBefore = group(W.before.source, AI), search = group(W.now.source, SEARCH);
  if (ai || aiBefore) notes.push(`AI assistants (ChatGPT and others) sent ${change(ai, aiBefore)} visits; search engines ${search}. ${ai > search ? 'AI is now a bigger source than Google: keep the facts on the pages clear and current.' : ''}`.trim());
  const social = group(W.now.source, SOCIAL);
  if (visits) notes.push(`Social media sent ${social} visit${social === 1 ? '' : 's'}${social / visits < 0.05 ? ': little traffic, so sales are not coming from there yet' : ''}.`);
  const orderSources = {};
  for (const o of now) orderSources[shortSource(o.source)] = (orderSources[shortSource(o.source)] || 0) + 1;
  if (now.length) notes.push(`This week's orders came from: ${top(orderSources, 9).map(([k, n]) => `${k} ${n}`).join(', ')}.`);
  const unpaid = st('now', 'checkout') - st('now', 'paid');
  if (st('now', 'checkout') >= 3 && unpaid / st('now', 'checkout') > 0.5) notes.push(`${unpaid} of ${st('now', 'checkout')} checkouts weren't paid. Try the checkout on a phone, and check shipping and the delivery dates shown.`);
  const designed = st('now', 'design'), carted = st('now', 'cart');
  if (designed >= 5 && carted / designed < 0.3) notes.push(`${designed} visitors designed something but only ${carted} added it to the cart: the designer may be hard to finish, or the price is a surprise there.`);
  const sold = new Set(now.map((o) => o.landing).filter(Boolean));
  for (const [page, n] of top(W.now.landing, 6)) {
    if (page !== '/' && n >= 5 && !sold.has(page)) notes.push(`${n} visitors started on ${page} and none of them bought this week: look at that page's photos, price and delivery date.`);
    if (n >= 5 && (W.before.landing[page] || 0) * 2 <= n && (W.before.landing[page] || 0) < n - 3) notes.push(`${page} brought in ${n} visitors, up from ${W.before.landing[page] || 0}: something there is working.`);
  }
  if (!now.length && !visits) notes.push('No visits counted: check the website and the order Worker are running.');
  L.push('', 'NOTES:', ...notes.map((n) => '- ' + n));
  L.push('', 'Orders through Etsy aren\'t in this summary: only orders placed on virtualleather.net.');
  const text = L.join('\n');
  return { subject: `Weekly website summary: ${now.length} order${now.length === 1 ? '' : 's'}, ${money(sum(now))}, ${visits} visits`, text, html: pre(text) };
}

const pre = (text) => `<pre style="font:15px/1.5 system-ui,sans-serif;white-space:pre-wrap">${esc(text)}</pre>`;
