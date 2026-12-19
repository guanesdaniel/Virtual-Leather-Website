#!/usr/bin/env python3
"""Writes the order pages (src/pages/<slug>.html) of the leather goods made by Juan Miguel's workshop, each with
its live designer (site/assets/js/designs/goods.js or desk-mat.js). Run from the repo root after changing the text
here or their photos in src/data/products.json:  python3 tools/goods-pages.py
The pages stay hand-editable, but edits are lost if this is run again: change them here."""
import json, html

COL = {'tan': ('Tan', '#b5592f'), 'brown': ('Dark brown', '#5b3c35'), 'black': ('Black', '#262322'),
       'hairwhite': ('Hair-on white & gold', '#e9e1d3'), 'haircow': ('Hair-on brown & white', '#9a6a46'), 'hairmulti': ('Hair-on multicolor', '#b99a7a')}
LEATHER = ['tan', 'brown', 'black']; HAIR = ['hairwhite', 'haircow', 'hairmulti']

# key: goods.js key (or 'deskmat'); id; slug; what (noun); eyebrow; h1; lead; facts [(dt, dd)]; colors; sizes [(value, label, price token, small, checked)];
# where (engraving place text); good (Good for); faq [(q, a)]; category (Google); meta description; title
G = [
 dict(key='deskmat', script='desk-mat.js', id='900000005', slug='leather-desk-mat', what='desk mat', eyebrow='Office', h1='Personalized leather desk mat',
  lead='One piece of full-grain leather for your desk, in the size that fits it, engraved with your name, initials or logo. It protects the desk, gives the mouse a smooth surface and rolls up with a leather strap.',
  facts=[('Sizes', '62 × 35, 70 × 40 or 80 × 40 cm (about 24 × 14, 28 × 16 or 31 × 16 in), or your own size up to 80 × 40 cm'), ('Engraving', 'Anywhere on the mat: drag your name or logo where you want it')],
  custom=True,
  colors=LEATHER, sizes=[('small', 'Small', 'Small', '62 × 35 cm', False), ('medium', 'Medium', 'Medium', '70 × 40 cm', True), ('large', 'Large', 'Large', '80 × 40 cm', False)],
  where='anywhere on the mat; each engraving can be up to about 22 × 20 cm on the small mat and 30 × 23 cm on the large', good='A home office, a new job, a graduation or a business gift',
  faq=[('Which size should I choose?', 'Measure the space on your desk in front of your chair. The small mat (62 × 35 cm) fits a keyboard and a mouse; the medium (70 × 40 cm) and large (80 × 40 cm) leave room for a laptop or a notebook as well.'),
       ('Can you make it in my own size?', 'Yes. Choose "Custom size" and type the width and height you need, up to 80 × 40 cm. We cut it from the smallest standard mat it fits in, and it costs the same as that mat.')],
  category='Office Supplies > Office Desk Accessories > Desk Pads & Blotters', title='Personalized Leather Desk Mat & Desk Pad', meta='Full-grain leather desk mat in 3 sizes, engraved with your name or logo. See a live preview before you order.'),
 dict(key='tote', id='900000001', slug='leather-tote-bag', what='tote bag', eyebrow='Bags', h1='Personalized leather tote bag',
  lead='A roomy everyday tote in full-grain leather with braided handles, engraved with a name, initials or a short phrase. Also made in hair-on cowhide.',
  facts=[('Size', 'About 47 × 40 cm (18.5 × 15.7 in)'), ('Handles', 'Two braided leather handles, to carry by hand or on the shoulder')],
  colors=LEATHER + ['hairwhite', 'haircow'], where='on the front, under the handles', good='Work, the beach, shopping or a weekend away',
  faq=[('Can I engrave the hair-on tote?', "The laser engraves smooth leather, not hair. On a hair-on tote we engrave the smooth leather parts; we'll show you where in your design proof.")],
  category='Apparel & Accessories > Handbags, Wallets & Cases > Handbags', title='Personalized Leather Tote Bag', meta='Full-grain leather tote bag with braided handles, engraved with your name or initials. See a live preview before you order.'),
 dict(key='trunk', id='900000002', slug='hair-on-leather-trunk-bag', what='trunk bag', eyebrow='Bags', h1='Hair-on leather trunk bag',
  lead='A structured shoulder bag in hair-on cowhide with a braided leather strap, personalized with a name or a phrase engraved on its top handle, inside the bag or inside its lid.',
  facts=[('Finish', 'Hair-on cowhide outside, smooth leather handle, sides and lining'), ('Strap', 'Braided leather shoulder strap on gold hooks, and a top handle')],
  colors=HAIR, accent=('The bag', 'Handle, sides and strap'), where='on its top handle, inside the bag, or inside its lid', good='A statement bag, a birthday or an anniversary',
  faq=[('Where does the engraving go?', 'On the smooth leather top handle, where everyone sees it, or inside: on the lining at the bottom of the bag or inside the lid, a hidden message only its owner sees.')],
  category='Apparel & Accessories > Handbags, Wallets & Cases > Handbags', title='Hair-On Cowhide Leather Trunk Bag', meta='Hair-on cowhide trunk bag with a braided strap, personalized with a phrase engraved inside. See a live preview.'),
 dict(key='boho', id='900000003', slug='boho-leather-bag', what='boho bag', eyebrow='Bags', h1='Boho leather bag',
  lead='A soft, slouchy shoulder bag in full-grain leather or hair-on cowhide, with a leather tag engraved with a name or initials.',
  facts=[('Style', 'Soft and slouchy, worn on the shoulder'), ('Personalization', 'A name or initials on its leather tag')],
  colors=LEATHER + HAIR, where='on the leather tag folded over the top edge of the bag, at the front', good='Everyday use and a gift for her',
  faq=[('Is it engraved on the bag itself?', 'The engraving goes on the leather tag folded over the top edge of the bag, at the front, so the bag itself stays clean. On a hair-on bag the tag is smooth tan leather.')],
  category='Apparel & Accessories > Handbags, Wallets & Cases > Handbags', title='Boho Leather Shoulder Bag with Engraved Tag', meta='Soft boho shoulder bag in full-grain leather or hair-on cowhide, with an engraved tag. See a live preview.'),
 dict(key='halfmoon', id='900000004', slug='half-moon-leather-bag', what='half-moon bag', eyebrow='Bags', h1='Personalized half-moon leather bag',
  lead='A crossbody half-moon bag with a braided strap, engraved with a name on its flap and a phrase along its body. In smooth leather or hair-on cowhide.',
  facts=[('Size', 'About 25 cm wide'), ('Strap', 'Braided leather crossbody strap')],
  colors=LEATHER + HAIR, where='on the flap, on the front under the flap, and on the back', good='Going out, travel or a gift for her',
  faq=[('Can I engrave the hair-on half-moon bag?', 'On a hair-on bag the front is the hair, which the laser can\'t engrave; the flap and the back are smooth tan leather, and we engrave those.')], category='Apparel & Accessories > Handbags, Wallets & Cases > Handbags', title='Personalized Half-Moon Leather Crossbody Bag', meta='Half-moon crossbody bag in leather or hair-on cowhide, engraved with your name. See a live preview before you order.'),
 dict(key='sleeve', id='900000006', slug='leather-laptop-sleeve', what='laptop sleeve', eyebrow='Office', h1='Personalized leather laptop sleeve',
  lead='An envelope-style laptop sleeve in full-grain leather, made to fit your laptop model, engraved with your name, signature or logo.',
  facts=[('Fit', 'Made to measure for your laptop: tell us the model'), ('Closure', 'A flap with a snap')],
  colors=LEATHER + HAIR, where='on the front of the sleeve, on its flap, or on the back', good='A new laptop, a new job or a graduation',
  device=('laptop', 'e.g. MacBook Air 13-inch M2, or Dell XPS 15'),
  faq=[('How do you make it fit my laptop?', 'Tell us your laptop make and model (for example "MacBook Air 13-inch M2") when you design it. We cut the sleeve to its size and confirm it in your design proof.')],
  category='Electronics > Electronics Accessories > Computer Accessories > Laptop Cases', title='Personalized Leather Laptop Sleeve', meta='Leather laptop sleeve made to fit your laptop, engraved with your name or logo. See a live preview before you order.'),
 dict(key='dopp', id='900000007', slug='leather-dopp-kit', what='dopp kit', eyebrow='Travel', h1='Personalized leather dopp kit',
  lead='A zip toiletry bag in full-grain leather with a carry strap, engraved with a name or initials on either side and on its strap.',
  facts=[('Size', 'About 21 × 9 × 9 cm (8.3 × 3.5 × 3.5 in)'), ('Closure', 'Zip along the top, with a leather carry strap')],
  colors=LEATHER + HAIR, accent=('The bag', 'The strap', 'Strap'), where='on either side of the bag and on its carry strap', good='Travel, groomsmen, Father\'s Day or a birthday',
  faq=[('Can I engrave the hair-on dopp kit?', 'The laser engraves smooth leather, not hair. On a hair-on dopp kit we engrave its smooth leather strap, which you can have in tan, dark brown or black.')], category='Luggage & Bags > Toiletry Bags', title='Personalized Leather Dopp Kit & Toiletry Bag', meta='Leather dopp kit (toiletry bag) engraved with a name or initials. See a live preview before you order.'),
 dict(key='passport', id='900000008', slug='leather-passport-holder', what='passport holder', eyebrow='Travel', h1='Personalized leather passport holder',
  lead='A leather passport cover for one or two passports, engraved with names, a world map, initials or your own design, front and back.',
  facts=[('Sizes', 'Single, for one passport, or double, for two'), ('Closure', 'A leather strap with a snap')],
  colors=LEATHER, sizes=[('single', 'Single', 'Single', 'One passport', True), ('double', 'Double', 'Double', 'Two passports, for couples', False)],
  where='on the front and back covers', good='Honeymoons, travelers, couples and anniversaries',
  faq=[('Can you engrave a world map?', 'Yes. Choose "Image or logo" in the designer, pick a picture of a map, or describe it and we draw it for your proof.')],
  category='Apparel & Accessories > Handbags, Wallets & Cases > Passport Cases', title='Personalized Leather Passport Holder', meta='Leather passport holder for one or two passports, engraved with names or a world map. See a live preview.'),
 dict(key='cards', id='900000009', slug='leather-card-holder', what='card holder', eyebrow='Accessories', h1='Personalized leather card holder',
  lead='A slim card holder in full-grain leather, with initials, a name, a phrase or a logo engraved on its flap.',
  facts=[('Holds', 'Cards and folded notes'), ('Closure', 'A fold-over flap')],
  colors=['tan', 'black'], where='on the flap, or above the triangle on the other side', good='A small gift, a thank-you or a stocking filler',
  faq=[], category='Apparel & Accessories > Handbags, Wallets & Cases > Card Cases', title='Personalized Leather Card Holder', meta='Slim leather card holder engraved with initials, a name or a logo. See a live preview before you order.'),
 dict(key='boxbag', id='900000010', slug='leather-box-bag', what='box bag', eyebrow='Travel', h1='Personalized leather box bag',
  lead='A structured travel bag made of sewn leather squares, with a shoulder strap. Engrave a name or logo on one of its squares and on its round end.',
  facts=[('Build', 'Sewn leather squares, two handles and a shoulder strap'), ('Sizes', 'Small or medium')],
  colors=LEATHER, sizes=[('small', 'Small', 'Small', 'Weekend size', True), ('medium', 'Medium', 'Medium', 'Bigger, for longer trips', False)],
  where='on one of the sewn squares, and on the round end', good='Weekends away, the gym or a groomsman gift',
  faq=[], category='Luggage & Bags > Duffel Bags', title='Personalized Leather Box Travel Bag', meta='Structured leather box bag with sewn panels, engraved with your name. See a live preview before you order.'),
 dict(key='tablet', id='900000011', slug='leather-ipad-case', what='tablet case', eyebrow='Office', h1='Personalized leather iPad and tablet case',
  lead='A leather sleeve made to fit your iPad or tablet, engraved with your name or logo.',
  facts=[('Fit', 'Made to measure for your iPad or tablet: tell us the model'), ('Closure', 'A fold-over flap')],
  colors=['tan', 'brown'], where='on the front of the case', good='Students, travelers and new iPads',
  device=('tablet', 'e.g. iPad 10th generation, or Samsung Galaxy Tab S9'),
  faq=[('How do you make it fit my tablet?', 'Tell us your iPad or tablet make and model when you design it. We cut the case to its size and confirm it in your design proof.')],
  category='Electronics > Electronics Accessories > Computer Accessories > Tablet Computer Accessories > Tablet Computer Cases', title='Personalized Leather iPad & Tablet Case', meta='Leather iPad and tablet sleeve made to fit, engraved with your name or logo. See a live preview before you order.'),
 dict(key='mousepad', id='900000012', slug='leather-mouse-pad', what='mouse pad', eyebrow='Office', h1='Personalized leather mouse pad',
  lead='A full-grain leather mouse pad, engraved with your name or logo. It rolls up with a strap.',
  facts=[('Size', '25 × 22 cm (about 9.8 × 8.7 in)'), ('Surface', 'Smooth leather, good for any mouse')],
  colors=LEATHER, where='across the pad', good='A desk upgrade, a new job or a team gift',
  faq=[], category='Electronics > Electronics Accessories > Computer Accessories > Mouse Pads', title='Personalized Leather Mouse Pad', meta='Full-grain leather mouse pad engraved with your name or logo. See a live preview before you order.'),
 dict(key='valet', id='900000013', slug='leather-valet-box', what='valet box', eyebrow='Accessories', h1='Personalized leather valet box',
  lead='A leather tray for keys, watch, wallet and rings, with a snap at each corner, engraved with initials or a logo on its base.',
  facts=[('Size', 'About 25 × 20 cm flat; folds into a tray'), ('Corners', 'Four snaps: open it flat to pack it')],
  colors=['tan', 'black'], where='on the base, inside the tray', good='Father\'s Day, groomsmen, anniversaries or a bedside table',
  faq=[], category='Home & Garden > Decor > Decorative Trays', title='Personalized Leather Valet Tray Box', meta='Leather valet tray for keys, watch and wallet, engraved with initials or a logo. See a live preview.'),
 dict(key='envelope', id='900000014', slug='leather-envelope-case', what='envelope case', eyebrow='Office', h1='Personalized large leather envelope case',
  lead='A large leather envelope for documents and a notebook, with two clasps, engraved with your name or logo on the front.',
  facts=[('Size', 'About 40 × 28 cm closed'), ('Closure', 'A fold-over flap with two clasps')],
  colors=LEATHER, where='on the closing flap, or on the front below it', good='Documents, a tablet and notebook, or a business gift',
  faq=[], category='Office Supplies > Filing & Organization > File Folders', title='Personalized Large Leather Envelope Folio', meta='Large leather envelope case with two clasps, engraved with your name or logo. See a live preview.'),
]

