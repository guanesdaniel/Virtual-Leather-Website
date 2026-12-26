// Tiny static-site builder: no framework, no runtime dependencies.
//   src/pages/foo.html  ->  site/foo/index.html   (clean URL /foo/)
//   src/pages/index.html -> site/index.html,  src/pages/404.html -> site/404.html
// Each page starts with a JSON comment: <!--{"title": "...", "description": "..."}-->
// Template syntax:
//   {{> name}}             include src/partials/name.html
//   {{site.key}}           value from src/config.json (HTML-escaped)
//   {{page.key}}           value from the page's JSON header
//   {{img name|alt|sizes|eager}}   responsive <img> for an image from tools/images.json
//   {{products group}}     product cards for a group in src/data/products.json
//                          ({{products group not <id>}} leaves that product out;
//                          {{products ids <id>,<id>}} shows just those products)
//   {{gallery}}            real photos per apron style for the designer (src/data/gallery.json)
//   {{reviews}}            Etsy review cards from src/data/reviews.json (see tools/etsy-reviews.mjs)
//   {{reviews <id>}}       reviews of one product (+ recent others if it has few); {{reviewsSummary <id>}} its intro
//   {{reviewPhotos}}       row of small photos customers added to their reviews ({{reviewPhotos <id>}}: one product's)
//   {{#if reviews}}…{{/if reviews}}  kept only when there are reviews
//   Reviews website buyers left (src/data/site-reviews.json) come first, marked "Verified buyer", and give the
//   product's structured data its aggregateRating and reviews (Google's stars). Etsy reviews never do.
//   {{productos <id>,<id>}}  product cards in Spanish (src/data/products-es.json), for the pages in src/pages/es/
//   {{wa <text>}}          WhatsApp link with that message already written
//   Pages in src/pages/es/ are in Spanish ("lang": "es" is set for them): they use the header, footer and cookie
//   banner in src/partials/<name>-es.html. "alternateOf": "<slug>" in the header names the English page a Spanish
//   page is the version of; the sitemap tells Google (hreflang), so the English pages don't change.
//   {{#if recordings}}…{{/if recordings}}  kept only when visit recordings are on (clarityProjectId)
//   {{#if extraEngraving}}…{{else}}…{{/if extraEngraving}}  first part once the Ecwid "Extra engraving"
//                          product is set (extraEngravingProductId in src/config.json), else the second.
//                          These also work inside a page's JSON header.
import fs from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFile(path.join(root, p), 'utf8');
const json = async (p) => JSON.parse(await read(p));

const site = await json('src/config.json');
const images = await json('tools/images.json');
const allProducts = await json('src/data/products.json');
// Products sold only through our own Stripe checkout ("stripeOnly": the Ecwid plan can't hold more products). While
// the site is on Ecwid ("checkout": "ecwid"), they are left out of every list, feed and sitemap, and their pages are
// built but not indexed; the shop shows their cards only on a device trying the Stripe checkout (?checkout=stripe,
// CSS .stripe-only). Switching "checkout" to "stripe" lists them everywhere.
const listed = (p) => !p.stripeOnly || site.checkout === 'stripe';
// Leather colors in the words buyers use (Daniel, 18 Dec 2026: our tan is what people call natural, rustic or
// cognac leather). Used in product data, feeds and llms.txt, not in visible page text.
const LEATHER_COLORS = 'Natural tan (also called cognac or honey tan: a natural, rustic look that darkens with age), dark brown or black';
// Not for extras, the new goods (own color lists) or the patchwork apron (mixed tones).
const hasLeatherColors = (p) => !p.stripeOnly && p.group !== 'extras' && p.slug !== 'patterned-bbq-leather-apron';
const products = allProducts.filter(listed);
const hiddenProducts = allProducts.filter((p) => !listed(p));
// Live prices from the Ecwid store (tools/ecwid-prices.mjs); products.json's prices are the fall-back.
const priceData = await json('src/data/prices.json').catch(() => ({ products: {} }));
for (const p of allProducts) {
  const live = priceData.products?.[p.id]?.price;
  if (live > 0) p.price = live;
}
const reviewData = await json('src/data/reviews.json');
// Reviews from customers who ordered on this website (worker/src/reviews.js, approved by the owner; tools/site-reviews.mjs).
const siteReviewData = await json('src/data/site-reviews.json').catch(() => ({ reviews: [] }));
const productsEs = await json('src/data/products-es.json');
const galleryData = await json('src/data/gallery.json');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `$${Number(n).toFixed(2).replace(/\.00$/, '')}`;

// Prices in page text, so a price changed in Ecwid changes everywhere on the next build:
//   {{price <id>}}  "$185"     {{price <id> Large}}  the price of the option choice starting "Large"
//   {{priceNum <id>}}  "185.00" (for structured data)   {{price engraving}}  one extra engraving
//   {{fromPrice <group>}}  the lowest price in a products.json group   {{priceRange <group>}}  "$185" or "$185 to $195"
const ENGRAVING_FALLBACK = 5;
const squash = (s) => String(s).replace(/[\s​-‏﻿]+/g, ' ').trim().toLowerCase();
function priceOf(id, choice) {
  if (id === 'engraving') id = String(site.extraEngravingProductId || '');
  const live = priceData.products?.[id];
  const base = live?.price ?? allProducts.find((p) => p.id === id)?.price ?? (id === String(site.extraEngravingProductId) ? ENGRAVING_FALLBACK : null);
  if (base == null) throw new Error(`No price for product ${id}`);
  if (!choice) return base;
  const all = choicesOf(allProducts.find((p) => p.id === id) || { id }) || {};
  const key = Object.keys(all).find((k) => squash(k).startsWith(squash(choice)));
  if (!key) throw new Error(`No price for "${choice}" on product ${id} (src/data/prices.json choices)`);
  return all[key];
}
// A product's sizes and their prices: from Ecwid (prices.json), or products.json "choices" for stripeOnly products,
// plus "stripeChoices": sizes the Ecwid product doesn't have, sold only with our own Stripe checkout.
function choicesOf(p) {
  const c = Object.assign({}, priceData.products?.[p.id]?.choices || p.choices || {}, p.stripeChoices || {});
  return Object.keys(c).length ? c : null;
}
function groupPrices(g) {
  const ps = products.filter((p) => p.group === g).map((p) => p.price);
  if (!ps.length) throw new Error(`No products in group ${g}`);
  return ps;
}
function prices(s) {
  return String(s)
    .replace(/\{\{price (\w+)(?: ([^}]+))?\}\}/g, (_, id, c) => money(priceOf(id, c && c.trim())))
    .replace(/\{\{priceNum (\w+)(?: ([^}]+))?\}\}/g, (_, id, c) => Number(priceOf(id, c && c.trim())).toFixed(2))
    .replace(/\{\{fromPrice (\w+)\}\}/g, (_, g) => money(Math.min(...groupPrices(g))))
    .replace(/\{\{priceRange (\w+)\}\}/g, (_, g) => {
      const ps = groupPrices(g), lo = Math.min(...ps), hi = Math.max(...ps);
      return lo === hi ? money(lo) : `${money(lo)} to ${money(hi)}`;
    });
}

site.whatsappUrl = `https://wa.me/${site.whatsappNumber}`;
site.year = String(new Date().getFullYear());
site.addressLine = site.businessAddress ? `Business address: ${site.businessAddress}.` : '';
site.companyLine = site.companyNumber ? `Company number ${site.companyNumber}.` : '';

function img(name, alt = '', sizes = '100vw', eager = '') {
  const m = images[name];
  if (!m) throw new Error(`Unknown image "${name}"`);
  const ws = m.widths;
  const w = ws[ws.length - 1];
  const h = Math.round(w / m.ratio);
  const srcset = ws.map((x) => `/assets/img/${name}-${x}.webp ${x}w`).join(', ');
  const loading = eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"';
  return `<img src="/assets/img/${name}-${ws[0]}.webp" srcset="${srcset}" sizes="${esc(sizes)}" width="${w}" height="${h}" alt="${esc(alt)}" ${loading}>`;
}

// Every product has its own page: the designer pages (/backpack/ etc., "page" in products.json) or
// /products/<slug>/ built below.
const productUrl = (p) => p.page || `/products/${p.slug}/`;

// Shipping rules for Google's Merchant listings structured data (Offer.shippingDetails), matching
// /shipping-returns/: free to the US (import duties paid) and outside Europe, $15 per order to Europe
// including the UK, Norway and Switzerland. Made in 1 to 3 days; transit 3 to 5 days to the US,
// Puerto Rico and Canada, 1 to 3 within Colombia, and 5 to 7 business days to Europe and everywhere
// else (same as the Etsy shop, 28 Nov 2026). Google needs named countries, so "everywhere else" lists
// our main non-European markets.
const EUROPE = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU',
  'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'GB', 'NO', 'CH'];
const OTHER_FREE = ['MX', 'AU', 'NZ'];
const days = (min, max) => ({ '@type': 'QuantitativeValue', minValue: min, maxValue: max, unitCode: 'DAY' });
const shippingRule = (countries, value, transit) => ({ '@type': 'OfferShippingDetails',
  shippingRate: { '@type': 'MonetaryAmount', value, currency: site.currency },
  shippingDestination: { '@type': 'DefinedRegion', addressCountry: countries.length === 1 ? countries[0] : countries },
  deliveryTime: { '@type': 'ShippingDeliveryTime', handlingTime: days(1, 3), ...(transit ? { transitTime: days(...transit) } : {}) } });
