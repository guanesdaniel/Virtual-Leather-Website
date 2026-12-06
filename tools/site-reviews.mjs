// Reads the reviews website customers left (through the private link in their review email) and the owner
// approved, from the order Worker (worker/src/reviews.js, GET /reviews.json), and writes src/data/site-reviews.json.
//   node tools/site-reviews.mjs   (npm run site-reviews)
// The deploy workflow runs this before each build and every 6 hours, starting from the copy on the site, so if the
// Worker can't be reached the reviews already shown stay up.
//
// site-reviews.json: { reviews: [{ id, productId, product, rating, text, name, country, photo, date (YYYY-MM-DD) }] }
import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const file = path.join(root, 'src/data/site-reviews.json');
const site = JSON.parse(await fs.readFile(path.join(root, 'src/config.json'), 'utf8'));
const base = String(site.orderWorker || '').replace(/\/+$/, '');
if (!base) { console.log('No orderWorker in src/config.json: keeping src/data/site-reviews.json.'); process.exit(0); }

let data;
try {
  const r = await fetch(base + '/reviews.json', { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  data = await r.json();
  if (!data || !Array.isArray(data.reviews)) throw new Error('unexpected reply');
} catch (e) {
  console.log(`Couldn't read the website reviews (${e.message}): keeping src/data/site-reviews.json.`);
  process.exit(0);
}
const str = (v, n) => String(v ?? '').slice(0, n);
const reviews = data.reviews.map((r) => ({
  id: str(r.id, 20), productId: str(r.productId, 20), product: str(r.product, 120),
  rating: Math.max(1, Math.min(5, Math.round(Number(r.rating) || 0))), text: str(r.text, 2000), name: str(r.name, 40) || 'Customer',
  country: str(r.country, 4), photo: /^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\//.test(r.photo || '') ? str(r.photo, 400) : '',
  date: /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') ? r.date : ''
})).filter((r) => r.id && /^\d+$/.test(r.productId) && r.rating >= 1 && r.date);
await fs.writeFile(file, JSON.stringify({ _comment: 'Written by tools/site-reviews.mjs from the order Worker. Do not edit by hand: approve or reject reviews from the owner\'s page instead.', reviews }, null, 2) + '\n');
console.log(`Website reviews: ${reviews.length} approved.`);