products = {p['id']: p for p in json.load(open('src/data/products.json'))}
esc = html.escape

def page(g):
    p = products[g['id']]
    photos = [[p['image'], p['imageAlt']]] + p.get('photos', [])
    pid = g['id']; slug = g['slug']; what = g['what']
    # Shipping words: free from $150 (src/config.json shipping.freeFrom); cheaper goods say smaller orders pay the difference.
    prices = [p['price']] + [v for k in ('choices', 'stripeChoices') for v in (p.get(k) or {}).values() if isinstance(v, (int, float))]
    if min(prices) >= 150:
        ship_short = 'with free US shipping ($15 to Europe)'
        ship_long = 'Tracked shipping is free to the US and $15 per order to Europe.'
        ship_faq = "Shipping is free to the US, and we pay the US import duties before it leaves Colombia, so there's nothing more to pay on delivery. To Europe, shipping is $15 per order."
    else:
        ship_short = 'with free US shipping on orders of $150 or more'
        ship_long = 'Tracked shipping is free to the US on orders of $150 or more. Below that, shipping costs the difference up to $150, so add anything else from the shop and it goes toward your order instead. To Europe, shipping is $15 per order or the difference, whichever is more.'
        ship_faq = "Shipping is free to the US on orders of $150 or more. Below that, shipping costs the difference up to $150, because every parcel goes by courier from Colombia, so add anything else from the shop and it goes toward your order instead; the cart shows how far you are. We pay the US import duties, so there's nothing more to pay on delivery. To Europe, shipping is $15 per order, or the difference up to $150 if that's more."
    thumbs = '\n'.join(f'        <li><button type="button" class="pdp-thumb" aria-pressed="{"true" if i == 0 else "false"}" data-src="/assets/img/{n}-1080.webp" data-alt="{esc(a)}"><img src="/assets/img/{n}-480.webp" alt="Photo {i + 1}" loading="lazy"></button></li>' for i, (n, a) in enumerate(photos))
    sizes = g.get('sizes')
    # Price words: one price, or "From $x" and each size's price when the sizes cost different amounts.
    size_prices = {(p.get('choices') or {}).get(next((k for k in (p.get('choices') or {}) if k.startswith(t)), ''), None) for _, _, t, _, _ in sizes} if sizes else set()
    if len(size_prices) > 1:
        price_head = f'From {{{{price {pid} {sizes[0][2]}}}}}'
        price_faq = ', '.join(f'{{{{price {pid} {t}}}}} for the {l.lower()}' for _, l, t, _, _ in sizes[:-1]) + f' or {{{{price {pid} {sizes[-1][2]}}}}} for the {sizes[-1][1].lower()}'
    else:
        price_head = price_faq = f'{{{{price {pid}}}}}'
    num = 1
    size_fs = ''
    if sizes:
        size_fs = f'''          <fieldset class="card panel">
            <legend><span class="num">{num}</span> Choose the size</legend>
            <div class="options style-opts">
''' + '\n'.join(f'              <label class="opt"><input type="radio" name="size" value="{v}"{" checked" if c else ""}><span>{l} · {{{{price {pid} {t}}}}}<small>{esc(sm)}</small></span></label>' for v, l, t, sm, c in sizes) + (f'''
              <label class="opt"><input type="radio" name="size" value="custom"><span>Custom size<small>Up to 80 × 40 cm</small></span></label>''' if g.get('custom') else '') + '''
            </div>
''' + ('''            <div class="pd-custom" id="pd-custom" hidden>
              <div class="two-col">
                <div class="field">
                  <label for="pd-cw">Width (cm)</label>
                  <input id="pd-cw" type="number" inputmode="decimal" min="30" max="80" step="0.5">
                </div>
                <div class="field">
                  <label for="pd-ch">Height (cm)</label>
                  <input id="pd-ch" type="number" inputmode="decimal" min="20" max="40" step="0.5">
                </div>
              </div>
              <p class="hint" id="pd-custom-note" aria-live="polite">Any size from 30 × 20 cm up to 80 × 40 cm.</p>
            </div>
''' if g.get('custom') else '') + '''          </fieldset>

'''
        num += 1
    dev_fs = ''
    if g.get('device'):
        # made to measure (laptop sleeve, tablet case): the model is required, so the workshop can cut it to size
        thing, eg = g['device']
        dev_fs = f'''          <fieldset class="card panel">
            <legend><span class="num">{num}</span> Which {thing} is it for?</legend>
            <p class="hint">We cut it to fit your {thing} exactly, so we need its make and model. You'll see the size in your design proof before we make it.</p>
            <div class="field" style="margin-bottom:0">
              <label for="pd-device">{thing.capitalize()} make and model</label>
              <input id="pd-device" name="device" type="text" maxlength="80" autocomplete="off" required aria-describedby="pd-device-error" placeholder="{eg}">
              <p class="error" id="pd-device-error" aria-live="polite"></p>
            </div>
          </fieldset>

'''
        num += 1
    cols = g['colors']
    opts = lambda name, cs, on: '\n'.join(f'              <label class="opt"><input type="radio" name="{name}" value="{c}"{" checked" if c == on else ""}><span><i class="swatch" style="background:{COL[c][1]}"></i>{COL[c][0]}</span></label>' for c in cs)
    acc = g.get('accent')
    if acc:
        # a second tone (the dopp kit's strap): it starts as the body's, as the workshop makes it
        col_fs = f'''          <fieldset class="card panel">
            <legend><span class="num">{num}</span> Choose your leather tones</legend>
            <fieldset class="option-group">
              <legend>{acc[0]}</legend>
              <div class="options">
{opts('main', cols, cols[0])}
              </div>
            </fieldset>
            <fieldset class="option-group" style="margin-bottom:0">
              <legend>{acc[1]}</legend>
              <div class="options">
{opts('straps', LEATHER, cols[0] if cols[0] in LEATHER else 'tan')}
              </div>
            </fieldset>
          </fieldset>

'''
    else:
        col_fs = f'''          <fieldset class="card panel">
            <legend><span class="num">{num}</span> Choose your leather</legend>
            <div class="options">
{opts('main', cols, cols[0])}
            </div>
          </fieldset>

'''
    num += 1
    eng_n, contact_n = num, num + 1
    swatches = ''.join(f'<span class="swatch" style="background:{COL[c][1]}" aria-hidden="true"></span>' for c in cols)
    colour_words = ', '.join(COL[c][0] for c in cols[:-1]) + ' or ' + COL[cols[-1]][0] if len(cols) > 1 else COL[cols[0]][0]
    colour_words = colour_words[0] + colour_words[1:].lower().replace('hair-on', 'hair-on')
    facts = '\n'.join(f'        <div><dt>{esc(a)}</dt><dd>{esc(b)}</dd></div>' for a, b in g['facts'] + [('Good for', g['good'])])
    first_size = next((f'{l}, {sm}' for v, l, t, sm, c in (sizes or []) if c), None)
    sum_size = f'              <dt>Size</dt><dd id="pd-sum-size">{esc(first_size)}</dd>\n' if sizes else ''
    faq_extra = '\n'.join(f'      <details><summary>{esc(q)}</summary><div><p>{esc(a)}</p></div></details>' for q, a in g['faq'])
    script = g.get('script')
    tag = f'<script src="/assets/js/designs/{script}?v=2" defer></script>' if script else f'<script src="/assets/js/designs/goods.js?v=1" data-goods="{g["key"]}" defer></script>'
    header = {
        'ogImage': p['image'], 'ogImageAlt': p['imageAlt'],
        'title': f"{g['title']} | Virtual Leather", 'description': f"{g['meta']} {price_head}.",
        'bodyClass': 'product-page', 'stripeOnly': True, 'faqFromPage': True,
        'jsonld': {'@context': 'https://schema.org', '@type': 'Product', '@id': f'https://virtualleather.net/{slug}/#product',
            'name': g['h1'], 'description': g['lead'],
            'image': [f'https://virtualleather.net/assets/img/{n}-1080.webp' for n, _ in photos[:3]],
            'brand': {'@type': 'Brand', 'name': 'Virtual Leather'}, 'sku': pid, 'category': g['category'],
            'material': 'Full-grain cowhide leather', 'color': colour_words, 'countryOfOrigin': {'@type': 'Country', 'name': 'Colombia'},
            'additionalProperty': [{'@type': 'PropertyValue', 'name': 'Personalization', 'value': f"Laser engraved names, initials, phrases or logos {g['where']}"}],
            'offers': {'@type': 'Offer', 'price': f'{{{{priceNum {pid}}}}}', 'priceCurrency': 'USD', 'availability': 'https://schema.org/InStock', 'url': f'https://virtualleather.net/{slug}/'}}}
    W = '{{site.whatsappUrl}}'
    return f'''<!--{json.dumps(header, ensure_ascii=False, indent=2)}-->
<div class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb">
    <ol role="list">
      <li><a href="/shop/">Shop</a></li>
      <li aria-current="page">{esc(g['h1'].replace('Personalized ', '').capitalize())}</li>
    </ol>
  </nav>
</div>

<section class="pdp" aria-labelledby="pdp-title">
  <div class="wrap pdp-grid">
    <div class="pdp-gallery" data-gallery>
      <div class="pdp-main">
        <img src="/assets/img/{photos[0][0]}-1080.webp" width="1080" height="1350" alt="{esc(photos[0][1])}" fetchpriority="high" data-gallery-main>
      </div>
      <ul class="pdp-thumbs" role="list" aria-label="More photos">
{thumbs}
      </ul>
    </div>

    <div class="pdp-info">
      <p class="eyebrow">{esc(g['eyebrow'])} · 100% full-grain leather</p>
      <h1 id="pdp-title">{esc(g['h1'])}</h1>
      <p class="pdp-lead">{esc(g['lead'])}</p>
      <p class="pdp-price"><strong>{price_head}</strong></p>
      <p class="pdp-price-note">Engraving included.</p>

      <dl class="pdp-size">
{facts}
      </dl>
      <p class="pdp-colours">{swatches} {esc(colour_words)}</p>

      <div class="btn-row pdp-cta">
        <a class="btn btn-dark" href="#design">Design your {what}</a>
        <a class="btn btn-ghost" href="{W}?text={esc(('Hi Virtual Leather, I\'d like to ask about the personalized leather ' + what + '.').replace(' ', '%20').replace(',', '%2C').replace("'", '%27'))}" target="_blank" rel="noopener" data-track="contact" data-channel="whatsapp" data-location="product">Ask us on WhatsApp</a>
      </div>
      {{{{eta}}}}

      <ul class="ticks pdp-ticks">
        <li>You approve the design before we engrave it.</li>
        <li>Handmade to order in {{{{site.madeIn}}}}.</li>
        <li>Tracking number sent when it ships.</li>
      </ul>

      <div class="faq pdp-more">
        <details><summary>Timing and shipping</summary><div>
          <p>After you order, we send you a design proof by email or WhatsApp. We make your {what} in 1 to 3 days after you approve it, then ship it from {{{{site.madeIn}}}} with a tracking number.</p>
          <p>{ship_long} For US orders, import duties are included: we pay them before your order leaves Colombia, so there's nothing to pay on delivery.</p>
        </div></details>
        <details><summary>Where we engrave it</summary><div>
          <p>We engrave it {esc(g['where'])}. You can add a text, an image or logo, or both: they're all included.</p>
        </div></details>
      </div>
    </div>
  </div>
</section>

<section class="section" id="design" aria-labelledby="design-title">
  <div class="wrap">
    <div class="section-head">
      <p class="eyebrow">Personalize it</p>
      <h2 id="design-title">Design your {what} here.</h2>
      <p>Choose the leather, write the name or add your logo, and place it where you want it. Before we engrave anything, we send you a design proof to approve.</p>
    </div>

    <noscript><p class="card panel">The designer needs JavaScript. You can still <a href="{W}">design your {what} with us on WhatsApp</a>.</p></noscript>
    <p class="card panel" id="pd-failed" hidden>We couldn't open the designer. Please <a href="{W}" target="_blank" rel="noopener" data-track="contact" data-channel="whatsapp" data-location="{slug}-failed">design your {what} with us on WhatsApp</a>.</p>

    <div class="designer" id="pd-designer">
      <div class="preview pd-preview">
        <span class="preview-tag" aria-hidden="true">{esc(what.capitalize())}</span>
        <div id="pd-preview"></div>
        <p class="preview-note">Tap an engraving to select it, then drag it to move it. The dotted area is where we can engrave. Preview only: leather is a natural material, so tone and grain vary from piece to piece. We'll adjust the layout in your proof before engraving.</p>
      </div>

      <div>
        <form id="pd-form" class="design-form" novalidate>
{size_fs}{dev_fs}{col_fs}          <fieldset class="card panel">
            <legend><span class="num">{eng_n}</span> What should we engrave?</legend>
            <p class="hint">Each engraving can be a text or an image or logo, and you can add more than one. They're all included.</p>
            <div id="pd-engravings"></div>
            <div class="btn-row pd-add" id="pd-add">
              <button type="button" class="btn btn-ghost btn-sm" data-add="text">+ Add another engraving</button>
            </div>
            <label class="check pd-plain"><input type="checkbox" name="plain" id="pd-plain"> <span>I'd like it plain, without engraving (same price)</span></label>
            <div class="field" style="margin:10px 0 0">
              <label for="pd-for">Who is it for? <span class="muted">(optional)</span></label>
              <input id="pd-for" name="for" type="text" maxlength="60" autocomplete="off" placeholder="e.g. my sister, for her birthday">
            </div>
          </fieldset>

          <fieldset class="card panel">
            <legend><span class="num">{contact_n}</span> Your contact details</legend>
            <p class="hint">Optional: if you leave them empty we use the email and phone you give at checkout. We use them only to send your design proof and shipping updates. See our <a href="/privacy/">privacy policy</a>.</p>
            <div class="two-col">
              <div class="field">
                <label for="pd-email">Your email <span class="muted">(optional)</span></label>
                <input id="pd-email" name="email" type="email" maxlength="120" autocomplete="email" aria-describedby="pd-email-error" placeholder="e.g. name@example.com">
                <p class="error" id="pd-email-error" aria-live="polite"></p>
              </div>
              <div class="field">
                <label for="pd-phone">Your phone (WhatsApp if possible) <span class="muted">(optional)</span></label>
                <input id="pd-phone" name="phone" type="tel" minlength="6" maxlength="25" pattern="\\+?[0-9 \\(\\)\\-]{{6,24}}" autocomplete="tel" placeholder="+1 555 123 4567" aria-describedby="pd-phone-error">
                <p class="error" id="pd-phone-error" aria-live="polite"></p>
              </div>
            </div>
            <div class="field" style="margin-bottom:0">
              <label for="pd-notes">Anything else? <span class="muted">(optional)</span></label>
              <textarea id="pd-notes" name="notes" maxlength="300" rows="2" placeholder="e.g. a gift note or anything we should know"></textarea>
            </div>
          </fieldset>

          <div class="summary" aria-labelledby="pd-summary-title">
            <h3 id="pd-summary-title" style="color:#fff">This {what}</h3>
            <dl>
{sum_size}              <dt>Leather</dt><dd id="pd-sum-colors"></dd>
              <dt>Engraving</dt><dd id="pd-sum-engraving"></dd>
              <dt id="pd-sum-extra-dt" hidden>Extra engravings</dt><dd id="pd-sum-extra" hidden></dd>
              <dt class="total">Total</dt><dd class="total" id="pd-sum-total" aria-live="polite">{{{{price {pid}}}}}</dd>
            </dl>
            <p class="small sum-note">Prices in US dollars, {ship_short}. Any tax due is added at checkout.</p>
            {{{{eta}}}}
            <button type="submit" class="btn btn-light btn-block" id="pd-submit">Add to cart</button>
            <p class="form-status" id="pd-status" role="status"></p>
            <ul class="assure" role="list">
              <li>You approve the design before we engrave it</li>
              <li>Handmade to order, by hand</li>
              <li>Tracking number sent when it ships</li>
            </ul>
            <a class="alt-link" id="pd-whatsapp" href="{W}" target="_blank" rel="noopener" data-track="contact" data-channel="whatsapp" data-location="{slug}-designer">Want to talk it through? Send this design to us on WhatsApp</a>
          </div>
        </form>

        <div class="card added" id="pd-added" hidden>
          <h3 tabindex="-1">Added to your cart ✓</h3>
          <p>Next step: checkout. After you order, we'll email or WhatsApp you a design proof to approve before we start.</p>
          <div class="logo-next" id="pd-logo-next" hidden>
            <h4>Don't forget your logo</h4>
            <p>Send us your image or logo file, before or after checkout, so we can engrave it sharply. The original file is best (PNG, JPG, PDF or SVG).</p>
            <div class="btn-row">
              <a class="btn btn-dark" id="pd-logo-wa" href="{W}" target="_blank" rel="noopener" data-track="contact" data-channel="whatsapp" data-location="{slug}-logo-step">Send it on WhatsApp</a>
              <a class="btn btn-ghost" id="pd-logo-mail" href="mailto:{{{{site.email}}}}" data-track="contact" data-channel="email" data-location="{slug}-logo-step">Email it</a>
            </div>
          </div>
          <div class="btn-row">
            <a class="btn btn-dark" href="/shop/#!/~/cart">Go to checkout</a>
            <button type="button" class="btn btn-ghost" id="pd-again">Design another {what}</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>

<section class="section paper" aria-labelledby="pd-faq-title">
  <div class="wrap">
    <div class="section-head">
      <p class="eyebrow">FAQ</p>
      <h2 id="pd-faq-title">Questions, answered.</h2>
    </div>
    <div class="faq">
{faq_extra}
      <details><summary>Is it real leather?</summary><div><p>Yes. It's full-grain cowhide from {{{{site.madeIn}}}}: the strongest grade, which keeps its natural marks and darkens into a patina with use.</p></div></details>
      <details><summary>How much is it, and is shipping included?</summary><div><p>{price_faq}, with your engraving included. {ship_faq}</p></div></details>
      <details><summary>Will I see my design before you make it?</summary><div><p>Yes. Before we engrave it, we send you a design proof by email or WhatsApp. We only start once you approve it.</p></div></details>
      <details><summary>How do I send my logo?</summary><div><p>In the designer, add an "Image or logo" engraving and choose your file to see it on the {what}. After you add it to your cart, send us the original file on WhatsApp or by email.</p></div></details>
      <details><summary>Can I return a personalized {what}?</summary><div><p>Because each one is made to order with your personalization, we can't accept change-of-mind returns. If it arrives faulty or isn't what we agreed in your proof, we'll put it right.</p></div></details>
    </div>
  </div>
</section>

<section class="section dark" aria-labelledby="also-title">
  <div class="wrap">
    <div class="section-head">
      <p class="eyebrow">From our workshop</p>
      <h2 id="also-title">We engrave these too.</h2>
    </div>
    <div class="grid also-grid">
{{{{products more not {pid} soon}}}}
    </div>
  </div>
</section>

{tag}
<script src="/assets/js/product-designer.js?v=10" defer></script>
'''

for g in G:
    open(f"src/pages/{g['slug']}.html", 'w').write(page(g))
    products[g['id']]['page'] = f"/{g['slug']}/"
L = json.load(open('src/data/products.json'))
for x in L:
    if x['id'] in products and products[x['id']].get('page'): x['page'] = products[x['id']]['page']
open('src/data/products.json', 'w').write('[\n' + ',\n'.join('  ' + json.dumps(x, ensure_ascii=False) for x in L) + '\n]\n')
print('wrote', len(G), 'pages')