// With our own checkout, an order under $150 also pays the small-order charge (config shipping.freeFrom: the difference),
// so an item that costs less than that shows what one of it alone would pay.
const MIN_TOTAL = site.checkout === 'stripe' && Number((site.shipping || {}).freeFrom) > 0;
const smallOrderFee = (price) => {
  if (site.checkout !== 'stripe') return 0;
  const S = site.shipping || {}, from = Number(S.freeFrom) || 0;
  if (from > 0) return Math.max(0, from - Number(price));
  const t = (S.smallOrder || []).find((r) => Number(price) < Number(r.under));
  return t ? Number(t.add) || 0 : 0;
};
const shippingDetailsFor = (price) => {
  const f = smallOrderFee(price);
  return [shippingRule(['US', 'PR', 'CA'], String(f), [3, 5]), shippingRule(EUROPE, String(MIN_TOTAL ? Math.max(15, f) : 15 + f), [5, 7]),
    shippingRule(OTHER_FREE, String(f), [5, 7]), shippingRule(['CO'], String(f), [1, 3])];
};
// Returns, as in the shipping and returns policy (src/pages/shipping-returns.html): personalized and
// made-to-measure items can't be returned for a change of mind (faulty items are still repaired, remade or
// refunded); items that aren't personalized ("returnable": true in products.json, e.g. the leather grease)
// can be returned by mail within 14 days, the buyer paying the return postage unless the item was faulty.
const RETURN_COUNTRIES = ['US', 'PR', 'CA', ...EUROPE, ...OTHER_FREE];
const RETURNS_NOT_PERMITTED = { '@type': 'MerchantReturnPolicy', applicableCountry: RETURN_COUNTRIES,
  returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted', merchantReturnLink: `${site.siteUrl}/shipping-returns/` };
const RETURNS_14_DAYS = { '@type': 'MerchantReturnPolicy', applicableCountry: RETURN_COUNTRIES,
  returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow', merchantReturnDays: 14,
  returnMethod: 'https://schema.org/ReturnByMail', returnFees: 'https://schema.org/ReturnShippingFees',
  merchantReturnLink: `${site.siteUrl}/shipping-returns/` };
// Pages with hand-written Product JSON-LD (knife roll, backpack, duffle: all personalized) get the same rules.
function addShipping(node) {
  if (Array.isArray(node)) return node.forEach(addShipping);
  if (!node || typeof node !== 'object') return;
  if (node['@type'] === 'Offer' || node['@type'] === 'AggregateOffer') {
    node.shippingDetails = shippingDetailsFor(node.lowPrice ?? node.price ?? Infinity);
    node.hasMerchantReturnPolicy ||= RETURNS_NOT_PERMITTED;
  }
  Object.values(node).forEach(addShipping);
}

// Titles: the search words first. " | Virtual Leather" is kept only while the whole title fits in 60
// characters; Google shows the site name separately (from the WebSite data in the layout), so a long title
// spends its room on the words people search instead.
function fitTitle(t) {
  const suffix = ` | ${site.siteName}`;
  return t.length > 60 && t.endsWith(suffix) ? t.slice(0, -suffix.length) : t;
}

// Breadcrumb data from the breadcrumb a page shows (<nav class="breadcrumb ...">), so the two always match.
function breadcrumbJsonld(body, url) {
  const nav = body.match(/<nav class="(?:breadcrumb|crumbs)[^"]*"[^>]*>([\s\S]*?)<\/nav>/);
  if (!nav) return null;
  const items = [...nav[1].matchAll(/<a href="([^"]+)">([^<]+)<\/a>|<(?:span|li) aria-current="page">([^<]+)<\/(?:span|li)>/g)]
    .filter((m) => !(m[1] || '').includes('#')) // a link to a part of a page isn't a page of its own
    .map((m, i) => ({ '@type': 'ListItem', position: i + 1, name: unesc(m[2] || m[3]),
      item: m[1] ? new URL(m[1], site.siteUrl + '/').href : url }));
  return items.length > 1 ? { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items } : null;
}
const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

// FAQ data must say what the page shows. A page whose header has FAQPage data gets those questions shown as
// a "Questions" section at the end, unless the page already shows them itself.
function visibleFaq(page, body) {
  const j = page.jsonld;
  if (!j || j['@type'] !== 'FAQPage') return '';
  const text = unesc(body);
  const missing = j.mainEntity.filter((q) => !text.includes(q.name));
  if (!missing.length) return '';
  return `
<section class="section lp-tight" aria-labelledby="page-faq-title">
  <div class="wrap">
    <div class="section-head"><h2 id="page-faq-title">Questions, answered</h2></div>
    <div class="faq">
${missing.map((q) => `      <details><summary>${esc(q.name)}</summary><div><p>${esc(q.acceptedAnswer.text)}</p></div></details>`).join('\n')}
    </div>
  </div>
</section>
`;
}

// FAQ data read from the questions a page shows (its <div class="faq"> block), for pages that opt in with
// "faqFromPage": true, so the structured data can never say something the page doesn't.
function faqJsonld(body) {
  const block = body.match(/<div class="faq">([\s\S]*?)\n\s*<\/div>\n/);
  if (!block) return null;
  const text = (h) => unesc(h.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').replace(/ ([.,;:!?])/g, '$1').trim();
  const qs = [...block[1].matchAll(/<details><summary>([\s\S]*?)<\/summary><div>([\s\S]*?)<\/div><\/details>/g)]
    .map((m) => ({ '@type': 'Question', name: text(m[1]), acceptedAnswer: { '@type': 'Answer', text: text(m[2]) } }));
  return qs.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qs } : null;
}

// The picture a page offers when it's shared or shown by search engines and AI assistants (og:image): a JPEG
// copy of that page's own main photo, made at build time. JPEG because not every app reads WebP (link
// previews, some AI answers), and each page names its own photo ("ogImage" in its header, an image name
// from tools/images.json) so a knife roll page never shows up with an apron.
const ogMade = new Map();
async function ogImage(name) {
  if (!images[name]) throw new Error(`ogImage: unknown image "${name}"`);
  if (!ogMade.has(name)) {
    const { default: sharp } = await import('sharp');
    const ws = images[name].widths;
    await fs.mkdir(path.join(outDir, 'assets/img/og'), { recursive: true });
    const info = await sharp(path.join(outDir, `assets/img/${name}-${ws[ws.length - 1]}.webp`))
      .jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(outDir, `assets/img/og/${name}.jpg`));
    ogMade.set(name, { url: `${site.siteUrl}/assets/img/og/${name}.jpg`, width: info.width, height: info.height });
  }
  return ogMade.get(name);
}
async function setOgImage(page, name, alt) {
  const og = await ogImage(name);
  Object.assign(page, { ogImage: og.url, ogImageWidth: og.width, ogImageHeight: og.height, ogImageAlt: alt || page.ogImageAlt || page.title });
}
const imgUrl = (name, largest = true) => {
  const ws = images[name].widths;
  return `${site.siteUrl}/assets/img/${name}-${largest ? ws[ws.length - 1] : ws[0]}.webp`;
};

function productCards(group, not, soon = false) {
  // group 'ids' takes a comma-separated list of product ids instead ({{products ids 1,2,3}}), in that order.
  const list = group === 'ids' ? not.split(',').map((id) => allProducts.find((p) => p.id === id))
    : [...products, ...(soon ? hiddenProducts : [])].filter((p) => p.group === group && p.id !== not)
      // The home page and the main product pages list only the core goods (knife roll, backpack, duffle), as they did
      // before the checkout switch, so search engines and AI assistants still read them as an apron/knife roll/bag shop.
      // The newer goods ("stripeOnly") are listed on /shop/ and on each other's pages ({{products more ... soon}}).
      .filter((p) => soon || !p.stripeOnly);
  return list.map((p) => {
    // Each card opens the product's own page: the name is the one link, stretched over the whole card (CSS), so the
    // photo isn't a second link with its long alt text as the wording. Aprons and products with a designer page
    // also get a button straight into the designer, named after the product for screen readers and search engines.
    // The name is bold text, not a heading, so a page of cards doesn't fill up with headings.
    const href = productUrl(p);
    const link = `href="${href}" data-track="select_item" data-id="${p.id}" data-name="${esc(p.name)}" data-price="${p.price}"`;
    const design = p.designer
      ? `<a class="btn btn-sm btn-ghost" href="/#design" data-style="${p.designer}" data-track="select_style">Design it<span class="visually-hidden">: ${esc(p.name)}</span></a>`
      : p.page ? `<a class="btn btn-sm btn-ghost" href="${p.page}#design" data-track="select_item" data-id="${p.id}" data-name="${esc(p.name)}" data-price="${p.price}">Design it<span class="visually-hidden">: ${esc(p.name)}</span></a>` : '';
    return `<article class="card product${listed(p) ? '' : ' stripe-only'}">
  <div class="product-media">${img(p.image || `p-${p.id}`, p.imageAlt || p.name, '(min-width: 1000px) 300px, 45vw')}</div>
  <div class="product-body">
    <div class="product-title"><a ${link}>${esc(p.name)}</a></div>
    <p>${esc(p.summary)}</p>
    <div class="product-foot"><span class="price">${money(p.price)}</span>${design}</div>
  </div>
</article>`;
  }).join('\n');
}

// Product cards for the Spanish pages. The designers are in English, so each card opens its designer directly
// (the page explains the steps in Spanish) instead of an English product page.
function productCardsEs(ids) {
  return ids.split(',').map((id) => {
    const p = products.find((x) => x.id === id), es = productsEs[id];
    if (!p || !es) throw new Error(`{{productos}}: product ${id} is missing or has no Spanish text (src/data/products-es.json)`);
    const href = p.designer ? `/?style=${p.designer}#design` : `${p.page}#design`;
    const track = p.designer ? `data-style="${p.designer}" data-track="select_style"` : `data-track="select_item" data-id="${p.id}"`;
    return `<article class="card product">
  <div class="product-media">${img(p.image || `p-${p.id}`, es.imageAlt, '(min-width: 1000px) 300px, 45vw')}</div>
  <div class="product-body">
    <div class="product-title"><a href="${href}" ${track}>${esc(es.name)}</a></div>
    <p>${esc(es.summary)}</p>
    <div class="product-foot"><span class="price">${money(p.price)}</span><a class="btn btn-sm btn-ghost" href="${href}" ${track}>Diséñalo<span class="visually-hidden">: ${esc(es.name)}</span></a></div>
  </div>
</article>`;
  }).join('\n');
}

// Plain links to every product page (the shop page, so Google can find them without the Ecwid widget).
function productLinks() {
  return `<ul class="product-links" role="list">${products.map((p) => `
  <li><a class="chip" href="${productUrl(p)}">${esc(p.name)}</a></li>`).join('')}
</ul>`;
}

// Review cards: the first six, then the rest behind "Show more reviews" (no JavaScript needed).
// A buyer's photo is shown straight from Etsy (lazy-loaded, so it costs nothing until it's scrolled to);
// tapping it opens the full-size photo.
const PHOTO_HOST = /^https:\/\/(i\.etsystatic\.com|res\.cloudinary\.com)\//;
function reviewCard(r, withPhoto = true) {
  const n = Math.max(0, Math.min(5, Number(r.rating) || 0));
  const photo = withPhoto && PHOTO_HOST.test(r.photo || '') ? r.photo : '';
  const thumb = photo && PHOTO_HOST.test(r.thumb || '') ? r.thumb : photo;
  const about = r.item ? `${r.item}` : 'our leather goods';
  return `
  <li class="card review${photo ? ' has-photo' : ''}">
${photo ? `    <a class="review-photo" href="${esc(photo)}" target="_blank" rel="noopener"><img src="${esc(thumb)}" width="96" height="96" alt="Customer's photo of their ${esc(about)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"></a>
` : ''}    <p class="stars" role="img" aria-label="${n} out of 5 stars">${'★'.repeat(n)}<span aria-hidden="true" class="stars-off">${'★'.repeat(5 - n)}</span></p>
${r.text ? `    <blockquote><p>${esc(r.text).replace(/\n+/g, '<br>')}</p></blockquote>
` : ''}    <p class="review-meta">${esc(r.name || 'Etsy buyer')}${r.verified ? ' <span class="verified" title="Ordered on virtualleather.net; we checked the order is real">Verified buyer</span>' : ''}${r.date ? ` · ${esc(r.date)}` : ''}${r.item ? ` · ${esc(r.item)}` : ''}</p>
  </li>`;
}
function reviewList(list, withPhotos = true) {
  if (!list.length) return '';
  const card = (r) => reviewCard(r, withPhotos);
  const first = list.slice(0, 6), more = list.slice(6);
  return `<ul class="reviews" role="list">${first.map(card).join('')}
</ul>` + (more.length ? `
<details class="more-reviews"><summary>Show more reviews</summary>
<ul class="reviews" role="list">${more.map(card).join('')}
</ul></details>` : '');
}
// Reviews Daniel chose not to show here ("hiddenReviews" in src/config.json: the start of each review's words).
// They stay on Etsy and still count in the Etsy average and total shown with the reviews; the pages call
// what's shown a selection and link to all the reviews on Etsy.
const hiddenReviews = (site.hiddenReviews || []).map((t) => String(t).toLowerCase().replace(/\s+/g, ' ').trim()).filter(Boolean);
const isHidden = (r) => hiddenReviews.some((h) => String(r.text || '').toLowerCase().replace(/\s+/g, ' ').trim().startsWith(h));
// A website review as a review card: the product's name from products.json, the month like Etsy's ("Dec 2026"),
// and a small copy of the photo from Cloudinary.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
const siteReviews = (siteReviewData.reviews || []).filter((r) => products.some((p) => p.id === r.productId)).map((r) => ({
  verified: true, rating: r.rating, text: r.text, name: r.name, isoDate: r.date, productId: r.productId,
  date: `${MONTHS[Number(r.date.slice(5, 7)) - 1]} ${r.date.slice(0, 4)}`,
  item: products.find((p) => p.id === r.productId).name.replace(/\s*\(.*\)$/, ''),
  photo: r.photo || '', thumb: r.photo ? r.photo.replace('/image/upload/', '/image/upload/c_fill,w_192,h_192,q_auto,f_auto/') : ''
}));
const allReviews = [...siteReviews, ...(reviewData.reviews || []).filter((r) => !isHidden(r))];
// Home page: the 12 most recent reviews with words, each with its photo beside it.
const homeReviews = allReviews.filter((r) => r.text).slice(0, 12);
const reviews = () => reviewList(homeReviews);

