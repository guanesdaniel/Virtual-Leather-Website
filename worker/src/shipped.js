// "Your order is on its way": the email with the tracking number, once the workshop's portal says a website order was
// shipped (POST /shipment with event "shipped", checked by shipment.js). See worker/README.md, "Shipped emails".
//
// - The notice has no customer details: the buyer's email comes from the order itself (shoporder:<order>, or the review
//   invite for an Ecwid order).
// - Each tracking number waits HOLD_MINUTES first, so two aprons in one box, or two boxes sent together, make one email,
//   and a number corrected straight away replaces the wrong one.
// - The portal sends one notice per item, with a stable id, "shipped:<shop>:<order>:<index>". A corrected number comes as
//   a new notice whose id adds ":2", then ":3": the highest one counts, whatever order they arrive in. If the wrong
//   number was already emailed, the next email says to use the new one instead.
// - One email per tracking number, however often the portal repeats the notice, and none once it's been delivered.
// - When the buyer can't be written to (no tracking number, order not found, email refused), the owner is told.
// - SHIPPED_EMAILS: "0" sends nothing, "preview" sends each email to the owner only, "1" sends it to the buyer.
//
// Storage (KV namespace DESIGNS): shipitem:<order>:<order or part>:<index> (an item's current number and its earlier ones),
// shipwait:<order>:<tracking> while it waits,
// then shipdone:<order>:<tracking> (120 days).
import { sendMail } from './reviews.js';

const DAY = 86400;
const HOLD_MINUTES = 60;
const MAX_TRIES = 4;
const SITE = 'https://virtualleather.net';
const EXTRA_IDS = ['619483308', '688211109', '619498559'];   // bottle opener, wings, grease

const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mode = (env) => (env.SHIPPED_EMAILS === '1' ? 'live' : env.SHIPPED_EMAILS === 'preview' ? 'preview' : 'off');

// Courier codes as the portal sends them. A courier that isn't here is named without a link.
const CARRIERS = {
  fedex: { name: 'FedEx', url: 'https://www.fedex.com/fedextrack/?trknbr=' },
  dhl: { name: 'DHL', url: 'https://www.dhl.com/en/express/tracking.html?brand=DHL&AWB=' },
  ups: { name: 'UPS', url: 'https://www.ups.com/track?tracknum=' },
  usps: { name: 'USPS', url: 'https://tools.usps.com/go/TrackConfirmAction?tLabels=' }
};
const carrierOf = (code) => CARRIERS[code] || { name: code ? code[0].toUpperCase() + code.slice(1) : 'Courier', url: '' };
export const cleanTracking = (v) => { const t = String(v == null ? '' : v).replace(/[\s-]+/g, '').toUpperCase(); return /^[A-Z0-9]{6,40}$/.test(t) ? t : ''; };

/* ---------- 1. The portal's notices ---------- */

// An order of more than 4 aprons went to the portal as "<order>-2", "<order>-3"…: those parts are the same order here.
const orderNames = (orderId) => { const base = orderId.replace(/-\d{1,2}$/, ''); return base === orderId ? [orderId] : [orderId, base]; };

