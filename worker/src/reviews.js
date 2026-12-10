// Verified reviews from website buyers (see worker/README.md, "Reviews").
//
// 1. POST /order (index.js) also files a review invite for the order: the customer's email and first name, the
//    products bought and when. Only for an order Ecwid says was paid (or that the owner later sends live).
// 2. Every hour (the cron), invites that are due (REVIEW_DAYS_AFTER_DELIVERY after the owner marked the parcel
//    delivered; nothing goes before that) are emailed through SMTP2GO (secret SMTP2GO_API_KEY). Each email has a private link,
//    virtualleather.net/review/?o=<order>&t=<token>, that works once, for 90 days. Without the key, the invites wait
//    on the owner's page (/admin?key=…&reviews=1), with the link to send by hand.
// 3. GET /review?o=&t= tells the review page who it is and what they bought; POST /review saves the review:
//    stars (required), a few words, the name to show, and a photo (uploaded to Cloudinary by the page).
// 4. Nothing goes live until the owner approves it: he gets an email with a private link to the review
//    (/review-admin?id=&t=), where he approves or rejects it (a button, so an email scanner can't do it for him).
//    Every genuine review should be approved whatever its stars; reject only fakes, abuse or personal details.
// 5. GET /reviews.json lists the approved reviews, without emails or order numbers. The website build reads it
//    (tools/site-reviews.mjs), shows the reviews on the product pages and gives Google their stars.
//
// Storage (KV namespace DESIGNS): invite:<order> (180 days), review:<id> (kept), reviews:approved (the public list).

const DAY = 86400;
const LINK_DAYS = 90;
const MAX_EMAILS_PER_RUN = 5;
const MAX_INVITES_PER_DAY = 20;
const SITE = 'https://virtualleather.net';

const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const rand = (bytes) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((x) => x.toString(16).padStart(2, '0')).join('');
async function sha256(text) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a, b) {
  a = String(a || ''); b = String(b || '');
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0 && a.length > 0;
}
const isEmail = (v) => /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i.test(v);
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = (o, status, headers) => new Response(JSON.stringify(o), { status: status || 200,
  headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, headers || {}) });