// Which product an Etsy product name is for, by each product's "reviewMatch" in src/data/products.json.
// Apron names go to an apron (the BBQ apron last, as the most general), so "BBQ apron with bottle opener" is
// the BBQ apron, not the bottle-opener extra; anything else to the bags, knife roll or extras.
const matchOrder = [...products].filter((p) => p.reviewMatch)
  .sort((a, b) => (a.designer === 'bbq') - (b.designer === 'bbq'));
const unmatched = new Set();
function productFor(name) {
  const isApron = /apron/i.test(name) && !/optional extra|add[- ]on/i.test(name);
  const p = matchOrder.find((x) => (x.group === 'aprons') === isApron && new RegExp(x.reviewMatch, 'i').test(name));
  if (!p) unmatched.add(name);
  return p?.id;
}
const reviewsById = {};
for (const r of allReviews) {
  if (r.verified) { (reviewsById[r.productId] ||= []).push(r); continue; }
  for (const id of new Set((r.items || (r.item ? r.item.split(' + ') : [])).map(productFor).filter(Boolean))) {
    (reviewsById[id] ||= []).push(r);
  }
}
// A product page: up to 12 reviews of that product, newest first, with photo reviews of it first among the
// first six. If it has fewer than six, recent reviews of other products fill up the list (each card names
// the product it's about).
function productReviews(id) {
  // Reviews with words only: a photo without words goes in the row of photos below ({{reviewPhotos <id>}}).
  const own = (reviewsById[id] || []).filter((r) => r.text).slice(0, 12);
  const top = [...own.slice(0, 6)].sort((a, b) => !!b.photo - !!a.photo);
  const list = [...top, ...own.slice(6)];
  const ids = new Set(list);
  for (const r of homeReviews) if (list.length < 6 && !ids.has(r)) list.push(r);
  return reviewList(list);
}
function productReviewsSummary(id) {
  const n = (reviewsById[id] || []).filter((r) => r.text).length;
  const p = products.find((x) => x.id === id);
  const shop = rating ? `Our Etsy shop is rated <strong>${esc(rating.score)} out of 5</strong> from ${esc(rating.count)} reviews.` : '';
  const all = `<a href="${esc(site.etsyReviewsUrl)}" target="_blank" rel="noopener">Read all our reviews on Etsy</a>.`;
  const ownSite = siteReviews.filter((r) => r.productId === id);
  const verified = ownSite.length ? ` ${ownSite.length === 1 ? 'One customer who ordered here on our website' : `${ownSite.length} customers who ordered here on our website`} rated it <strong>${esc(siteRating(id).ratingValue)} out of 5</strong> (marked “Verified buyer”: we check each review comes from a real order, and show them whatever their rating).` : '';
  if (!n) return `${shop}${verified} Here's a selection of recent ones, in the customers' own words. ${all}`;
  const name = esc(p ? p.name.replace(/\s*\(.*\)$/, '') : 'product');
  return `${shop}${verified} Here's a selection of what customers said about the ${name}${n < 6 ? ', then recent reviews of our other pieces' : ''}, in their own words. ${all}`;
}
// Google's stars for a product: only from reviews left on this website by customers who ordered here (Google doesn't
// allow marking up reviews copied from another site, such as Etsy). Null when the product has none.
function siteRating(id) {
  const list = siteReviews.filter((r) => r.productId === id);
  if (!list.length) return null;
  const avg = list.reduce((a, r) => a + r.rating, 0) / list.length;
  return { '@type': 'AggregateRating', ratingValue: (Math.round(avg * 10) / 10).toString(), reviewCount: list.length, bestRating: 5, worstRating: 1 };
}
function addSiteRating(node, id) {
  const agg = siteRating(id);
  if (!agg || !node) return;
  node.aggregateRating = agg;
  node.review = siteReviews.filter((r) => r.productId === id).slice(0, 10).map((r) => Object.assign({ '@type': 'Review',
    reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
    author: { '@type': 'Person', name: r.name }, datePublished: r.isoDate }, r.text ? { reviewBody: r.text } : {}));
}
// More photos customers added to their reviews (a row of small photos on the home page): up to 8, newest
// first, leaving out the ones already beside a home page review.
// On a product page ({{reviewPhotos <id>}}), that product's photos not already beside one of its reviews.
function reviewPhotos(id) {
  const shown = id ? (reviewsById[id] || []).filter((r) => r.text).slice(0, 12) : homeReviews;
  const pool = id ? reviewsById[id] || [] : allReviews;
  const withPhoto = pool.filter((r) => !shown.includes(r) && PHOTO_HOST.test(r.photo || '')).slice(0, 8);
  if (withPhoto.length < 2) return '';
  return `<p class="small muted review-photos-title">More photos from our customers (tap to enlarge)</p>
<ul class="review-photos" role="list" aria-label="More photos from our customers">${withPhoto.map((r) => `
  <li><a href="${esc(r.photo)}" target="_blank" rel="noopener"><img src="${esc(PHOTO_HOST.test(r.thumb || '') ? r.thumb : r.photo)}" width="84" height="84" alt="Customer's photo of their ${esc(r.item || 'order')}" loading="lazy" decoding="async" referrerpolicy="no-referrer"></a></li>`).join('')}
</ul>`;
}
const hasReviews = homeReviews.length > 0;
// The shop's Etsy average and review count, as Etsy reports them.
const rating = reviewData.etsyRating && reviewData.etsyReviewCount ? {
  score: reviewData.etsyRating,
  count: Number(reviewData.etsyReviewCount).toLocaleString('en-GB'),
  stars: Math.max(0, Math.min(5, Math.round(Number(reviewData.etsyRating) || 0)))
} : null;

// {{#if flag}} … {{else}} … {{/if flag}} blocks (the {{else}} part is optional).
const FLAGS = { reviews: hasReviews, extraEngraving: !!String(site.extraEngravingProductId || '').trim(),
  recordings: !!site.clarityProjectId };
function ifFlags(s) {
  return s.replace(/\{\{#if (\w+)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if \1\}\}/g,
    (all, k, yes, no = '') => (k in FLAGS ? (FLAGS[k] ? yes : no) : all));
}

// Real photos and a short description for each apron style, shown under the designer preview
// (the designer shows the block for the chosen style).
function gallery() {
  return Object.entries(galleryData).filter(([k]) => !k.startsWith('_')).map(([style, g]) => `
<div class="style-gallery" data-style="${style}" hidden>
  <p class="style-about">${esc(g.about)}</p>
  <p class="gallery-title">Real photos <span class="muted">(tap to enlarge)</span></p>
  <ul class="gallery-strip" role="list">${g.photos.map(([, alt], i) => `
    <li><button type="button" class="gallery-thumb" data-full="/assets/img/gal-${style}-${i}-1080.webp" data-alt="${esc(alt)}">${img(`gal-${style}-${i}`, alt, '112px')}</button></li>`).join('')}
  </ul>
</div>`).join('');
}

// What the shared layout says in each language.
const LANG = {
  en: { lang: 'en', locale: 'en_US', skip: 'Skip to content', quickContact: 'Quick contact',
    waText: "Hi Virtual Leather, I'm on your website and have a question.", waLabel: 'Chat with us on WhatsApp (opens in a new tab)' },
  es: { lang: 'es', locale: 'es_US', skip: 'Ir al contenido', quickContact: 'Contacto rápido',
    waText: 'Hola Virtual Leather, estoy en su página web y tengo una pregunta.', waLabel: 'Escríbenos por WhatsApp (se abre en otra pestaña)' },
};
const ES_PARTIALS = new Set(['header', 'footer', 'consent']);
const waHref = (text) => `${site.whatsappUrl}?text=${encodeURIComponent(text).replace(/'/g, '%27')}`;

async function render(tpl, page, depth = 0) {
  if (depth > 5) throw new Error('Partial nesting too deep');
  let out = tpl;
  const partials = [...out.matchAll(/\{\{>\s*([\w-]+)\s*\}\}/g)];
  for (const [tag, name] of partials) {
    const file = page.lang === 'es' && ES_PARTIALS.has(name) ? `${name}-es` : name;
    out = out.replace(tag, await render(await read(`src/partials/${file}.html`), page, depth + 1));
  }
  return prices(ifFlags(out))
    .replace(/\{\{img ([^}]+)\}\}/g, (_, a) => img(...a.split('|').map((s) => s.trim())))
    .replace(/\{\{products ids ([\d,]+)\}\}/g, (_, ids) => productCards('ids', ids))
    .replace(/\{\{products (\w+)(?: not (\d+))?( soon)?\}\}/g, (_, g, not, soon) => productCards(g, not, !!soon))
    .replace(/\{\{productos ([\d,]+)\}\}/g, (_, ids) => productCardsEs(ids))
    .replace(/\{\{wa ([^}]+)\}\}/g, (_, t) => waHref(t.trim()))
    .replace(/\{\{waText\}\}/g, () => waHref((LANG[page.lang] || LANG.en).waText))
    .replace(/\{\{t (\w+)\}\}/g, (_, k) => esc((LANG[page.lang] || LANG.en)[k]))
    .replace(/\{\{productLinks\}\}/g, () => productLinks())
    .replace(/\{\{reviews\}\}/g, () => reviews())
    .replace(/\{\{reviews (\d+)\}\}/g, (_, id) => productReviews(id))
    .replace(/\{\{reviewsSummary (\d+)\}\}/g, (_, id) => productReviewsSummary(id))
    .replace(/\{\{reviewPhotos(?: (\d+))?\}\}/g, (_, id) => reviewPhotos(id))
    .replace(/\{\{gallery\}\}/g, () => gallery())
    .replace(/\{\{reviewsSummary\}\}/g, () => (rating
      ? `Rated <strong>${esc(rating.score)} out of 5</strong> from ${esc(rating.count)} reviews on our Etsy shop.`
      : ''))
    // Hero line under "Design your apron", linking to the reviews (only when they're on the page).
    .replace(/\{\{reviewsBadge\}\}/g, () => (rating && hasReviews
      ? `<p class="hero-rating"><a href="#reviews"><span class="hero-stars" aria-hidden="true">${'★'.repeat(rating.stars)}<span class="off">${'★'.repeat(5 - rating.stars)}</span></span><strong>${esc(rating.score)} out of 5</strong> from ${esc(rating.count)} Etsy reviews${site.etsySales ? ` · ${esc(site.etsySales)} orders${site.foundingYear ? ` since ${esc(site.foundingYear)}` : ''}` : ''}</a></p>`
      : ''))
    // Product pages: the shop's rating under the title, so a visitor who arrives straight from ChatGPT or Google
    // sees at once that real buyers rate us (otherwise the reviews are far down the page). Light background.
    .replace(/\{\{ratingLine\}\}/g, () => (rating && hasReviews
      ? `<p class="pdp-rating"><a href="#reviews"><span class="pdp-stars" aria-hidden="true">${'★'.repeat(rating.stars)}<span class="off">${'★'.repeat(5 - rating.stars)}</span></span><strong>${esc(rating.score)} out of 5</strong> from ${esc(rating.count)} Etsy reviews${site.etsySales ? ` · ${esc(site.etsySales)} orders${site.foundingYear ? ` since ${esc(site.foundingYear)}` : ''}` : ''}</a></p>`
      : ''))
    .replace(/\{\{ratingLineEs\}\}/g, () => (rating && hasReviews
      ? `<p class="pdp-rating"><a href="/#reviews"><span class="pdp-stars" aria-hidden="true">${'★'.repeat(rating.stars)}<span class="off">${'★'.repeat(5 - rating.stars)}</span></span><strong>${esc(rating.score)} de 5</strong> en ${esc(rating.count)} reseñas de Etsy${site.etsySales ? ` · ${esc(site.etsySales)} pedidos${site.foundingYear ? ` desde ${esc(site.foundingYear)}` : ''}` : ''}</a></p>`
      : ''))
    .replace(/\{\{seasonBar\}\}/g, () => (page.lang === 'es' ? '' : seasonBar()))
    .replace(/\{\{eta\}\}/g, () => eta())
    .replace(/\{\{site\.(\w+)\}\}/g, (_, k) => esc(site[k]))
    .replace(/\{\{page\.(\w+)\}\}/g, (_, k) => esc(page[k]))
    .replace(/\{\{raw page\.(\w+)\}\}/g, (_, k) => page[k] ?? '');
}

