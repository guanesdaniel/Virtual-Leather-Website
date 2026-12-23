# virtualleather.net

The Virtual Leather website: a fast, hand-coded static site with the existing **Ecwid** store (ID `97299801`) embedded for cart and checkout, or (with `"checkout": "stripe"` in `src/config.json`) its own cart and Stripe checkout instead (see `worker/README.md`, "Stripe checkout"). It needs no paid website builder. It's hosted free on GitHub Pages; the domain is registered at Hostinger.

## What's in it

| Page | Purpose |
|---|---|
| `/` | Home, laid out like marketcenterco.com: hero → gift ideas → **live apron designer** → customer gallery → products → reviews (from Etsy, shown on the site) → how to order → business orders → FAQ |
| `/shop/` | Full Ecwid storefront (all products, cart, checkout, customer account) |
| `/about/` | Story |
| `/shipping-returns/`, `/terms/`, `/privacy/`, `/cookies/`, `/accessibility/` | Policies |

**The apron designer** (`site/assets/js/designer.js`) shows a live preview and puts the apron straight into the Ecwid cart. It uses the store's exact product options (Main Color, Secondary Color, Customer Height and Weight, Description For Personalization, Email, Phone) and adds the Wings and Bottle Opener extras. If the cart can't load (for example because of an ad blocker), the customer gets a WhatsApp message with their design already written in.

## Editing

Everything you'd normally change is in **`src/`**:

- `src/config.json`: business details, WhatsApp, email, **GA4 and Meta Pixel IDs**, Etsy links.
- `src/data/products.json`: product cards (name, price, summary). Prices must match Ecwid.
- `src/data/reviews.json`: Etsy reviews shown on the homepage. Filled in automatically from Etsy (see below); don't edit by hand.

### Etsy reviews on the site (automatic)
The homepage shows your most recent written Etsy reviews (any rating, in the customers' own words) and your Etsy star average and review count, which also appear under the "Design your apron" button at the top. They're fetched through Etsy's official API, so customers read them here and are never sent to Etsy. Etsy keeps one review per item, so when a customer leaves the same words on several items of one order (an apron and its extras), they're shown once, naming each item. Until reviews are available, the Reviews section and its menu link stay hidden; once they're up, they stay up even if Etsy can't be reached during an update (each update starts from the reviews already on the site).

One-time setup (about 10 minutes, free):
1. Signed in to your Etsy shop account, open **https://www.etsy.com/developers/register** and create an app. Name: "Virtual Leather website". Purpose: show my shop's reviews on my own website.
2. Once Etsy approves the app (status **Personal Access**), the developer **Dashboard** lists it under **Personal Apps**: copy its **Keystring**, then click the eye icon next to the dots under **Shared Secret** and copy that too.
3. On GitHub, go to the repository → **Settings → Secrets and variables → Actions → New repository secret**, and add two secrets: `ETSY_API_KEY` = the **Keystring**, and `ETSY_SHARED_SECRET` = the **Shared secret**. (One secret `ETSY_API_KEY` = `keystring:sharedsecret` also works.) Don't paste them anywhere else (not in chat, email or code).
4. Go to **Actions → Build and deploy → Run workflow**. Reviews then refresh automatically every 6 hours.

To test locally: `ETSY_API_KEY=keystring ETSY_SHARED_SECRET=sharedsecret npm run reviews && npm run build`. If Etsy refuses the key, the build log shows the key's shape (number of parts, their lengths and any characters that aren't letters or digits, never the key itself); the Keystring is 24 letters and digits. Spaces, line breaks, invisible characters and quote marks picked up while pasting are removed automatically. The page shows Etsy's required notice: "This application uses the Etsy API but is not endorsed or certified by Etsy, Inc."

- `src/pages/*.html`: page content. `src/partials/*.html`: header, footer, cookie banner, layout.
- `site/assets/css/styles.css` and `site/assets/js/*.js`: design and behaviour.

Then build:

```bash
npm install          # first time only
npm run build        # writes the finished site into site/
npm run check        # lists launch TODOs; fails on broken links or images without alt text
npm run serve        # preview at http://localhost:8080
```

