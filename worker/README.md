# Order Worker: website orders to MarketCenter

Sends paid orders from the Ecwid store to Juan Miguel's MarketCenter portal
(`POST https://marketcenterco.com/api/distribuidor/pedido-web`), as his brief "para el Claude de Guanes" (v2,
17 Nov 2026, part 2) describes, and since his "pedido-web v2" (19 Nov 2026) knife rolls, backpacks, duffle bags and
loose extras too. Free Cloudflare Workers plan. Code: `src/index.js`.

How it works:
1. When a customer adds a designed apron to the cart, the designer (`site/assets/js/designer.js`, `mcApron`) sends the
   design to `POST /design`: every engraving in mm on the standard 56 x 77 cm apron (`h`, `w`, `x` from the centre
   line, `down` from the top of the bib, `font` for text), the extras, colours, height and weight, the order
   description, the design picture, and each logo cut to its ink (uploaded to Cloudinary). It's kept 30 days under
   the design ref (VL-XXXX).
   The knife roll, backpack and duffle designer (`site/assets/js/product-designer.js`, `mcItem`) does the same for its
   product (`mc` in `designs/*.js`: `estuche`, `maletin-14`, `maleta-mediana`): leathers, the knife roll's size, and
   each engraving's box in mm (`h`, `w`, `font` for text), centred on its place. The Worker turns the places into
   MarketCenter's spots (`ITEM_SPOTS`, confirmed by Juan Miguel 21 Nov 2026: knife roll `outside` (centre of the
   outside) / `inside` (centre of the inside flap); backpack piece `1` front, `2` front pocket; duffle `1` side, `2`
   round end). A design idea
   (Best Dad Ever...) goes as a logo: a black PNG of it, uploaded to Cloudinary.
2. When a customer finishes checkout, Ecwid tells the shop page the order was placed (`Ecwid.OnOrderPlaced`, on every
   Ecwid plan, Starter included: no Ecwid API or app needed). The page (`site/assets/js/main.js`, `sendPlacedOrder`)
   sends `POST /order`: the order number, payment status, shipping address, and for each designed apron its ref,
   this device's key for that ref, quantity, height and weight, plus the apron extras in the cart (bottle opener,
   wings, grease: Ecwid ids in `EXTRA_IDS`) with colour and quantity. Only designs made on the same device are kept.
   Extras that came with a designed apron are already in that apron; the rest go as loose `extras`. An order of
   extras only is an add-on to the buyer's earlier order: see "Extras bought later" below.
   A paid order (Ecwid says **ACCEPTED** or **PAID**) goes to MarketCenter at once (4 aprons per call; a 5th goes as `<order>-2`); any other is kept
   and shows as "held" on the owner's page, to send from there. Knife rolls, bags and loose extras go too (format v2,
   one order with the aprons) once `V2_LIVE = "1"`; until then they're entered by hand, and each paid order that has
   them is also checked as v2 (a dry run, "v2-check" on the owner's page). If the customer closes the page before Ecwid's thank-you step,
   the order doesn't arrive: enter it by hand too.
   Orders go in with `clientApproved: false`: they wait in the portal until the owner ticks the client's "yes",
   after the customer has approved the design proof.
3. If MarketCenter is busy or rate-limited, the order is retried every 15 minutes (up to 20 times). It never enters
   twice: MarketCenter files each apron by shop + order + place, and the Worker remembers what it sent.

While `DRY_RUN = "1"` (in `wrangler.toml`), MarketCenter only checks each order and creates nothing.

## Owner's page

`https://vl-orders.<your-subdomain>.workers.dev/admin?key=<ADMIN_KEY>`
- no other parameter: the latest 20 events (sent, dry runs, errors) and the orders waiting to be retried;
- `&send=<Ecwid order number>`: tests that order now (dry run, knife rolls, bags and loose extras included) and shows
  MarketCenter's reply; add `&live=1` to really send it (for a "held" order too, once you've checked it was paid). An
  order already sent isn't sent again unless you add `&again=1`; `&v=1` leaves out everything but the aprons;
- `&ref=VL-XXXX`: the design saved for that ref.

## Setup (once)

1. **Cloudflare**: free account. Workers & Pages > KV > Create namespace `vl-orders`; put its id in `wrangler.toml`.
2. **GitHub secrets** (repo > Settings > Secrets and variables > Actions): `CLOUDFLARE_API_TOKEN` (Cloudflare > My
   Profile > API Tokens > Create Token > template "Edit Cloudflare Workers") and `CLOUDFLARE_ACCOUNT_ID`
   (Workers & Pages overview, right-hand side). Then Actions > Deploy order Worker > Run workflow.