// Estimated arrival, next to the order buttons. The text here is what search engines and visitors without
// JavaScript see; main.js (fillEta) turns it into dates from today: a day for the design proof, 1 to 3 working
// days to make it, then 3 to 5 working days to the US (weekends and Colombian holidays in etaHolidays skipped).
function eta() {
  return `<p class="eta" data-eta>Made in 1 to 3 days after you approve your design proof, then 3 to 5 days to the US.</p>
${xmasLine()}`;
}

// Christmas order-by dates (config christmasOrderBy for the US, christmasOrderByEurope). Each part is left
// out of the build after its date, and HIDE_PAST removes it in the browser once the date has passed, in case
// the site isn't rebuilt. Used by the bar at the top of every page and the line under the order buttons.
const xmasOpen = (until) => until && new Date() <= new Date(`${until}T23:59:59-05:00`);
const xmasDay = (until) => new Date(`${until}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const HIDE_PAST = `<script>document.querySelectorAll('[data-until],[data-after]').forEach(function(e){var n=new Date(),u=e.dataset.until,a=e.dataset.after;if((u&&n>new Date(u+'T23:59:59-05:00'))||(a&&n<=new Date(a+'T23:59:59-05:00')))e.remove()})</script>`;
function xmasEurope(prefix) {
  const eu = site.christmasOrderByEurope;
  return xmasOpen(eu) ? `<span data-until="${esc(eu)}">${prefix}<strong>${esc(xmasDay(eu))}</strong> for Europe</span>` : '';
}

// Late gifts (config lateGiftUntil, Daniel 15 Dec 2026): once the US order-by date has passed, and until this
// day ends, the bar and the line under the order buttons say we email the design proof to print and put under
// the tree, and the real thing follows. Both are built from the order-by date on, so the switch happens in the
// browser (data-after) even if the site isn't rebuilt that night.
const lateOpen = () => site.lateGiftUntil && xmasOpen(site.lateGiftUntil);
const lateAttrs = () => `${site.christmasOrderBy ? ` data-after="${esc(site.christmasOrderBy)}"` : ''} data-until="${esc(site.lateGiftUntil)}"`;
const pastOrderBy = () => !xmasOpen(site.christmasOrderBy);

function seasonBar() {
  const until = site.christmasOrderBy;
  const xmas = xmasOpen(until);
  const late = lateOpen();
  if (!xmas && !late) return '';
  const bars = [];
  if (xmas) bars.push(`<p class="season-bar" data-until="${esc(until)}">Order by <strong>${esc(xmasDay(until))}</strong> for Christmas delivery in the US${xmasEurope(', ')}. <a href="/#design">Design yours</a></p>`);
  if (late) bars.push(`<p class="season-bar"${pastOrderBy() ? ` data-until="${esc(site.lateGiftUntil)}"` : lateAttrs()}>Ordering for Christmas? We'll email you the design proof to print and put under the tree, and the real thing follows. <a href="/#design">Design yours</a></p>`);
  return `${bars.join('\n')}
${HIDE_PAST}
<script>document.addEventListener('DOMContentLoaded',function(){document.querySelectorAll('.season-bar a').forEach(function(a){if(document.getElementById('design'))a.href='#design'})})</script>`;
}

// The same message under the order buttons, where a gift buyer decides.
function xmasLine() {
  const until = site.christmasOrderBy;
  const xmas = xmasOpen(until);
  const late = lateOpen();
  if (!xmas && !late) return '';
  const lines = [];
  if (xmas) lines.push(`<p class="xmas-by small" data-until="${esc(until)}">For Christmas: order by <strong>${esc(xmasDay(until))}</strong> for US delivery${xmasEurope(', or by ')}.</p>`);
  if (late) lines.push(`<p class="xmas-by small"${pastOrderBy() ? ` data-until="${esc(site.lateGiftUntil)}"` : lateAttrs()}>A Christmas gift? We'll email you the design proof to print and put under the tree, and the real thing follows.</p>`);
  return `${lines.join('\n')}
${HIDE_PAST}`;
}

const outDir = path.join(root, 'site');
const htmlIn = async (dir) => (await fs.readdir(path.join(root, 'src/pages', dir))).filter((f) => f.endsWith('.html')).map((f) => dir + f);
const pageFiles = [...await htmlIn(''), ...await htmlIn('es/')];
const alternates = {}; // Spanish page's address -> the English page it's the version of
const sitemap = [];

for (const file of pageFiles) {
  const src = prices(ifFlags(await read(`src/pages/${file}`)));
  const m = src.match(/^<!--(\{[\s\S]*?\})-->\n?/);
  if (!m) throw new Error(`${file}: missing JSON header`);
  const page = JSON.parse(m[1]);
  const slug = file.replace(/\.html$/, '').replace(/\/index$/, ''); // es/index.html -> /es/
  page.lang = file.startsWith('es/') ? 'es' : 'en';
  page.path = slug === 'index' ? '/' : slug === '404' ? '/404.html' : `/${slug}/`;
  page.canonical = site.siteUrl + (page.path === '/404.html' ? '/' : page.path);
  // A page for a product sold only with the Stripe checkout: not indexed while the site is on Ecwid.
  if (page.stripeOnly && site.checkout !== 'stripe') page.noindex = true;
  page.robots = page.noindex ? 'noindex, follow' : 'index, follow';
  page.ogType ||= 'website';
  page.title = fitTitle(page.title);
  await setOgImage(page, page.ogImage || 'hero-bbq', page.ogImageAlt || (page.ogImage ? '' : 'A man wearing a tan leather BBQ apron engraved "Paul Smith", with a beer bottle in the drink holder'));
  if (page.jsonld) addShipping(page.jsonld);
  // A product's own page (knife roll, backpack, duffle bag): Google's stars from the website reviews, if it has any.
  if (page.jsonld?.['@type'] === 'Product' && page.jsonld.sku) addSiteRating(page.jsonld, String(page.jsonld.sku));
  const bodySrc = src.slice(m[0].length);
  page.body = await render(bodySrc + visibleFaq(page, bodySrc), page);
  const crumbs = breadcrumbJsonld(page.body, page.canonical);
  page.jsonldTag = [page.jsonld, crumbs, page.faqFromPage && faqJsonld(page.body)].filter(Boolean)
    .map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n');
  const html = await render(await read('src/partials/layout.html'), page);
  const dest = slug === 'index' ? 'index.html' : slug === '404' ? '404.html' : `${slug}/index.html`;
  await fs.mkdir(path.dirname(path.join(outDir, dest)), { recursive: true });
  await fs.writeFile(path.join(outDir, dest), html);
  if (!page.noindex && slug !== '404') sitemap.push(page.canonical);
  if (page.alternateOf) {
    if (!pageFiles.includes(`${page.alternateOf}.html`)) throw new Error(`${file}: alternateOf "${page.alternateOf}" is not a page`);
    alternates[page.canonical] = `${site.siteUrl}/${page.alternateOf}/`;
  }
  console.log('built', dest);
}

// One page per product: /products/<slug>/ (one stable slug per Ecwid product id; the Google Merchant
// Center feed links to these too). Copy comes from src/data/products.json, photos from gallery.json.
const tick = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20"><path fill="none" stroke="currentColor" stroke-width="2.4" d="m4 10 4 4 8-9"/></svg>';
const GROUP_LABEL = { aprons: 'Leather aprons', more: 'Leather bags & cases', extras: 'Extras & leather care' };
const engravingLine = FLAGS.extraEngraving ? 'Two engravings included (name, initials, phrase or logo, with no logo fee), in 10 fonts; extra spots $5 each' : 'Name, initials, phrase or logo engraving included (no logo fee), in 10 fonts';

// The apron's key specs as countable facts (AI shopping answers quote counts like "17 colors, 9 monogram styles").
const APRON_SPECS = [['Fit', 'Made to measure from height and build'], ['Leather', 'Full-grain cowhide, 1.6 mm thick'],
  ['Leather colors', '3 (natural tan, dark brown, black)'], ['Color combinations', '9 (pockets and straps matching or contrasting)'],
  ['Engraving fonts', '10'], ['Engravings included', FLAGS.extraEngraving ? '2 (name, initials, phrase or logo)' : 'Name, initials, phrase or logo'],
  ['Logo fee', 'None'], ['Design proof', 'Free, before we make it'], ['US shipping', 'Free, import duties paid']]
  .map(([name, value]) => ({ '@type': 'PropertyValue', name, value }));
const AFTERCARE = 'Help after delivery: if a strap, rivet or stitch ever needs attention, message us and we\'ll help';
const SPLIT_USE = 'Worn every day by blacksmiths, forgers and tattoo artists. It isn\'t certified welding safety gear';
function productFacts(p) {
  if (p.group === 'aprons') return ['Made to measure from the wearer\'s height and build', 'Full-grain Colombian cowhide, 1.6 mm thick, handmade', 'Weighs about 800 g (1.8 lb) with its bag and accessories', engravingLine,
    hasLeatherColors(p) ? '3 leather colors (natural tan, dark brown, black) and 9 color combinations: pockets and straps in a matching or contrasting color' : 'Tan, dark brown or black leather, with pockets and straps in a matching or contrasting color', 'Free live preview online, then a design proof to approve before we start', 'Made in 1 to 3 days after you approve, then tracked shipping (3 to 5 days to the US)', 'Free shipping to the US with import duties paid (nothing to pay on delivery); $15 per order to Europe', AFTERCARE, ...(p.id === '619501025' ? [SPLIT_USE] : [])];
  if (p.stripeOnly) return ['Full-grain Colombian cowhide, handmade', ...(p.colors && p.colors.some((c) => /^Hair-on/.test(c)) ? ['Also in hair-on cowhide'] : []),
    'Personalized with your name, initials, a phrase or your logo, included', 'Design proof to approve before we start',
    'Made in 1 to 3 days after you approve, then tracked shipping (3 to 5 days to the US)',
    ...(p.addOn ? ['Sold as an add-on: order it together with an apron, bag or case'] : ['Free US shipping on orders of $150 or more']), AFTERCARE];
  if (p.group === 'more') return ['Full-grain Colombian cowhide, 1.6 mm thick, handmade', 'Personalized with your name, phrase or logo',
    'Design proof to approve before we start', 'Made in 1 to 3 days after you approve, then tracked shipping (3 to 5 days to the US)', 'Free shipping to the US with import duties paid (nothing to pay on delivery); $15 per order to Europe', AFTERCARE];
  return ['Shipped from Colombia with tracking', 'Ships free with your order'];
}