`npm run images` re-downloads product photos from Ecwid and converts them to WebP. Edit the list in `tools/images.mjs` first.

### One way to order an apron
Aprons that the designer makes (the products with a `"designer"` style in `src/data/products.json`) are ordered only through the designer. Their homepage cards open it, and the shop's own page for them (`/shop/#!/p/<id>`, including links from inside the shop) redirects to `/?style=<style>#design` with that apron chosen. Under the preview, the designer shows that apron's description and real photos from its Ecwid listing (`src/data/gallery.json`; run `npm run images` after changing it). Logo files can't travel with the cart, so when a design uses a logo, "Added to your cart" asks the customer to send the file on WhatsApp or by email. An uploaded logo is shown in black and white, the way the laser engraves it, worked out automatically on the customer's device (free, no outside service, nothing for the customer to adjust). The background is the colour along the picture's edges and is never engraved; inside the drawing, its dark parts (outlines, dark fills, lettering) are engraved and its light parts left clear, as drawn, so a cartoon on a coloured background keeps its whole face; a one-tone drawing (white lettering on a navy box) is engraved whole; on a light background, light colours beside the logo (a yellow sun) are engraved too while light shapes inside it stay clear, and a light area holding details (lettering on a gold button) is outlined instead; a shaded picture (a photo, a 3-D egg) is drawn as a sketch: its outline plus what's darker than its surroundings (eyes, a smile); logos on a see-through background are engraved by their dark parts, or by their shape when light. Then it is smoothed, despeckled and trimmed. It's a quick idea of the engraving: the laser file is made from the original file the customer sends, and they approve a proof first (see the "Customer logo to laser file" guide). The patterned BBQ apron (`738486114`) is its own style in the designer, **BBQ Pattern** (`bbqpattern`), next to **BBQ & Grill**: the BBQ apron's shape with the patchwork panels, engraved only on the chest (spot 1: text, Grill Master or a logo; spot 2: a line of text, or none for a bigger chest) and the pocket. Its card and shop page open the designer with it chosen, and the cart gets that product. Older links (`?style=bbq&finish=patterned`) and designs saved before the split still open it. Other products (backpack, extras) still open in the shop, except products with their own page (below). Business, team and multi-apron orders, and any offers, are agreed directly on WhatsApp or by email (the "Business orders" section and the FAQ say so).

### Product pages with their own designer (the duffle bag, the backpack, the knife roll)

`/duffle-bag/` (`src/pages/duffle-bag.html`) is a full product page modelled on marketcenterco.com/maleta-de-cuero: photos, price and size, how ordering works, then a designer, details, FAQ, reviews and other products. A product with a `"page"` in `src/data/products.json` is ordered only on that page: its card links there and its shop page redirects to `<page>#design`.

The designer is `site/assets/js/product-designer.js` (generic) plus one file per product in `site/assets/js/designs/` (`duffle.js`: Ecwid ID, price, the drawing, and the places engravings can go, with their size in mm). The customer picks the bag's leather and the straps' tone, then adds engravings with one button: each engraving's card picks text (font, size) or an image or logo, and the side (between the bands) or the round end, and the customer drags it where they want it there (`oneAdd: true` in `duffle.js`; the knife roll and backpack have separate add-a-text and add-a-logo buttons). The first engraving is included and each extra one adds the Ecwid "Extra engraving" product. The cart gets the product with "Main Color", the email and phone, and everything else written into "Description For Personalization" (straps, each engraving with its font, size and position, who it's for, notes, design ref). Logo files are sent on WhatsApp or by email after adding to the cart, as with the aprons. The photos after the first are loaded from the Ecwid listing.

