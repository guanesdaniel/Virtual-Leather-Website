// Extras bought on their own (bottle opener, wings, grease), after an order: MarketCenter's "extras de una compra
// aparte" (brief of 10 Dec 2026; since 28 Dec any product: apron, duffle, backpack, knife roll). They're added to that
// buyer's most recent order that went in through
// pedido-web, with POST /api/distribuidor/extras/<MarketCenter's id for that order>.
//
// - The buyer: the Etsy buyer's id, or for the website a hash of the checkout email (the email itself isn't kept here).
// - Each order sent live through pedido-web is remembered as that buyer's latest ("buyer:<key>", 120 days), so a
//   later order replaces it and extras always go to the newest one.
// - MarketCenter takes them until that order is finished (photo taken, being packed). When they can't be added
//   (no earlier order of ours, already finished or shipped, cancelled…), the owner gets an email to add them by hand.
// - EXTRAS_LIVE = "0" only has MarketCenter check them (dryRun), and nothing is emailed; otherwise they're added for real.
// - Until MarketCenter publishes the route it answers 404 without its "pedido" error: retried every 15 minutes for
//   about 5 hours, then the owner is emailed, so nothing waits unseen.

const DAY = 86400;
const RETRY = [0, 413, 415, 429, 500, 502, 503, 504];

export async function webBuyer(email) {
  const e = String(email || '').trim().toLowerCase();
  if (!/@/.test(e)) return '';
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('vl-buyer:' + e));
  return 'web:' + [...new Uint8Array(b)].slice(0, 16).map((x) => x.toString(16).padStart(2, '0')).join('');
}

// After an order went in live: it's now this buyer's latest.
export async function rememberOrder(env, order, orderId) {
  if (!order.buyer) return;
  await env.DESIGNS.put('buyer:' + order.buyer, JSON.stringify({ orderId, at: new Date().toISOString() }), { expirationTtl: 120 * DAY });
}

// MarketCenter's ids in a pedido-web answer: one per piece in pedidos[] (v1: per apron); otherwise the order's own id.
export function mcIds(reply) {
  if (!reply || typeof reply !== 'object') return [];
  const out = [];
  const add = (v) => { if ((typeof v === 'string' || typeof v === 'number') && String(v) && !out.includes(String(v))) out.push(String(v)); };
  (Array.isArray(reply.pedidos) ? reply.pedidos : []).forEach((p) => add(p && p.id));
  if (reply.pedido && typeof reply.pedido === 'object') add(reply.pedido.id);
  add(reply.id);
  return out;
}

// Why extras couldn't be added, for the owner's email.
const WHY = {
  none: 'this buyer has no earlier order that went to the portal automatically (it may have been entered by hand)',
  terminado: 'their earlier order is already finished and being packed',
  despachado: 'their earlier order has already been shipped',
  retirado: 'their earlier order was withdrawn', rechazado: 'their earlier order was rejected', cancelado: 'their earlier order was cancelled',
  ref: 'this purchase was already added to a different order', tope: 'their earlier order already has 20 add-ons',
  pedido: 'the portal can\'t find their earlier order', producto: 'the portal wouldn\'t take extras on their earlier order',
  noid: 'the portal\'s id for their earlier order wasn\'t kept', busy: 'the portal stayed busy for several hours'
};
const words = (x) => (x.qty > 1 ? x.qty + ' x ' : '') + ({ opener: 'bottle opener', wings: 'leather wings', grease: 'leather grease' }[x.kind] || x.kind) +
  (x.color ? ' (' + ({ tan: 'light brown', brown: 'dark brown' }[x.color] || x.color) + ')' : '');

