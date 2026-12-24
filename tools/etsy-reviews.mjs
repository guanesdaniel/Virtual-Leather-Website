// Fetches the shop's reviews through Etsy's official Open API (v3) and writes src/data/reviews.json,
// so customers can read them on virtualleather.net without being sent to Etsy.
//   ETSY_API_KEY="keystring:shared_secret" node tools/etsy-reviews.mjs   (npm run reviews)
//   or ETSY_API_KEY="keystring" ETSY_SHARED_SECRET="shared_secret" (two separate secrets).
// The key lives only in GitHub secrets (ETSY_API_KEY, and ETSY_SHARED_SECRET if kept apart); the deploy
// workflow runs this before each build (and every 6 hours). Without a key, or if Etsy can't be reached,
// the existing file is kept.
//
// We show the most recent written reviews whatever their rating (not a hand-picked selection), with
// the shop's real average and count, and Etsy's required API notice next to them. The file keeps up to KEEP
// reviews (newest first) with the Etsy product each one is for and the buyer's photo, if they added one, so
// each product page can show the reviews for that product (see reviewsFor() in tools/build.mjs).
import { writeFile } from 'node:fs/promises';

// Common paste slips are tidied: spaces and line breaks anywhere (Etsy's codes have none), invisible
// characters that copying from a web page or phone can add, and quote marks around the code. Etsy wants
// "keystring:shared_secret"; the shared secret can also come from its own secret, ETSY_SHARED_SECRET.
const INVISIBLE = /[\s\u00AD\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]+/g;
const tidy = (v) => String(v || '').replace(INVISIBLE, '').replace(/^['"]+|['"]+$/g, '');
const SECRET = tidy(process.env.ETSY_SHARED_SECRET);
let KEY = tidy(process.env.ETSY_API_KEY);
if (KEY && SECRET && !KEY.includes(':')) KEY += ':' + SECRET;
// The key's shape, never its content (build logs are public): how many parts, how long each is, and how
// many characters in each are not letters or digits (Etsy's codes are letters and digits only).
function keyShape() {
  const parts = KEY.split(':');
  const odd = parts.map((x) => (x.match(/[^a-z0-9]/gi) || []).length);
  return `${parts.length} part${parts.length === 1 ? '' : 's'} separated by ":" (lengths ${parts.map((x) => x.length).join(' + ')})` +
    (odd.some(Boolean) ? `, with ${odd.join(' + ')} character(s) that are not letters or digits` : '');
}
const SHOP = process.env.ETSY_SHOP_NAME || 'virtualleathershop';
const BASE = process.env.ETSY_API_BASE || 'https://openapi.etsy.com/v3/application';
const KEEP = 300;

// Smaller sizes Etsy serves review photos in, best first for a ~100-pixel thumbnail (twice that on sharp
// screens). The first that answers is moved to the front, so the rest of the photos are checked once each.
const THUMB_SIZES = ['iap_300x300', 'iap_340x270', 'iap_640xN', 'iap_570xN', 'iap_794xN'];
async function thumbOf(url) {
  if (!/\/iap_fullxfull\./.test(url)) return '';
  for (const size of [...THUMB_SIZES]) {
    const u = url.replace('/iap_fullxfull.', `/${size}.`);
    try {
      const res = await fetch(u);
      const ok = res.ok && /^image\//.test(res.headers.get('content-type') || '');
      await res.body?.cancel();
      if (ok) {
        THUMB_SIZES.splice(THUMB_SIZES.indexOf(size), 1);
        THUMB_SIZES.unshift(size);
        return u;
      }
    } catch { /* try the next size */ }
  }
  return '';
}

if (!KEY) {
  console.log('ETSY_API_KEY is not set: keeping src/data/reviews.json as it is.');
  process.exit(0);
}

// Etsy allows a few requests per second: requests are spaced out, and one refused for going too fast
// (429) is retried after a pause (Etsy's Retry-After if given, else 1, 2, 4, 8 seconds).
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const GAP = Number(process.env.ETSY_REQUEST_GAP_MS ?? 400);
let last = 0;
async function api(path) {
  for (let attempt = 0; ; attempt++) {
    await wait(Math.max(0, last + GAP - Date.now()));
    last = Date.now();
    const res = await fetch(BASE + path, { headers: { 'x-api-key': KEY, accept: 'application/json' } });
    if (res.status === 429 && attempt < 4) {
      const after = Number(res.headers.get('retry-after'));
      await wait(after > 0 && after <= 60 ? after * 1000 : 1000 * 2 ** attempt);
      continue;
    }
    if (!res.ok) throw new Error(`${path.split('?')[0]} returned ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return res.json();
  }
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function plain(s) {
  return String(s || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
      if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t]+/g, ' ')
    .trim();
}
// Etsy titles are long keyword lists; keep the product name: the first phrase, then the part before a
// colon if that's still long, then whole words only.
function shortTitle(t) {
  let name = plain(t).split(/\s[|,–-]\s|\s\|\s|,/)[0].trim();
  if (name.length > 60 && name.includes(': ')) name = name.split(': ')[0].trim();
  if (name.length > 60) name = name.slice(0, 58).replace(/\s+\S*$/, '').trim() + '…';
  return name;
}
function monthYear(ts) {
  return new Date(ts * 1000).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

try {
  const found = await api('/shops?shop_name=' + encodeURIComponent(SHOP));
  const shop = (found.results || []).find((s) => String(s.shop_name).toLowerCase() === SHOP.toLowerCase()) || (found.results || [])[0];
  if (!shop) throw new Error(`no Etsy shop called ${SHOP}`);

  const all = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const page = await api(`/shops/${shop.shop_id}/reviews?limit=100&offset=${offset}`);
    all.push(...(page.results || []));
    if (!page.results || page.results.length < 100) break;
  }
  const time = (r) => r.created_timestamp || r.create_timestamp || 0;
  // Etsy keeps one review per item bought, so a customer who ordered an apron and extras often has the same
  // words (and stars) on each. Those are shown once, naming every item, rather than as repeats. Without a
  // buyer ID (hidden by some buyers' privacy settings), the same words within the same hour count as one.
  const unique = new Map();
  // Reviews with words, or with only a photo (a photo says plenty).
  for (const r of all.filter((r) => plain(r.review) || r.image_url_fullxfull).sort((a, b) => time(b) - time(a))) {
    const who = r.buyer_user_id || 'h' + Math.floor(time(r) / 3600);
    const key = [who, r.rating, plain(r.review).toLowerCase().replace(/\s+/g, ' ') || 'photo ' + r.image_url_fullxfull].join('|');
    if (unique.has(key)) {
      const u = unique.get(key);
      u.listings.push(r.listing_id);
      u.image_url_fullxfull ||= r.image_url_fullxfull;
    } else unique.set(key, { ...r, listings: [r.listing_id] });
  }
  const written = [...unique.values()].slice(0, KEEP);

  // Product names for the reviews shown (optional: reviews still show if this fails).
  const titles = {};
  const ids = [...new Set([...written.flatMap((r) => r.listings), ...all.map((r) => r.listing_id)].filter(Boolean))];
  // Etsy takes up to 100 listings per request. Listings no longer on sale may be missing: those reviews
  // still show on the home page, just without a product name.
  for (let i = 0; i < ids.length; i += 100) {
    try {
      const listings = await api('/listings/batch?listing_ids=' + ids.slice(i, i + 100).join(','));
      for (const l of listings.results || []) titles[l.listing_id] = shortTitle(l.title);
    } catch (e) {
      console.warn('Could not fetch product names: ' + e.message);
    }
  }
  // Every review of each product, including those with stars only: how many, and the sum of their stars.
  const totals = {};
  for (const r of all) {
    const name = titles[r.listing_id] || '';
    const t = totals[name] ||= { count: 0, stars: 0, words: 0 };
    t.count++;
    t.stars += Number(r.rating) || 0;
    if (plain(r.review)) t.words++;
  }
  for (const [name, t] of Object.entries(totals).sort((a, b) => b[1].count - a[1].count)) {
    console.log(`Etsy reviews of ${name || '(listing no longer readable)'}: ${t.count}, average ${(t.stars / t.count).toFixed(2)}, ${t.words} with words`);
  }
  const gone = {};
  for (const r of all.filter((x) => !titles[x.listing_id])) {
    const g = gone[r.listing_id] ||= { count: 0, bag: 0, apron: 0 };
    g.count++;
    if (/\b(bags?|duff\w+|weekend\w*|gym|travel|luggage)\b/i.test(plain(r.review))) g.bag++;
    if (/apron/i.test(plain(r.review))) g.apron++;
  }
  console.log('Listings no longer readable: ' + JSON.stringify(gone));
  console.log(`Read ${all.length} Etsy reviews in all, oldest ${all.length ? monthYear(Math.min(...all.map(time))) : 'n/a'}.`);

  // Only Etsy's own image addresses are kept (they're shown straight from Etsy, not copied).
  const photo = (u) => (/^https:\/\/i\.etsystatic\.com\/[^\s"'<>]+$/.test(String(u || '')) ? String(u) : '');

  const average = Number(shop.review_average);
  const out = {
    _comment: 'Written by tools/etsy-reviews.mjs from the Etsy API. Do not edit by hand: it is replaced on each deploy.',
    source: 'etsy-api',
    fetched: new Date().toISOString(),
    etsyRating: average ? average.toFixed(1) : '',
    etsyReviewCount: String(shop.review_count || all.length || ''),
    reviews: written.map((r) => ({
      rating: Math.max(1, Math.min(5, Number(r.rating) || 0)),
      text: plain(r.review),
      date: monthYear(time(r)),
      // Each product the review is for, by its Etsy name (matched to the product pages here by "reviewMatch"
      // in src/data/products.json), and all of them as one line for the review card.
      items: [...new Set(r.listings.map((id) => titles[id]).filter(Boolean))],
      item: [...new Set(r.listings.map((id) => titles[id]).filter(Boolean))].join(' + '),
      photo: photo(r.image_url_fullxfull)
    }))
  };
  // A small copy of each buyer's photo for the thumbnails beside the reviews: Etsy serves the same photo in
  // smaller sizes when the size in its address is changed. Full-size photos are 2250 x 3000 pixels, far too
  // heavy for a 96-pixel thumbnail (SEO checkers flag them and phones load slower); the full one still opens on tap.
  // Each smaller address is checked before it's used, and a photo with none keeps the full-size one.
  let thumbs = 0;
  for (const r of out.reviews) if (r.photo && (r.thumb = await thumbOf(r.photo))) thumbs++;
  await writeFile('src/data/reviews.json', JSON.stringify(out, null, 2) + '\n');
  console.log(`Small thumbnails for ${thumbs} of ${out.reviews.filter((r) => r.photo).length} photos` + (thumbs ? ` (size ${THUMB_SIZES[0]}).` : '.'));
  console.log(`Saved ${out.reviews.length} Etsy reviews, ${out.reviews.filter((r) => r.photo).length} with a customer photo ` +
    `(shop average ${out.etsyRating || 'n/a'} from ${out.etsyReviewCount} reviews).`);
} catch (e) {
  console.warn('Could not fetch Etsy reviews (' + e.message.trim() + '). Keeping src/data/reviews.json as it is.');
  if (/ 40[13]:/.test(e.message)) {
    console.warn('The Etsy key used has ' + keyShape() + '. Etsy expects 2 parts, "keystring:sharedsecret", copied from ' +
      'the Etsy developer dashboard (Personal Apps: the Keystring column, and the Shared Secret shown with the eye icon). ' +
      'ETSY_API_KEY should hold exactly the Keystring (24 letters and digits) and ETSY_SHARED_SECRET the Shared Secret; ' +
      'or put both in ETSY_API_KEY with a colon between them.');
  }
}