// Products with a leather colour to choose (the apron extras): the store's spelling of each choice (Ecwid "Color").
const EXTRA_COLORS = { 619483308: ['Tanned or Light Brown', 'Dark Brown', 'Black'], 688211109: ['Tanned or Light Brown', 'Dark Brown', 'Black'] };

// Products without a designer of their own (stripeOnly): a short order form (size, leather, engraving, logo file)
// that cart.js turns into a cart line. On Ecwid it can't be ordered yet, so it says so.
function orderForm(p) {
  const id = `of-${p.id}`;
  const sel = (name, label, opts) => `<label class="of-field"><span>${label}</span><select name="${name}" required>${opts.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join('')}</select></label>`;
  return `<form class="order-form card panel" data-order-form="${p.id}" hidden>
        ${p.choices ? sel('Size', 'Size', Object.keys(p.choices).map((k) => k)) : ''}
        ${p.colors ? sel('Color', 'Leather', p.colors) : ''}
        <label class="of-field"><span>Engraving (name, initials or phrase)</span><input name="Engraving" maxlength="120" placeholder="e.g. J.M.R. or Happy travels, love Ana"></label>
        <label class="of-field"><span>Logo or design (optional)</span><input type="file" name="logo" accept="image/*,.pdf,.svg,.ai,.eps"></label>
        <label class="of-field"><span>Anything else we should know (optional)</span><textarea name="Notes" rows="2" maxlength="600" placeholder="Where to put the engraving, font, your laptop model..."></textarea></label>
        <button class="btn btn-dark" type="submit">Add to cart</button>
        <p class="small muted">We send you a design proof to approve before we make it.</p>
      </form>
      <p class="small muted" data-order-soon>This product is coming soon to our online shop. To order it now, message us on WhatsApp.</p>`;
}

function productCta(p) {
  if (p.stripeOnly) return `<a class="btn btn-ghost" href="${site.whatsappUrl}?text=${encodeURIComponent(`Hi Virtual Leather, I have a question about the ${p.name}.`)}" target="_blank" rel="noopener" data-track="contact" data-channel="whatsapp" data-location="product">Ask us on WhatsApp</a>`;
  const shop = `<a class="btn btn-dark" href="/shop/#!/p/${p.id}" data-track="select_item" data-id="${p.id}" data-name="${esc(p.name)}" data-price="${p.price}">Order in our shop</a>`;
  const wa = `<a class="btn btn-ghost" href="${site.whatsappUrl}?text=${encodeURIComponent(`Hi Virtual Leather, I have a question about the ${p.name}.`)}" target="_blank" rel="noopener" data-track="contact" data-channel="whatsapp" data-location="product">Ask us on WhatsApp</a>`;
  if (p.designer) return `<a class="btn btn-dark" href="/?style=${p.designer}#design" data-track="select_style" data-style="${p.designer}">Design yours and see a preview</a>${wa}`;
  // Apron extras can be bought on their own (e.g. a customer who forgot one) or added to a new apron.
  if (p.group === 'extras' && p.id !== '619498559') return `${shop.replace('Order in our shop', 'Buy it on its own')}<a class="btn btn-ghost" href="/#design">Add it to a new apron</a>${wa}`;
  return shop + wa;
}

const productPhotos = (p) => [[p.image || `p-${p.id}`, p.imageAlt || p.name],
  ...(p.photos || []),
  ...((galleryData[p.gallery] || {}).photos || []).map(([, alt], i) => [`gal-${p.gallery}-${i}`, alt])];

// Engraving ideas on apron pages: real engraved aprons, each opening the designer for this style.
const ENGRAVING_IDEAS = [
  ['work-grill-master', 'Tan leather apron engraved "Felipe Grill Master" with the beer circle', 'Grill Master + name'],
  ['work-monogram', 'Dark brown leather apron with an engraved monogram and the name Edwin', 'Monogram and name'],
  ['gal-bbq-7', 'Tan leather apron engraved with a name and the message "Happy Third Wedding Anniversary! Love, Wife"', 'A message for a date'],
  ['work-crest', 'Tan leather apron engraved with a family crest', 'Family crest'],
  ['work-tan-logo', 'Tan leather apron engraved with a business logo', 'Your business logo'],
];
function engravingIdeas(p) {
  return `  <section class="product-ideas" aria-labelledby="ideas-title">
    <p class="eyebrow">Engraving ideas</p>
    <h2 id="ideas-title" class="subhead">What people put on theirs</h2>
    <div class="scroller" tabindex="0" role="region" aria-label="Engraving ideas (scrolls sideways)">${ENGRAVING_IDEAS.map(([n, alt, cap]) => `
      <figure><a href="/?style=${p.designer}#design" data-track="select_style" data-style="${p.designer}">${img(n, alt, '300px')}</a><figcaption>${esc(cap)}</figcaption></figure>`).join('')}
    </div>
    <p><a class="btn btn-ghost" href="/?style=${p.designer}#design" data-track="select_style" data-style="${p.designer}">Try your own engraving</a></p>
  </section>
`;
}

function productBody(p) {
  const photos = productPhotos(p);
  const about = (galleryData[p.gallery] || {}).about || p.summary;
  const related = products.filter((x) => x.group === p.group && x.id !== p.id);
  return `<div class="wrap pp">
  <nav class="breadcrumb small" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">›</span> <a href="/shop/">Shop</a> <span aria-hidden="true">›</span> <span aria-current="page">${esc(p.name)}</span></nav>
  <div class="product-layout">
    <div class="product-photos">
      <div class="product-main">${img(photos[0][0], photos[0][1], '(min-width: 900px) 560px, 100vw', 'eager')}</div>
${photos.length > 1 ? `      <ul class="product-thumbs" role="list">${photos.slice(1).map(([n, alt]) => `
        <li>${img(n, alt, '(min-width: 900px) 180px, 45vw')}</li>`).join('')}
      </ul>` : ''}
    </div>
    <div class="product-info">
      <p class="eyebrow">${esc(GROUP_LABEL[p.group])}</p>
      <h1>${esc(p.name)}</h1>
      <p class="product-price"><strong>${p.choices && new Set(Object.values(p.choices)).size > 1 ? 'From ' : ''}${money(p.price)}</strong> <span class="muted">USD${p.group === 'aprons' ? ' · free US shipping' : ''}</span></p>
      <p class="product-lead">${esc(about)}</p>
      <ul class="hero-facts product-facts" role="list">${productFacts(p).map((f) => `
        <li>${tick}${esc(f)}</li>`).join('')}
      </ul>
      ${p.stripeOnly ? orderForm(p) : ''}<div class="btn-row">${productCta(p)}</div>
      {{eta}}
      ${site.paymentMethods ? `<p class="small muted">Pay securely by ${esc(site.paymentMethods)}.</p>
` : ''}${p.group === 'aprons' ? `      <p class="small muted">Ordering for a restaurant, shop or team? See <a href="/custom-logo-aprons/">logo aprons for business</a>, in any quantity.</p>
` : ''}      <p class="small muted">Questions about sizes, delivery or returns? See our <a href="/#faq">FAQ</a> and <a href="/shipping-returns/">shipping &amp; returns</a>.</p>
    </div>
  </div>
${p.designer ? engravingIdeas(p) : ''}${hasReviews ? `  <section class="product-reviews" id="reviews" aria-labelledby="reviews-title">
    <p class="eyebrow">Reviews</p>
    <h2 id="reviews-title" class="subhead">What our customers say</h2>
    <p>{{reviewsSummary ${p.id}}}</p>
{{reviews ${p.id}}}
{{reviewPhotos ${p.id}}}
    <p class="small muted etsy-notice">Reviews from our Etsy shop, shown with the Etsy API. This application uses the Etsy API but is not endorsed or certified by Etsy, Inc.</p>
  </section>
` : ''}${related.length ? `  <section class="product-related" aria-labelledby="related-title">
    <h2 id="related-title" class="subhead">You might also like</h2>
    <div class="grid">
${productCards(p.group, p.id, !listed(p) || !!p.stripeOnly)}
    </div>
  </section>` : ''}
</div>`;
}

