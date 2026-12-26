/* Virtual Leather — our own cart, for the Stripe checkout (checkout: "stripe" in src/config.json).
 *
 * The designers and main.js talk to the shop through the few parts of Ecwid's storefront API they use
 * (Cart.addProduct / get / removeProduct(s), OnCartChanged, OnPageLoaded, OnOrderPlaced). In Stripe mode,
 * VL.loadEcwid() (main.js) gives them VL.localStore instead of loading Ecwid: the same calls, with the cart kept on
 * this device (localStorage "vl_cart"). So the designers work the same way with either checkout.
 *
 * Paying: the cart page (/cart/) sends the cart to the order Worker (POST /checkout, worker/src/stripe.js), which
 * prices every line from the site's own price list and opens Stripe's checkout page. Stripe brings the customer
 * back to /order-complete/, where the order is confirmed and the cart cleared. "Pay with PayPal" (when "paypal" is
 * true in src/config.json) does the same through PayPal's own page (POST /paypal/checkout, worker/src/paypal.js), and
 * /order-complete/?pp=1&token=… asks the Worker to take the payment (POST /paypal/capture). The Worker gets the paid order from
 * Stripe directly and sends it on (MarketCenter, emails), so nothing depends on the customer's browser staying open.
 *
 * Switching: ?checkout=stripe on any page uses this cart on that device only (for testing), ?checkout=ecwid goes back. */
