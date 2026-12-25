// Downloads product photos from the Ecwid store (your own photos) and writes
// optimised WebP versions into site/assets/img. Re-run after changing IMAGES.
// A gallery photo can also be a local file in tools/photos/ (give its file name instead of an
// Ecwid photo number in src/data/gallery.json). To redo only some images and keep the rest:
//   ONLY=gal-bbq-8,gal-bbq-9 npm run images
import fs from 'node:fs/promises';
import sharp from 'sharp';

const products = JSON.parse(await fs.readFile(new URL('./ecwid-products.json', import.meta.url)));
const byId = Object.fromEntries(products.map(p => [p.id, p]));

// name: [productId, imageIndex, widths[]]
const IMAGES = {
  'hero-bbq': ['619498562', 0, [640, 1080]],
  'style-bbq': ['619498562', 3, [480]],
  'style-simple': ['619505538', 5, [480]],
  'style-barber': ['619492033', 0, [480]],
  'style-split': ['619501025', 1, [480]],
  'style-wood': ['619498560', 0, [480]],
  'work-lyric-barber': ['619498562', 16, [480, 800]],
  'work-monogram': ['619498562', 21, [480, 800]],
  'work-barber-name': ['619492033', 7, [480, 800]],
  'work-grill-master': ['738486114', 3, [480, 800]],
  'work-crest': ['619498562', 22, [480, 800]],
  'work-tan-logo': ['619492033', 5, [480, 800]],
  'workshop': ['619501025', 4, [640, 1080]],
  'team-aprons': ['619498562', 20, [640, 1000]],
  'sketch': ['619498562', 2, [640]],
  // Knife rolls made for customers (album photos in tools/photos), for the knife roll page.
  'kr-chef-logo': [null, 'knife-roll-chef-logo-open.jpg', [480, 800]],
  'kr-two-logos': [null, 'knife-roll-two-logos-open.jpg', [480, 800]],
  'kr-names': [null, 'knife-roll-names-rolled.jpg', [480, 800]],
  'kr-bull-logo': [null, 'knife-roll-bull-logo-open.jpg', [480, 800]],
  'kr-motorbike': [null, 'knife-roll-motorbike-logo-open.jpg', [480, 800]],
  'kr-black-open': [null, 'knife-roll-black-open.jpg', [480, 800]],
  'kr-black-rolled': [null, 'knife-roll-black-rolled-name.jpg', [480, 800]],
  'kr-fathers-day': [null, 'knife-roll-fathers-day-open.jpg', [480, 800]],
  'kr-rolled-strap': [null, 'knife-roll-rolled-name-strap.jpg', [480, 800]],
  'kr-name-inside': [null, 'knife-roll-name-inside-open.jpg', [480, 800]],
  // Duffle bags and backpacks made for customers (album photos in tools/photos), for their order pages.
  'du-script-name': [null, 'duffle-tan-script-name.jpg', [480, 800]],
  'du-tan-logo': [null, 'duffle-tan-logo.jpg', [480, 800]],
  'du-black-name': [null, 'duffle-black-script-name.jpg', [480, 800]],
  'du-lion-name': [null, 'duffle-tan-lion-name.jpg', [480, 800]],
  'du-brown-bull': [null, 'duffle-brown-bull-logo.jpg', [480, 800]],
  'du-bull-skull': [null, 'duffle-tan-bull-skull.jpg', [480, 800]],
  'du-black-wings': [null, 'duffle-black-wings-logo.jpg', [480, 800]],
  'du-tan-name': [null, 'duffle-tan-name.jpg', [480, 800]],
  'bp-signature': [null, 'backpack-tan-signature.jpg', [480, 800]],
  'bp-bear': [null, 'backpack-tan-bear.jpg', [480, 800]],
  'bp-portrait-name': [null, 'backpack-tan-portrait-name.jpg', [480, 800]],
  'bp-monogram': [null, 'backpack-tan-monogram.jpg', [480, 800]],
  'bp-outdoors': [null, 'backpack-tan-outdoors.jpg', [480, 800]],
  'bp-black-logo': [null, 'backpack-black-logo.jpg', [480, 800]],
  'bp-brown-anchor': [null, 'backpack-brown-anchor.jpg', [480, 800]],
  'bp-brown-quote': [null, 'backpack-brown-quote.jpg', [480, 800]],
  // Father's Day gifts made for customers (June 2022 and 2023 album photos), for /fathers-day-gifts/.
  'fd-best-dad-ever': [null, 'dad-best-dad-ever-bbq-master.jpg', [480, 1080]],
  'fd-dad-on-the-grill': [null, 'dad-everybody-chill-dad-is-on-the-grill.jpg', [480, 800]],
  'fd-myth-legend': [null, 'dad-man-myth-legend-pair.jpg', [480, 800]],
  'fd-super-hero': [null, 'dad-my-dad-super-hero.jpg', [480, 800]],
  'fd-dad-year': [null, 'dad-dad-2023.jpg', [480, 800]],
  'fd-rad-dad': [null, 'dad-rad-dad-black.jpg', [480, 800]],
  'fd-knife-roll': [null, 'knife-roll-grill-master-open.jpg', [480, 800]],
  'fd-duffle': [null, 'duffle-carried-outdoors.jpg', [480, 1080]],
  'fd-apron-worn': [null, 'apron-worn-beer-phone.jpg', [480, 1080]],
};
// Real photos for the designer, per apron style (src/data/gallery.json).
const gallery = JSON.parse(await fs.readFile(new URL('../src/data/gallery.json', import.meta.url)));
for (const [style, g] of Object.entries(gallery)) {
  if (style.startsWith('_')) continue;
  g.photos.forEach(([idx], i) => { IMAGES[`gal-${style}-${i}`] = [g.id, idx, [320, 1080]]; });
}
// Products sold only through our own Stripe checkout (src/data/products.json "stripeOnly"): photos from Juan
// Miguel's workshop, saved as tools/photos/np-<slug>-<n>.jpg (n = 0 is the main photo).
for (const f of (await fs.readdir(new URL('./photos/', import.meta.url))).sort()) {
  if (/^np-.+\.jpg$/.test(f)) IMAGES[f.slice(0, -4)] = [null, f, [480, 1080]];
}
// The other product photos (1 onwards; 0 is the main image below), for the galleries on /backpack/, /duffle-bag/ and /knife-case/.
for (const id of ['619488531', '619501024', '619492031']) {
  byId[id].images.slice(1).forEach((_, i) => { IMAGES[`pg-${id}-${i + 1}`] = [id, i + 1, [240, 1080]]; });
}
// Main image of every product, for product cards.
for (const p of products) IMAGES[`p-${p.id}`] = [p.id, 0, [480, 800]];

const out = new URL('../site/assets/img/', import.meta.url);
await fs.mkdir(out, { recursive: true });
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const metaFile = new URL('./images.json', import.meta.url);
const meta = only ? JSON.parse(await fs.readFile(metaFile)) : {};
for (const [name, [id, idx, widths]] of Object.entries(IMAGES)) {
  if (only && !only.has(name)) continue;
  let buf;
  if (typeof idx === 'string') buf = await fs.readFile(new URL(`./photos/${idx}`, import.meta.url));
  else {
    const src = byId[id]?.images?.[idx]?.u1500;
    if (!src) { console.warn('missing', name); continue; }
    buf = Buffer.from(await (await fetch(src)).arrayBuffer());
  }
  const img = sharp(buf).rotate();
  const { width, height } = await img.metadata();
  meta[name] = { ratio: +(width / height).toFixed(4), widths };
  for (const w of widths) {
    await img.clone().resize({ width: w, withoutEnlargement: true })
      .webp({ quality: 74 }).toFile(new URL(`${name}-${w}.webp`, out).pathname);
  }
  console.log('ok', name);
}
await fs.writeFile(metaFile, JSON.stringify(meta, null, 1));