3. **Worker secrets** (Cloudflare > Workers & Pages > vl-orders > Settings > Variables and Secrets, type Secret):
   `MC_STORE_KEY` (the store key from Juan Miguel, not the portal password) and `ADMIN_KEY` (any long password you
   make up, for the owner's page).
4. **Website**: set `"orderWorker": "https://vl-orders.<subdomain>.workers.dev"` in `src/config.json`.
5. **Test**: place a test order on the website, then open the owner's page: the dry run shows what MarketCenter
   would create. When it's right, set `DRY_RUN = "0"` and send one real test order, which MarketCenter marks "No aprobar".

## Etsy orders (`src/etsy.js`)

Paid Etsy orders go to MarketCenter as its "modo Guanes" (`shop: "etsy"`, `orderId` = the Etsy order number, no
`paidAt`, `clientApproved: false`). Etsy buyers don't design on the website, so each apron, knife roll, backpack or
duffle bag goes without engravings (`spots: []`): its product (from the listing title), its leathers (from the
listing's colour options), the buyer's personalization and note in the description, and the shipping address. The
owner completes the design in the portal. Other products (totes, luggage tags...) are listed in the order's note;
an order of only those, or of only extras, isn't sent.

- **Key:** the Etsy app of the website's reviews. `worker.yml` copies the GitHub secrets `ETSY_API_KEY` (and
  `ETSY_SHARED_SECRET`) to the Worker on each deploy.
- **Connect once:** in the Etsy app's settings (etsy.com/developers/your-apps), add the callback URL
  `https://vl-orders.virtualleather.workers.dev/etsy/callback`. Then open
  `https://vl-orders.virtualleather.workers.dev/etsy/connect?key=<ADMIN_KEY>` and press "Allow" on Etsy (read-only
  access to orders). Orders paid from then on are sent every 15 minutes (`ETSY_AUTO = "1"`).
- **Owner's page:** `&etsy=list` the latest paid Etsy orders (no names or addresses) and how each item would go;
  `&etsy=<receipt>` that order as MarketCenter gets it (dry run); `&live=1` to send it for real; `&again=1` to resend.

Later: WhatsApp orders from a private page (`shop: "manual"`).

## Extras bought later (`src/addons.js`)

Buyers often buy the apron (or a bag or knife roll) first and an opener, wings or grease in a second purchase. Such an extras-only order
(website or Etsy) is added to that buyer's **most recent** order of any product (apron, duffle, backpack, knife roll: MarketCenter, 28 Dec 2026) that went in through `pedido-web`, with
MarketCenter's `POST /api/distribuidor/extras/<id>` (brief of 10 Dec 2026; `<id>` is MarketCenter's id from the
`pedido-web` answer, kept with the sent order).

- The buyer is the Etsy buyer id, or for the website a hash of the checkout email. Each order sent live becomes
  that buyer's latest (`buyer:<key>`, 120 days), so extras always go to the newest order.
- MarketCenter takes them until that order is finished. When they can't be added (no earlier order of ours,
  already finished or shipped, cancelled…) the owner gets an email to add them by hand. Busy answers are retried.
- `EXTRAS_LIVE = "1"` adds them for real; `"0"` has MarketCenter only check them (dryRun, "extras-check" in the log).
  A 404 without MarketCenter's `pedido` error (route not published yet) is retried for about 5 hours, then emailed.
- `&send=<order>` or `&etsy=<receipt>` on the owner's page shows what would happen.

## Visitor count (no cookies)

Google Analytics only sees visitors who allow cookies, so the site also counts every visitor here
(`src/stats.js`). On each page view, and at each step towards an order (designed, added to cart, checkout, paid,
contacted us), the page (`site/assets/js/analytics.js`, `count()`) sends `POST /hit` with the page, the site that
sent the visitor (its name only), the `utm_source`/`utm_medium` tags and the step. Nothing is stored on the visitor's
device, and no IP address or other identifier is kept. Robots and the owner's browser (`?me=on`) are left out.

The counts are kept per day in a Durable Object with SQLite storage (binding `STATS`, free plan), not in KV, so
they can never use up the KV writes that the orders need. Counts older than 400 days are dropped.