// opts: { dryRun, again }. Returns what happened, like sendOrder does.
export async function sendExtras(env, orderId, order, extras, opts, deps) {
  const { log, sendMail } = deps;
  const live = !opts.dryRun && env.EXTRAS_LIVE !== '0';
  const shop = order.shop || 'ecwid';
  const lines = extras.slice(0, 6).map((x) => Object.assign({ kind: x.kind }, x.kind !== 'grease' && x.color ? { color: x.color } : {}, { qty: x.qty }));
  const out = { orderId, extrasOnly: true, live, extras: lines, results: [] };
  if (extras.length > 6) out.tooMany = extras.length - 6;
  if (live && !opts.again && await env.DESIGNS.get('sent:' + orderId)) return Object.assign(out, { already: true });

  const fail = async (why) => {
    out.notAdded = why;
    if (live) {
      await env.DESIGNS.put('sent:' + orderId, JSON.stringify({ at: new Date().toISOString(), notAdded: why }), { expirationTtl: 400 * DAY });
      await env.DESIGNS.delete('pending:' + orderId);
      await tellOwner(env, sendMail, order, lines, WHY[why] || 'the portal answered "' + why + '"', log);
    }
    await log(env, live ? 'extras-not-added' : 'extras-check', out);
    return out;
  };

  const latest = order.buyer && await env.DESIGNS.get('buyer:' + order.buyer, 'json');
  if (!latest) return fail('none');
  out.addTo = latest.orderId;
  const sent = await env.DESIGNS.get('sent:' + latest.orderId, 'json');
  const ids = [].concat(...((sent && sent.results) || []).map((r) => mcIds(r.reply)));
  if (!ids.length) return fail('noid');

  const base = String(env.MC_URL || '').replace(/pedido-web\/?$/, 'extras/');
  let retry = false;
  // An order can have several ids (v1: one per apron): try them in turn (the first one normally takes it).
  for (const id of ids.slice(0, 4)) {
    const body = { ref: String(order.orderId || orderId).slice(0, 60), shop, extras: lines, dryRun: !live };
    let res;
    try {
      const r = await fetch(base + encodeURIComponent(id), { method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-mc-dist-web': env.MC_STORE_KEY || '' }, body: JSON.stringify(body) });
      let reply = null;
      try { reply = await r.json(); } catch (e) { reply = null; }
      res = { status: r.status, reply };
    } catch (e) { res = { status: 0, reply: String(e.message || e) }; }
    out.results.push({ id, status: res.status, reply: res.reply });
    const err = res.reply && res.reply.error;
    if (res.status === 200) {
      if (live) {
        await env.DESIGNS.put('sent:' + orderId, JSON.stringify({ at: new Date().toISOString(), addedTo: latest.orderId, results: out.results }), { expirationTtl: 400 * DAY });
        await env.DESIGNS.delete('pending:' + orderId);
      }
      out.added = true;
      await log(env, live ? 'extras-added' : 'extras-check', out);
      return out;
    }
    if (res.status === 409 && err === 'producto') continue;            // that id won't take extras: try the next
    // Busy, or a 404 that isn't MarketCenter's own "pedido" answer (its extras route not published yet): try again later.
    if (RETRY.includes(res.status) || (res.status === 409 && err === 'cambio') || (res.status === 404 && err !== 'pedido')) { retry = true; break; }
    return fail(err || String(res.status));
  }
  if (!retry) return fail('producto');
  if (live) {
    const p = (await env.DESIGNS.get('pending:' + orderId, 'json')) || { tries: 0 };
    p.tries += 1;
    if (p.tries < 20) await env.DESIGNS.put('pending:' + orderId, JSON.stringify(p), { expirationTtl: 7 * DAY });
    else { await env.DESIGNS.delete('pending:' + orderId); return fail('busy'); }
    out.willRetry = true;
  }
  await log(env, live ? 'extras-retry' : 'extras-check', out);
  return out;
}

async function tellOwner(env, sendMail, order, lines, why, log) {
  if (!env.OWNER_EMAIL || !env.SMTP2GO_API_KEY) return;
  const where = order.shop === 'etsy' ? 'Etsy order ' + order.orderId : 'website order ' + order.orderId;
  const what = lines.map(words).join(', ');
  const text = `Please add this by hand in Juan Miguel's portal: ${what}, from ${where}.\n\n` +
    `It couldn't be added to the buyer's earlier order automatically because ${why}.\n`;
  const html = '<p>Please add this by hand in Juan Miguel\'s portal: <b>' + esc(what) + '</b>, from ' + esc(where) + '.</p><p>It couldn\'t be added to the buyer\'s earlier order automatically because ' + esc(why) + '.</p>';
  const res = await sendMail(env, env.OWNER_EMAIL, 'Add by hand: ' + what + ' (' + where + ')', text, html);
  if (!res.ok) await log(env, 'error', { where: 'extras email', orderId: order.orderId, error: res.error });
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