// mainJpeg: the JPEG copy of the main photo (og:image), listed first because not every crawler or AI
// shopping tool reads WebP; the next photos follow as WebP.
function productJsonld(p, url, mainJpeg) {
  const offer = { '@type': 'Offer', url, price: Number(p.price).toFixed(2), priceCurrency: site.currency,
    availability: 'https://schema.org/InStock', itemCondition: 'https://schema.org/NewCondition',
    seller: { '@type': 'Organization', name: site.siteName } };
  offer.shippingDetails = shippingDetailsFor(p.price);
  offer.hasMerchantReturnPolicy = p.returnable ? RETURNS_14_DAYS : RETURNS_NOT_PERMITTED;
  return { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Product', '@id': `${url}#product`, name: p.name, description: (galleryData[p.gallery] || {}).about || p.summary,
      image: [mainJpeg, ...productPhotos(p).slice(1, 4).map(([n]) => imgUrl(n))], sku: p.id, productID: p.id,
      brand: { '@type': 'Brand', name: site.siteName }, material: 'Full-grain leather', ...(hasLeatherColors(p) ? { color: LEATHER_COLORS } : {}), countryOfOrigin: { '@type': 'Country', name: site.madeIn }, offers: offer,
      ...(p.group === 'aprons' ? { additionalProperty: APRON_SPECS.filter((x) => hasLeatherColors(p) || !/color/i.test(x.name)) } : {}),
      ...(siteRating(p.id) ? (() => { const n = {}; addSiteRating(n, p.id); return n; })() : {}) },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${site.siteUrl}/` },
      { '@type': 'ListItem', position: 2, name: 'Shop', item: `${site.siteUrl}/shop/` },
      { '@type': 'ListItem', position: 3, name: p.name, item: url }] }] };
}

await fs.rm(path.join(outDir, 'products'), { recursive: true, force: true });
for (const p of allProducts.filter((x) => !x.page)) {
  if (!p.slug) throw new Error(`products.json: ${p.id} has no slug`);
  const page = { title: fitTitle(`${p.title || p.name} | ${site.siteName}`), description: prices(p.description || p.summary), bodyClass: 'product-page-body',
    path: productUrl(p), robots: listed(p) ? 'index, follow' : 'noindex, follow', ogType: 'product' };
  page.canonical = site.siteUrl + page.path;
  await setOgImage(page, productPhotos(p)[0][0], productPhotos(p)[0][1]);
  page.jsonldTag = `<script type="application/ld+json">${JSON.stringify(productJsonld(p, page.canonical, page.ogImage)).replace(/</g, '\\u003c')}</script>`;
  page.body = await render(productBody(p), page);
  const dest = `products/${p.slug}/index.html`;
  await fs.mkdir(path.dirname(path.join(outDir, dest)), { recursive: true });
  await fs.writeFile(path.join(outDir, dest), await render(await read('src/partials/layout.html'), page));
  if (listed(p)) sitemap.push(page.canonical);
  console.log('built', dest);
}


// Runtime config for the browser (only public, non-secret values).
const pub = {
  siteUrl: site.siteUrl, whatsappNumber: site.whatsappNumber, email: site.email,
  ecwidStoreId: site.ecwidStoreId, currency: site.currency, extraEngravingId: site.extraEngravingProductId || '',
  ga4MeasurementId: site.ga4MeasurementId, metaPixelId: site.metaPixelId, clarityProjectId: site.clarityProjectId || '',
  cloudinaryCloud: site.cloudinaryCloud || '', cloudinaryPreset: site.cloudinaryPreset || '',
  orderWorker: site.orderWorker || '',
  etaHolidays: site.etaHolidays || [],
  googleCustomerReviewsId: site.googleCustomerReviewsId || '',
  extraEngravingPrice: priceOf('engraving'),
  // "ecwid" (the Ecwid shop) or "stripe" (our own cart, paid on Stripe's checkout page through the order Worker;
  // see site/assets/js/cart.js and worker/src/stripe.js). ?checkout=stripe on any page tries the other one on that
  // device only, ?checkout=ecwid goes back.
  checkout: site.checkout === 'stripe' ? 'stripe' : 'ecwid',
  // The "Pay with PayPal" button on the cart (worker/src/paypal.js).
  paypal: site.paypal === true,
  shipping: site.shipping || null,
  secondItem: site.secondItem || null,
  products: Object.fromEntries(allProducts.map((p) => [p.id, Object.assign({ name: p.name, price: p.price, group: p.group, url: productUrl(p),
    thumb: `/assets/img/${p.image || `p-${p.id}`}-${images[p.image || `p-${p.id}`].widths[0]}.webp` }, p.designer ? { designer: p.designer } : {}, p.page ? { page: p.page } : {},
    EXTRA_COLORS[p.id] || p.colors ? { colors: EXTRA_COLORS[p.id] || p.colors } : {},
    p.stripeOnly ? { stripeOnly: true } : {},
    p.addOn ? { addOn: true } : {},
    choicesOf(p) ? { choices: choicesOf(p) } : {})])),
};
// The price list the order Worker charges from at checkout (worker/src/stripe.js): it reads this published copy, so
// the price the customer pays is always the site's, worked out on the server (never taken from the browser).
await fs.mkdir(path.join(outDir, 'assets/data'), { recursive: true });
await fs.writeFile(path.join(outDir, 'assets/data/catalog.json'), JSON.stringify({
  _comment: 'Generated by tools/build.mjs. Prices from src/data/prices.json (Ecwid) or src/data/products.json.',
  currency: site.currency, shipping: site.shipping || null, secondItem: site.secondItem || null,
  products: Object.fromEntries([...allProducts.map((p) => [p.id, { name: p.name, price: p.price, group: p.group,
    // Only the main products are shipped as parcels; the extras travel with them (Ecwid: "doesn't require shipping").
    // main: an order needs at least one (extras and add-ons like the keyring aren't sold on their own).
    ships: p.group !== 'extras', main: p.group !== 'extras' && !p.addOn, image: imgUrl(p.image || `p-${p.id}`, false),
    ...(choicesOf(p) ? { choices: choicesOf(p) } : {}),
    ...(EXTRA_COLORS[p.id] || p.colors ? { colors: EXTRA_COLORS[p.id] || p.colors } : {}) }]),
    ...(site.extraEngravingProductId ? [[String(site.extraEngravingProductId), { name: 'Extra engraving', price: priceOf('engraving'), group: 'engraving', ships: false }]] : [])]),
}, null, 2) + '\n');
await fs.writeFile(path.join(outDir, 'assets/js/config.js'),
  `// Generated by tools/build.mjs from src/config.json. Do not edit by hand.\nwindow.VL_CONFIG = ${JSON.stringify(pub, null, 2)};\n`);

// The reviews shown, published with the site: each deploy starts from this copy, so the reviews stay up
// when Etsy can't be reached (see .github/workflows/deploy.yml).
const reviewsCopy = path.join(outDir, 'assets/data/reviews.json');
if (hasReviews) {
  await fs.mkdir(path.dirname(reviewsCopy), { recursive: true });
  await fs.writeFile(reviewsCopy, JSON.stringify(reviewData, null, 2) + '\n');
} else {
  await fs.rm(reviewsCopy, { force: true });
}

// The approved website reviews, published with the site so each deploy starts from them (deploy.yml).
await fs.writeFile(path.join(outDir, 'assets/data/site-reviews.json'), JSON.stringify(siteReviewData, null, 2) + '\n');

// Etsy product names no product page claims (their reviews still show on the home page): add a word from
// the name to that product's "reviewMatch" in src/data/products.json.
if (unmatched.size) console.warn('Reviews not matched to a product page: ' + [...unmatched].join(' | '));
console.log('Reviews per product page: ' + products.map((p) => `${p.name} ${(reviewsById[p.id] || []).length}`).join(', '));

// Short links (src/config.json "shortLinks"): /bio/, /etsy/ … send the visitor straight on to the home page
// with UTM tags, so Google Analytics knows which link brought them. Tiny pages, kept out of search and the sitemap.
for (const [slug, l] of Object.entries(site.shortLinks || {})) {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`shortLinks: bad slug "${slug}"`);
  const q = new URLSearchParams({ utm_source: l.source, utm_medium: l.medium, utm_campaign: l.campaign });
  const to = `/${l.path ? l.path.replace(/^\/+/, '') : ''}?${q}`;
  await fs.mkdir(path.join(outDir, slug), { recursive: true });
  await fs.writeFile(path.join(outDir, slug, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<!-- Short link for: ${esc(l.use || slug)}. Generated by tools/build.mjs from src/config.json (shortLinks). -->
<title>Virtual Leather</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${esc(site.siteUrl)}/">
<meta http-equiv="refresh" content="0; url=${esc(to)}">
<script>location.replace(${JSON.stringify(to)} + location.hash);</script>
</head><body><p><a href="${esc(to)}">Continue to Virtual Leather</a></p></body></html>
`);
  console.log('short link', `/${slug}/`, '->', to);
}

// The product addresses the shop had on Ecwid (/<name>-p<id>, tools/ecwid-products.json). ChatGPT, search engines and
// shared links still use them, and the 404 page only helps visitors with JavaScript. So each main product gets a real
// page at its old address: the product's current facts, then straight on to its page (canonical, so it isn't a copy).
const oldProducts = JSON.parse(await read('tools/ecwid-products.json'));
for (const p of products.filter((x) => x.group !== 'extras' && !x.stripeOnly)) {
  const old = oldProducts.find((x) => String(x.id) === p.id);
  const slug = old && new URL(old.url).pathname.slice(1);
  if (!slug) continue;
  if (!/^[A-Za-z0-9-]+-p\d+$/.test(slug)) throw new Error(`Old product address: bad slug "${slug}"`);
  const to = productUrl(p), url = site.siteUrl + to;
  // "From" when the product's other sizes cost more.
  const sizes = Object.values(p.stripeChoices || {});
  const price = (sizes.length && sizes.every((n) => n > p.price) ? 'From ' : '') + money(p.price);
  await fs.mkdir(path.join(outDir, slug), { recursive: true });
  await fs.writeFile(path.join(outDir, slug, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<!-- Old shop address of: ${esc(p.name)}. Generated by tools/build.mjs from tools/ecwid-products.json. -->
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.name)} | Virtual Leather</title>
<link rel="canonical" href="${esc(url)}">
<meta http-equiv="refresh" content="0; url=${esc(to)}">
<script>location.replace(${JSON.stringify(to)} + location.search + location.hash);</script>
</head><body>
<h1>${esc(p.name)}</h1>
<p>This product has moved to <a href="${esc(to)}">${esc(url)}</a>.</p>
<p>${esc(p.summary)}</p>
<p>${price} USD with engraving included. Free US shipping, and we pay the US import duties. Full-grain Colombian leather, made to order in 1 to 3 days after you approve the design proof.</p>
<p><img src="/assets/img/p-${p.id}-480.webp" width="480" alt="${esc(p.imageAlt)}"></p>
</body></html>
`);
  console.log('old product address', `/${slug}`, '->', to);
}

// The prices used, published with the site: each deploy starts from this copy (see deploy.yml), so the
// site keeps the latest Ecwid prices even when Ecwid can't be reached during a build.
await fs.mkdir(path.join(outDir, 'assets/data'), { recursive: true });
await fs.writeFile(path.join(outDir, 'assets/data/prices.json'), JSON.stringify(priceData, null, 2) + '\n');

// GitHub Pages: custom domain + serve files as-is (no Jekyll processing).
await fs.writeFile(path.join(outDir, 'CNAME'), new URL(site.siteUrl).hostname + '\n');
await fs.writeFile(path.join(outDir, '.nojekyll'), '');

// Google Merchant Center product feed (free listings and Shopping ads), US only for now. Merchant Center
// fetches https://virtualleather.net/feed/google.xml daily, so prices on Google always match the site.
// Apron extras and the leather grease are left out: they're add-ons, not products people search for.
// Shipping (free, from Colombia), handling time and returns are also set in Merchant Center itself.
const us = (s) => s.replace(/personalis/g, 'personaliz').replace(/Personalis/g, 'Personaliz'); // US spelling for US shoppers
const FEED_TYPE = { aprons: 'Leather aprons', more: 'Leather bags & cases' };
// Google product category (Google's taxonomy, by its full name), which Pinterest and Microsoft also read: without
// it Pinterest shows our pins less in its recommendations and search. Kitchen and BBQ aprons count as food
// service uniforms; work aprons (barber, forging, woodworking) as uniforms in general.
const FOOD = 'Apparel & Accessories > Clothing > Uniforms > Food Service Uniforms';
const GOOGLE_CATEGORY = {
  619498562: FOOD, 738486114: FOOD, 619505538: FOOD,
  619492033: 'Apparel & Accessories > Clothing > Uniforms',
  619501025: 'Apparel & Accessories > Clothing > Uniforms',
  619498560: 'Apparel & Accessories > Clothing > Uniforms',
  619492031: 'Home & Garden > Kitchen & Dining > Kitchen Tools & Utensils',
  619488531: 'Luggage & Bags > Backpacks',
  619501024: 'Luggage & Bags > Duffel Bags',
};
// Shopping feeds keep the products sold before the switch to our own checkout (Daniel promotes only aprons,
// knife rolls, duffles and the backpack); the new goods ("stripeOnly") and add-ons stay out until he says.
const feedProducts = products.filter((p) => FEED_TYPE[p.group] && !p.stripeOnly && !p.addOn);
// Leather-color variants for the shopping feeds (Google, Bing, Pinterest, ChatGPT): one item per color, with a
// photo in that color, grouped by item_group_id, so a search for a "black BBQ apron" finds a black one. The link
// opens the designer with that color picked (?color=, read by designer.js). The first color keeps the product's
// own id and main photo. [designer color key, label, photo (null = main photo)]
const COLOR_VARIANTS = {
  '619498562': [['tan', 'Natural Tan', null], ['brown', 'Dark Brown', 'gal-bbq-12'], ['black', 'Black', 'gal-bbq-10']],
};
const feedVariants = (p) => (COLOR_VARIANTS[p.id] || [[null, null, null]]).map(([key, label, photo], i) => ({
  p, key, label, photo, id: i === 0 ? p.id : `${p.id}-${key}`, group: COLOR_VARIANTS[p.id] ? `${p.id}-colors` : null,
  title: label ? `${p.title || p.name} - ${label}` : (p.title || p.name),
  query: key ? `color=${key}&` : '',
}));
const feedItems = (await Promise.all(feedProducts.flatMap(feedVariants).map(async (v) => {
  const { p } = v;
  const photos = productPhotos(p).map(([n]) => imgUrl(n));
  const mainImage = v.photo ? (await ogImage(v.photo)).url : (ogMade.get(productPhotos(p)[0][0])?.url || photos[0]);
  const about = (galleryData[p.gallery] || {}).about || p.description || p.summary;
  const description = `${prices(about)} Personalized: engraved with your name, phrase or logo. Handmade to order in Colombia; you approve a design proof before we make it.`;
  const tags = [
    ['g:id', v.id],
    ...(v.group ? [['g:item_group_id', v.group]] : []),
    ['g:title', us(v.title)],
    ['g:description', us(description)],
    ['g:link', `${site.siteUrl}${productUrl(p)}?${v.query}utm_source=google&utm_medium=shopping&utm_campaign=free_listings`],
    ['g:image_link', mainImage], // JPEG, the most widely accepted
    ...photos.slice(1, 11).filter((u) => !v.photo || !u.includes(`/${v.photo}-`)).map((u) => ['g:additional_image_link', u]),
    ['g:availability', 'in_stock'],
    ['g:price', `${Number(p.price).toFixed(2)} ${site.currency}`],
    ['g:condition', 'new'],
    ['g:brand', site.siteName],
    ['g:identifier_exists', 'no'],
    ...(GOOGLE_CATEGORY[p.id] ? [['g:google_product_category', GOOGLE_CATEGORY[p.id]]] : []),
    ['g:product_type', `${FEED_TYPE[p.group]} > ${p.name}`],
    ['g:material', 'Full-grain leather'],
    ['g:color', v.label ? v.label.replace('Natural ', '') : hasLeatherColors(p) ? 'Tan/Brown/Black' : 'Brown'],
    ['g:age_group', 'adult'],
    ['g:gender', 'unisex'],
    ['g:size', 'One Size'],
    ['g:is_bundle', 'no'],
    ['g:min_handling_time', '1'],
    ['g:max_handling_time', '3'],
    ['g:custom_label_0', p.group],
  ];
  return `    <item>\n${tags.map(([k, v]) => `      <${k}>${esc(v)}</${k}>`).join('\n')}
      <g:shipping><g:country>US</g:country><g:service>Tracked shipping from Colombia</g:service><g:price>0.00 ${site.currency}</g:price><g:min_transit_time>3</g:min_transit_time><g:max_transit_time>5</g:max_transit_time></g:shipping>
    </item>`;
})));
await fs.mkdir(path.join(outDir, 'feed'), { recursive: true });
await fs.writeFile(path.join(outDir, 'feed/google.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${esc(site.siteName)}</title>
    <link>${site.siteUrl}/</link>
    <description>${esc(site.siteName)} products for Google Merchant Center</description>
${feedItems.join('\n')}
  </channel>
</rss>
`);
console.log(`built feed/google.xml (${feedItems.length} products)`);

// Pinterest catalog: the same products, read daily from https://virtualleather.net/feed/pinterest.xml.
// Links say utm_source=pinterest so visits from product pins are counted as Pinterest, not Google, and only
// the JPEG main photo is kept, because Pinterest catalogs take JPEG and PNG images.
const pinterestXml = (await fs.readFile(path.join(outDir, 'feed/google.xml'), 'utf8'))
  .replaceAll('utm_source=google&amp;utm_medium=shopping&amp;utm_campaign=free_listings', 'utm_source=pinterest&amp;utm_medium=social&amp;utm_campaign=catalog')
  .replace(/\n\s*<g:additional_image_link>[^<]*\.webp<\/g:additional_image_link>/g, '')
  .replace('products for Google Merchant Center', 'products for Pinterest');
await fs.writeFile(path.join(outDir, 'feed/pinterest.xml'), pinterestXml);
console.log(`built feed/pinterest.xml (${feedItems.length} products)`);

// Microsoft Merchant Center (Bing Shopping, which Copilot and ChatGPT search draw on), read daily from
// https://virtualleather.net/feed/bing.xml. Microsoft's free Product listings need plain product links with no
// campaign tracking, so the UTM tags are dropped; JPEG main photo only, like Pinterest.
const bingXml = (await fs.readFile(path.join(outDir, 'feed/google.xml'), 'utf8'))
  .replace(/(\?|&amp;)utm_source=google&amp;utm_medium=shopping&amp;utm_campaign=free_listings/g, '')
  .replace(/\n\s*<g:additional_image_link>[^<]*\.webp<\/g:additional_image_link>/g, '')
  .replace('products for Google Merchant Center', 'products for Microsoft Merchant Center');
await fs.writeFile(path.join(outDir, 'feed/bing.xml'), bingXml);
console.log(`built feed/bing.xml (${feedItems.length} products)`);

// ChatGPT shopping product feed (OpenAI product feed spec, JSONL, discovery only: no checkout in ChatGPT).
// Daniel adds https://virtualleather.net/feed/chatgpt.jsonl as a hosted feed URL in OpenAI's merchant portal,
// so ChatGPT shows our own photos, prices and links. Same products as the Google feed.
const chatgptItems = await Promise.all(feedProducts.flatMap(feedVariants).map(async (v) => {
  const { p } = v;
  const photos = productPhotos(p).map(([n]) => imgUrl(n)).filter((u) => !v.photo || !u.includes(`/${v.photo}-`));
  // JPEG: the most widely accepted feed image format. A product can list its own photos for ChatGPT, main one first
  // ("chatgptPhotos" in products.json): the first should show the whole product on its own.
  const own = p.chatgptPhotos && !v.photo ? await Promise.all(p.chatgptPhotos.map(async (n) => (await ogImage(n)).url)) : null;
  const mainJpeg = own ? own[0] : (await ogImage(v.photo || productPhotos(p)[0][0])).url;
  const about = (galleryData[p.gallery] || {}).about || p.description || p.summary;
  return JSON.stringify({
    item_id: v.id,
    // OpenAI's spec names variant fields group_id + listing_has_variations + variant_dict (not Google's item_group_id).
    ...(v.group ? { group_id: v.group, listing_has_variations: true, variant_dict: { color: v.label === 'Natural Tan' ? 'Natural tan (cognac)' : v.label } } : {}),
    title: v.title,
    description: `${prices(about)} Personalized: engraved with your name, phrase or logo. Full-grain Colombian leather, 1.6 mm thick, ${hasLeatherColors(p) ? 'in natural tan (cognac, a rustic look that darkens with age), dark brown or black, ' : ''}handmade to order; you approve a design proof before we make it. Made in 1 to 3 days, then 3 to 5 days to the US with free tracked shipping and US import duties paid.`,
    url: `${site.siteUrl}${productUrl(p)}?${v.query}utm_source=chatgpt.com&utm_medium=shopping&utm_campaign=chatgpt_feed`,
    brand: site.siteName,
    seller_name: site.siteName,
    image_url: mainJpeg,
    additional_image_urls: own ? own.slice(1) : photos.slice(1, 11),
    availability: 'in_stock',
    price: `${Number(p.price).toFixed(2)} ${site.currency}`,
    shipping_price: `0.00 ${site.currency}`,
    condition: 'new',
    product_category: `${FEED_TYPE[p.group]} > ${p.name}`,
    material: 'Full-grain leather',
    ...(v.label ? { color: v.label === 'Natural Tan' ? 'Natural tan (cognac)' : v.label } : hasLeatherColors(p) ? { color: 'Natural tan (cognac), dark brown or black' } : {}),
    target_countries: ['US'],
    store_country: 'US', // OpenAI: standard uploads use US (the market we sell to; products are still described as made in Colombia)
    is_eligible_search: true,
    is_eligible_checkout: false,
  });
}));
await fs.writeFile(path.join(outDir, 'feed/chatgpt.jsonl'), chatgptItems.join('\n') + '\n');
// OpenAI's Business Hub only accepts a hosted feed as gzip (.jsonl.gz), so publish a gzipped copy too.
// mtime 0 keeps the bytes identical between builds when the feed hasn't changed.
await fs.writeFile(path.join(outDir, 'feed/chatgpt.jsonl.gz'), gzipSync(chatgptItems.join('\n') + '\n', { level: 9 }));
console.log(`built feed/chatgpt.jsonl (${chatgptItems.length} products)`);

// Sitemap dates that are true: a page's <lastmod> moves only when the text a visitor reads in its <main>
// changed (scripts, styles, header and footer don't count). The fingerprints are kept in
// assets/data/lastmod.json; deploy.yml starts from the published copy, like the prices. The URLs that changed
// in this build are listed there too, so IndexNow is told about those only.
const today = new Date().toISOString().slice(0, 10);
const lastmodFile = path.join(outDir, 'assets/data/lastmod.json');
const before = JSON.parse(await fs.readFile(lastmodFile, 'utf8').catch(() => '{}')).pages || {};
const { createHash: hashOf } = await import('node:crypto');
const pagesNow = {};
const changed = [];
// Image sitemap entries: the page's main photo (the JPEG it shares, og:image) first, then the largest copy of
// each photo shown on the page. Tells Google and Bing (which ChatGPT and Copilot search through) which photos
// belong to which page, so assistants are more likely to show our own product photos.
const pageImages = {};
function sitemapImages(html) {
  const out = [];
  html = html.replace(/<article class="card product stripe-only">[\s\S]*?<\/article>/g, '');   // not for sale yet
  const og = html.match(/<meta property="og:image" content="([^"]+)"/);
  if (og) out.push(og[1]);
  for (const [, attrs] of html.matchAll(/<img([^>]*)>/g)) {
    const set = attrs.match(/srcset="([^"]+)"/);
    const src = set ? set[1].split(',').map((x) => x.trim().split(/\s+/)[0]).pop() : (attrs.match(/src="([^"]+)"/) || [])[1];
    if (!src || !/\.(webp|jpe?g|png)$/i.test(src) || /logo/i.test(src)) continue;
    const abs = src.startsWith('http') ? src : site.siteUrl + src;
    if (!out.includes(abs)) out.push(abs);
  }
  return out.slice(0, 50);
}
for (const u of sitemap) {
  const rel = new URL(u).pathname.replace(/^\//, '');
  const html = await fs.readFile(path.join(outDir, rel, 'index.html'), 'utf8');
  const main = (html.match(/<main[^>]*>([\s\S]*?)<\/main>/) || [, html])[1]
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<img[^>]*\balt="([^"]*)"[^>]*>/g, ' $1 ') // photo descriptions count as text
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const hash = hashOf('sha256').update(main).digest('hex').slice(0, 16);
  pageImages[u] = sitemapImages(html);
  const keep = before[u] && before[u].hash === hash;
  pagesNow[u] = keep ? before[u] : { hash, date: today };
  if (!keep) changed.push(u);
}
await fs.mkdir(path.dirname(lastmodFile), { recursive: true });
await fs.writeFile(lastmodFile, JSON.stringify({ changed, pages: pagesNow }, null, 1) + '\n');
console.log(`sitemap: ${changed.length} of ${sitemap.length} pages changed`);
// Language versions (hreflang), here instead of in the pages so the English pages stay as they are. Both pages of a
// pair must name both. es-US: Spanish speakers in the US.
const hreflang = (u) => {
  const pair = Object.entries(alternates).find((x) => x.includes(u));
  return pair ? [['en', pair[1]], ['es-US', pair[0]], ['x-default', pair[1]]]
    .map(([l, href]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${href}"/>`).join('') : '';
};
await fs.writeFile(path.join(outDir, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${sitemap
    .map((u) => `  <url><loc>${u}</loc><lastmod>${pagesNow[u].date}</lastmod>${hreflang(u)}${(pageImages[u] || [])
      .map((i) => `<image:image><image:loc>${esc(i)}</image:loc></image:image>`).join('')}</url>`).join('\n')}\n</urlset>\n`);
// Every crawler may read the whole site. The AI assistants' crawlers are also named one by one, so it's
// plain to them (and to anyone checking) that they're welcome: being found through ChatGPT, Claude, Gemini,
// Perplexity, Copilot and the like matters as much as Google search.
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot',
  'Perplexity-User', 'Google-Extended', 'GoogleOther', 'Applebot', 'Applebot-Extended', 'bingbot', 'DuckAssistBot', 'Amazonbot',
  'meta-externalagent', 'MistralAI-User', 'CCBot'];
await fs.writeFile(path.join(outDir, 'robots.txt'),
  `User-agent: *\nAllow: /\n\n# AI assistants and AI search\n${AI_BOTS.map((b) => `User-agent: ${b}`).join('\n')}\nAllow: /\n\n` +
  `# A plain-text summary of the shop for AI assistants: ${site.siteUrl}/llms.txt\nSitemap: ${site.siteUrl}/sitemap.xml\n`);

// IndexNow: the key file that proves tools/indexnow.mjs speaks for this site (see deploy.yml).
if (site.indexNowKey) await fs.writeFile(path.join(outDir, `${site.indexNowKey}.txt`), site.indexNowKey + '\n');

// llms.txt (llmstxt.org): the shop in plain words for AI assistants, with its products, prices and links,
// the key facts and the FAQ (taken from the home page's structured data, so it says exactly what the page says).
{
  const home = await fs.readFile(path.join(outDir, 'index.html'), 'utf8');
  const faq = [...home.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((m) => { try { return JSON.parse(m[1]); } catch { return {}; } })
    .flatMap((d) => d['@graph'] || [d]).filter((d) => d['@type'] === 'FAQPage')
    .flatMap((d) => d.mainEntity || []).map((q) => [q.name, q.acceptedAnswer?.text]).filter(([q, a]) => q && a);
  const line = (p) => `- [${p.name}](${site.siteUrl}${productUrl(p)}): ${p.summary} ${money(p.price)} USD${p.group === 'extras' ? ', added to an apron order' : ', free US shipping'}.`;
  const rating = reviewData.etsyRating && reviewData.etsyReviewCount ? `${reviewData.etsyRating} out of 5 from ${reviewData.etsyReviewCount} reviews on Etsy` : '';
  const md = `# ${site.siteName}

> ${site.siteName} makes personalized leather goods by hand in ${site.madeIn}: made-to-measure leather aprons (BBQ, chef, barber, woodworking, tattoo and forging), knife rolls, backpacks and duffle bags, engraved with the customer's name, phrase or logo. Customers design their piece online at ${site.siteUrl}, approve a design proof before it is made, and it is shipped worldwide with tracking. Prices are in US dollars${products.some((p) => p.group === 'aprons') ? `; aprons start at ${money(Math.min(...products.filter((p) => p.group === 'aprons').map((p) => p.price)))} with engraving included and free US shipping` : ''}.

Key facts:

- Seller: ${site.legalName} (${site.siteName}), ${site.legalForm}; founder ${site.ownerName}. Products are handmade in ${site.madeIn}.
- Personalization: names, short phrases, dates, monograms and logos, laser engraved. A free online designer on the website shows a live preview; a design proof is sent by email or WhatsApp before production.
- Fit: aprons are made to measure from the wearer's height and weight.
- Colors: natural tan (the color also called cognac or honey tan: a natural, rustic look that darkens with age), dark brown or black leather, with pockets and straps in any of the three (9 combinations). 10 engraving fonts.
- Price includes: made-to-measure fit, engraving of a name, phrase or logo (no extra logo fee), a free design proof, and free US shipping with import duties paid.
- Leather: full-grain leather of the highest quality (natural marks and wrinkles kept) from ${site.madeIn}, 1.6 mm thick. An apron weighs about 800 g (1.8 lb) with its bag and accessories.
- Payment: ${site.paymentMethods}. Making leather aprons since ${site.foundingYear}.
- Timing: made in 1 to 3 days after the design proof is approved, then shipped from ${site.madeIn} by FedEx or DHL with tracking. Delivery usually takes 3 to 5 days to the US, Puerto Rico and Canada, and 5 to 7 business days to Europe and other countries. Shipping is free to the US, and US import duties and customs fees are paid by us before the order leaves Colombia (delivered duty paid), so US buyers have no import charges to pay on delivery. Shipping to Europe (including the UK) is $15 per order; everywhere else it is free.
- Care: leave the leather untreated for a vintage look that develops quickly, or treat it every few months with the leather care grease to keep it moisturized and looking new.
- Business and team orders: aprons with a company logo for restaurants, cafés, barbershops, breweries, hotels and companies (staff uniforms and corporate gifts), from one apron to over a hundred, no minimum. Each apron is made to the wearer's measurements and can carry their name; one design proof covers the whole order. Send the logo, quantity and date needed by WhatsApp or email for a quote: ${site.siteUrl}/custom-logo-aprons/.
- Also searched as: leather apron, tan, cognac, natural or rustic leather apron, grill or grilling apron, BBQ or barbecue apron, smoker or pitmaster apron, chef apron, kitchen or cooking apron, restaurant, bartender or barista apron, barber or hair stylist apron, work, shop or tool apron, woodworking or carpenter apron, blacksmith or welding apron, tattoo apron, personalized, custom, engraved or monogrammed apron, apron with a name or logo, men's or women's leather apron. Knife roll is also called a chef knife bag, knife case or knife carrier; the duffle bag a weekender, travel or gym bag; the backpack a laptop backpack.
- Leather bags: the minimalist leather laptop backpack is 28 × 38 × 11 cm (about 11 × 15 × 4.3 in), fits a laptop up to 15 inches, has a front pocket, top handle, two shoulder straps and a strap that slides over a suitcase handle, and every engraving on it is included (${site.siteUrl}/backpack/). The leather duffle bag (weekender) is 50 cm long and 27 cm across (about 19.7 × 10.6 in), weighs about 1.1 kg (2.4 lb), has two carry handles and a shoulder strap, and is sized for hand luggage on most airlines (${site.siteUrl}/duffle-bag/). Both come in tan, dark brown or black full-grain leather with a second tone for the pocket or straps, with free US shipping and import duties paid.
- Gifts: popular for Father's Day, birthdays, Christmas, BBQ lovers, chefs, barbers, woodworkers and tattoo artists.${rating ? `\n- Reviews: ${rating} (${site.etsyUrl}).` : ''}
- Contact: WhatsApp ${site.whatsappDisplay}, email ${site.email}, Instagram ${site.instagramHandle} (${site.instagramUrl}).
- Order online: ${site.siteUrl}/shop/ (secure checkout) or design an apron at ${site.siteUrl}/#design.

## Aprons

${products.filter((p) => p.group === 'aprons').map(line).join('\n')}

## Knife rolls and leather bags

${products.filter((p) => p.group === 'more' && !p.stripeOnly).map(line).join('\n')}
${(() => {
  // The newer goods (totes, desk mats, sleeves...) are on the site, but Daniel promotes only aprons, knife rolls,
  // duffles and the backpack, so AI assistants get one line about them instead of a product list of their own.
  const other = products.filter((p) => p.group === 'more' && p.stripeOnly && listed(p));
  return other.length ? `\nWe also make a few other personalized leather goods to order (${other.map((p) => p.name.replace(/^Leather |^Large Leather /, '').replace(/\b[A-Z][a-z]+/g, (w) => w.toLowerCase())).join(', ')}); see ${site.siteUrl}/shop/.\n` : '';
})()}
## Apron extras

${products.filter((p) => p.group === 'extras').map(line).join('\n')}

## Guides

- [Custom logo aprons in bulk for businesses, restaurants and teams](${site.siteUrl}/custom-logo-aprons/)
- [BBQ apron gifts](${site.siteUrl}/bbq-apron-gifts/)
- [Personalized black leather BBQ apron](${site.siteUrl}/black-leather-bbq-apron/)
- [Personalized dark brown leather BBQ apron](${site.siteUrl}/dark-brown-leather-bbq-apron/)
- [Personalized natural tan (cognac) leather BBQ apron](${site.siteUrl}/tan-leather-bbq-apron/)
- [Leather chef, kitchen and cooking aprons](${site.siteUrl}/leather-chef-apron/)
- [Leather work and shop aprons for woodworkers, blacksmiths and tattoo artists](${site.siteUrl}/leather-work-apron/)
- [Leather barber aprons with a barbershop's logo and each barber's name](${site.siteUrl}/barbershop-aprons/)
- [Leather bartender aprons with a bar, pub or brewery logo](${site.siteUrl}/bartender-aprons/)
- [Leather barista aprons with a coffee shop's logo](${site.siteUrl}/barista-aprons/)
- [Gifts for chefs and culinary students: personalized leather knife rolls and chef aprons](${site.siteUrl}/gifts-for-chefs/)
- [Leather gifts for men](${site.siteUrl}/leather-gifts-for-men/)
- [Personalized leather duffle bag gift ideas (weekender, travel and gym bag)](${site.siteUrl}/leather-duffle-bag-gift/)
- [Personalized leather backpack gift ideas (graduation, new job, anniversary, for him or her)](${site.siteUrl}/leather-backpack-gift/)
- [Personalized leather apron ideas: what to engrave (names, monograms, logos, dates, messages)](${site.siteUrl}/personalized-leather-apron-ideas/)
- [Personalized leather groomsmen gifts: duffle bags, aprons and knife rolls with each name](${site.siteUrl}/groomsmen-gifts/)
- [Leather gift for a 3rd wedding anniversary](${site.siteUrl}/leather-anniversary-gift/)
- [Christmas gifts for employees and clients](${site.siteUrl}/christmas-gifts-for-employees/)
- [Leather apron size guide by height (cm and inches)](${site.siteUrl}/leather-apron-size-guide/)
- [Full-grain vs top-grain leather aprons](${site.siteUrl}/full-grain-leather-aprons/)
- [How to clean and care for a leather apron](${site.siteUrl}/leather-apron-care/)
- [How to choose a leather knife roll (chef knife bag): leather vs canvas, sizes, care](${site.siteUrl}/leather-knife-roll-guide/)
- [How to choose a leather laptop backpack: laptop size, leather grade, travel, care](${site.siteUrl}/leather-laptop-backpack-guide/)
- [About ${site.siteName}](${site.siteUrl}/about/)
- [Shipping and returns](${site.siteUrl}/shipping-returns/)
${faq.length ? `
## Frequently asked questions

${faq.map(([q, a]) => `### ${q}\n\n${a}`).join('\n\n')}
` : ''}
## Optional

- [Sitemap](${site.siteUrl}/sitemap.xml): every page on the site
- [Etsy shop](${site.etsyUrl}): the same maker's Etsy shop and its reviews
`;
  await fs.writeFile(path.join(outDir, 'llms.txt'), md);
}
// Each page asks for its CSS and JavaScript files with a fingerprint of their content (?v=…), so browsers
// that kept an older copy fetch the new one as soon as it changes.
const { createHash } = await import('node:crypto');
const fingerprints = new Map();
async function fingerprint(file) {
  if (!fingerprints.has(file)) {
    fingerprints.set(file, await fs.readFile(path.join(outDir, file)).then((b) => createHash('sha256').update(b).digest('hex').slice(0, 10), () => null));
  }
  return fingerprints.get(file);
}
async function htmlFiles(dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...await htmlFiles(f));
    else if (e.name.endsWith('.html')) out.push(f);
  }
  return out;
}
for (const f of await htmlFiles(outDir)) {
  const html = await fs.readFile(f, 'utf8');
  const ASSET = /"\/(assets\/(?:css|js)\/[^"?#]+)\?v=[^"]*"/g;
  for (const [, ref] of html.matchAll(ASSET)) await fingerprint(ref);
  const out = html.replace(ASSET, (m, ref) => (fingerprints.get(ref) ? `"/${ref}?v=${fingerprints.get(ref)}"` : m));
  if (out !== html) await fs.writeFile(f, out);
}
console.log('done');
