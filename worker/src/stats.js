// Our own visitor count, without cookies (see worker/README.md, "Visitor count").
//
// POST /hit    The website (site/assets/js/analytics.js, count()) sends one small note per page view and per step
//              towards an order: { e: step, p: page path, r: the site that sent the visitor (host only),
//              s: utm_source, m: utm_medium, n: 1 when the visitor has just arrived }. Steps: view, design, cart,
//              checkout, paid, contact. Nothing identifies the visitor: no cookie, no IP address, no device id is
//              kept; robots are left out by their browser name.
//              With 'paid' the website also sends the order number (o) and where that visit began: vr (the sending
//              site's host), vs/vm (utm_source/utm_medium), vp (the first page), or vu: 1 when it isn't known. Kept
//              once per order number in the "orders" table, so the owner sees each order with its source.
// /admin?key=ADMIN_KEY&stats=14  The owner's table: the last 14 days (up to 90).
//
// The counts live in a Durable Object with its own SQLite storage (free plan), not in the KV namespace, so a busy
// day or a flood of fake hits can never use up the KV writes the orders need.

import { DurableObject } from 'cloudflare:workers';

const STEPS = ['view', 'design', 'cart', 'checkout', 'paid', 'contact'];
const BOT = /bot|crawl|spider|slurp|scrap|headless|preview|lighthouse|pagespeed|python|curl|wget|httpclient|node-fetch|axios|go-http|java\//i;
// Where a visitor came from, by the sending site's name.
const SOURCES = [
  [/(^|\.)google\./, 'google'], [/(^|\.)bing\.com$/, 'bing'], [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
  [/(^|\.)yahoo\./, 'yahoo'], [/(^|\.)(chatgpt\.com|openai\.com)$/, 'chatgpt'], [/(^|\.)perplexity\.ai$/, 'perplexity'],
  [/(^|\.)(copilot\.microsoft\.com|copilot\.com)$/, 'copilot'], [/(^|\.)gemini\.google\.com$/, 'gemini'],
  [/(^|\.)claude\.ai$/, 'claude'], [/(^|\.)instagram\.com$/, 'instagram'], [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'facebook'],
  [/(^|\.)etsy\.com$/, 'etsy'], [/(^|\.)reddit\.com$/, 'reddit'], [/(^|\.)(pinterest\.[a-z.]+|pin\.it)$/, 'pinterest'],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'x'], [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'], [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)youtube\.com$/, 'youtube']
];

const clean = (v, max) => String(v || '').toLowerCase().replace(/[^a-z0-9._\/-]/g, '').slice(0, max);

function sourceOf(body) {
  const s = clean(body.s, 30);
  if (s) return s;
  const host = clean(body.r, 60).replace(/^www\./, '');
  if (!host) return 'direct';
  for (const [re, name] of SOURCES) if (re.test(host)) return name;
  return host;
}
// "Large knife case", "2 x Simple apron + Bottle opener": short enough for a table or an email subject.
export function productLine(products) {
  return (products || []).map((p) => `${p.qty > 1 ? p.qty + ' x ' : ''}${shortName(p.name)}${p.size ? ' (' + String(p.size).replace(/:.*$/, '') + ')' : ''}`).join(' + ');
}
function shortName(n) {
  return String(n || '').replace(/^(Personali[sz]ed|Custom|Engraved)\s+/i, '').replace(/\s+for\s+.*$/i, '').replace(/\s*[-|,].*$/, '').trim() || 'product';
}
export const ukTime = (iso) => { try { return new Date(iso).toLocaleString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return iso; } };
function deviceOf(ua) {
  if (/iPad|Tablet/i.test(ua)) return 'tablet';
  return /Mobi|Android|iPhone/i.test(ua) ? 'mobile' : 'desktop';
}

export async function hit(req, env, allowed) {
  // A beacon needs no answer; the headers only let the website read it if it ever wants to.
  const headers = allowed || {};
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: Object.assign({ 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' }, headers) });
  if (req.method !== 'POST' || !allowed || !env.STATS) return new Response(null, { status: 204, headers });
  const ua = req.headers.get('User-Agent') || '';
  if (!ua || BOT.test(ua)) return new Response(null, { status: 204, headers });
  try {
    const text = await req.text();
    if (text.length > 1000) return new Response(null, { status: 204, headers });
    const body = JSON.parse(text);
    const step = STEPS.includes(body.e) ? body.e : null;
    if (!step) return new Response(null, { status: 204, headers });
    const page = clean(body.p, 80) || '/';
    const rows = [['step', step]];
    if (step === 'view') {
      rows.push(['page', page]);
      if (body.n) {
        rows.push(['step', 'visit'], ['source', sourceOf(body)], ['landing', page], ['device', deviceOf(ua)]);
        const medium = clean(body.m, 20);
        if (medium) rows.push(['medium', medium]);
      }
    }
    const day = new Date().toISOString().slice(0, 10);
    const stats = env.STATS.get(env.STATS.idFromName('all'));
    await stats.add(day, rows);
    const order = String(body.o || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 24);
    if (step === 'paid' && order) {
      const source = body.vu ? 'unknown' : sourceOf({ s: body.vs, r: body.vr });
      await stats.addOrder(order, new Date().toISOString(), source, clean(body.vm, 20), clean(body.vp, 80), deviceOf(ua));
    }
  } catch (e) {
    // A bad or failed count is dropped quietly: it must never write to the order log.
  }
  return new Response(null, { status: 204, headers });
}

export async function statsPage(env, days) {
  if (!env.STATS) return new Response('No STATS binding.', { status: 500 });
  days = Math.max(1, Math.min(90, days || 14));
  const since = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
  const stub = env.STATS.get(env.STATS.idFromName('all'));
  const rows = await stub.report(since);
  const orders = (await stub.sales(since, { withOld: true })).filter((o) => !o.owner);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const byDay = {};
  const totals = {};
  for (const r of rows) {
    if (r.kind === 'step') (byDay[r.day] ||= {})[r.key] = r.n;
    else ((totals[r.kind] ||= {})[r.key] = (totals[r.kind][r.key] || 0) + r.n);
  }
  const cols = ['visit', 'view', 'design', 'cart', 'checkout', 'paid', 'contact'];
  const names = { visit: 'Visits', view: 'Page views', design: 'Designed', cart: 'Added to cart', checkout: 'Checkout', paid: 'Paid', contact: 'Contacted us' };
  const dayList = Object.keys(byDay).sort().reverse();
  const sum = (k) => dayList.reduce((t, d) => t + (byDay[d][k] || 0), 0);
  const top = (kind, title) => {
    const list = Object.entries(totals[kind] || {}).sort((a, b) => b[1] - a[1]).slice(0, 15);
    return `<h2>${title}</h2>${list.length ? `<table>${list.map(([k, n]) => `<tr><td>${esc(k)}</td><td>${n}</td></tr>`).join('')}</table>` : '<p>None yet.</p>'}`;
  };
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Visitors, last ${days} days</title>
<style>body{font:15px/1.45 system-ui,sans-serif;margin:16px;color:#1c1714;background:#f6f0e7}table{border-collapse:collapse;margin:0 0 18px;background:#fff}
td,th{border:1px solid #ddd;padding:5px 8px;text-align:right}td:first-child,th:first-child{text-align:left}h1{font-size:20px}h2{font-size:16px;margin:18px 0 6px}.wrap{overflow-x:auto}</style>
<h1>Visitors, last ${days} days</h1>
<h2>Orders and where they came from</h2>
${orders.length ? `<div class="wrap"><table><tr><th>Order</th><th>Time (UK)</th><th>What</th><th>Value</th><th>Came from</th><th>Campaign medium</th><th>First page they saw</th><th>Device</th></tr>
${orders.map((o) => `<tr><td>#${esc(o.id)}</td><td>${esc(ukTime(o.ts))}</td><td>${esc(productLine(o.products))}</td><td>${o.total ? '$' + Math.round(o.total) : ''}</td><td>${esc(o.source || 'not counted')}</td><td>${esc(o.medium || '')}</td><td>${esc(o.landing || '')}</td><td>${esc(o.device || '')}</td></tr>`).join('\n')}</table></div>
<p>Where the visit in which they ordered began. "direct" means they typed the address, used a bookmark, or came from an app that hides it (ChatGPT's app often does). "unknown": the browser didn't keep it. "not counted": the buyer's browser blocked the count. Orders before 8 Dec 2026 show Ecwid's internal number and no products.</p>` : '<p>None yet (orders are listed from 3 Dec 2026).</p>'}
<p>Everyone who visited, whether or not they allowed cookies (robots and your own browser left out). Each step is counted once per page.</p>
<div class="wrap"><table><tr><th>Day</th>${cols.map((c) => `<th>${names[c]}</th>`).join('')}</tr>
${dayList.map((d) => `<tr><td>${d}</td>${cols.map((c) => `<td>${byDay[d][c] || 0}</td>`).join('')}</tr>`).join('\n')}
<tr><th>Total</th>${cols.map((c) => `<th>${sum(c)}</th>`).join('')}</tr></table></div>
${top('source', 'Where visitors came from')}${top('landing', 'First page they saw')}${top('page', 'Most viewed pages')}${top('device', 'Device')}${top('medium', 'Campaign medium (utm_medium)')}`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

export class Stats extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS counts (day TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind, key))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, ts TEXT NOT NULL, source TEXT NOT NULL, medium TEXT, landing TEXT, device TEXT)');
    // Each website order as the shop page sent it to POST /order (insights.js): the Ecwid order number the owner sees,
    // the number the visitor count got with "paid" (count_id, to find where the buyer came from), what was bought,
    // its value and the delivery country. No name, email, address or phone.
    this.sql.exec('CREATE TABLE IF NOT EXISTS sales (id TEXT PRIMARY KEY, count_id TEXT, ts TEXT NOT NULL, total REAL, products TEXT, country TEXT, paid INTEGER, owner INTEGER, emailed INTEGER NOT NULL DEFAULT 0)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)');
    // Rate limits (index.js limited()): how many requests each bucket ("order:<ip hash>:<hour>", "design:day:<day>"...)
    // has had. Kept here, not in KV, so a flood of requests can't use up the KV writes the orders need.
    this.sql.exec('CREATE TABLE IF NOT EXISTS rate (bucket TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)');
    // Designs and open checkouts (records.js): JSON text v under key k, gone after exp (ms).
    this.sql.exec('CREATE TABLE IF NOT EXISTS rec (k TEXT PRIMARY KEY, v TEXT NOT NULL, exp INTEGER NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS rec_exp ON rec (exp)');
  }
  recGet(k) {
    const row = this.sql.exec('SELECT v FROM rec WHERE k = ? AND exp > ?', k, Date.now()).toArray()[0];
    return row ? row.v : null;
  }
  recPut(k, v, exp) {
    if (Math.random() < 0.05) this.sql.exec('DELETE FROM rec WHERE exp < ?', Date.now());
    this.sql.exec('INSERT INTO rec (k, v, exp) VALUES (?, ?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v, exp = excluded.exp', k, v, exp);
  }
  recDelete(k) {
    this.sql.exec('DELETE FROM rec WHERE k = ?', k);
  }
  recLatest(prefix, n) {
    return this.sql.exec('SELECT k, v FROM rec WHERE k >= ? AND k < ? AND exp > ? ORDER BY k DESC LIMIT ?', prefix, prefix + '\uffff', Date.now(), n).toArray();
  }
  // One more request in this bucket: true while it's within the limit. The bucket ends at `until` (ms).
  allow(bucket, limit, until) {
    const now = Date.now();
    if (Math.random() < 0.02) this.sql.exec('DELETE FROM rate WHERE until < ?', now);
    const row = this.sql.exec('SELECT n, until FROM rate WHERE bucket = ?', bucket).toArray()[0];
    if (!row || row.until < now) {
      this.sql.exec('INSERT INTO rate (bucket, n, until) VALUES (?, 1, ?) ON CONFLICT (bucket) DO UPDATE SET n = 1, until = excluded.until', bucket, until);
      return true;
    }
    if (row.n >= limit) return false;
    this.sql.exec('UPDATE rate SET n = n + 1 WHERE bucket = ?', bucket);
    return true;
  }
  // How many requests this bucket has had so far (0 once it has ended).
  count(bucket) {
    const row = this.sql.exec('SELECT n, until FROM rate WHERE bucket = ?', bucket).toArray()[0];
    return row && row.until >= Date.now() ? row.n : 0;
  }
  addSale(o) {
    // The first report wins (a reload of the thank-you page sends it again).
    this.sql.exec('INSERT OR IGNORE INTO sales (id, count_id, ts, total, products, country, paid, owner) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      o.id, o.countId, o.ts, o.total, JSON.stringify(o.products || []), o.country, o.paid ? 1 : 0, o.owner ? 1 : 0);
  }
  // Orders with where their buyer came from (null until the "paid" count arrives), newest first. Orders counted
  // before sales were kept (3-7 Dec 2026) come from the orders table alone.
  sales(since, opts) {
    const rows = this.sql.exec(`SELECT s.id, s.count_id, s.ts, s.total, s.products, s.country, s.paid, s.owner, s.emailed,
      o.source, o.medium, o.landing, o.device FROM sales s LEFT JOIN orders o ON o.id = s.count_id
      WHERE s.ts >= ? ${opts && opts.unsent ? 'AND s.emailed = 0' : ''} ORDER BY s.ts DESC LIMIT 300`, since).toArray();
    for (const r of rows) { try { r.products = JSON.parse(r.products || '[]'); } catch (e) { r.products = []; } }
    if (opts && opts.withOld) {
      const known = new Set(rows.map((r) => r.count_id));
      for (const o of this.orders(since)) if (!known.has(o.id)) rows.push(Object.assign({ products: [], count_id: o.id }, o));
      rows.sort((a, b) => (a.ts < b.ts ? 1 : -1));
    }
    return rows;
  }
  markEmailed(id) { this.sql.exec('UPDATE sales SET emailed = 1 WHERE id = ?', id); }
  getMeta(k) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]; return r ? r.v : null; }
  setMeta(k, v) { this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, String(v)); }
  add(day, rows) {
    for (const [kind, key] of rows) {
      this.sql.exec('INSERT INTO counts (day, kind, key, n) VALUES (?, ?, ?, 1) ON CONFLICT (day, kind, key) DO UPDATE SET n = n + 1', day, kind, key);
    }
  }
  addOrder(id, ts, source, medium, landing, device) {
    // First report wins: a second "paid" for the same order number (another tab, a reload) changes nothing.
    this.sql.exec('INSERT OR IGNORE INTO orders (id, ts, source, medium, landing, device) VALUES (?, ?, ?, ?, ?, ?)', id, ts, source, medium, landing, device);
  }
  orders(since) {
    return this.sql.exec('SELECT id, ts, source, medium, landing, device FROM orders WHERE ts >= ? ORDER BY ts DESC LIMIT 200', since).toArray();
  }
  report(since) {
    // Counts older than 400 days are dropped; the owner's table looks back 90 days at most.
    const cutoff = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
    this.sql.exec('DELETE FROM counts WHERE day < ?', cutoff);
    this.sql.exec('DELETE FROM orders WHERE ts < ?', cutoff);
    this.sql.exec('DELETE FROM sales WHERE ts < ?', cutoff);
    return this.sql.exec('SELECT day, kind, key, n FROM counts WHERE day >= ? ORDER BY day', since).toArray();
  }
}