// The first name to greet the buyer by, only when we're sure of it; otherwise '' and the email just says "Hi,".
// A gift is often sent to someone else, so the name on the payment and the name on the parcel have to agree (an Ecwid
// order only has the parcel's). Businesses, couples, initials, single words and names not in Latin letters are left out.
const NOT_A_PERSON = /[&+@,\d\/()]|\b(and|und|et|llc|inc|ltd|limited|corp|co|company|gmbh|shop|store|studio|bbq|grill|kitchen|restaurant|cafe|catering|the|team|family|customer|guest|test|home|office)\b/i;
const TITLE = /^(mr|mrs|ms|miss|mx|dr|prof|rev|sir|sr|sra|herr|frau|mme)\.?$/i;
function firstName(full) {
  const text = s(full, 80).normalize('NFC').replace(/[’`]/g, "'");
  if (NOT_A_PERSON.test(text)) return '';
  const words = text.split(/\s+/).filter((w) => w && !TITLE.test(w));
  const first = words[0] || '';
  if (words.length < 2 || !/^\p{Script=Latin}[\p{Script=Latin}\p{M}'-]{0,18}\p{Script=Latin}$/u.test(first)) return '';
  const shouted = text === text.toUpperCase(), lower = first === first.toLowerCase();
  // "JO SMITH" could be Jo or J.O.: two letters count only as the buyer capitalized them.
  if (first.length === 2) return shouted || lower ? '' : first;
  if (!lower && first !== first.toUpperCase()) return first;
  return first.toLowerCase().replace(/(^|['-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
}
const plain = (v) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export function sureFirstName(payer, parcel) {
  const a = firstName(payer), b = firstName(parcel);
  return a && b && plain(a) === plain(b) ? a : '';
}

async function buyerOf(env, orderId) {
  for (const o of orderNames(orderId)) {
    const order = await env.DESIGNS.get('shoporder:' + o, 'json');
    if (order) {
      const to = order.shipTo || {};
      return { orderId: o, test: !!order.test, email: order.email || '', first: sureFirstName(order.payer, to.name),
        country: s(to.country, 4).toUpperCase(), state: s(to.state, 40), items: (order.lines || []).filter((l) => l.ships !== false) };
    }
    const inv = await env.DESIGNS.get('invite:' + o, 'json');
    if (inv) return { orderId: o, email: inv.email || '', first: '', country: inv.country || '', state: '',
      items: (inv.products || []).filter((p) => !EXTRA_IDS.includes(String(p.id))) };
  }
  return null;
}

// Which version of an item's tracking number a notice carries: 1, then 2, 3… for corrections (0: the id doesn't say).
function versionOf(ev) {
  const base = `shipped:${ev.shop}:${ev.orderId}:${ev.index}`, id = String(ev.id || '');
  const m = id.startsWith(base) && /^(?::(\d{1,3}))?$/.exec(id.slice(base.length));
  return m ? Number(m[1] || 1) : 0;
}

// The very first notice: the owner hears that the connection works, whichever shop it's from.
async function firstNotice(env, log, note, tracking) {
  if (!env.OWNER_EMAIL || await env.DESIGNS.get('shipped-first')) return;
  const text = `The first "shipped" notice from the workshop's portal has arrived: ${note.shop === 'etsy' ? 'Etsy' : 'website'} order ${note.orderId}, ` +
    `${tracking ? 'with' : 'WITHOUT'} its tracking number. You can tell them it works.` +
    (note.shop === 'etsy' ? '\n\nEtsy orders get no email from us, so the first preview comes with the first website order.' : '');
  const r = await sendMail(env, env.OWNER_EMAIL, 'The workshop\'s "shipped" notices are arriving', text, '<p style="font:15px/1.5 system-ui,sans-serif">' + esc(text).replace(/\n/g, '<br>') + '</p>');
  if (r.ok) await env.DESIGNS.put('shipped-first', new Date().toISOString());
  else await log(env, 'error', { where: 'first shipped notice email', error: r.error });
}

export async function handleShipped(env, ev, log) {
  const shop = s(ev.shop, 10), orderId = s(ev.orderId, 40), carrier = s(ev.carrier, 20).toLowerCase().replace(/[^a-z0-9 ]/g, '');
  const note = { orderId, shop, index: Number(ev.index) || 0, carrier };
  await firstNotice(env, log, note, cleanTracking(ev.tracking));
  // Etsy tells its own buyers.
  if (shop !== 'ecwid' || mode(env) === 'off' || !/^[A-Za-z0-9-]{1,40}$/.test(orderId)) { await log(env, 'shipped', Object.assign(note, { email: 'none' })); return note; }
  const tracking = cleanTracking(ev.tracking);
  const buyer = await buyerOf(env, orderId);
  if (buyer && buyer.test) return Object.assign(note, { email: 'none' });
  if (!tracking || !buyer || !buyer.email) {
    note.problem = !tracking ? 'no tracking number' : !buyer ? 'order not found' : 'no email on the order';
    const key = 'shipasked:' + orderId + ':' + (tracking || 'none');
    if (await env.DESIGNS.get(key)) return note;
    await env.DESIGNS.put(key, '1', { expirationTtl: 30 * DAY });
    await byHand(env, log, orderId, [{ tracking, carrier }], !tracking ? 'the portal didn\'t give a tracking number' : !buyer ? 'this order isn\'t on our list' : 'the order has no email address');
    await log(env, 'shipped', note);
    return note;
  }
  const itemKey = `shipitem:${buyer.orderId}:${orderId}:${note.index}`, version = versionOf(ev);
  const item = await env.DESIGNS.get(itemKey, 'json');
  if (item && version && item.version > version) return Object.assign(note, { email: 'older number' });
  if (!item || item.tracking !== tracking || item.version < version) {
    const old = item ? item.old.concat(item.tracking).filter((t, i, all) => t !== tracking && all.indexOf(t) === i) : [];
    await env.DESIGNS.put(itemKey, JSON.stringify({ tracking, version, old }), { expirationTtl: 120 * DAY });
  }
  const name = buyer.orderId + ':' + tracking;
  if (await env.DESIGNS.get('shipdone:' + name) || await env.DESIGNS.get('shipwait:' + name)) return Object.assign(note, { email: 'already' });
  await env.DESIGNS.put('shipwait:' + name, JSON.stringify({ orderId: buyer.orderId, tracking, carrier, at: new Date().toISOString(), tries: 0 }), { expirationTtl: 30 * DAY });
  note.email = 'waiting';
  await log(env, 'shipped', note);
  return note;
}

// Delivered already (shipment.js): a shipped email that hasn't gone yet, or a late notice, is never sent.
export async function shippedDelivered(env, orderId, trackingRaw) {
  const tracking = cleanTracking(trackingRaw);
  if (!tracking) return;
  for (const o of orderNames(orderId)) {
    const name = o + ':' + tracking;
    if (!(await env.DESIGNS.get('shipdone:' + name))) await env.DESIGNS.put('shipdone:' + name, 'delivered', { expirationTtl: 120 * DAY });
    await env.DESIGNS.delete('shipwait:' + name);
  }
}

/* ---------- 2. The emails that are due (the cron, every 15 minutes) ---------- */

export async function sendDueShipped(env, log, now = Date.now()) {
  if (mode(env) === 'off') return;
  const keys = (await env.DESIGNS.list({ prefix: 'shipwait:' })).keys.map((k) => k.name);
  if (!keys.length) return;
  const orders = {};
  for (const key of keys) {
    const p = await env.DESIGNS.get(key, 'json');
    if (p) (orders[p.orderId] = orders[p.orderId] || []).push(Object.assign(p, { key, done: key.replace('shipwait:', 'shipdone:') }));
  }
  for (const orderId of Object.keys(orders)) {
    const waiting = orders[orderId].sort((a, b) => (a.at < b.at ? -1 : 1));
    if (now - new Date(waiting[0].at).getTime() < HOLD_MINUTES * 60000) continue;
    try { await sendOne(env, log, orderId, waiting); } catch (e) { await log(env, 'error', { where: 'shipped email', orderId, error: String(e.message || e) }); }
  }
}

async function sendOne(env, log, orderId, waiting) {
  const itemKeys = (await env.DESIGNS.list({ prefix: 'shipitem:' + orderId + ':' })).keys;
  const items = (await Promise.all(itemKeys.map((k) => env.DESIGNS.get(k.name, 'json')))).filter(Boolean);
  // A number that was corrected, and that no other item still travels with.
  const wrong = (t) => items.some((x) => x.old.includes(t)) && !items.some((x) => x.tracking === t);
  const parcels = [];
  for (const p of waiting) {
    const state = await env.DESIGNS.get(p.done), replaced = wrong(p.tracking);
    if (state === 'sending') {
      // The last run stopped halfway: the buyer may have the email already, so it's not sent again by itself.
      await byHand(env, log, orderId, [p], 'the email was interrupted while it was being sent, so the buyer may or may not have it');
      await env.DESIGNS.put(p.done, 'by hand', { expirationTtl: 120 * DAY });
    }
    if (state || replaced) { await env.DESIGNS.delete(p.key); continue; }
    parcels.push(p);
  }
  if (!parcels.length) return;
  const settle = async (state) => { for (const p of parcels) { await env.DESIGNS.put(p.done, state, { expirationTtl: 120 * DAY }); await env.DESIGNS.delete(p.key); } };
  const buyer = await buyerOf(env, orderId);
  if (!buyer || !buyer.email) { await byHand(env, log, orderId, parcels, 'the buyer\'s email wasn\'t found'); return settle('by hand'); }

  // Every number here corrects one that was already emailed: the buyer is told to use the new one instead.
  let corrects = true;
  for (const p of parcels) {
    const before = items.filter((x) => x.tracking === p.tracking).flatMap((x) => x.old).filter(wrong);
    const states = await Promise.all(before.map((t) => env.DESIGNS.get(`shipdone:${orderId}:${t}`)));
    if (!states.some((x) => x === 'sent' || x === 'preview')) corrects = false;
  }
  const live = mode(env) === 'live', m = shippedEmail(buyer, parcels, corrects);
  // Marked before it goes, so a run that stops halfway can never write to the buyer twice.
  for (const p of parcels) await env.DESIGNS.put(p.done, 'sending', { expirationTtl: 120 * DAY });
  const res = live ? await sendMail(env, buyer.email, m.subject, m.text, m.html) : await sendPreview(env, m, `The buyer of order ${orderId} has NOT been sent this. To send it yourself, their address is ${buyer.email}.`);
  if (res.ok) {
    await settle(live ? 'sent' : 'preview');
  } else {
    const tries = Math.max(...parcels.map((p) => p.tries || 0)) + 1;
    if (tries >= MAX_TRIES) { await byHand(env, log, orderId, parcels, 'the email couldn\'t be sent'); await settle('by hand'); }
    else for (const p of parcels) {
      const { key, done, ...keep } = p;
      await env.DESIGNS.put(key, JSON.stringify(Object.assign(keep, { tries })), { expirationTtl: 30 * DAY });
      await env.DESIGNS.delete(done);
    }
  }
  await log(env, res.ok ? (live ? 'shipped-email' : 'shipped-preview') : 'shipped-email-failed', { orderId, parcels: parcels.length, error: res.error || undefined });
}

/* ---------- 3. The email ---------- */

// "leather apron" when the order is one apron, and so on; otherwise "order".
function itemWord(items) {
  if (items.length !== 1 || (items[0].qty || 1) > 1) return 'order';
  const n = String(items[0].name || '').toLowerCase();
  return /apron/.test(n) ? 'apron' : /backpack/.test(n) ? 'backpack' : /knife/.test(n) ? 'knife roll' : /duffle|duffel|gym bag/.test(n) ? 'duffle bag' : 'order';
}

// Delivery times and duties as on the site's shipping page (src/pages/shipping-returns.html): keep them in step.
function countryLines(country, state) {
  if (country === 'PR' || (country === 'US' && /^(PR|Puerto Rico)$/i.test(state))) return { time: 'Delivery to Puerto Rico usually takes 3 to 5 days.', duties: '' };
  if (country === 'US') return { time: 'Delivery to the US usually takes 3 to 5 days.', duties: 'We\'ve already paid the import duties, so there\'s nothing to pay when it arrives.' };
  if (!country) return { time: '', duties: '' };
  return { time: country === 'CA' ? 'Delivery to Canada usually takes 3 to 5 days.' : 'Delivery usually takes 5 to 7 business days.',
    duties: 'The courier may ask you to pay import duties or taxes before delivery.' };
}

export function shippedEmail(buyer, parcels, corrects) {
  const word = itemWord(buyer.items || []), what = word === 'order' ? 'order' : 'leather ' + word;
  const hi = buyer.first ? `Hi ${buyer.first},` : 'Hi,';
  const subject = `${corrects ? `New tracking number for your ${word}` : `Your ${word} is on its way`}${buyer.first ? ', ' + buyer.first : ''}`;
  const { time, duties } = countryLines(buyer.country, buyer.state);
  const intro = corrects ? `There's a new tracking number for your ${what}. Please use this one instead of the number I sent you before.`
    : `Good news: your ${what} is finished and has just left our workshop.`;
  const quiet = [time, 'Tracking can take a day to show the first update, so don\'t worry if it looks quiet at first.'].filter(Boolean).join(' ');
  const help = 'Any questions, just reply to this email or WhatsApp me on +44 7552 809738.';
  const list = parcels.map((p) => { const c = carrierOf(p.carrier); return { name: c.name, tracking: p.tracking, link: c.url && c.url + encodeURIComponent(p.tracking) }; });
  const text = [hi, intro,
    ...list.map((p) => `Courier: ${p.name}\nTracking number: ${p.tracking}` + (p.link ? `\nTrack my parcel: ${p.link}` : '')),
    `Order: ${buyer.orderId}`, quiet, duties, help, 'Thank you for supporting handmade,\nDaniel\nVirtual Leather · virtualleather.net'].filter(Boolean).join('\n\n');
  const html = `<div style="font:16px/1.55 Georgia,serif;color:#2a1d14;max-width:520px">
<p>${esc(hi)}</p>
<p>${esc(intro)}</p>
${list.map((p) => `<p>Courier: <strong>${esc(p.name)}</strong><br>Tracking number: <strong>${esc(p.tracking)}</strong><br>Order: ${esc(buyer.orderId)}</p>` +
    (p.link ? `\n<p style="margin:20px 0 26px"><a href="${esc(p.link)}" style="background:#8a4b1f;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-family:system-ui,sans-serif">Track my parcel</a></p>` : '')).join('\n')}
<p>${esc(quiet)}</p>
${duties ? `<p>${esc(duties)}</p>\n` : ''}<p>${esc(help)}</p>
<p>Thank you for supporting handmade,<br>Daniel<br>Virtual Leather · <a href="${SITE}/" style="color:#8a4b1f">virtualleather.net</a></p></div>`;
  return { subject, text, html };
}

/* ---------- 4. To the owner ---------- */

async function sendPreview(env, m, why) {
  if (!env.OWNER_EMAIL) return { ok: false, error: 'no OWNER_EMAIL' };
  return sendMail(env, env.OWNER_EMAIL, '[PREVIEW] ' + m.subject, `PREVIEW. ${why}\n\n----------\n\n${m.text}`,
    `<p style="font:14px/1.5 system-ui,sans-serif;background:#f3ead9;padding:10px 14px;border-radius:8px"><strong>Preview.</strong> ${esc(why)}</p>${m.html}`);
}

async function byHand(env, log, orderId, parcels, why) {
  if (!env.OWNER_EMAIL) return;
  const list = parcels.map((p) => `${carrierOf(p.carrier).name}: ${p.tracking || 'no tracking number'}`).join('\n');
  const text = `Website order ${orderId} has shipped, but the buyer hasn't had an automatic tracking email because ${why}.\n\n${list}\n\nPlease send them the tracking number by hand.`;
  const r = await sendMail(env, env.OWNER_EMAIL, `Send tracking by hand: order ${orderId}`, text, '<p style="font:15px/1.5 system-ui,sans-serif">' + esc(text).replace(/\n/g, '<br>') + '</p>');
  if (!r.ok) await log(env, 'error', { where: 'shipped by hand email', orderId, error: r.error });
}

// The owner's page, /admin?key=…&shipped=sample: emails him the example (made-up order), to see how it looks.
export async function shippedAdmin(env, url) {
  if (url.searchParams.get('shipped') !== 'sample') return { mode: mode(env), waiting: (await env.DESIGNS.list({ prefix: 'shipwait:' })).keys.map((k) => k.name.slice(9)) };
  const m = shippedEmail({ orderId: 'WEB-EXAMPLE', first: 'Jo', country: 'US', state: 'TX', items: [{ name: 'BBQ Leather Apron', qty: 1 }] }, [{ carrier: 'fedex', tracking: '779000012345' }]);
  const r = await sendPreview(env, m, 'An example with a made-up order and tracking number, sent only to you.');
  return r.ok ? { sent: 'The example is on its way to your inbox.' } : { error: r.error };
}