See them at `https://vl-orders.<subdomain>.workers.dev/admin?key=<ADMIN_KEY>&stats=14` (up to `stats=90`). It shows
visits, page views and each step per day, where visitors came from, their first page, the most viewed pages and
the device type.

## Order emails and the weekly summary (`src/insights.js`)

So every order teaches us where sales come from, without anyone having to look:

1. `POST /order` also keeps each order in the visitor count's Durable Object (table `sales`): the Ecwid order number,
   the products (name, quantity, size), the value and the delivery country. No name, email, address or phone. The shop
   page sends the number the visitor count got with "paid" (`countId`), so each order is matched with where its buyer
   came from (the `orders` table).
2. **Each new order** is emailed to `OWNER_EMAIL` by the cron once its "paid" count is in (or after an hour without
   one): what was bought, the value, where the buyer came from, their first page, phone or computer, one plain
   sentence on what that means, and this month's website orders by source.
3. **Every Monday at 08:00 UK** a weekly summary goes to `OWNER_EMAIL`: the last 7 days next to the 7 before (orders,
   visits by source, first pages, the steps from visit to paid) with short notes on what changed and what to look at
   (AI assistants against search, social media, unpaid checkouts, designs not added to the cart, pages that bring
   visitors but no sales).
4. The owner's own test orders (his browser marked with `?me=on`) are left out.

Needs `SMTP2GO_API_KEY` and `OWNER_EMAIL` (both already used by the review emails). `ORDER_EMAILS = "0"` turns both
emails off. The counter page (`&stats=N`) shows the same orders with their products and value.

## Reviews from website buyers (`src/reviews.js`)

Customers who order on the website are asked for a review, and approved reviews show on the product pages with
Google's review stars (Product `aggregateRating` and `review` structured data, which Google allows for reviews
collected on our own site, unlike the Etsy ones).

1. **Invite.** Every order the shop page sends to `POST /order` that has an email (whatever is in it) files a review
   invite: first name, email, country and the products bought. Only a paid order is invited (or a held one once the
   owner sends it live, or marks it paid on the reviews page).
2. **Review email.** When the parcel is delivered, the workshop's portal tells the Worker (`POST /shipment`, a call
   signed with the shared secret `MC_SHIPMENT_SECRET`, see `src/shipment.js`). The owner can also tap **Delivered**
   next to the order on the reviews page. `REVIEW_DAYS_AFTER_DELIVERY` (2) days after that, the cron (once an
   hour) emails the customer from `REVIEW_FROM` through SMTP2GO, with a private link to
   `virtualleather.net/review/?o=<order>&t=<token>`. The link works once, for 90 days. One email per customer (not
   one per order), at most 20 a day. Replies go to the owner's inbox.
3. **Review.** The page (`site/assets/js/review.js`) asks for stars (required), a few words, the name to show and an
   optional photo (uploaded to Cloudinary). Nothing is published yet.
4. **Approval.** The owner gets an email at `OWNER_EMAIL` with a private link to the review. Check the order is real
   in Ecwid, then Approve or Reject. **Approve every genuine review, whatever its stars**: hiding honest bad reviews
   breaks consumer law and Google's rules. Reject only fakes, abuse or personal details.
5. **Website.** `GET /reviews.json` lists the approved reviews (no emails or order numbers). The deploy workflow reads
   it before each build (`tools/site-reviews.mjs`), so an approved review appears with the next deploy (a change on
   main, or the 6-hourly refresh).

All reviews and invites: `https://vl-orders.<subdomain>.workers.dev/admin?key=<ADMIN_KEY>&reviews=1`. From there a
review can be approved or rejected (or changed later), an order marked Delivered, the review email sent at once
("Send review email now", also for testing with your own order), an unpaid order marked paid, or an order left out
("don't ask").

**Setup (once):** SMTP2GO > Sending > API Keys > Add API Key (permission "Emails: send"), then add it in Cloudflare
(Workers & Pages > vl-orders > Settings > Variables and Secrets) as the secret `SMTP2GO_API_KEY`. Until then, no
email is sent: invites that are due show on the reviews page with their link, to send by hand.

**Delivery notices (once):** add the shared secret the workshop sent as the Cloudflare secret `MC_SHIPMENT_SECRET`
(same place). Until then `/shipment` answers 503 and the portal tries again every hour for a day.

