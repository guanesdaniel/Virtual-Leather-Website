/* Virtual Leather — designer for products with their own page (the duffle bag, the knife roll): leather tones, text and
   logo engravings the customer drags into place, a live preview, and the Ecwid cart. Each product's
   drawing and engraving places come from window.VL_PRODUCT_DESIGN (site/assets/js/designs/*.js).
   Optional per product: sizes, views (one part of the drawing at a time), suggested designs (ideas), and
   oneAdd (one "add an engraving" button; each engraving picks text or image/logo in its own card).
   Also runs the photo gallery at the top of those pages. */
(function () {
  'use strict';
  var C = window.VL_CONFIG || {};
  var VL = window.VL = window.VL || {};
  var P = window.VL_PRODUCT_DESIGN;
  var SVGNS = 'http://www.w3.org/2000/svg';

  /* ---------- Photo gallery: thumbnails swap the big photo ---------- */
  var gallery = document.querySelector('[data-gallery]');
  if (gallery) {
    var mainImg = gallery.querySelector('[data-gallery-main]');
    gallery.addEventListener('click', function (e) {
      var b = e.target.closest('.pdp-thumb');
      if (!b) return;
      mainImg.src = b.getAttribute('data-src');
      mainImg.alt = b.getAttribute('data-alt');
      Array.prototype.forEach.call(gallery.querySelectorAll('.pdp-thumb'), function (t) { t.setAttribute('aria-pressed', String(t === b)); });
    });
  }

  var form = document.getElementById('pd-form');
  var box = document.getElementById('pd-preview');
  if (!form || !box) return;
  if (!P) { document.getElementById('pd-failed').hidden = false; document.getElementById('pd-designer').hidden = true; return; }

  // Extra engravings add the Ecwid "Extra engraving" product, unless the product includes them all.
  // Prices come from the store (VL_CONFIG.products, kept in step with Ecwid at each build); the design file's are fall-backs.
  var CP = (C.products || {})[String(P.id)] || {};
  if (CP.price > 0) P.price = Number(CP.price);
  function squash(s) { return String(s).replace(/[\s\u200b-\u200f\ufeff]+/g, ' ').trim().toLowerCase(); }
  (P.sizes || []).forEach(function (z) {
    var names = [].concat(z.ecwid || []).map(squash);
    Object.keys(CP.choices || {}).forEach(function (k) { if (names.indexOf(squash(k)) >= 0 && CP.choices[k] > 0) z.price = Number(CP.choices[k]); });
  });
  function money(n) { return '$' + (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, ''); }
  var ENGRAVING_PRICE = Number(C.extraEngravingPrice) || 5, ENGRAVING_ID = P.extraEngravings === false ? 0 : Number(C.extraEngravingId) || 0;
  // Leather tones, as on the apron designer (ecwid = the value of the product's colour option in the store,
  // P.colorOption, "Main Color" unless the product says otherwise).
  var COLORS = {
    tan:   { label: 'Tan', ecwid: 'Tanned (Light Brown)', hex: '#b5592f', hi: '#c97a50', edge: '#5e2a14', engrave: '#3b170a' },
    brown: { label: 'Dark brown', ecwid: 'Dark Brown', hex: '#5b3c35', hi: '#7a5650', edge: '#2e1c18', engrave: '#1c100c' },
    black: { label: 'Black', ecwid: 'Black', hex: '#262322', hi: '#45403d', edge: '#0e0d0c', engrave: '#0b0a09' }
  };
  // More leathers a product can offer (P.colors, e.g. hair-on cowhide in designs/goods.js), with the same fields.
  Object.keys(P.colors || {}).forEach(function (k) { COLORS[k] = P.colors[k]; });
  // Engraving fonts (the apron designer's). scale evens out how big each one looks at the same size.
  var FONTS = {
    montserrat: { label: 'Montserrat', family: 'Montserrat, Arial, sans-serif', weight: 700, scale: 1 },
    anton:      { label: 'Anton', family: 'Anton, Impact, sans-serif', weight: 400, scale: .81 },
    opensans:   { label: 'Open Sans', family: '"Open Sans", Arial, sans-serif', weight: 600, scale: 1.02 },
    classic:    { label: 'Classic', real: 'Playfair Display', family: '"Playfair Display", Georgia, serif', weight: 700, scale: 1.05 },
    alexbrush:  { label: 'Alex Brush', family: '"Alex Brush", cursive', weight: 400, scale: 1.52 },
    comforter:  { label: 'Comforter', family: 'Comforter, cursive', weight: 400, scale: 1.71 },
    signature:  { label: 'Signature', real: 'Great Vibes', family: '"Great Vibes", cursive', weight: 400, scale: 1.46 },
    brush:      { label: 'Brush', real: 'Kaushan Script', family: '"Kaushan Script", cursive', weight: 400, scale: 1.16 },
    bangers:    { label: 'Bangers', family: 'Bangers, Impact, sans-serif', weight: 400, scale: 1.22 },
    graffiti:   { label: 'Graffiti', real: 'Permanent Marker', family: '"Permanent Marker", cursive', weight: 400, scale: 1.1 }
  };
  function fontName(k) { var f = FONTS[k] || FONTS.montserrat; return f.label + (f.real ? ' (' + f.real + ')' : ''); }
  var PLACES = Object.keys(P.places);
  // Sizes (optional, P.sizes): a "size" radio group in the form picks one; each has its price, the
  // store's spelling of the choice, and a scale for the drawing.
  var SIZES = P.sizes || null;
  function curSize() {
    if (!SIZES) return null;
    var k = val('size');
    return SIZES.filter(function (z) { return z.key === k; })[0] || SIZES[0];
  }
  // A place as it is on the chosen size: a size can set its own zone, perMm, text / logo ranges and logoBox for a
  // place (sizes[].places), where the real product's limits differ between sizes.
  function pl(place) {
    var base = P.places[place], z = curSize(), o = z && z.places && z.places[place];
    if (!o) return base;
    var m = {};
    for (var k in base) m[k] = base[k];
    for (var k2 in o) m[k2] = o[k2];
    return m;
  }
  function perMm(place) { var z = curSize(), o = z && z.places && z.places[place]; return o && o.perMm ? o.perMm : P.places[place].perMm * (z && z.scale || 1); }
  function basePrice() { var z = curSize(); return z ? z.price : P.price; }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(name, attrs, parent) {
    var n = document.createElementNS(SVGNS, name);
    for (var k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function val(name) { var f = form.querySelector('input[name="' + name + '"]:checked'); return f ? f.value : ''; }
  // Products with a second leather tone (the duffle bag's straps, the backpack's pocket) have a "straps"
  // choice, named by P.accent ([label, short word]); others are all one tone.
  var hasStraps = !!form.querySelector('input[name="straps"]'), ACCENT = P.accent || ['Straps and handles', 'straps'];
  function straps() { return hasStraps ? val('straps') : val('main'); }
  // Places a leather can't take (P.placesOff(main): the dopp kit's hair-on sides, which the laser can't engrave).
  function usable(k) { return !P.placesOff || P.placesOff(val('main')).indexOf(k) === -1; }
  function usablePlaces() { var u = PLACES.filter(usable); return u.length ? u : PLACES; }
  // The tone an engraving is on (P.inkTone: the dopp kit's strap can be another tone than its body).
  function inkOf(place) { return COLORS[P.inkTone ? P.inkTone(place, val('main'), straps()) : val('main')].engrave; }

  /* ---------- State ---------- */
  // Each engraving: kind 'text' or 'logo', place (a key of P.places), its size (mm tall), and its centre
  // (x, y) in drawing units. Logo files are uploaded with the order (VL.uploadOrderFile).
  var items = [], selected = 0, nextKey = 1;
  function zoneCentre(place) { var z = pl(place).zone; return z.r ? { x: z.cx, y: z.cy } : { x: z.x + z.w / 2, y: z.y + z.h / 2 }; }
  function newItem(kind, place) {
    var c = zoneCentre(place);
    return { key: nextKey++, kind: kind, place: place, text: '', font: 'montserrat', size: pl(place)[kind][2], x: c.x, y: c.y, note: '', img: null,
      src: 'own', idea: IDEAS.length ? IDEAS[0].key : '' };
  }
  // Suggested designs for "Image or logo" (optional, P.ideas: keys of the artwork in design-art.js). With them,
  // a logo is the customer's own (src 'own'), one of ours ('idea'), or one we create for them ('create').
  var IDEAS = (P.ideas || []).filter(function (d) { return (window.VL_DESIGN_ART || {})[d.key]; });
  function ideaOf(it) { return it.kind === 'logo' && it.src === 'idea' ? IDEAS.filter(function (d) { return d.key === it.idea; })[0] || IDEAS[0] : null; }
  function artOf(d) { return d ? window.VL_DESIGN_ART[d.key] : null; }
  function logoName(it) {
    var d = ideaOf(it);
    return d ? d.label : it.src === 'create' ? 'Design we create' : 'Logo';
  }
  function hasContent(it) { return it.kind === 'logo' || !!it.text.trim(); }
  function isPlain() { return document.getElementById('pd-plain').checked; }
  function engraved() { return isPlain() ? [] : items.filter(hasContent); }
  function extras() { return Math.max(0, engraved().length - 1); }
  function total() { return basePrice() + (ENGRAVING_ID ? extras() * ENGRAVING_PRICE : 0); }

  /* ---------- Preview ---------- */
  var svg = el('svg', { viewBox: P.viewBox, role: 'img', 'aria-labelledby': 'pd-svg-desc', id: 'pd-svg' }, box);
  el('desc', { id: 'pd-svg-desc' }, svg);
  var base = el('g', {}, svg), defs = el('defs', {}, svg), layer = el('g', {}, svg), drawn = '';
  // Views (optional, P.views): the preview shows one part of the drawing at a time, with buttons to switch;
  // choosing an engraving shows the view its place is on.
  var curView = '', viewBar = null;
  function showView(v) {
    if (!P.views || !P.views[v] || v === curView) return;
    curView = v;
    svg.setAttribute('viewBox', P.views[v].box);
    Array.prototype.forEach.call(viewBar.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === v)); });
  }
  function followSelected() { var it = items[selected]; if (it && pl(it.place).view) showView(pl(it.place).view); }
  if (P.views) {
    viewBar = document.createElement('div');
    viewBar.className = 'pd-views';
    viewBar.setAttribute('role', 'group');
    viewBar.setAttribute('aria-label', 'View');
    viewBar.innerHTML = Object.keys(P.views).map(function (k) {
      return '<button type="button" class="pd-view" data-view="' + k + '" aria-pressed="false">' + esc(P.views[k].label) + '</button>';
    }).join('');
    box.insertBefore(viewBar, svg);
    viewBar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-view]');
      if (!b) return;
      var v = b.getAttribute('data-view');
      showView(v);
      // Select the first engraving in that view, so it's the one the form and arrow keys work on.
      for (var i = 0; i < items.length; i++) if (pl(items[i].place).view === v) { if (i !== selected) select(i); break; }
    });
    showView(Object.keys(P.views)[0]);
  }
  // Clip each place, so engravings never spill over the edge.
  var clips = PLACES.map(function (k) { return el('clipPath', { id: 'pd-clip-' + k }, defs); });
  function drawClips() {
    PLACES.forEach(function (k, i) {
      var z = pl(k).zone, cp = clips[i];
      while (cp.firstChild) cp.removeChild(cp.firstChild);
      if (z.r) el('circle', { cx: z.cx, cy: z.cy, r: z.r }, cp); else el('rect', { x: z.x, y: z.y, width: z.w, height: z.h }, cp);
    });
  }
  // Logos are shown the way the laser engraves them: dark parts in the engraving colour, light parts clear.
  // (one filter per engraving colour: a product's places can be on different tones)
  var logoFilters = {};
  function logoFilter(hex) {
    if (logoFilters[hex]) return logoFilters[hex];
    var id = 'pd-logo' + (Object.keys(logoFilters).length || ''), f = el('filter', { id: id, 'color-interpolation-filters': 'sRGB' }, defs);
    var c = hexRgb(hex).map(function (v) { return v.toFixed(3); });
    el('feColorMatrix', { type: 'matrix', result: 'm', values: '0 0 0 0 ' + c[0] + '  0 0 0 0 ' + c[1] + '  0 0 0 0 ' + c[2] + '  -0.2126 -0.7152 -0.0722 0 1' }, f);
    el('feComposite', { in: 'm', in2: 'SourceAlpha', operator: 'in' }, f);
    return (logoFilters[hex] = 'url(#' + id + ')');
  }

  function hexRgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16) / 255; }); }
  function drawBase(main, straps) {
    var size = curSize() ? curSize().key : '';
    // P.drawKey(size): what else changes the drawing (the desk mat's custom width and height).
    var key = main + straps + size + (P.drawKey ? P.drawKey(size) : '');
    if (drawn === key) return;
    drawn = key;
    while (base.firstChild) base.removeChild(base.firstChild);
    P.draw(base, COLORS[main], COLORS[straps], { el: el, size: size });
    drawClips();
  }

  // How big an engraving is in drawing units, before fitting: [width, height].
  function boxOf(it, node) {
    var h = it.size * perMm(it.place);
    var art = artOf(ideaOf(it));
    if (it.kind === 'logo') return [h * (art ? art.w / art.h : it.img && it.src === 'own' ? it.img.ratio : 1.4), h];
    var b = node.getBBox();
    return [b.width, h];
  }
  // Most an engraving can take at its height in a place: [width, height].
  function room(it, y) {
    var z = pl(it.place).zone;
    if (!z.r) return [z.w, z.h];
    return [2 * Math.sqrt(Math.max(0, z.r * z.r - Math.pow(Math.abs(y - z.cy), 2))), 2 * z.r];
  }
  // Keep an engraving's centre where the whole engraving stays inside its place.
  function clamp(it, w, h) {
    var z = pl(it.place).zone;
    if (!z.r) {
      it.x = w >= z.w ? z.x + z.w / 2 : Math.min(z.x + z.w - w / 2, Math.max(z.x + w / 2, it.x));
      it.y = h >= z.h ? z.y + z.h / 2 : Math.min(z.y + z.h - h / 2, Math.max(z.y + h / 2, it.y));
      return;
    }
    var max = Math.max(0, z.r - Math.sqrt(w * w + h * h) / 2), dx = it.x - z.cx, dy = it.y - z.cy, d = Math.sqrt(dx * dx + dy * dy);
    if (d > max) { it.x = z.cx + (d ? dx / d * max : 0); it.y = z.cy + (d ? dy / d * max : 0); }
  }

  // Engravings sharing a place must not overlap. When they do, line them up across the place (side by side
  // or one above the other, whichever lets them stay bigger) in their current order, centred, with a small gap,
  // and make them all smaller if they don't fit at the chosen sizes (we tell the customer in the form).
  // Positions the customer chose are kept while nothing overlaps. it.box is the room an engraving takes up
  // ([w, h]: for a text, its letters with their ascenders and descenders; it.drawn.h is the letter size).
  var GAP_MM = 5;
  function overlaps(a, b) {
    return Math.abs(a.x - b.x) * 2 < a.box[0] + b.box[0] && Math.abs(a.y - b.y) * 2 < a.box[1] + b.box[1];
  }
  function arrange(group) {
    var place = group[0].place, z = pl(place).zone, gap = GAP_MM * perMm(place), n = group.length;
    var c = zoneCentre(place), zw = z.r ? z.r * 2 * .7 : z.w, zh = z.r ? z.r * 2 * .7 : z.h;
    function sum(k) { return group.reduce(function (t, it) { return t + it.box[k]; }, 0); }
    function most(k) { return Math.max.apply(null, group.map(function (it) { return it.box[k]; })); }
    var free = function (len) { return Math.max(0, len * .96 - gap * (n - 1)); };
    var row = Math.min(1, free(zw) / sum(0), zh * .96 / most(1));
    var col = Math.min(1, free(zh) / sum(1), zw * .96 / most(0));
    var across = row > col, s = across ? row : col;
    group.sort(function (a, b) { return across ? a.x - b.x : a.y - b.y; });
    var pos = (across ? c.x : c.y) - (sum(across ? 0 : 1) * s + gap * (n - 1)) / 2;
    group.forEach(function (it) {
      var d = it.drawn, b = it.box;
      d.w *= s; d.h *= s; d.fs *= s; it.fit *= s; b[0] *= s; b[1] *= s;
      if (across) { it.x = pos + b[0] / 2; it.y = c.y; pos += b[0] + gap; }
      else { it.y = pos + b[1] / 2; it.x = c.x; pos += b[1] + gap; }
    });
  }

  function drawItems(main) {
    while (layer.firstChild) layer.removeChild(layer.firstChild);
    if (isPlain()) return;
    // First measure each engraving (a text has to be drawn to be measured)...
    var nodes = items.map(function (it, i) {
      var ink = inkOf(it.place), g = el('g', { 'clip-path': 'url(#pd-clip-' + it.place + ')' }, layer);
      var hit = el('g', { class: 'pd-item', 'data-i': i, tabindex: 0, role: 'button',
        'aria-label': 'Engraving ' + (i + 1) + ' on ' + pl(it.place).long + '. Drag, or use the arrow keys, to move it.' }, g);
      var w, h, node = null, fit = 1;
      if (it.kind === 'text') {
        var f = FONTS[it.font] || FONTS.montserrat, empty = !it.text.trim();
        node = el('text', { x: it.x, y: it.y, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: ink,
          'font-family': f.family, 'font-weight': f.weight, 'font-size': (it.size * perMm(it.place) / .7 * f.scale).toFixed(1),
          opacity: empty ? .35 : .92 }, hit);
        node.textContent = empty ? 'Your name' : it.text;
        var bb = node.getBBox(), bw = bb.width, r = room(it, it.y), tb = pl(it.place).textBox ? pl(it.place).logoBox : null;
        // Too long for the place at this size: shrink it to fit (we tell the customer in the form).
        if (bw > r[0] * .96) fit = r[0] * .96 / bw;
        // textBox: a text is held to the logoBox too (the workshop's limit for one engraving, the desk mat's).
        if (tb && bw * fit > tb[0] * perMm(it.place)) fit = tb[0] * perMm(it.place) / bw;
        w = bw * fit; h = it.size * perMm(it.place) * fit;
      } else {
        var bx = boxOf(it), r2 = room(it, it.y), lb = pl(it.place).logoBox;
        fit = Math.min(1, r2[0] * .96 / bx[0], r2[1] * .96 / bx[1]);
        // logoBox: the largest a logo can be there, [width, height] in mm, whatever its shape (the workshop's limit).
        if (lb) fit = Math.min(fit, lb[0] * perMm(it.place) / bx[0], lb[1] * perMm(it.place) / bx[1]);
        w = bx[0] * fit; h = bx[1] * fit;
      }
      it.fit = fit; it.shared = false;
      it.drawn = { w: w, h: h, fs: node ? Number(node.getAttribute('font-size')) * fit : 0 };
      it.box = [w, node ? Math.min(Math.max(h, bb.height * fit), room(it, it.y)[1]) : h];
      clamp(it, it.box[0], it.box[1]);
      return { hit: hit, node: node };
    });
    // ...then keep engravings on the same place apart (not while one is being dragged: it's done on drop)...
    if (!drag) PLACES.forEach(function (k) {
      var group = items.filter(function (it) { return it.place === k; });
      var clash = group.some(function (a, i) { return group.slice(i + 1).some(function (b) { return overlaps(a, b); }); });
      if (!clash) return;
      arrange(group);
      group.forEach(function (it) { it.shared = true; clamp(it, it.box[0], it.box[1]); });
    });
    // ...and draw them.
    items.forEach(function (it, i) {
      var hit = nodes[i].hit, node = nodes[i].node, w = it.drawn.w, h = it.drawn.h, ink = inkOf(it.place);
      if (it.kind === 'text') {
        node.setAttribute('font-size', it.drawn.fs.toFixed(1));
        node.setAttribute('x', it.x); node.setAttribute('y', it.y);
      } else if (ideaOf(it)) {
        var art = artOf(ideaOf(it)), k = Math.min(w / art.w, h / art.h);
        el('path', { d: art.d, fill: ink, opacity: .92, 'fill-rule': 'evenodd',
          transform: 'translate(' + (it.x - art.w * k / 2).toFixed(1) + ',' + (it.y - art.h * k / 2).toFixed(1) + ') scale(' + k.toFixed(5) + ')' }, hit);
      } else if (it.img && it.src === 'own') {
        el('image', { href: it.img.url, x: it.x - w / 2, y: it.y - h / 2, width: w, height: h, filter: logoFilter(ink), preserveAspectRatio: 'xMidYMid meet' }, hit);
      } else {
        el('rect', { x: it.x - w / 2, y: it.y - h / 2, width: w, height: h, rx: 8, fill: 'none', stroke: ink, 'stroke-width': 3, 'stroke-dasharray': '8 6' }, hit);
        el('text', { x: it.x, y: it.y, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: ink, 'font-family': 'Inter, sans-serif', 'font-weight': 700, 'font-size': Math.min(h * .3, w * .22).toFixed(1) }, hit).textContent = it.src === 'create' ? 'DESIGN' : 'LOGO';
      }
      // Invisible hit area (so a thin script is easy to grab), and the selection outline.
      el('rect', { x: it.x - w / 2 - 8, y: it.y - h / 2 - 8, width: w + 16, height: h + 16, fill: 'transparent' }, hit);
      if (i === selected) el('rect', { class: 'pd-sel', x: it.x - w / 2 - 8, y: it.y - h / 2 - 8, width: w + 16, height: h + 16, rx: 6, fill: 'none', 'pointer-events': 'none' }, layer);
    });
  }

  /* ---------- Form: one card per engraving ---------- */
  var list = document.getElementById('pd-engravings');
  function range(it) { return pl(it.place)[it.kind]; }
  function priceTag(it) {
    if (!ENGRAVING_ID || !hasContent(it)) return '';
    return engraved().indexOf(it) > 0 ? '+' + money(ENGRAVING_PRICE) : 'Included';
  }
  // "Image or logo" with suggested designs: yours, one of ours, or one we create for you.
  function logoBody(it, id) {
    var srcs = [['own', 'Your own'], ['idea', 'One of our ideas'], ['create', 'Create one for me']];
    var out = '<fieldset class="option-group"><legend>Image</legend><div class="options">' + srcs.map(function (o) {
      return '<label class="opt"><input type="radio" name="' + id + '-src" value="' + o[0] + '" data-k="src"' + (o[0] === it.src ? ' checked' : '') + '><span>' + o[1] + '</span></label>';
    }).join('') + '</div></fieldset>';
    if (it.src === 'idea') {
      return out + '<fieldset class="option-group"><legend>Our ideas</legend><div class="options idea-opts">' + IDEAS.map(function (d) {
        var a = artOf(d);
        return '<label class="opt"><input type="radio" name="' + id + '-idea" value="' + d.key + '" data-k="idea"' + (d.key === ideaOf(it).key ? ' checked' : '') + '>' +
          '<span><svg viewBox="0 0 ' + a.w + ' ' + a.h + '" aria-hidden="true" focusable="false"><path d="' + a.d + '" fill-rule="evenodd" fill="currentColor"/></svg>' + esc(d.label) + '</span></label>';
      }).join('') + '</div></fieldset>';
    }
    if (it.src === 'create') {
      return out + '<div class="field"><label for="' + id + '-note">What should we create?</label>' +
        '<input id="' + id + '-note" type="text" maxlength="120" autocomplete="off" data-k="note" value="' + esc(it.note) + '" placeholder="e.g. a chef\'s hat with crossed knives"></div>';
    }
    return out + '<div class="field logo-file"><label for="' + id + '-file">Your image or logo <span class="muted">(to see it here; it\'s sent to us with your order)</span></label>' +
      '<input id="' + id + '-file" type="file" accept="image/*" data-k="file"></div>';
  }
  // oneLogo: like the workshop, each place takes one image or logo (texts are free).
  function logoTaken(place, it) {
    return !!P.oneLogo && items.some(function (o) { return o !== it && o.kind === 'logo' && o.place === place; });
  }
  // Moves a second logo on a place to a free place, or makes it a text when every place has one.
  function offPlaces() {
    items.forEach(function (it) {
      if (usable(it.place)) return;
      var ctr;
      it.place = usablePlaces()[0]; ctr = zoneCentre(it.place); it.x = ctr.x; it.y = ctr.y;
      it.size = range(it)[2];
    });
  }
  function oneLogoEach() {
    if (!P.oneLogo) return;
    var used = {};
    items.forEach(function (it) {
      if (it.kind !== 'logo') return;
      if (used[it.place]) {
        var free = PLACES.filter(function (k) { return !used[k]; })[0], ctr;
        if (free) { it.place = free; ctr = zoneCentre(free); it.x = ctr.x; it.y = ctr.y; } else it.kind = 'text';
        it.size = range(it)[2];
      }
      if (it.kind === 'logo') used[it.place] = true;
    });
  }
  function card(it, i) {
    var id = 'pd-e' + it.key, r = range(it);
    // oneAdd: the engraving's card picks what it is (text, or image or logo), next to where it goes.
    var noLogo = it.kind !== 'logo' && logoTaken(it.place, it);
    var kinds = P.oneAdd ? '<fieldset class="option-group"><legend>What</legend><div class="options">' + [['text', 'Text'], ['logo', 'Image or logo']].map(function (o) {
      var off = o[0] === 'logo' && noLogo;
      return '<label class="opt"><input type="radio" name="' + id + '-kind" value="' + o[0] + '" data-k="kind"' + (o[0] === it.kind ? ' checked' : '') + (off ? ' disabled' : '') + '><span>' + o[1] + '</span></label>';
    }).join('') + '</div>' + (noLogo ? '<p class="hint">This place already has an image or logo (one per place).</p>' : '') + '</fieldset>' : '';
    var places = PLACES.map(function (k) {
      var off = (it.kind === 'logo' && k !== it.place && logoTaken(k, it)) || !usable(k);
      return '<label class="opt"><input type="radio" name="' + id + '-place" value="' + k + '" data-k="place"' + (k === it.place ? ' checked' : '') + (off ? ' disabled' : '') + '><span>' + esc(pl(k).label) + '</span></label>';
    }).join('');
    var body = it.kind === 'text'
      ? '<div class="field"><label for="' + id + '-text">Text</label>' +
          '<input id="' + id + '-text" type="text" maxlength="40" autocomplete="off" data-k="text" value="' + esc(it.text) + '" placeholder="e.g. a name, initials or a short phrase"></div>' +
        '<fieldset class="option-group"><legend>Font</legend><div class="options font-opts">' + Object.keys(FONTS).map(function (k) {
          var f = FONTS[k];
          return '<label class="opt"><input type="radio" name="' + id + '-font" value="' + k + '" data-k="font"' + (k === it.font ? ' checked' : '') + '>' +
            '<span style="font-family:' + esc(f.family) + ';font-weight:' + f.weight + '">' + esc(f.label) + '</span></label>';
        }).join('') + '</div></fieldset>'
      : IDEAS.length ? logoBody(it, id)
      : '<div class="field logo-file"><label for="' + id + '-file">Your image or logo <span class="muted">(to see it here; it\'s sent to us with your order)</span></label>' +
          '<input id="' + id + '-file" type="file" accept="image/*" data-k="file"></div>' +
        '<div class="field"><label for="' + id + '-note">Or tell us what you\'d like <span class="muted">(optional)</span></label>' +
          '<input id="' + id + '-note" type="text" maxlength="120" autocomplete="off" data-k="note" value="' + esc(it.note) + '" placeholder="e.g. our team crest, or a drawing you\'d like us to make"></div>';
    return '<fieldset class="slot' + (i === selected ? ' is-active' : '') + '" data-i="' + i + '">' +
      '<legend><span class="slot-num" aria-hidden="true">' + (i + 1) + '</span> <span class="slot-title">' + (P.oneAdd ? 'Engraving' : it.kind === 'text' ? 'Text' : 'Image or logo') + '</span>' +
        '<span class="slot-price' + (priceTag(it).charAt(0) === '+' ? ' is-extra' : '') + '">' + priceTag(it) + '</span></legend>' +
      kinds + '<fieldset class="option-group"><legend>Where</legend><div class="options">' + places + '</div>' +
        (PLACES.some(function (k) { return !usable(k); }) ? '<p class="hint">In ' + esc(COLORS[val('main')].label.toLowerCase()) + ' we can only engrave the smooth leather.</p>' : '') + '</fieldset>' + body +
      '<div class="size-field"><div class="size-head"><label for="' + id + '-size">Size</label><output id="' + id + '-size-out" for="' + id + '-size">' + it.size + ' mm tall</output></div>' +
        '<div class="size-row"><button type="button" class="size-btn" data-step="-1" aria-label="Smaller">−</button>' +
        '<input id="' + id + '-size" type="range" min="' + r[0] + '" max="' + r[1] + '" step="1" value="' + it.size + '" data-k="size">' +
        '<button type="button" class="size-btn" data-step="1" aria-label="Bigger">+</button></div>' +
        '<p class="fit-note" id="' + id + '-fit" aria-live="polite"></p></div>' +
      '<div class="btn-row pd-item-actions"><button type="button" class="link-button" data-centre>Center it</button>' +
        '<button type="button" class="link-button" data-remove>Remove</button></div>' +
      '</fieldset>';
  }
  function renderList() {
    list.innerHTML = items.map(card).join('') || '<p class="hint">No engraving yet: add a text or a logo below.</p>';
  }
  function cardOf(i) { return list.querySelector('.slot[data-i="' + i + '"]'); }
  // Small updates that don't rebuild the cards (so typing keeps its place).
  function refreshCards() {
    items.forEach(function (it, i) {
      var c = cardOf(i);
      if (!c) return;
      c.classList.toggle('is-active', i === selected);
      var tag = c.querySelector('.slot-price'), t = priceTag(it);
      tag.textContent = t; tag.classList.toggle('is-extra', t.charAt(0) === '+');
      var note = c.querySelector('.fit-note');
      note.textContent = it.fit < .995 && hasContent(it)
        ? 'At this size it doesn\'t fit ' + pl(it.place).long + (it.shared ? ' next to the other engraving there' : '') + ', so we\'ve made it smaller: about ' + Math.round(it.size * it.fit) + ' mm tall.' : '';
    });
  }

  /* ---------- Summary, description and WhatsApp ---------- */
  function shortTone(k) { return COLORS[k].label.toLowerCase(); }
  function where(it) {
    var z = pl(it.place).zone, fx, fy;
    if (z.r) { fx = (it.x - z.cx) / (2 * z.r) + .5; fy = (it.y - z.cy) / (2 * z.r) + .5; }
    else { fx = (it.x - z.x) / z.w; fy = (it.y - z.y) / z.h; }
    if (Math.abs(fx - .5) < .04 && Math.abs(fy - .5) < .04) return 'centred';
    return Math.round(fx * 100) + '% from the left, ' + Math.round(fy * 100) + '% from the top';
  }
  function line(it, n) {
    var size = 'about ' + Math.round(it.size * (it.fit || 1)) + ' mm tall';
    if (it.kind === 'text') return n + ') Text "' + it.text.trim() + '" on ' + pl(it.place).long + ', font ' + fontName(it.font) + ', ' + size + ', ' + where(it);
    if (ideaOf(it)) return n + ') Our design "' + ideaOf(it).label + '" on ' + pl(it.place).long + ', ' + size + ', ' + where(it);
    if (it.src === 'create') return n + ') Image for us to create on ' + pl(it.place).long + ' (' + (it.note || 'ask the customer') + '), ' + size + ', ' + where(it);
    return n + ') Image or logo on ' + pl(it.place).long + ' (' + (it.note ? it.note + '; ' : '') +
      (it.url ? 'file "' + it.file.name.slice(0, 60) + '" received' : 'customer sends the file') + '), ' + size + ', ' + where(it);
  }
  // The engravings on one place, for a store option of their own ('' if none).
  function linesOn(place) {
    return engraved().map(function (it, i) { return it.place === place ? line(it, i + 1) : ''; }).filter(Boolean).join(' | ');
  }
  function describe(ref) {
    var dev = document.getElementById('pd-device');
    // Made to measure: the model goes first, so it survives if the workshop's note is shortened.
    var parts = (dev && dev.value.trim() ? ['Made to fit: ' + dev.value.trim()] : []).concat(curSize() ? ['Size: ' + curSize().label] : []).concat(hasStraps ? [ACCENT[0] + ': ' + COLORS[val('straps')].label] : []);
    // A leather MarketCenter has no tone word for (hair-on cowhide): named here, so the order says it.
    if (!/^(tan|brown|black)$/.test(val('main')) && COLORS[val('main')]) parts.unshift('Leather: ' + COLORS[val('main')].label);
    var list = engraved();
    if (!list.length) parts.push('Engraving: none (plain)');
    list.forEach(function (it, i) { parts.push(line(it, i + 1)); });
    if (list.length > 1) parts.push('Engravings: ' + list.length + (ENGRAVING_ID ? ' (1 included + ' + (list.length - 1) + ' extra)' : ' (all included)'));
    var who = document.getElementById('pd-for').value.trim(), notes = document.getElementById('pd-notes').value.trim();
    if (who) parts.push('For: ' + who);
    if (notes) parts.push('Notes: ' + notes);
    parts.push('Designed on virtualleather.net' + (ref ? ' (ref ' + ref + ')' : ''));
    return parts.join(' | ');
  }
  var sum = {
    size: document.getElementById('pd-sum-size'), colors: document.getElementById('pd-sum-colors'), engraving: document.getElementById('pd-sum-engraving'),
    extra: document.getElementById('pd-sum-extra'), extraDt: document.getElementById('pd-sum-extra-dt'), total: document.getElementById('pd-sum-total')
  };
  var waLink = document.getElementById('pd-whatsapp');
  function updateSummary() {
    if (sum.size && curSize()) sum.size.textContent = curSize().summary || curSize().label;
    // The tone chosen, shown next to each tone's heading ("The case: Tan").
    Array.prototype.forEach.call(form.querySelectorAll('[data-picked]'), function (n) { var c = COLORS[val(n.getAttribute('data-picked'))]; if (c) n.textContent = c.label; });
    sum.colors.textContent = COLORS[val('main')].label + (hasStraps ? ', ' + shortTone(val('straps')) + ' ' + ACCENT[1] : '');
    var list = engraved();
    sum.engraving.textContent = list.length ? list.map(function (it) {
      return (it.kind === 'text' ? '"' + it.text.trim() + '"' : logoName(it)) + ' (' + pl(it.place).label.toLowerCase() + ')';
    }).join(', ') : 'None';
    var n = ENGRAVING_ID ? extras() : 0;
    sum.extra.hidden = sum.extraDt.hidden = !n;
    sum.extra.textContent = n + ' × ' + money(ENGRAVING_PRICE);
    sum.total.textContent = money(total());
    if (waLink) waLink.href = 'https://wa.me/' + C.whatsappNumber + '?text=' + encodeURIComponent(
      'Hi Virtual Leather! I\'d like to order a ' + (curSize() ? curSize().label.toLowerCase() + ' ' : '') + P.name + ': ' + COLORS[val('main')].label + ' leather. ' + describe('').replace(/ \| Designed on virtualleather\.net$/, '') + '.');
    document.getElementById('pd-svg-desc').textContent = P.desc + ' in ' + shortTone(val('main')) + ' leather' + (hasStraps ? ' with ' + shortTone(val('straps')) + ' ' + ACCENT[1] : '') +
      (list.length ? ', engraved: ' + list.map(function (it) { return (it.kind === 'text' ? it.text.trim() : logoName(it).toLowerCase()) + ' on ' + pl(it.place).long; }).join('; ') : ', without engraving') + '.';
  }

  /* ---------- Draft (kept on this device, without logo pictures) ---------- */
  var DRAFT = 'vl-design-' + P.id, draftTimer;
  function saveDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(function () {
      try {
        localStorage.setItem(DRAFT, JSON.stringify({ layout: P.layout || 1, main: val('main'), straps: val('straps'), size: val('size'), plain: isPlain(),
          for: document.getElementById('pd-for').value, notes: document.getElementById('pd-notes').value,
          device: document.getElementById('pd-device') ? document.getElementById('pd-device').value : '',
          email: form.elements.email.value, phone: form.elements.phone.value,
          items: items.map(function (it) { return { kind: it.kind, place: it.place, text: it.text, font: it.font, size: it.size, x: it.x, y: it.y, note: it.note, src: it.src, idea: it.idea }; }) }));
      } catch (e) {}
    }, 400);
  }
  function loadDraft() {
    var d;
    try { d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch (e) {}
    if (!d || !Array.isArray(d.items)) return false;
    ['main', 'straps', 'size'].forEach(function (n) { var r = form.querySelector('input[name="' + n + '"][value="' + d[n] + '"]'); if (r) r.checked = true; });
    document.getElementById('pd-plain').checked = !!d.plain;
    document.getElementById('pd-for').value = d.for || '';
    document.getElementById('pd-notes').value = d.notes || '';
    if (document.getElementById('pd-device')) document.getElementById('pd-device').value = d.device || '';
    form.elements.email.value = d.email || '';
    form.elements.phone.value = d.phone || '';
    // A draft saved before the drawing changed (P.layout) keeps its engravings but starts them centred again,
    // since its positions belong to the old drawing.
    var samePlaces = (d.layout || 1) === (P.layout || 1);
    items = d.items.filter(function (it) { return P.places[it.place] && (it.kind === 'text' || it.kind === 'logo'); }).map(function (it) {
      var n = newItem(it.kind, it.place), r = pl(it.place)[it.kind];
      n.text = String(it.text || ''); n.font = FONTS[it.font] ? it.font : 'montserrat'; n.note = String(it.note || '');
      n.size = Math.min(r[1], Math.max(r[0], Number(it.size) || r[2])); if (samePlaces) { n.x = Number(it.x) || n.x; n.y = Number(it.y) || n.y; }
      if (IDEAS.length && ['own', 'idea', 'create'].indexOf(it.src) !== -1) n.src = it.src;
      if (IDEAS.some(function (d) { return d.key === it.idea; })) n.idea = it.idea;
      return n;
    });
    offPlaces();
    oneLogoEach();
    return true;
  }

  /* ---------- Updates ---------- */
  var tracked = false;
  function update(rebuild) {
    var plain = isPlain();
    if (selected >= items.length) selected = items.length - 1;
    drawBase(val('main'), straps());
    if (rebuild) { renderList(); followSelected(); }
    list.hidden = plain;
    document.getElementById('pd-add').hidden = plain;
    drawItems(val('main'));
    refreshCards();
    updateSummary();
    saveDraft();
  }
  function changed() {
    if (tracked || !VL.track) return;
    tracked = true;
    VL.track('customize_product', { currency: C.currency, value: basePrice(), items: [{ item_id: String(P.id), item_name: P.label, price: basePrice() }] });
  }
  function select(i, focusCard) {
    if (i === selected && !focusCard) return;
    selected = i;
    followSelected();
    drawItems(val('main'));
    refreshCards();
    if (focusCard && cardOf(i)) cardOf(i).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  form.addEventListener('change', function (e) {
    var t = e.target, c = t.closest('.slot');
    if (!c) {
      changed();
      if (t.name === 'main' && P.placesOff) { offPlaces(); return update(true); }
      if (t.name === 'size') {
        // Another size can have other limits: keep each engraving's size inside them.
        items.forEach(function (it) { var r = range(it); it.size = Math.min(r[1], Math.max(r[0], it.size)); });
        return update(true);
      }
      return update(false);
    }
    var it = items[+c.getAttribute('data-i')], k = t.getAttribute('data-k');
    selected = +c.getAttribute('data-i');
    if (k === 'place') {
      it.place = t.value;
      var r = range(it), ctr = zoneCentre(it.place);
      it.size = r[2]; it.x = ctr.x; it.y = ctr.y;
      changed();
      return update(true);
    }
    if (k === 'kind') {
      it.kind = t.value;
      it.size = range(it)[2];
      changed();
      update(true);
      var kf = cardOf(selected).querySelector('[data-k="kind"]:checked');
      if (kf) kf.focus();
      return;
    }
    if (k === 'font') it.font = t.value;
    if (k === 'src') { it.src = t.value; it.size = range(it)[2]; changed(); update(true); var f = cardOf(selected).querySelector('[data-k="src"]:checked'); if (f) f.focus(); return; }
    if (k === 'idea') it.idea = t.value;
    if (k === 'file' && t.files && t.files[0]) {
      var f = t.files[0], url = URL.createObjectURL(f), probe = new Image();
      probe.onload = function () {
        if (it.img) URL.revokeObjectURL(it.img.url);
        it.img = { url: url, ratio: probe.naturalWidth / probe.naturalHeight || 1 };
        it.file = f; it.url = '';
        update(false);
      };
      probe.onerror = function () { URL.revokeObjectURL(url); };
      probe.src = url;
    }
    changed();
    update(false);
  });
  form.addEventListener('input', function (e) {
    var t = e.target, c = t.closest('.slot');
    if (!c) return update(false);
    var it = items[+c.getAttribute('data-i')], k = t.getAttribute('data-k');
    selected = +c.getAttribute('data-i');
    if (k === 'text') it.text = t.value;
    if (k === 'note') it.note = t.value;
    if (k === 'size') { it.size = +t.value; c.querySelector('output').textContent = it.size + ' mm tall'; }
    update(false);
  });
  form.addEventListener('click', function (e) {
    var add = e.target.closest('[data-add]');
    if (add) {
      var kind = add.getAttribute('data-add');
      // A second engraving starts on the place with the fewest engravings.
      var place = usablePlaces().slice().sort(function (a, b) {
        return items.filter(function (it) { return it.place === a; }).length - items.filter(function (it) { return it.place === b; }).length;
      })[0];
      items.push(newItem(kind, place));
      selected = items.length - 1;
      changed();
      update(true);
      var c = cardOf(selected);
      if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); (c.querySelector('[data-k="text"]') || c.querySelector('input')).focus({ preventScroll: true }); }
      return;
    }
    var c2 = e.target.closest('.slot');
    if (!c2) return;
    var i = +c2.getAttribute('data-i'), it = items[i];
    if (e.target.closest('[data-remove]')) {
      if (it.img) URL.revokeObjectURL(it.img.url);
      items.splice(i, 1);
      selected = Math.max(0, Math.min(selected, items.length - 1));
      update(true);
      var next = cardOf(selected);
      (next ? next.querySelector('input') : document.getElementById('pd-add').querySelector('button')).focus();
      return;
    }
    if (e.target.closest('[data-centre]')) { var ctr = zoneCentre(it.place); it.x = ctr.x; it.y = ctr.y; selected = i; return update(false); }
    var step = e.target.closest('[data-step]');
    if (step) {
      var input = c2.querySelector('[data-k="size"]');
      input.value = Math.min(+input.max, Math.max(+input.min, +input.value + 5 * Number(step.getAttribute('data-step'))));
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  list.addEventListener('focusin', function (e) {
    var c = e.target.closest('.slot');
    if (c && +c.getAttribute('data-i') !== selected) select(+c.getAttribute('data-i'));
  });

  /* ---------- Drag (mouse, touch, pen) and arrow keys on the preview ---------- */
  var drag = null;
  function toSvg(e) {
    var pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }
  svg.addEventListener('pointerdown', function (e) {
    var g = e.target.closest('.pd-item');
    if (!g) return;
    e.preventDefault();
    var i = +g.getAttribute('data-i'), p = toSvg(e);
    select(i, true);
    drag = { id: e.pointerId, dx: items[i].x - p.x, dy: items[i].y - p.y };
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var p = toSvg(e), it = items[selected];
    it.x = p.x + drag.dx; it.y = p.y + drag.dy;
    drawItems(val('main'));
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    changed();
    drawItems(val('main'));
    refreshCards(); updateSummary(); saveDraft();
    var g = layer.querySelector('.pd-item[data-i="' + selected + '"]');
    if (g) g.focus({ preventScroll: true });
  }
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);
  svg.addEventListener('keydown', function (e) {
    var g = e.target.closest('.pd-item'), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!g || !d) return;
    e.preventDefault();
    var i = +g.getAttribute('data-i'), it = items[i], s = e.shiftKey ? 20 : 5;
    selected = i; it.x += d[0] * s; it.y += d[1] * s;
    update(false);
    var again = layer.querySelector('.pd-item[data-i="' + i + '"]');
    if (again) again.focus({ preventScroll: true });
  });
  svg.addEventListener('focusin', function (e) {
    var g = e.target.closest('.pd-item');
    if (g && +g.getAttribute('data-i') !== selected) { select(+g.getAttribute('data-i')); var a = layer.querySelector('.pd-item[data-i="' + selected + '"]'); if (a) a.focus({ preventScroll: true }); }
  });

  /* ---------- Add to cart ---------- */
  var status = document.getElementById('pd-status'), submit = document.getElementById('pd-submit'), added = document.getElementById('pd-added');
  function setStatus(msg, kind) { status.textContent = msg; status.setAttribute('data-kind', kind || ''); }
  function validate(f) {
    var v = f.value.trim(), err = document.getElementById(f.id + '-error'), msg = '';
    if (f.name === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) msg = 'Please enter your email, for example name@example.com.';
    if (f.name === 'device' && !v) msg = 'Please tell us the make and model, so we can cut it to fit.';
    if (f.name === 'phone' && v && !/^\+?[0-9 ()\-]{6,24}$/.test(v)) msg = 'Please enter your phone number, with the country code if you can.';
    f.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (err) err.textContent = msg;
    return !msg;
  }
  form.elements.email.addEventListener('blur', function () { if (this.value) validate(this); });
  form.elements.phone.addEventListener('blur', function () { if (this.value) validate(this); });
  if (form.elements.device) form.elements.device.addEventListener('blur', function () { if (this.value || this.getAttribute('aria-invalid') === 'true') validate(this); });
  function newRef() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', a = new Uint8Array(4), out = 'VL-';
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (var i = 0; i < 4; i++) a[i] = Math.floor(Math.random() * 256);
    for (var j = 0; j < 4; j++) out += chars[a[j] % chars.length];
    return out;
  }
  function addProduct(E, id, options, quantity) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new Error('timeout')); }, 12000);
      E.Cart.addProduct({ id: id, quantity: quantity || 1, options: options, callback: function (success) {
        clearTimeout(t);
        success === false ? reject(new Error('rejected')) : resolve();
      } });
    });
  }

  // Add the product. With sizes, the cart is checked for the size: if the store didn't take the choice as
  // spelled (so the price would be wrong), that line comes out and the next spelling is tried.
  function addMain(E, options, ref) {
    var z = curSize(), names = z ? [].concat(z.ecwid) : [null];
    function check(name) {
      return new Promise(function (resolve) {
        E.Cart.get(function (cart) {
          var items = cart && cart.items || [], at = -1;
          items.forEach(function (it, i) {
            var o = it.options || {};
            if (it.product && Number(it.product.id) === P.id && Object.keys(o).some(function (k) { return String(o[k]).indexOf(ref) !== -1; })) at = i;
          });
          if (at !== -1 && (items[at].options.Size === name || (!name && !items[at].options.Size))) return resolve(true);
          if (at === -1) return resolve(false);
          E.Cart.removeProduct(at, function () { resolve(false); });
        });
      });
    }
    function attempt(i) {
      // (A size with no store spelling, null, is the product as the store has it: no Size option.)
      if (z) { if (names[i]) options.Size = names[i]; else delete options.Size; }
      var last = i === names.length - 1;
      return addProduct(E, P.id, options, 1).then(function () {
        if (last) return;
        return check(names[i]).then(function (ok) { if (!ok) return attempt(i + 1); });
      }, function (err) { if (last) throw err; return attempt(i + 1); });
    }
    return attempt(0);
  }

  /* ---------- MarketCenter: the order in millimetres ----------
   * Juan Miguel's workshop (MarketCenter) makes these products too. When the shop's order Worker is set up
   * (orderWorker in src/config.json, see worker/README.md), each design added to the cart is filed there under its
   * ref as MarketCenter's "pedido-web" item (P.mc names the product): its leathers, the knife roll's size, and each
   * engraving as drawn, in mm (w and h its box, a text's letter size), centred on its place. A design idea goes as a
   * logo, a black picture of it uploaded with the order. The Worker sends it when the order is paid. */
  function mmOf(units, place) { return Math.round(units / perMm(place) * 10) / 10; }
  function mcItem(ref, urls) {
    var spots = engraved().filter(function (it) { return it.drawn; }).map(function (it) {
      var o = { place: it.place, mode: it.kind, mm: { h: mmOf(it.drawn.h, it.place), w: mmOf(it.drawn.w, it.place) } };
      if (it.kind === 'text') { o.text = it.text.trim(); o.font = it.font || 'montserrat'; o.mm.font = mmOf(it.drawn.fs, it.place); }
      else { o.logoUrl = urls['idea-' + it.key] || (it.src === 'own' && it.url) || null; o.inkCropped = !!urls['idea-' + it.key]; }
      return o;
    });
    var z = curSize(), o = { product: (z && z.mc) || P.mc, main: val('main'), spots: spots, description: describe(ref), designPicture: urls.picture || null };
    if (z) o.size = z.key;
    if (hasStraps) o.acc = straps();
    return o;
  }
  // A design idea's drawing in black on a clear background, 2000 px on its long side, as a PNG.
  function artPicture(art) {
    return new Promise(function (resolve) {
      try {
        var k = 2000 / Math.max(art.w, art.h), c = document.createElement('canvas');
        c.width = Math.round(art.w * k); c.height = Math.round(art.h * k);
        var g = c.getContext('2d');
        g.scale(k, k); g.fillStyle = '#000';
        g.fill(new Path2D(art.d), 'evenodd');
        c.toBlob(function (b) { resolve(b); }, 'image/png');
      } catch (e) { resolve(null); }
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!isPlain() && !engraved().length) {
      setStatus('Please write your text or add a logo, or tick "I\'d like it plain".', 'error');
      var first = list.querySelector('[data-k="text"]');
      (first || document.getElementById('pd-add').querySelector('button')).focus();
      return;
    }
    var bad = [form.elements.device, form.elements.email, form.elements.phone].filter(Boolean).filter(function (f) { return !validate(f); });
    if (bad.length) { setStatus('Please check the highlighted fields.', 'error'); bad[0].focus(); return; }
    var ref = newRef(), n = ENGRAVING_ID ? extras() : 0, own = engraved().filter(function (it) { return it.kind === 'logo' && it.src === 'own'; }), logos = 0, options;
    submit.disabled = true;
    // The image files and a picture of the design go with the order (links in its description).
    var jobs = own.filter(function (it) { return it.file && !it.url; }).map(function (it) { return { key: it.key, name: it.file.name, blob: it.file }; });
    if (C.orderWorker && P.mc) engraved().forEach(function (it) {
      var art = artOf(ideaOf(it));
      if (art) jobs.push({ key: 'idea-' + it.key, name: ref + '-' + it.idea + '.png', blob: function () { return artPicture(art); } });
    });
    var svgNow = document.getElementById('pd-svg');
    if (VL.svgToPicture) jobs.push({ key: 'picture', name: ref + '-design.jpg', blob: function () { return VL.svgToPicture(svgNow, 1000); } });
    setStatus(jobs.length > 1 ? 'Sending us your image and design…' : 'Saving your design…');
    (VL.uploadOrderFiles ? VL.uploadOrderFiles(jobs, ref) : Promise.resolve({})).then(function (urls) {
      own.forEach(function (it) { if (urls[it.key]) it.url = urls[it.key]; });
      logos = own.filter(function (it) { return !it.url; }).length;
      // The links go to the shop owner only (a hidden order field; see VL.orderFiles in main.js).
      var fileLines = own.filter(function (it) { return it.url; }).map(function (it) {
        return 'Logo on ' + pl(it.place).long + ' "' + it.file.name.slice(0, 60) + '": ' + it.url;
      });
      if (urls.picture) fileLines.push('Design picture: ' + urls.picture);
      if (VL.orderFiles) VL.orderFiles.add(ref, P.label, fileLines);
      try { if (P.mc && VL.sendDesign) VL.sendDesign(ref, { item: mcItem(ref, urls) }); } catch (ex) { /* never blocks the order */ }
      options = {
        'Description For Personalization': describe(ref),
        // Optional for the customer but required by the store, so an empty one says so.
        'Email for design confirmation': form.elements.email.value.trim() || 'Not given: use the checkout email',
        'Phone Number for shipping confirmation': form.elements.phone.value.trim() || 'Not given: use the checkout phone'
      };
      options[P.colorOption || 'Main Color'] = COLORS[val('main')].ecwid;
      if (curSize() && [].concat(curSize().ecwid)[0]) options.Size = [].concat(curSize().ecwid)[0];
      // A product whose store options differ maps them itself (P.cartOptions).
      if (P.cartOptions) options = P.cartOptions(options, { straps: COLORS[straps()], description: options['Description For Personalization'], lines: linesOn });
      setStatus('Adding to your cart…');
      return VL.loadEcwid();
    }).then(function (E) {
      return addMain(E, options, ref).then(function () { if (n) return addProduct(E, ENGRAVING_ID, {}, n); });
    }).then(function () {
      setStatus('');
      try { localStorage.removeItem(DRAFT); } catch (err) {}
      var logo = document.getElementById('pd-logo-next');
      logo.hidden = !logos;
      if (logos) {
        var text = 'Hi Virtual Leather! I\'ve just added a ' + P.name + ' to my cart on your website (design ref ' + ref + '). Here is my image or logo:';
        document.getElementById('pd-logo-wa').href = 'https://wa.me/' + C.whatsappNumber + '?text=' + encodeURIComponent(text);
        document.getElementById('pd-logo-mail').href = 'mailto:' + C.email + '?subject=' + encodeURIComponent('My logo for my ' + P.label.toLowerCase() + ' order') +
          '&body=' + encodeURIComponent(text + '\n\n(File attached.)\n\nName on the order: ');
      }
      form.hidden = true;
      added.hidden = false;
      added.querySelector('h3').focus();
      added.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }).catch(function () {
      setStatus('Sorry, we couldn\'t reach the cart (an ad blocker can cause this). Please send us your design on WhatsApp instead. It\'s already written for you.', 'error');
      if (waLink) waLink.focus();
    }).then(function () { submit.disabled = false; });
  });
  document.getElementById('pd-again').addEventListener('click', function () {
    items.forEach(function (it) { if (it.img) URL.revokeObjectURL(it.img.url); });
    items = [newItem('text', usablePlaces()[0])]; selected = 0;
    document.getElementById('pd-plain').checked = false;
    document.getElementById('pd-for').value = '';
    document.getElementById('pd-notes').value = '';
    added.hidden = true; form.hidden = false;
    update(true);
    form.querySelector('input[name="main"]:checked').focus();
  });

  if (!loadDraft()) items = [newItem('text', usablePlaces()[0])];
  update(true);
  // Fonts load on demand: redraw once they arrive, so sizes and fitting use the real letters.
  if (document.fonts && document.fonts.ready) {
    Object.keys(FONTS).forEach(function (k) { try { document.fonts.load(FONTS[k].weight + ' 20px ' + FONTS[k].family); } catch (e) {} });
    document.fonts.ready.then(function () { drawItems(val('main')); refreshCards(); });
    document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', function () { if (!drag) { drawItems(val('main')); refreshCards(); } });
  }
  if (VL.track) VL.track('view_item', { currency: C.currency, value: basePrice(), items: [{ item_id: String(P.id), item_name: P.label, price: basePrice() }] });
})();