(function () {
  'use strict';
  var C = window.VL_CONFIG || {};
  var VL = window.VL = window.VL || {};

  /* ---------- Which checkout ---------- */
  var mode = C.checkout === 'stripe' ? 'stripe' : 'ecwid';
  try {
    var q = /[?&]checkout=(stripe|ecwid)\b/.exec(location.search);
    if (q) { if (q[1] === mode) localStorage.removeItem('vl_checkout'); else localStorage.setItem('vl_checkout', q[1]); }
    var o = localStorage.getItem('vl_checkout');
    if (o === 'stripe' || o === 'ecwid') mode = o;
  } catch (e) { /* private mode: the site's setting */ }
  VL.checkout = mode;
  document.documentElement.classList.add('checkout-' + mode);
  if (mode !== 'stripe') return;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var money = function (n) { n = Number(n) || 0; return '$' + (n % 1 ? n.toFixed(2) : String(n)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var squash = function (s) { return String(s).replace(/\s+/g, ' ').trim().toLowerCase(); };
  var KEY = 'vl_cart', DESC = 'Description For Personalization', REF = /\bVL-[A-Z0-9]{4,8}\b/;

  function product(id) {
    id = String(id);
    if (C.extraEngravingId && id === String(C.extraEngravingId)) return { name: 'Extra engraving', price: C.extraEngravingPrice || 5, group: 'engraving' };
    return (C.products || {})[id] || null;
  }
  // A line's price: the product's, or its size's (the knife roll), matched the way tools/build.mjs matches them.
  function priceOf(id, options) {
    var p = product(id); if (!p) return 0;
    var size = options && (options.Size || options.size);
    if (size && p.choices) {
      var k = Object.keys(p.choices).filter(function (c) { var a = squash(c), b = squash(size); return a.indexOf(b) === 0 || b.indexOf(a) === 0; })[0];
      if (k) return Number(p.choices[k]);
    }
    return Number(p.price) || 0;
  }

  /* ---------- The cart (Ecwid-like) ---------- */
  function read() {
    try { var c = JSON.parse(localStorage.getItem(KEY)); if (c && Array.isArray(c.items)) return c; } catch (e) {}
    return { items: [] };
  }
  function view(c) {
    var items = c.items.map(function (it) {
      var p = product(it.id) || { name: 'Product ' + it.id };
      var price = priceOf(it.id, it.options);
      return { product: { id: Number(it.id), name: p.name, price: price }, quantity: it.quantity, options: Object.assign({}, it.options || {}) };
    });
    var qty = items.reduce(function (s, i) { return s + i.quantity; }, 0);
    var total = items.reduce(function (s, i) { return s + i.quantity * i.product.price; }, 0);
    return { items: items, productsQuantity: qty, total: total, subtotal: total };
  }
  var listeners = { cart: [], page: [], order: [] };
  function emit(kind, arg) { listeners[kind].forEach(function (f) { try { f(arg); } catch (e) {} }); }
  // The "Extra engraving" line always follows the designs in the cart: each design's description says how many extra
  // engravings it has ("Engravings: 4 (2 included + 2 extra)", designer.js and product-designer.js), times its quantity.
  // So it goes down when an apron or bag is removed, and up when its quantity does.
  var EXTRA = /(?:^| \| )Engravings: \d+ \(\d+ included \+ (\d+) extra\)/;
  function countEngravings(c) {
    var eid = String(C.extraEngravingId || ''), n = 0, line = null;
    if (!eid) return false;
    c.items.forEach(function (it) {
      if (String(it.id) === eid) { line = line || it; return; }
      var o = it.options || {};
      Object.keys(o).some(function (k) { var m = REF.test(o[k]) && EXTRA.exec(o[k]); if (m) n += Number(m[1]) * it.quantity; return !!m; });
    });
    if ((line ? line.quantity : 0) === n) return false;
    if (!line) c.items.push({ id: eid, quantity: n, options: {} });
    else if (n) line.quantity = n;
    else c.items = c.items.filter(function (it) { return String(it.id) !== eid; });
    return true;
  }
  function write(c) {
    countEngravings(c);
    c.updated = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* full: keep going in memory */ }
    emit('cart', view(c));
  }
  function same(a, b) {
    a = a || {}; b = b || {};
    var ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every(function (k) { return String(a[k]) === String(b[k]); });
  }
  // A cart left from before with too many or too few extra engravings is put right when the page opens.
  (function () { var c = read(); if (countEngravings(c)) write(c); })();
  // Another tab changed the cart: show it here too.
  window.addEventListener('storage', function (e) { if (e.key === KEY) emit('cart', view(read())); });

  var Cart = {
    addProduct: function (o) {
      var c = read(), id = String(o && o.id), qty = Math.max(1, Math.min(50, parseInt(o.quantity, 10) || 1));
      if (!product(id)) { if (o && o.callback) setTimeout(function () { o.callback(false); }); return; }
      var opts = {};
      Object.keys(o.options || {}).forEach(function (k) { opts[k] = String(o.options[k]); });
      var line = c.items.filter(function (it) { return String(it.id) === id && same(it.options, opts); })[0];
      if (line) line.quantity = Math.min(50, line.quantity + qty);
      else c.items.push({ id: id, quantity: qty, options: opts });
      write(c);
      if (o.callback) setTimeout(function () { o.callback(true); });
    },
    get: function (cb) { var v = view(read()); if (cb) setTimeout(function () { cb(v); }); return v; },
    removeProduct: function (index, cb) { Cart.removeProducts([index], cb); },
    removeProducts: function (indexes, cb) {
      var c = read(), drop = [].concat(indexes).map(Number);
      c.items = c.items.filter(function (it, i) { return drop.indexOf(i) === -1; });
      write(c);
      if (cb) setTimeout(cb);
    },
    setQuantity: function (index, qty) {
      var c = read(); if (!c.items[index]) return;
      qty = Math.max(0, Math.min(50, parseInt(qty, 10) || 0));
      if (qty) c.items[index].quantity = qty; else c.items.splice(index, 1);
      write(c);
    },
    clear: function (cb) { write({ items: [] }); if (cb) setTimeout(cb); }
  };
  // Removing an apron on the cart page also takes out the extras added with it (wings, bottle opener, grease; kept with
  // the saved design, main.js VL.saved), but never those another apron still in the cart came with.
  function removeLine(index) {
    var c = read(), it = c.items[index]; if (!it) return;
    var refOf = function (x) { return (REF.exec(Object.keys(x.options || {}).map(function (k) { return x.options[k]; }).join(' ')) || [])[0]; };
    var extrasOf = function (x) { var d = refOf(x) && VL.saved && VL.saved.find(refOf(x)); return d && d.cart.extras || []; };
    var eid = String(C.extraEngravingId || ''), took = false;
    c.items.splice(index, 1);
    extrasOf(it).forEach(function (x) {
      if (String(x.id) === eid) return;
      var isIt = function (l) { return String(l.id) === String(x.id) && same(l.options, x.options); };
      var line = c.items.filter(isIt)[0]; if (!line) return;
      var needed = 0;
      c.items.forEach(function (o) { extrasOf(o).forEach(function (y) { if (isIt(y)) needed += y.qty; }); });
      var left = Math.max(line.quantity - x.qty, Math.min(line.quantity, needed));
      if (left === line.quantity) return;
      took = true;
      if (left) line.quantity = left; else c.items.splice(c.items.indexOf(line), 1);
    });
    write(c);
    if (took && VL.toast) VL.toast('Removed, together with the extras you added to it.');
  }
  // An order confirmed before main.js listens (the thank-you page loads fast) is handed over when it does.
  var pendingOrder = null;
  var hook = function (kind) { return { add: function (f) {
    listeners[kind].push(f);
    if (kind === 'order' && pendingOrder) { var o = pendingOrder; pendingOrder = null; setTimeout(function () { f(o); }); }
  } }; };
  VL.localStore = {
    local: true,
    Cart: Cart,
    OnCartChanged: hook('cart'),
    OnPageLoaded: hook('page'),
    OnOrderPlaced: hook('order'),
    OnAPILoaded: { add: function (f) { setTimeout(f); } },
    refreshConfig: function () {},
    setTrackingConsent: function () {},
    init: function () {},
    page: function (p) { emit('page', p); },
    placed: function (order) { if (listeners.order.length) emit('order', order); else pendingOrder = order; }
  };
  // Code that looks for window.Ecwid (main.js, analytics.js) finds this cart instead.
  window.Ecwid = VL.localStore;

  /* ---------- Links to the Ecwid shop go to our pages ---------- */
  // "/shop/#!/~/cart" -> /cart/, "/shop/#!/p/<id>" (or the Ecwid app's "-p<id>" links) -> the product's own page.
  function target(hash) {
    if (/^#!\/~?\/?(cart|checkout)/i.test(hash)) return '/cart/';
    var m = /^#!\/(?:p\/(\d+)|[^?#]*?-p(\d+))(?:[\/?&]|$)/.exec(hash);
    var p = m && product(m[1] || m[2]);
    if (p) return p.page ? p.page + '#design' : p.designer ? '/?style=' + encodeURIComponent(p.designer) + '#design' : p.url || '/shop/';
    return '';
  }
  if (/^\/shop\/?$/.test(location.pathname)) {
    var to = location.hash && target(location.hash);
    if (to) { location.replace(to); return; }
    // A link inside the page (same page, new #!/… part) doesn't reload it.
    window.addEventListener('hashchange', function () { var t = target(location.hash); if (t) location.replace(t); });
  }
  // Extras bought on their own (product pages): their link to the shop becomes an "add to cart" (with a colour
  // choice where the product has one).
  function buyButton(a, id) {
    var p = product(id);
    a.setAttribute('href', p.url || '#');
    a.setAttribute('role', 'button');
    a.addEventListener('click', function (e) {
      e.preventDefault();
      if (!p.colors) return addAlone(id, {}, a);
      var box = a.parentNode.querySelector('.buy-colors');
      if (box) { box.hidden = !box.hidden; return; }
      box = document.createElement('div');
      box.className = 'buy-colors card panel';
      box.innerHTML = '<p><strong>Leather color</strong></p><div class="btn-row">' + p.colors.map(function (c) {
        return '<button type="button" class="btn btn-sm btn-ghost" data-color="' + esc(c) + '">' + esc(c.replace('Tanned or Light Brown', 'Tan')) + '</button>';
      }).join('') + '</div>';
      box.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-color]'); if (!b) return;
        addAlone(id, { Color: b.getAttribute('data-color') }, a);
        box.hidden = true;
      });
      a.parentNode.insertBefore(box, a.nextSibling ? a.nextSibling.nextSibling : null);
    });
  }
  function addAlone(id, options, a) {
    Cart.addProduct({ id: id, quantity: 1, options: options, callback: function (ok) {
      if (!ok) return;
      if (VL.toast) VL.toast('Added to your cart ✓ <a href="/cart/">View cart and check out</a>');
      if (a) a.focus();
    } });
  }
  function relink() {
    $$('a[href^="/shop/#!"]').forEach(function (a) {
      var hash = a.getAttribute('href').slice('/shop/'.length), m = /^#!\/p\/(\d+)/.exec(hash), p = m && product(m[1]);
      if (p && !p.page && !p.designer && /product-page-body/.test(document.body.className)) return buyButton(a, m[1]);
      var to = target(hash);
      if (to) a.setAttribute('href', to);
    });
    $$('[data-cart-link]').forEach(function (a) { a.setAttribute('href', '/cart/'); });
  }
  relink();

  /* ---------- Order forms (products without a designer: products.json "stripeOnly") ---------- */
  // Size, leather, engraving words and an optional logo file go in the cart line; the logo is uploaded first
  // (VL.uploadOrderFile, main.js), and if that fails the customer is asked to email it instead.
  $$('[data-order-form]').forEach(function (form) {
    var id = form.getAttribute('data-order-form');
    if (!product(id)) return;
    form.hidden = false;
    var soon = form.parentNode.querySelector('[data-order-soon]');
    if (soon) soon.hidden = true;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type=submit]'), opts = {};
      ['Size', 'Color', 'Engraving', 'Notes'].forEach(function (k) {
        var f = form.elements[k]; if (f && String(f.value).trim()) opts[k] = String(f.value).trim();
      });
      var file = form.elements.logo && form.elements.logo.files && form.elements.logo.files[0];
      var add = function (logoUrl) {
        if (logoUrl) opts['Logo file'] = logoUrl;
        else if (file) opts['Logo file'] = 'Upload failed: please email ' + file.name + ' to us';
        Cart.addProduct({ id: id, quantity: 1, options: opts, callback: function (ok) {
          btn.disabled = false; btn.textContent = 'Add to cart';
          if (!ok) return;
          if (VL.toast) VL.toast('Added to your cart ✓ <a href="/cart/">View cart and check out</a>');
          form.reset();
        } });
      };
      btn.disabled = true;
      if (!file) return add('');
      btn.textContent = 'Uploading your logo…';
      var up = VL.uploadOrderFile ? VL.uploadOrderFile(file, file.name, 'item-' + id) : Promise.reject(new Error('off'));
      up.then(add, function () { add(''); });
    });
  });

  /* ---------- The shop page: our own product list instead of the Ecwid widget ---------- */
  var local = $('[data-local-shop]');
  if (local) {
    local.hidden = false;
    $$('[data-store-loading], [data-store-fallback], [id^="my-store-"]').forEach(function (n) { n.hidden = true; });
  }

  /* ---------- The cart page ---------- */
  var page = $('[data-cart-page]');
  // A line's short description: its leathers, size and design ref (the full design is in the order, not here).
  function details(it) {
    var o = it.options || {}, out = [];
    Object.keys(o).forEach(function (k) {
      if (/colou?r/i.test(k) || /^size$/i.test(k)) out.push(o[k].replace('Tanned or Light Brown', 'Tan').replace('Tanned (Light Brown)', 'Tan'));
    });
    var all = Object.keys(o).map(function (k) { return o[k]; }).join(' '), m = REF.exec(all);
    if (m) out.push('design ' + m[0]);
    var h = o['Customer Height'];
    if (h && !/^Not given/i.test(h)) out.push('height ' + h);
    return out.join(' · ');
  }
  // The buyer's own choice wins; until they make one, guess from the device's time zone (Europe/* = Europe zone).
  function guessZone() {
    try {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      if (/^Europe\/(Moscow|Kaliningrad|Samara|Volgograd|Kirov|Astrakhan|Saratov|Ulyanovsk|Minsk)$/.test(tz)) return 'world';
      if (/^Europe\//.test(tz) || /^Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe|Faeroe)$/.test(tz) || tz === 'Arctic/Longyearbyen') return 'europe';
    } catch (e) {}
    return 'world';
  }
  function zoneOf() {
    var z = null;
    try { z = localStorage.getItem('vl_ship_zone'); } catch (e) {}
    return z === 'europe' || z === 'world' ? z : guessZone();
  }
  // Same rules as the Worker (worker/src/stripe.js shippingFor): the zone's rate plus the small-order charge.
  // Under shipping.freeFrom, shipping is the difference up to it; else the first shipping.smallOrder tier.
  function smallFee(total) {
    var S = C.shipping || {}, from = Number(S.freeFrom) || 0;
    if (from > 0) return Math.max(0, Math.round((from - total) * 100) / 100);
    var t = (S.smallOrder || []).filter(function (r) { return total < Number(r.under); })[0];
    return t ? Number(t.add) || 0 : 0;
  }
  function freeFrom() {
    var S = C.shipping || {}, tiers = S.smallOrder || [];
    return Number(S.freeFrom) || (tiers.length ? Number(tiers[tiers.length - 1].under) : 0);
  }
  function shipsIn(v) { return v.items.some(function (it) { var p = product(it.product.id); return p && p.group !== 'extras' && p.group !== 'engraving'; }); }
  function hasMain(v) { return v.items.some(function (it) { var p = product(it.product.id); return p && p.group !== 'extras' && p.group !== 'engraving' && !p.addOn; }); }
  function shippingFor(v, zone) {
    var S = C.shipping || {}, z = S[zone] || { rate: 0 };
    if (!shipsIn(v)) return 0;
    var rate = z.freeOver != null && v.total >= z.freeOver ? 0 : Number(z.rate) || 0;
    // With freeFrom, every order totals at least freeFrom: the zone rate or the difference, whichever is more.
    if (Number(S.freeFrom) > 0) return Math.max(rate, smallFee(v.total));
    return rate + smallFee(v.total);
  }
  // The second-item offer (src/config.json "secondItem"): money off once per order. Same rule as the Worker
  // (worker/src/stripe.js offerFor): two aprons, or an apron with a knife roll, backpack or duffle, or two of those.
  function offerCount(v) {
    var O = C.secondItem || {}, n = { aprons: 0, others: 0 };
    v.items.forEach(function (it) {
      var p = product(it.product.id);
      if (p && p.group === 'aprons') n.aprons += it.quantity;
      else if ((O.ids || []).indexOf(String(it.product.id)) !== -1) n.others += it.quantity;
    });
    return n;
  }
  function offerFor(v) {
    var O = C.secondItem || {}, n = offerCount(v);
    return n.aprons >= 2 ? Number(O.apron) || 0 : n.aprons + n.others >= 2 ? Number(O.other) || 0 : 0;
  }
  // The box under the cart lines while there's one such item: what a second one would cost.
  function renderOffer(v, saved) {
    var box = $('[data-second-item]', page), O = C.secondItem || {}, n = offerCount(v);
    if (!box) return;
    var apronOff = Number(O.apron) || 0, otherOff = Number(O.other) || 0, html = '';
    if (n.aprons + n.others === 1) {
      var have = v.items.filter(function (it) { var p = product(it.product.id); return p.group === 'aprons' || (O.ids || []).indexOf(String(it.product.id)) !== -1; })[0];
      var cards = (O.ids || []).filter(function (id) { return product(id) && id !== String(have.product.id); }).map(function (id) {
        var p = product(id), low = Number(p.price);
        Object.keys(p.choices || {}).forEach(function (k) { low = Math.min(low, Number(p.choices[k])); });
        return '<a class="second-pick" href="' + esc(p.page || p.url) + '"><img src="' + esc(p.thumb) + '" alt="" width="56" height="56" loading="lazy">' +
          '<span><b>' + esc(p.name) + '</b><span class="small">from ' + money(low - otherOff) + ' after ' + money(otherOff) + ' off</span></span></a>';
      }).join('');
      if (n.aprons && apronOff) {
        var p = product(have.product.id), text = Object.keys(have.options).map(function (k) { return have.options[k]; }).join(' '), m = REF.exec(text);
        var kept = m && saved.some(function (s) { return s.ref === m[0]; });
        var href = kept ? '/?copy=' + encodeURIComponent(m[0]) + '#design' : '/?style=' + encodeURIComponent(p.designer || 'bbq') + '#design';
        html = '<h2 class="panel-title">Making one for someone else too?</h2>' +
          '<p>Get ' + money(apronOff) + ' off a second apron. ' + 'Match yours with their name and size, or design a completely different one. Both aprons arrive together.</p>' +
          '<div class="btn-row"><a class="btn btn-dark" href="' + href + '">Add a matching apron for ' + money(have.product.price - apronOff) + '</a>' +
          '<a class="btn btn-ghost" href="/?copy=new#design">Design a different apron</a></div>';
        if (otherOff && cards) html += '<p class="small second-or">Or get ' + money(otherOff) + ' off one of these:</p><div class="second-picks">' + cards + '</div>';
      } else if (n.others && otherOff) {
        html = '<h2 class="panel-title">Add a second item and get ' + money(otherOff) + ' off</h2><div class="second-picks">' + cards + '</div>' +
          '<p class="small second-or">Also on <a href="/#design">any leather apron</a>.</p>';
      }
    }
    if (box.innerHTML !== html) box.innerHTML = html;
    box.hidden = !html;
  }
  function renderCart() {
    if (!page) return;
    var v = view(read()), list = $('[data-cart-lines]', page), zone = zoneOf();
    $('[data-cart-empty]', page).hidden = v.items.length > 0;
    $('[data-cart-full]', page).hidden = !v.items.length;
    if (!v.items.length) return;
    var saved = VL.saved ? VL.saved.designs() : [];
    list.innerHTML = v.items.map(function (it, i) {
      var p = product(it.product.id) || {}, d = details(it), all = Object.keys(it.options).map(function (k) { return it.options[k]; }).join(' ');
      var ref = REF.exec(all), edit = '';
      if (ref && saved.some(function (s) { return s.ref === ref[0]; })) edit = ' <a href="/?edit=' + encodeURIComponent(ref[0]) + '#design">Edit design</a>';
      var fixed = p.group === 'engraving';
      return '<li class="cart-line">' +
        (p.thumb ? '<img src="' + esc(p.thumb) + '" alt="" width="72" height="72" loading="lazy">' : '<span class="cart-thumb" aria-hidden="true"></span>') +
        '<div class="cart-what"><p class="cart-name">' + (p.url && !fixed ? '<a href="' + esc(p.url) + '">' + esc(it.product.name) + '</a>' : esc(it.product.name)) + '</p>' +
        (d ? '<p class="small muted">' + esc(d) + edit + '</p>' : edit ? '<p class="small">' + edit + '</p>' : '') + '</div>' +
        '<div class="cart-qty">' + (fixed ? '<span>× ' + it.quantity + '</span>' :
          '<label class="visually-hidden" for="qty-' + i + '">Quantity of ' + esc(it.product.name) + '</label>' +
          '<input id="qty-' + i + '" type="number" min="1" max="50" inputmode="numeric" value="' + it.quantity + '" data-qty="' + i + '">') + '</div>' +
        '<p class="cart-price">' + money(it.product.price * it.quantity) + '</p>' +
        (fixed ? '' : '<button type="button" class="link-btn small" data-remove="' + i + '">Remove<span class="visually-hidden"> ' + esc(it.product.name) + '</span></button>') +
        '</li>';
    }).join('');
    $$('input[name="ship-zone"]', page).forEach(function (r) { r.checked = r.value === zone; });
    var ship = shippingFor(v, zone);
    $('[data-cart-subtotal]', page).textContent = money(v.total);
    // Extras alone can't be checked out, so their total shows no shipping (it would only alarm).
    if (!hasMain(v)) ship = 0;
    $('[data-cart-shipping]', page).textContent = ship ? money(ship) : 'Free';
    var off = offerFor(v);
    $('[data-cart-offer-row]', page).hidden = !off;
    $('[data-cart-offer]', page).textContent = '\u2212' + money(off);
    $('[data-cart-total]', page).textContent = money(v.total + ship - off);
    renderOffer(v, saved);
    // How far from free shipping (the small-order charge), and extras on their own can't be checked out.
    var main = hasMain(v), from = freeFrom(), rate = Number(((C.shipping || {})[zone] || {}).rate) || 0, more = from - rate - v.total, hint = $('[data-cart-free]', page), go = $('[data-checkout]', page),
      bar = $('[data-ship-bar]', page), eu = zone === 'europe';
    if (hint) {
      hint.textContent = !main ? 'Extras like the bottle opener, wings, care grease and keyring are sold with an apron, bag or case. Add one to check out.'
        : smallFee(v.total) > rate ? 'You\'re ' + money(more) + ' away from ' + (eu ? 'the ' + money(rate) + ' Europe rate' : 'free shipping') + '. Shipping is ' +
          (eu ? money(rate) + ' to Europe' : 'free') + ' from ' + money(from - rate) + '; below that it costs the difference up to ' + money(from) + ', so add something else and it goes toward your order instead.'
        : from && shipsIn(v) ? (eu ? 'Your order ships for the $15 Europe rate.' : 'Your order ships free.') : '';
      hint.hidden = !hint.textContent;
    }
    // The live bar: how far the order is toward free shipping.
    if (bar) {
      bar.hidden = !(from && main);
      bar.firstElementChild.style.width = Math.max(4, Math.min(100, Math.round(v.total / (from - rate) * 100))) + '%';
      bar.classList.toggle('done', v.total >= from - rate);
    }
    if (go && !go.getAttribute('data-busy')) go.disabled = !main;
    var pp = $('[data-paypal]', page);
    if (pp && !pp.getAttribute('data-busy')) pp.disabled = !main;
  }
  // After main.js has run (it keeps the saved designs, for the "Edit design" links).
  if (page) document.addEventListener('DOMContentLoaded', function () {
    renderCart();
    VL.localStore.OnCartChanged.add(renderCart);
    page.addEventListener('change', function (e) {
      if (e.target.matches('[data-qty]')) {
        var at = Number(e.target.getAttribute('data-qty')), n = parseInt(e.target.value, 10);
        if (isNaN(n)) renderCart();   // left empty: back to the quantity it had
        else if (n <= 0) removeLine(at);
        else Cart.setQuantity(at, n);
      }
      if (e.target.name === 'ship-zone') { try { localStorage.setItem('vl_ship_zone', e.target.value); } catch (err) {} renderCart(); }
    });
    page.addEventListener('click', function (e) {
      var r = e.target.closest('[data-remove]');
      if (r) removeLine(Number(r.getAttribute('data-remove')));
    });
    setTimeout(function () { VL.localStore.page({ type: 'CART' }); }, 0);
    var go = $('[data-checkout]', page), status = $('[data-checkout-status]', page), pal = $('[data-paypal]', page);
    // Stripe's page (card, Apple Pay, Google Pay, Klarna) or PayPal's own (paypal.js): the same cart either way.
    var buttons = [go, pal].filter(Boolean);
    if (pal && C.paypal) { pal.hidden = false; $$('[data-paypal-hide]', page).forEach(function (n) { n.hidden = true; }); $$('[data-paypal-show]', page).forEach(function (n) { n.hidden = false; }); }
    go.addEventListener('click', function () { pay('/checkout', go, 'Opening our secure checkout…'); });
    if (pal) pal.addEventListener('click', function () { pay('/paypal/checkout', pal, 'Opening PayPal…'); });
    function pay(path, btn, opening) {
      var v = view(read());
      if (!v.items.length || btn.disabled) return;
      if (!C.orderWorker || !window.fetch) { status.textContent = 'Sorry, checkout is not available right now. Please order on WhatsApp.'; return; }
      buttons.forEach(function (b) { b.disabled = true; });
      btn.setAttribute('data-busy', '1');
      status.textContent = opening;
      VL.localStore.page({ type: 'CHECKOUT_ADDRESS' });
      var keys = {}, all = {};
      try { all = JSON.parse(localStorage.getItem('vl_design_keys')) || {}; } catch (e) {}
      var c = read();
      c.items.forEach(function (it) {
        var m = REF.exec(Object.keys(it.options || {}).map(function (k) { return it.options[k]; }).join(' '));
        if (m && all[m[0]]) keys[m[0]] = all[m[0]];
      });
      var files = VL.orderFilesText ? VL.orderFilesText(v) : '';
      fetch(C.orderWorker.replace(/\/+$/, '') + path, { method: 'POST', headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ items: c.items, keys: keys, zone: zoneOf(), files: files, notes: ($('[data-cart-notes]', page) || {}).value || '',
          owner: !!VL.owner }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.url) throw new Error(j.error || 'checkout'); return j; }); })
        .then(function (j) {
          try { sessionStorage.setItem('vl_checkout_order', j.orderId || ''); } catch (e) {}
          location.href = j.url;
        })
        .catch(function (err) {
          buttons.forEach(function (b) { b.disabled = false; });
          btn.removeAttribute('data-busy');
          status.textContent = err && /price|product/.test(err.message) ?
            'Something in your cart has changed. Please remove it and add it again, or message us on WhatsApp.' :
            'Sorry, we couldn\'t open the checkout. Please try again in a moment, or order on WhatsApp.';
        });
    }
  });

  /* ---------- After paying: /order-complete/?session_id=… ---------- */
  var done = $('[data-order-complete]');
  if (done) {
    var sid = (/[?&]session_id=(cs_[A-Za-z0-9_]+)/.exec(location.search) || [])[1];
    var ppToken = /[?&]pp=1\b/.test(location.search) && (/[?&]token=([A-Z0-9]{10,40})\b/.exec(location.search) || [])[1];
    var show = function (sel) { $$('[data-order-state]', done).forEach(function (n) { n.hidden = n.getAttribute('data-order-state') !== sel; }); };
    var paid = function (o) {
            $$('[data-order-number]', done).forEach(function (n) { n.textContent = o.orderId; });
            $$('[data-order-email]', done).forEach(function (n) { n.textContent = o.email || 'you'; });
            if (o.proof === false) {
              $$('[data-order-proof]', done).forEach(function (n) { n.hidden = true; });
              $$('[data-order-noproof]', done).forEach(function (n) { n.hidden = false; });
            }
            show('paid');
            Cart.clear();
            try { localStorage.removeItem('vl_ship_zone'); } catch (e) {}
            // main.js (OnOrderPlaced): clears the saved designs, offers Google's review survey, records the purchase.
            VL.localStore.placed({ vlLocal: true, id: o.orderId, vendorOrderNumber: o.orderId, total: o.total, email: o.email,
              shippingPerson: { countryCode: o.country }, shippingOption: { shippingRate: o.shipping },
              items: (o.items || []).map(function (it) { return { product: { id: it.id, name: it.name, price: it.price }, quantity: it.qty }; }) });
    };
    if ((!sid && !ppToken) || !C.orderWorker) { show('unknown'); return; }
    var tries = 0;
    // Back from PayPal: take the payment (paypal.js). Asking twice is safe: nothing is taken twice.
    if (ppToken) {
      (function capture() {
        fetch(C.orderWorker.replace(/\/+$/, '') + '/paypal/capture', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ token: ppToken }) })
          .then(function (r) { return r.json(); })
          .then(function (o) {
            if (o.paid) paid(o);
            else if (o.retry) location.href = o.retry;   // PayPal declined that card: choose another way to pay there
            else if (o.zone) {
              // The PayPal address is in the other shipping zone: nothing was taken; back to the cart to choose it.
              if (o.ships) { try { localStorage.setItem('vl_ship_zone', o.europe ? 'europe' : 'world'); } catch (e) {} }
              $$('[data-zone-msg]', done).forEach(function (n) {
                n.textContent = !o.ships ? 'Sorry, we can\'t ship to the address in your PayPal account. Nothing was charged.' :
                  o.europe ? 'Your PayPal address is in Europe, where shipping is $15 per order (you chose the rest of the world). Nothing was charged: please check out again from your cart.' :
                  'Your PayPal address is outside Europe, where shipping is different (you chose Europe). Nothing was charged: please check out again from your cart.';
              });
              show('zone');
            } else if (o.waiting) show('waiting');
            else if (o.error === 'paypal' && tries++ < 3) setTimeout(capture, 3000);
            else show('unknown');
          })
          .catch(function () { if (tries++ < 5) setTimeout(capture, 3000); else show('unknown'); });
      })();
      return;
    }
    (function check() {
      fetch(C.orderWorker.replace(/\/+$/, '') + '/checkout/status?session_id=' + encodeURIComponent(sid))
        .then(function (r) { return r.json(); })
        .then(function (o) {
          if (o.paid) paid(o);
          else if (o.open && tries++ < 10) setTimeout(check, 2000);
          else show(o.open ? 'waiting' : 'unknown');
        })
        .catch(function () { if (tries++ < 5) setTimeout(check, 3000); else show('unknown'); });
    })();
  }
})();