Not covered: an order whose customer closed the page before Ecwid's thank-you step never reaches the Worker, so it
gets no invite. Etsy buyers are never asked (Etsy's own reviews show on the site already).

## Shipped emails (`src/shipped.js`)

When the workshop's portal marks a website order as shipped, it calls `POST /shipment` with `event: "shipped"`, signed
like the delivery notices. The buyer then gets "Your apron is on its way" with the courier, the tracking number and a
button to track it. The buyer's email comes from our own copy of the order; the notice has no customer details.

- Each tracking number waits an hour first, so parcels sent together make one email and a quick correction counts.
- The portal sends one notice per item, with the id `shipped:<shop>:<order>:<index>`. A corrected tracking number comes
  with `:2`, then `:3` added to the id, and the highest counts. If the wrong number was already emailed, the next email
  says to use the new one instead.
- The first notice ever received, from either shop, is emailed to the owner, so he knows the connection works.
- One email per tracking number, and none once the parcel has been delivered.
- No tracking number, no order or no email address, or an email that fails 4 times: the owner is emailed to send it by hand.
- The buyer's first name is used only when the name on the payment and on the parcel agree and it's clearly a person's
  name. Otherwise (a gift, a business, initials…) the email says "Hi," and the subject has no name.
- Etsy orders are only logged (Etsy tells its own buyers), and test orders are ignored.

`SHIPPED_EMAILS` in `wrangler.toml`: `"preview"` sends each email to `OWNER_EMAIL` only, `"1"` to the buyer, `"0"` to
nobody. Orders already previewed aren't emailed again when it changes to `"1"`.

Owner's page: `&shipped=sample` emails the owner an example with a made-up order; `&shipped` lists the mode and what's
waiting. The delivery times and duties in the email repeat `src/pages/shipping-returns.html`: change both together.

## Security limits

- **Rate limits** (`src/index.js`, `LIMITS`): per visitor (IP address, kept only as a hash) per hour, and for everyone per
  day: `/design` 60 an hour / 600 a day, `/order` 10 / 150, `/review` 10 / 100. Over the limit the Worker answers 429
  and writes nothing. The counts live in the Stats Durable Object, so a flood can't use up the free plan's 1,000 KV
  writes a day that real orders need. Wrong owner keys on `/admin` and `/etsy/connect`: 20 an hour per visitor.
- **Headers** on every answer: the owner's pages can't be shown inside another site (`X-Frame-Options: DENY`,
  `frame-ancestors 'none'`), links never pass the owner's key on (`Referrer-Policy: no-referrer`), plus `nosniff` and HSTS.

## Ecwid order check (optional, secret `ECWID_ORDERS_TOKEN`)

The shop page tells the Worker about each order, and anyone could send a made-up "paid" order. With the secret
`ECWID_ORDERS_TOKEN` set, the Worker first asks Ecwid (`GET /api/v3/{store}/orders/{id}`) whether the order exists:

- **Ecwid knows it:** Ecwid's own payment status is used (not the page's), and the order goes on as before.
- **Ecwid doesn't know it** (404 twice, 3 seconds apart): it's a fake. Nothing is filed or sent and there is no order
  email; only a `not-in-ecwid` line on the owner's page.
- **Ecwid doesn't answer:** the order goes on as the page said (the old behaviour) and `ecwid-check-error` is logged.

Without the secret nothing changes. To set it up: Ecwid admin > Apps > My apps > the store's custom app > copy its
**secret token** (`secret_…`; the app needs the `read_orders` access), then Cloudflare > Workers & Pages > vl-orders >
Settings > Variables and Secrets > Add > type **Secret**, name `ECWID_ORDERS_TOKEN`, paste, Deploy. Never put it in this
repository or in GitHub. (`ECWID_STORE_ID` is in `wrangler.toml`; it isn't secret.)

## Stripe checkout (instead of Ecwid)

The website can take payment itself, without Ecwid: our own cart (`site/assets/js/cart.js`) and Stripe's checkout page,
opened by this Worker (`src/stripe.js`). No monthly fee, no product limit; Stripe charges per payment. It's switched by
one setting: `"checkout"` in `src/config.json` (`"ecwid"` or `"stripe"`). Any device can try it before the switch by
opening the site with `?checkout=stripe` (and go back with `?checkout=ecwid`).

How it works:
1. The designers put products in our cart through the same calls they use with Ecwid (`VL.localStore`), so nothing in
   them changes. Product pages for the extras get an "add to cart" (with a colour choice), and the shop page lists
   every product itself.
2. **Cart page** (`/cart/`): quantities, remove, where to ship (rest of the world, or Europe), notes. "Check out
   securely" sends the cart to `POST /checkout`. The Worker prices every line from the site's own price list
   (`/assets/data/catalog.json`, written by the build), adds shipping (`"shipping"` in `src/config.json`: Europe $15
   per order when it has a bag, case or apron; the rest of the world free; `freeOver` can make shipping free from an
   order total), takes off the second-item offer (`"secondItem"` in `src/config.json`: once per order, for a second
   apron or a second main item; 0 turns it off), and opens Stripe's checkout page in USD. Stripe asks for the address (only countries of the zone
   chosen), email and phone, and shows whatever payment methods are switched on in the Stripe Dashboard (card, Apple
   Pay, Google Pay, PayPal, Klarna). Order numbers look like `WEB-K7P2QX`.