`/backpack/` (`src/pages/backpack.html`, `designs/backpack.js`) is the minimalist backpack's page, modelled on marketcenterco.com/maletin-de-cuero the same way: one size (fits a 15" laptop), engraved on the top of the front or on the front pocket, with the pocket's tone chosen separately. All its engravings are included (`extraEngravings: false` in its design file), so it never adds the Extra engraving product. A design file can set `colorOption` (the Ecwid option that takes the leather tone: the backpack's is "Color") and `accent` (what the second tone is called); a page without a "straps" choice is all one tone.

`/knife-case/` (`src/pages/knife-case.html`, `designs/knife-case.js`) is the knife roll's page, modelled on marketcenterco.com/estuche-para-cuchillos, with the same designer. It adds a size step (Small 45 × 36 cm, 6 knives, $170; Large 76 × 52 cm, 7 knives and a shoulder strap, $190), set in the design file's `sizes` (the store's spelling of each "Size" choice, its price, and how much smaller engravings look on the bigger case). Engravings go on the outside, between the straps, or the inside flap, and all of them are included (`extraEngravings: false`, so no "Extra engraving" in the cart). The knife roll's Ecwid options are filled in by `cartOptions`: Size, Main Color, "Secondary Color (Straps)", "Front Personalized Text (Rolled)" (the outside engravings) and "Interior Personalization Description" (the whole design, with its ref). After adding, the designer checks the cart took the size, and tries the next spelling if not, so the price is right. As on marketcenterco's page, the preview shows the case rolled up or open (`views`: buttons above the preview; choosing an engraving shows its view), and "Image or logo" offers the customer's own, one of our ideas (`ideas`: artwork from `design-art.js`, drawn in the preview) or one we create from their description.

### Apron designer: engraving spots and suggested designs

The designer (`site/assets/js/designer.js`) builds step 4 spot by spot from `SLOT_PLANS`: which choices each spot offers (text, suggested designs, the customer's logo, none), which it starts on, and where it sits on that apron. The spots follow each apron's sketch on its Ecwid listing (boxes in `POS_OVERRIDES`):

| Apron | Spots | Notes |
|---|---|---|
| BBQ & Grill | 1–6 + pocket | 3 = top of drink holder (starts empty; the beer circle is a suggested design), 4 = top of pocket, lined up with the beer circle (see below) |
| BBQ Pattern | 1–2 + pocket | the BBQ apron in patchwork leather: chest and pocket only |
| Barber | 1–6 + pocket | 3 = above the scissor loops, 4 = above the pocket |
| Simple | 1–6 + centre pocket | 3 and 4 above the pocket |
| Split-leg | 1–4 + chest pocket | 3 = beside the chest pocket, 4 = bottom of the left leg ("Left leg") |
| Woodworking | 1–2 + chest pocket | |

On every apron, "None" comes first, every spot takes text or a logo at an adjustable size, and removing spot 2 makes the chest logo or design bigger. Grill Master, the Grill Master emblem, Best Dad Ever and Dad Legend are suggested for the chest on the BBQ (both) and simple aprons; only Grill Master has words the customer changes (the name).

Height limits the owner set (`inkH` in `POS_OVERRIDES`, measured on the letters as they look in each lettering):
- **Spots 5 and 6** (BBQ, barber, simple): no taller than "TEST" in Montserrat at 80% of the earlier standard (font size 56, about 41 drawing units; `LOWER_SPOT`), for every lettering and for logos. 100% is that largest size (or the most the width allows).
- **Spots 3 and 4 on the BBQ & Grill apron**: the beer circle and logos there have a fixed size, with no size control: spot 3 at its standard (100%) size, a logo in spot 4 126 units tall (the owner's "120%"). Spot 4 sits level with the beer circle, within its band (the outer edge of its ring, 896.6–1047.4, `BEER_BAND`, which the empty spot 4 box shows), clear of the pocket below it. Text in spot 4, all its lines together, is centred on the band and at 100% (the most offered; customers can only make it smaller) is as tall as the circle, unless it's too wide for the spot: one long word is then as big as the width allows, and splitting it over two lines makes the letters bigger.

The suggested-design library is the `DESIGNS` list in the same file. Each design is artwork plus the text the customer fills in (for example the name on "Grill Master"), drawn live in the lettering they pick. A design can also be fixed artwork with nothing to change (`fixedArt`). To add one, send the artwork (SVG, or a high-resolution PNG on a plain background) and say which spots it belongs in and which words customers can change. Artwork from an image is traced into vector shapes by `npm run designs` (`tools/trace-designs.mjs`, source files in `tools/design-src/`): it blanks out the changeable words and writes `site/assets/js/design-art.js`.

### Changing a design after adding it to the cart
The designer remembers each design on the customer's own device (browser storage; see the cookie policy), so nobody has to start again:
- **Unfinished design:** reopening the page brings it back, with a "Start again" button.
- **In the cart:** "Added to your cart" offers **Change this design**. The designer and the shop page (above the cart) link back to each apron in the cart.
- **Saving a change:** the button reads "Update my apron in the cart". It takes that apron and the extras added with it out of the cart and puts the updated ones in, so there are no duplicates.

### Logo files and design pictures with each order
When a design goes in the cart (aprons, knife roll, backpack, duffle bag), the site uploads the customer's logo files, exactly as they chose them, and a JPEG picture of the preview to Cloudinary (account `cloudinaryCloud`, unsigned upload preset `cloudinaryPreset` in `src/config.json`; the preset puts files in the `orders` folder, tagged with the design ref). The customer's order description only says `file "logo.png" received`. The links go in a hidden order field, **Design files**, that the customer doesn't see and the shop owner sees in the order in Ecwid, for example `VL-7K2P (BBQ apron (Tan)): Position 1 (Chest) logo "logo.png": https://res.cloudinary.com/... ; Design picture: https://...` (one entry per design in the cart; `VL.orderFiles` in `main.js`, kept on the customer's device until the order is placed). If an order has no Design files section (for example, the customer checked out on another device), search for its ref in Cloudinary. In Cloudinary's Media Library, search for the ref (e.g. `VL-7K2P`) to see an order's files. If an upload fails or the customer didn't add a file, the description says "customer will send the file" and the "send us your logo" step appears as before. The code is `VL.uploadOrderFile`, `VL.uploadOrderFiles` and `VL.svgToPicture` in `main.js`.

Each design gets a reference (for example `VL-7K2P`) at the end of its order description and in the "send your logo" message, so a logo file can be matched to its order. Saved designs are dropped once the apron leaves the cart, cleared when an order is placed, and deleted after 30 days. The code is `VL.saved` in `main.js` and the "Saved designs" part of `designer.js`.

### Apron sizes
The designer works out the size we'll cut from the wearer's height and weight, using the workshop's production patterns (`PATTERNS` in `designer.js`; the same for every apron style). It accepts centimetres, metres, feet and inches, kilos, pounds and stone.
- **S, up to 1.69 m:** 55.4 cm wide, 70 to 74 cm long.
- **Normal, 1.70 to 1.75 m:** 56 × 76 cm.
- **X, from 1.76 m:** 56 cm wide, 77 to 90 cm long.
- **BMI of 30 or more:** the wider "OB" version of the pattern, 60 cm wide. Letter M up to 1.79 m, X from 1.80 m.
- **In-between heights:** the nearest pattern, or the longer one when exactly halfway.

Step 5 and the summary show the size to the customer, without mentioning BMI. The order description adds "Size guide: 56 x 81 cm (pattern 1.80 X)" for the workshop, and the WhatsApp message includes it too.

### Engraving price
Each apron includes 2 engravings, and the chest (spots 1 and 2) counts as one. Each extra spot is $5, whatever is on it (text, a suggested design or a logo). The designer counts the spots in use, shows "Included" or "+$5" beside each one, adds the extras to the total and puts that many **Extra engraving** items in the cart (one Ecwid product at $5).

The Extra Engraving can't be bought on its own: its shop page opens the designer, its tile is hidden in the shop, and it's taken out of any cart that has no apron in it (`main.js`).

This switches on once `extraEngravingProductId` in `src/config.json` holds that Ecwid product's ID; until then, extra spots aren't charged and the site keeps saying "engraving included". To change the price, change it in Ecwid, in `ENGRAVING_PRICE` in `site/assets/js/designer.js`, and in the "$5" texts in `src/pages/index.html`.

## Publishing (free: GitHub Pages + your Hostinger domain)

Hosting is **GitHub Pages**, which is free for this public repo. Hostinger is used **only for the domain**.

- Every push to `main` runs the **Build and deploy** GitHub Action. It builds the site and publishes `site/` to the `gh-pages` branch, which GitHub Pages serves.
- The build writes `site/CNAME` (the domain `virtualleather.net`) and `site/.nojekyll`.

**One-time DNS setup** in Hostinger: hPanel → Domains → virtualleather.net → **DNS / Nameservers → DNS records**.

1. Delete the existing **A** record for `@` (it points to 34.206.176.23, a parking server) and any `AAAA` record for `@`.
2. Add these records:

| Type | Name | Points to | TTL |
|---|---|---|---|
| A | @ | 185.199.108.153 | 3600 |
| A | @ | 185.199.109.153 | 3600 |
| A | @ | 185.199.110.153 | 3600 |
| A | @ | 185.199.111.153 | 3600 |
| CNAME | www | guanesdaniel.github.io | 3600 |

3. In GitHub → repo **Settings → Pages**, check that the source is the `gh-pages` branch and the custom domain shows `virtualleather.net`. Once the certificate is issued, tick **Enforce HTTPS**. This can take up to an hour after the DNS change.

`site/.htaccess` is only used if the site is ever moved back to Apache/Hostinger hosting. GitHub Pages ignores it, and handles HTTPS and the 404 page itself.

## Analytics and ads

**Two cookie banners.** Europe and the UK (by the device's time zone) get a fuller one, and only pressing a button counts. Everyone else gets the short one, where scrolling on also counts as accepting. Both are set in `main.js`; the rule is `strict` in `analytics.js`.

All tracking is **consent-first**. GA4 and the Meta Pixel load only after the visitor allows them in the cookie banner, and Google Consent Mode v2 defaults to *denied*. Use `?vl_debug=1` on any page to see events in the browser console.

| When | GA4 event | Meta event |
|---|---|---|
| Someone starts using the designer | `customize_product` | `CustomizeProduct` |
| Someone sees the designer, or switches apron style (once per style per visit) | `view_item` | `ViewContent` |
| A suggested design is picked, or a logo uploaded, in the designer | `select_content` (`content_type`, `content_id`, `engraving_spot`) | not sent |
| Someone views a product in the shop | `view_item` | `ViewContent` |
| Item added to cart (designer or shop) | `add_to_cart` | `AddToCart` |
| Checkout opened | `begin_checkout` | `InitiateCheckout` |
| Order placed | `purchase` (with `transaction_id`) | `Purchase` (`eventID = Purchase.<order no.>`) |
| WhatsApp or email link clicked | `generate_lead` | `Contact` |

**Who sends what to Meta.** The Meta pixel is **298202042517671**, the owner's own pixel, which is also connected in Ecwid (*Settings → General → Tracking & Analytics*). Ecwid's copy sends the shop's events: product views in the shop, add to cart (the designer's too), checkout and purchase, with Ecwid's own event IDs. The website (`analytics.js`) sends what only it sees: page views, `CustomizeProduct`, the apron viewed in the designer, and `Contact`. If Ecwid's pixel is ever removed, the website sends the shop events itself, so nothing is counted twice and nothing is lost.

**Before consent, nothing reaches Meta.** The website creates the pixel's command queue but downloads Meta's code only after the visitor allows marketing cookies. Ecwid sees the queue and doesn't download it either.

**What Meta and Google never get.** No customer names, emails or phone numbers. Meta Advanced Matching and Google Enhanced Conversions are **off** (the owner's decision, the same as on marketcenterco.com):
- Meta's automatic events, which read buttons and forms, are switched off.
- The customer email and phone Ecwid would attach to the pixel are removed before they reach Meta.
- Addresses carrying a private key (for example a sign-in or order link from an Ecwid email) never go to Meta.
- Google gets each address without its `#…` part and without a design reference.

**Use your own GA4 property and Meta Pixel, never your partner's**, or the two shops' figures get mixed.

### Set up Google Analytics 4
1. At analytics.google.com, go to **Admin → Create → Property**. Call it "Virtual Leather", and set the time zone and the currency (**USD**).
2. Add a **Web** data stream for `https://virtualleather.net` and copy the **Measurement ID** (`G-XXXXXXX`). Leave "user-provided data collection" off.
3. Put it in `src/config.json` → `ga4MeasurementId`, then rebuild.
4. In GA4 → *Admin → Events*, mark `purchase` and `generate_lead` as **key events**.
5. Optional: link Google Ads and Search Console in GA4 → *Admin → Product links*.
6. To see which suggested designs and engraving spots customers use, register `engraving_spot` as an event-scoped **custom dimension** (*Admin → Custom definitions*). `content_type` and `content_id` are standard for `select_content`.

### Visit recordings and heatmaps (Microsoft Clarity)
Shows how visitors scroll, what they click and where they get stuck (clarity.microsoft.com, free). `src/config.json` → `clarityProjectId` turns it on; empty turns it off, with its text in the cookie banner and policies.
- **Consent:** part of the Analytics choice. The owner's browsers (`?me=on`) are never recorded.
- **Hidden:** everything typed, the design preview, logos and the cart's items. The list is `PRIVATE` in `site/assets/js/recordings.js`: add any new place that shows what a customer typed.
- **Never recorded:** `/order-complete/`, `/review/`, addresses with a private key, and Stripe's and PayPal's pages.
- **Speed:** it loads after the page has finished loading.
- Each step (`add_to_cart`, `begin_checkout`…) is a Clarity event, to filter recordings by.

### Set up the Meta Pixel and ads
1. The pixel is already set: `src/config.json` → `metaPixelId` is the owner's own pixel (the one Ecwid uses). Optional extra safety: in Meta **Events Manager**, open the pixel's **Settings** and turn **Automatic advanced matching** off. The website already stops it from reading forms.
2. In **Business Settings → Brand safety → Domains**, add and **verify** `virtualleather.net`. The DNS TXT method in Hostinger's DNS zone editor is the easiest.
3. In Events Manager, check that `Purchase`, `AddToCart`, `InitiateCheckout`, `ViewContent` and `Contact` arrive. Use the *Test events* tab.
4. Optimise purchase campaigns for **Purchase**. While purchase volume is still low, optimise for **AddToCart** or **Contact** (WhatsApp).
5. **Conversions API (CAPI).** Browser events already carry an `eventID`. When you add server-side events (for example Meta's "Conversions API Gateway" or a small server function), send the same IDs so Meta de-duplicates them.

### Important: avoid double counting
- **Meta:** keep Ecwid's Meta pixel as it is; the website works with it (see "Who sends what to Meta" above). Don't add the pixel a second way, for example as custom code in Ecwid.
- **Google:** **don't** turn on Ecwid's own Google Analytics. The website sends GA4 with the visitor's cookie choice; Ecwid's would count everything twice and skip the cookie banner.

### Automatic Instagram and Facebook posts
Queued posts and Stories (`social/queue.json`, images in `site/social/`) are posted at their time by the **Social posts** workflow through Meta's official API. Each week's posts come as a pull request, and merging it approves them. Setup and format: [`social/README.md`](social/README.md).

### Google Merchant Center feed (free listings and Shopping ads)
`npm run build` also writes **`/feed/google.xml`**, a Google product feed made from `src/data/products.json`: the 6 aprons, the knife roll, the backpack and the duffle bag (extras and leather grease are left out). Each item links to its product page, uses the same price as the site, and says free tracked shipping to the US, made to order in 3 to 5 days. In Merchant Center, add it once under *Products → Add products → Add products from a file → Enter a link to your file* with `https://virtualleather.net/feed/google.xml`, fetched daily. Change a price in `products.json` (and Ecwid), and Google picks it up on the next fetch.

## Before launch
See [`LAUNCH-CHECKLIST.md`](LAUNCH-CHECKLIST.md). `npm run check` lists every open item.