const html = (body, status) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Virtual Leather reviews</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:720px;margin:0 auto;padding:16px;color:#2a1d14;background:#fbf7f1}.card{background:#fff;border:1px solid #e6dccf;border-radius:12px;padding:16px;margin:0 0 14px}.stars{color:#b7791f;font-size:1.3rem}.muted{color:#7a6a5c;font-size:.9rem}img{max-width:240px;border-radius:10px;display:block;margin:8px 0}button{font:inherit;padding:10px 18px;border-radius:999px;border:0;margin:4px 8px 4px 0;cursor:pointer}.ok{background:#2f6b3a;color:#fff}.no{background:#eee}.tag{display:inline-block;padding:1px 8px;border-radius:999px;background:#efe5d8;font-size:.8rem}a{color:#8a4b1f}</style></head><body>${body}</body></html>`,
  { status: status || 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

/* ---------- 1. Invites, from POST /order ---------- */

// b: the body the shop page sent (orderId, paymentStatus, email, shipTo, products: [{ id, name, qty }]).
export async function fileInvite(env, orderId, b) {
  const email = s(b.email, 160).toLowerCase();
  if (!isEmail(email)) return null;
  if (await env.DESIGNS.get('invite:' + orderId)) return null;
  const products = [];
  for (const p of (Array.isArray(b.products) ? b.products : []).slice(0, 10)) {
    const id = s(p && p.id, 20);
    if (!/^\d{3,15}$/.test(id) || products.some((x) => x.id === id)) continue;
    products.push({ id, name: s(p.name, 120) || 'your order' });
  }
  if (!products.length) return null;
  const t = b.shipTo || {};
  const status = s(b.paymentStatus, 30).toUpperCase();
  const invite = { orderId, email, first: s(String(t.name || '').split(/\s+/)[0], 40), name: s(t.name, 80), country: s(t.country, 4).toUpperCase(),
    products, placedAt: new Date().toISOString(), paid: status === 'PAID' || status === 'ACCEPTED',
    // No date yet: the review email goes REVIEW_DAYS_AFTER_DELIVERY after the parcel is delivered (markDelivered).
    sendAfter: null };
  await env.DESIGNS.put('invite:' + orderId, JSON.stringify(invite), { expirationTtl: 180 * DAY });
  return invite;
}

// The parcel arrived (the owner tapped "Delivered" on the reviews page; later, the workshop's tracking): the review
// email goes REVIEW_DAYS_AFTER_DELIVERY (2) days later, so they've had time to unwrap it and try it.
export async function markDelivered(env, orderId, at) {
  const inv = await env.DESIGNS.get('invite:' + orderId, 'json');
  if (!inv || inv.deliveredAt) return inv;
  const days = Math.max(0, Math.min(30, Number(env.REVIEW_DAYS_AFTER_DELIVERY ?? 2)));
  const when = at ? new Date(at) : new Date();
  inv.deliveredAt = (isNaN(when) ? new Date() : when).toISOString();
  inv.paid = true;
  inv.sendAfter = new Date(new Date(inv.deliveredAt).getTime() + days * DAY * 1000).toISOString();
  await env.DESIGNS.put('invite:' + orderId, JSON.stringify(inv), { expirationTtl: 180 * DAY });
  return inv;
}

// The owner sent a held order live from /admin: it was paid after all, so its invite can go.
export async function markInvitePaid(env, orderId) {
  const inv = await env.DESIGNS.get('invite:' + orderId, 'json');
  if (inv && !inv.paid) { inv.paid = true; await env.DESIGNS.put('invite:' + orderId, JSON.stringify(inv), { expirationTtl: 180 * DAY }); }
}

/* ---------- 2. Emails ---------- */

export async function sendMail(env, to, subject, text, htmlBody) {
  if (!env.SMTP2GO_API_KEY) return { ok: false, error: 'no SMTP2GO_API_KEY' };
  const r = await fetch('https://api.smtp2go.com/v3/email/send', { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Smtp2go-Api-Key': env.SMTP2GO_API_KEY },
    body: JSON.stringify({ sender: env.REVIEW_FROM || 'Daniel at Virtual Leather <danielguanes@virtualleather.info>', to: [to], subject, text_body: text, html_body: htmlBody }) });
  let reply = null;
  try { reply = await r.json(); } catch (e) { reply = null; }
  const ok = r.ok && reply && reply.data && reply.data.succeeded === 1;
  return { ok, status: r.status, error: ok ? null : JSON.stringify(reply && reply.data || reply).slice(0, 300) };
}

const productWords = (inv) => {
  const names = inv.products.map((p) => p.name);
  return names.length === 1 ? names[0] : names.length === 2 ? names.join(' and ') : 'your order';
};
async function newLink(env, inv) {
  const token = rand(16);
  inv.tokenHash = await sha256(token);
  inv.linkUntil = new Date(Date.now() + LINK_DAYS * DAY * 1000).toISOString();
  return `${SITE}/review/?o=${encodeURIComponent(inv.orderId)}&t=${token}`;
}
// A short word for what they bought, for the subject: "apron", "backpack", "knife roll", "duffle bag" or "order".
function shortWord(inv) {
  const n = inv.products.map((p) => p.name.toLowerCase()).join(' ');
  return /apron/.test(n) ? 'apron' : /backpack/.test(n) ? 'backpack' : /knife/.test(n) ? 'knife roll' : /duffle|duffel|gym bag/.test(n) ? 'duffle bag' : 'order';
}
// The review email: the thank-you card (site/assets/img/email/thank-you-card.jpg) on top, then a short personal note.
function inviteEmail(inv, link) {
  const what = productWords(inv), word = shortWord(inv), hi = inv.first ? `Hi ${inv.first},` : 'Hi,';
  const subject = `How's your new ${word}${inv.first ? ', ' + inv.first : ''}?`;
  const text = `${hi}

Your ${what} was cut, stitched and engraved by hand in our workshop just for you. I hope it's already getting some use!

Would you share a few words about it? Your review helps other people choose with confidence, and it means a lot to a small business like ours.

Leave a review: ${link}

It only takes a minute: pick the stars, write a line or two, and add a photo if you like. We'd love to see it in action.

And if anything isn't quite right, just reply to this email. I'll personally make it right.

Thank you for supporting handmade,
Daniel
Virtual Leather · virtualleather.net
Instagram @virtualleatherintl`;
  const body = `<div style="font:16px/1.55 Georgia,serif;color:#2a1d14;max-width:520px">
<a href="${esc(link)}"><img src="${SITE}/assets/img/email/thank-you-card.jpg" width="520" alt="Thank you for your order! Leave us a review and tag us in your photos. Instagram @virtualleatherintl" style="display:block;width:100%;max-width:520px;height:auto;border-radius:12px;margin:0 0 20px;border:0"></a>
<p>${esc(hi)}</p>
<p>Your ${esc(what)} was cut, stitched and engraved by hand in our workshop just for you. I hope it's already getting some use!</p>
<p>Would you share a few words about it? Your review helps other people choose with confidence, and it means a lot to a small business like ours.</p>
<p style="margin:24px 0"><a href="${esc(link)}" style="background:#8a4b1f;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-family:system-ui,sans-serif">Leave a review</a></p>
<p>It only takes a minute: pick the stars, write a line or two, and add a photo if you like. We'd love to see it in action.</p>
<p>And if anything isn't quite right, just reply to this email. I'll personally make it right.</p>
<p>Thank you for supporting handmade,<br>Daniel<br>Virtual Leather · <a href="${SITE}/" style="color:#8a4b1f">virtualleather.net</a> · <a href="https://www.instagram.com/virtualleatherintl/" style="color:#8a4b1f">Instagram</a></p></div>`;
  return { subject, text, html: body };
}

// The cron (once an hour): emails the invites that are due, a few at a time.
export async function sendDueInvites(env, log) {
  if (!env.SMTP2GO_API_KEY) return;
  const now = new Date().toISOString(), today = now.slice(0, 10);
  const count = Number(await env.DESIGNS.get('invites-sent:' + today)) || 0;
  if (count >= MAX_INVITES_PER_DAY) return;
  const list = await env.DESIGNS.list({ prefix: 'invite:' });
  let sent = 0;
  for (const k of list.keys) {
    if (sent >= MAX_EMAILS_PER_RUN || count + sent >= MAX_INVITES_PER_DAY) break;
    const inv = await env.DESIGNS.get(k.name, 'json');
    if (!inv || !inv.paid || !inv.deliveredAt || !inv.sendAfter || inv.emailedAt || inv.manualLink || inv.skip || inv.reviewId || inv.sendAfter > now) continue;
    // One email per customer: an earlier order already asked them.
    if (await env.DESIGNS.get('asked:' + await sha256(inv.email))) { inv.skip = 'already asked'; await env.DESIGNS.put(k.name, JSON.stringify(inv), { expirationTtl: 180 * DAY }); continue; }
    const link = await newLink(env, inv);
    const m = inviteEmail(inv, link);
    const res = await sendMail(env, inv.email, m.subject, m.text, m.html);
    if (res.ok) {
      inv.emailedAt = now;
      await env.DESIGNS.put('asked:' + await sha256(inv.email), '1', { expirationTtl: 180 * DAY });
      sent++;
    } else {
      inv.failures = (inv.failures || 0) + 1;
      if (inv.failures >= 5) inv.skip = 'email failed 5 times';
      delete inv.tokenHash;
    }
    await env.DESIGNS.put(k.name, JSON.stringify(inv), { expirationTtl: 180 * DAY });
    await log(env, res.ok ? 'review-invite' : 'review-invite-failed', { orderId: inv.orderId, error: res.error || undefined });
  }
  if (sent) await env.DESIGNS.put('invites-sent:' + today, String(count + sent), { expirationTtl: 3 * DAY });
}

/* ---------- 3. The review page ---------- */

async function inviteFor(env, orderId, token) {
  if (!/^[A-Za-z0-9-]{1,40}$/.test(orderId) || !/^[0-9a-f]{32}$/.test(token)) return { error: 'invalid' };
  const inv = await env.DESIGNS.get('invite:' + orderId, 'json');
  if (!inv || !inv.tokenHash || !safeEqual(inv.tokenHash, await sha256(token))) return { error: 'invalid' };
  if (inv.reviewId) return { error: 'used', inv };
  if (inv.linkUntil < new Date().toISOString()) return { error: 'expired', inv };
  return { inv };
}

export async function reviewEndpoint(req, env, ctx, h, log) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: Object.assign({ 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type' }, h) });
  if (req.method === 'GET') {
    const url = new URL(req.url);
    const r = await inviteFor(env, url.searchParams.get('o') || '', url.searchParams.get('t') || '');
    if (r.error) return json({ error: r.error }, 200, h);
    const n = r.inv.name.split(/\s+/);
    return json({ ok: true, first: r.inv.first, showName: n[0] ? n[0] + (n[1] ? ' ' + n[n.length - 1][0].toUpperCase() + '.' : '') : '',
      products: r.inv.products }, 200, h);
  }
  if (req.method !== 'POST') return json({ error: 'method' }, 405, h);
  const text = await req.text();
  if (text.length > 16384) return json({ error: 'size' }, 413, h);
  let b;
  try { b = JSON.parse(text); } catch (e) { return json({ error: 'json' }, 400, h); }
  const r = await inviteFor(env, s(b.o, 40), s(b.t, 64));
  if (r.error) return json({ error: r.error }, 200, h);
  const inv = r.inv;
  const rating = Number(b.rating);
  if (!(rating >= 1 && rating <= 5 && Math.round(rating) === rating)) return json({ error: 'rating' }, 400, h);
  const product = inv.products.find((p) => p.id === String(b.productId)) || inv.products[0];
  const prefix = env.CLOUDINARY_PREFIX || 'https://res.cloudinary.com/';
  const photo = typeof b.photo === 'string' && b.photo.startsWith(prefix) && b.photo.length < 400 && /\/image\/upload\//.test(b.photo) ? b.photo : '';
  const id = rand(8), adminToken = rand(16);
  const review = { id, status: 'pending', orderId: inv.orderId, productId: product.id, product: product.name, rating,
    text: s(b.text, 2000), name: s(b.name, 40) || inv.first || 'Customer', country: inv.country, photo,
    submittedAt: new Date().toISOString(), adminHash: await sha256(adminToken) };
  await env.DESIGNS.put('review:' + id, JSON.stringify(review));
  inv.reviewId = id;
  await env.DESIGNS.put('invite:' + inv.orderId, JSON.stringify(inv), { expirationTtl: 180 * DAY });
  await log(env, 'review-received', { orderId: inv.orderId, rating, id });
  ctx.waitUntil(tellOwner(env, review, adminToken, log));
  return json({ ok: true }, 200, h);
}

/* ---------- 4. The owner approves ---------- */

function workerBase(env) { return String(env.WORKER_URL || 'https://vl-orders.virtualleather.workers.dev').replace(/\/+$/, ''); }
async function tellOwner(env, review, adminToken, log) {
  const to = env.OWNER_EMAIL;
  if (!to) return;
  const link = `${workerBase(env)}/review-admin?id=${review.id}&t=${adminToken}`;
  const text = `New ${review.rating}-star review from ${review.name} (website order ${review.orderId}), about the ${review.product}:

${stars(review.rating)}
${review.text || '(no words)'}
${review.photo ? '\nWith a photo.\n' : ''}
It isn't on the website yet. Check the order is real in Ecwid, then approve or reject it here:
${link}

Approve every genuine review, whatever its stars (hiding honest bad reviews isn't allowed). Reject only fakes, abuse or personal details.`;
  const res = await sendMail(env, to, `New ${review.rating}★ review to approve: ${review.product}`, text,
    `<pre style="font:15px/1.5 system-ui,sans-serif;white-space:pre-wrap">${esc(text).replace(esc(link), `<a href="${esc(link)}">${esc(link)}</a>`)}</pre>`);
  if (!res.ok) await log(env, 'review-owner-email-failed', { id: review.id, error: res.error });
}

function reviewCard(rv, extra) {
  return `<div class="card"><div class="stars">${stars(rv.rating)}</div>
<p>${esc(rv.text || '(no words)').replace(/\n/g, '<br>')}</p>${rv.photo ? `<a href="${esc(rv.photo)}" target="_blank" rel="noopener"><img src="${esc(rv.photo)}" alt="Customer's photo"></a>` : ''}
<p class="muted">${esc(rv.name)} · ${esc(rv.country || '')} · ${esc(rv.product)} · website order ${esc(rv.orderId)} · ${esc(rv.submittedAt.slice(0, 10))} · <span class="tag">${esc(rv.status)}</span></p>${extra || ''}</div>`;
}

async function setStatus(env, rv, status) {
  rv.status = status;
  rv.decidedAt = new Date().toISOString();
  await env.DESIGNS.put('review:' + rv.id, JSON.stringify(rv));
  const list = ((await env.DESIGNS.get('reviews:approved', 'json')) || []).filter((x) => x.id !== rv.id);
  if (status === 'approved') {
    list.unshift({ id: rv.id, productId: rv.productId, product: rv.product, rating: rv.rating, text: rv.text, name: rv.name,
      country: rv.country, photo: rv.photo, date: rv.submittedAt.slice(0, 10) });
  }
  list.sort((a, b) => (a.date < b.date ? 1 : -1));
  await env.DESIGNS.put('reviews:approved', JSON.stringify(list));
}

// /review-admin?id=&t= : the link in the owner's email (or from the owner's page). GET shows the review with the
// buttons; the buttons POST, so nothing happens just by opening the link.
export async function reviewAdmin(req, env, url, log, viaKey) {
  const id = url.searchParams.get('id') || '';
  const rv = /^[0-9a-f]{16}$/.test(id) ? await env.DESIGNS.get('review:' + id, 'json') : null;
  if (!rv || !(viaKey || safeEqual(rv.adminHash, await sha256(url.searchParams.get('t') || '')))) return html('<p>This link isn\'t valid.</p>', 404);
  let note = '';
  if (req.method === 'POST') {
    const form = await req.formData();
    const act = form.get('action');
    if (act === 'approve' || act === 'reject') {
      await setStatus(env, rv, act === 'approve' ? 'approved' : 'rejected');
      await log(env, 'review-' + rv.status, { id: rv.id, orderId: rv.orderId });
      note = rv.status === 'approved'
        ? '<p><strong>Approved.</strong> It appears on the website with the next update (within about 6 hours).</p>'
        : '<p><strong>Rejected.</strong> It won\'t appear on the website.</p>';
    }
  }
  const buttons = `<form method="post"><button class="ok" name="action" value="approve">Approve: show it on the website</button><button class="no" name="action" value="reject">Reject</button></form>
<p class="muted">Before approving, check that order ${esc(rv.orderId)} is a real order in Ecwid. Approve every genuine review, whatever its stars: hiding honest bad reviews isn't allowed (and Google may drop the stars). Reject only fakes, abuse or personal details. You can change your mind later from this page.</p>`;
  return html(`<h1>Review from ${esc(rv.name)}</h1>${note}${reviewCard(rv, buttons)}`);
}

// The owner's page, /admin?key=…&reviews=1: every review, and the invites waiting or sent.
export async function reviewsPage(env, url, key) {
  const k = encodeURIComponent(key);
  const send = url.searchParams.get('invite');
  let note = '';
  if (send && url.searchParams.get('paid') === '1') { await markInvitePaid(env, send); note = `<p>Order ${esc(send)} marked as paid: its invite goes when it's due.</p>`; }
  if (send && url.searchParams.get('delivered') === '1') {
    const inv = await markDelivered(env, send);
    if (inv) note = `<p>Order ${esc(send)} marked as delivered: the review email goes ${esc(inv.sendAfter.slice(0, 10))}.</p>`;
  }
  // "Send now": the review email at once, whatever the dates (for a test order, or a customer the owner knows is happy
  // with it already). A new private link each time; an earlier one stops working.
  if (send && url.searchParams.get('sendnow') === '1') {
    const inv = await env.DESIGNS.get('invite:' + send, 'json');
    if (inv && !inv.reviewId) {
      const link = await newLink(env, inv);
      const m = inviteEmail(inv, link);
      const res = env.SMTP2GO_API_KEY ? await sendMail(env, inv.email, m.subject, m.text, m.html) : { ok: false, error: 'no SMTP2GO_API_KEY' };
      if (res.ok) inv.emailedAt = new Date().toISOString(); else inv.manualLink = link;
      await env.DESIGNS.put('invite:' + send, JSON.stringify(inv), { expirationTtl: 180 * DAY });
      note = res.ok ? `<p>Review email sent to ${esc(inv.email)} for order ${esc(send)}.</p>`
        : `<p>The email didn't send (${esc(res.error)}). Send this link by hand: <input readonly value="${esc(link)}" style="width:100%"></p>`;
    }
  }
  if (send && url.searchParams.get('skip') === '1') {
    const inv = await env.DESIGNS.get('invite:' + send, 'json');
    if (inv) { inv.skip = 'skipped by owner'; await env.DESIGNS.put('invite:' + send, JSON.stringify(inv), { expirationTtl: 180 * DAY }); note = `<p>No review email for order ${esc(send)}.</p>`; }
  }
  const revKeys = (await env.DESIGNS.list({ prefix: 'review:' })).keys;
  const reviews = (await Promise.all(revKeys.map((x) => env.DESIGNS.get(x.name, 'json')))).filter(Boolean)
    .sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1));
  const invKeys = (await env.DESIGNS.list({ prefix: 'invite:' })).keys;
  const invites = (await Promise.all(invKeys.map((x) => env.DESIGNS.get(x.name, 'json')))).filter(Boolean)
    .sort((a, b) => (a.placedAt < b.placedAt ? 1 : -1));
  // An invite that's due but has no email key yet: the owner can send the link himself (a new link each time the page opens).
  const manual = [];
  for (const inv of invites) {
    if (!env.SMTP2GO_API_KEY && inv.paid && !inv.emailedAt && !inv.skip && !inv.reviewId && inv.deliveredAt && inv.sendAfter <= new Date().toISOString()) {
      // The same link every time the page opens, so a link already sent by hand keeps working.
      if (!inv.manualLink) { inv.manualLink = await newLink(env, inv); await env.DESIGNS.put('invite:' + inv.orderId, JSON.stringify(inv), { expirationTtl: 180 * DAY }); }
      const link = inv.manualLink;
      manual.push(`<li>${esc(inv.orderId)} · ${esc(inv.email)} · ${esc(productWords(inv))}<br><input readonly value="${esc(link)}" style="width:100%"></li>`);
    }
  }
  const rows = invites.map((inv) => `<li>${esc(inv.orderId)} · ${esc(inv.placedAt.slice(0, 10))} · ${esc(productWords(inv))} · ${
    inv.reviewId ? 'reviewed' : inv.emailedAt ? 'emailed ' + esc(inv.emailedAt.slice(0, 10)) : inv.skip ? esc(inv.skip) : !inv.paid ? `not paid (<a href="?key=${k}&reviews=1&invite=${encodeURIComponent(inv.orderId)}&paid=1">it was paid</a>)` : inv.deliveredAt ? 'delivered, email ' + esc(inv.sendAfter.slice(0, 10)) : `waiting for delivery (<a href="?key=${k}&reviews=1&invite=${encodeURIComponent(inv.orderId)}&delivered=1">Delivered</a>)`
  }${!inv.reviewId ? ` · <a href="?key=${k}&reviews=1&invite=${encodeURIComponent(inv.orderId)}&sendnow=1">Send review email now</a>` : ''}${!inv.reviewId && !inv.emailedAt && !inv.skip ? ` · <a href="?key=${k}&reviews=1&invite=${encodeURIComponent(inv.orderId)}&skip=1">don't ask</a>` : ''}</li>`).join('');
  const cards = reviews.map((rv) => reviewCard(rv, `<p><a href="/review-admin?id=${rv.id}&key=${k}">Approve or reject</a></p>`)).join('');
  return html(`<h1>Website reviews</h1>${note}
${env.SMTP2GO_API_KEY ? '' : '<p><strong>Review emails are off</strong> (no SMTP2GO_API_KEY): send these links by hand.</p>'}
${manual.length ? `<h2>Ready to send</h2><ul>${manual.join('')}</ul>` : ''}
<h2>Reviews</h2>${cards || '<p class="muted">None yet.</p>'}
<h2>Review emails</h2><ul>${rows || '<li class="muted">No website orders yet.</li>'}</ul>`);
}

/* ---------- 5. The public list ---------- */

export async function approvedList(env) {
  const list = (await env.DESIGNS.get('reviews:approved', 'json')) || [];
  return new Response(JSON.stringify({ reviews: list }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300', 'Access-Control-Allow-Origin': '*' } });
}