3. **Paid**: Stripe tells the Worker (`POST /stripe/webhook`, signed). The order goes the same way as an Ecwid order:
   MarketCenter (with the designs), review invite, the owner's "new order" email with where the buyer came from. Also:
   the customer gets a confirmation email (what they ordered, the proof comes next), and the owner an email with the
   whole order (address, phone, every option, logo file links, notes, link to the payment in Stripe). The customer
   comes back to `/order-complete/`, which confirms the order and empties the cart.
4. **Abandoned carts**: a checkout not paid within 24 hours is kept 60 days, with the email if the customer typed one
   and Stripe's link that reopens the same cart (to send them if you like).
5. **Test mode**: with a test key (`sk_test_…`), orders are real in every way except MarketCenter only checks them (dry
   run, nothing is made), emails say `[TEST]`, and no review email goes.

Owner's page (same key as `/admin`):
- `&stripe=1`: is it set up (key, webhook, price list);
- `&stripe=setup`: connects Stripe's notices to this Worker (once for the test key, once again for the live key);
- `&shop=1`: the latest website orders; `&carts=1`: abandoned carts.

Setup (once):
1. Open a Stripe account (stripe.com, UK sole trader). In the Dashboard: Settings > Payment methods: switch on Apple
   Pay, Google Pay, PayPal (and Klarna if wanted). Settings > Public details: business name and support email.
2. Developers > API keys: copy the **Secret key** (test mode first). In Cloudflare: Workers & Pages > vl-orders >
   Settings > Variables and Secrets > Add, type **Secret**, name `STRIPE_SECRET_KEY`. Never paste it anywhere else.
3. Open `/admin?key=ADMIN_KEY&stripe=setup`, then `&stripe=1` to check.
4. Test on the site with `?checkout=stripe` and Stripe's test card 4242 4242 4242 4242 (any future date, any CVC).
5. Switch: live secret key in Cloudflare (replace the test one), `&stripe=setup` again, then `"checkout": "stripe"` in
   `src/config.json`. To go back to Ecwid, set it to `"ecwid"`.

## PayPal button (`src/paypal.js`)

Stripe's own PayPal option needs PayPal's approval (4 to 6 weeks), so the cart also has a **Pay with PayPal** button
that pays straight into the Virtual Leather PayPal business account. Same cart, prices, order numbers and order path.

1. `POST /paypal/checkout`: the cart is priced like `/checkout`, a PayPal order is made for that amount (items, shipping),
   and the buyer goes to PayPal to log in and approve (PayPal asks for the address).
2. PayPal brings the buyer back to `/order-complete/?pp=1&token=…`, which calls `POST /paypal/capture`. The PayPal
   address must be in the shipping zone the cart charged for (Europe or the rest of the world): otherwise nothing is
   taken and the page sends the buyer back to the cart with the right zone chosen. A card PayPal declines sends the
   buyer back to PayPal. Once taken, the order goes the same way as a Stripe one (MarketCenter, both emails, `&shop=1`).
   Asking twice is safe: nothing is taken twice.
3. A payment PayPal holds (PENDING, e.g. a bank transfer) is checked every 15 minutes and placed once completed.

Owner's page: `&paypal=1` says whether the keys work and whether they are live or sandbox.

Setup (once): developer.paypal.com, log in with the **business** PayPal account > Apps & Credentials > **Live** >
Create App (type Merchant). Copy the Client ID and the Secret into Cloudflare as secrets `PAYPAL_CLIENT_ID` and
`PAYPAL_SECRET`, then open `&paypal=1`. Sandbox keys work too (found automatically): sandbox orders are only checked by
MarketCenter and marked `[TEST]`. The button shows when `"paypal": true` in `src/config.json` (our own checkout only).
