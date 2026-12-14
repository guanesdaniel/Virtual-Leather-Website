/* Virtual Leather — the leather desk mat for the product designer (product-designer.js).
   Seen from above, flat on a desk (Juan Miguel: the desk pad is shown laid out, not rolled, and without its strap).
   Drawing units: 1.15 per millimetre on every size, so the smaller mats look smaller.
   Sizes are Juan Miguel's (MarketCenter /api/catalogo, read 12 Dec 2026), plus a custom size: any width and height
   up to the large mat, priced and sent to MarketCenter as the smallest standard mat it fits in, cut to size.
   Engravings go anywhere on the mat (Daniel, 14 Dec 2026), each one no bigger than Juan Miguel's engraving area for
   that mat (his limit for one engraving). */
(function () {
  var K = 1.15, TOP = 50, MAXH = 400 * K, EDGE = 15;   // EDGE: mm kept clear along the mat's edge
  // MarketCenter's mats: w × h in mm, and its engraving area (the biggest one engraving can be), in mm.
  var MATS = {
    small:  { mc: 'desk-pad-pequeno-62-35', label: 'Small', w: 620, h: 350, area: { w: 223, h: 207 }, price: 115 },
    medium: { mc: 'desk-pad-mediano-70-40', label: 'Medium', w: 700, h: 400, area: { w: 252, h: 232 }, price: 130 },
    large:  { mc: 'desk-pad-grande-80-40', label: 'Large', w: 800, h: 400, area: { w: 300, h: 232 }, price: 145 }
  };
  var TIERS = ['small', 'medium', 'large'];
  // The custom size, in mm (the page's width and height boxes, in cm, set it): at least MIN, at most the large mat.
  var MIN = { w: 300, h: 200 }, MAX = { w: MATS.large.w, h: MATS.large.h };
  var custom = { w: 700, h: 380 };
  // The smallest standard mat a custom size fits in.
  function tierFor(w, h) { return TIERS.filter(function (k) { return w <= MATS[k].w && h <= MATS[k].h; })[0] || 'large'; }
  function dims(key) { return key === 'custom' ? custom : MATS[MATS[key] ? key : 'medium']; }
  function frame(key) {
    var m = dims(key), W = m.w * K, H = m.h * K;
    return { x: (1000 - W) / 2, y: TOP + (MAXH - H) / 2, W: W, H: H };
  }
  // The whole mat, less its edge, is where engravings go; each is held to the mat's engraving area.
  function place(key) {
    var m = dims(key), f = frame(key), a = MATS[key === 'custom' ? tierFor(m.w, m.h) : key].area;
    var bw = Math.min(a.w, m.w - 2 * EDGE), bh = Math.min(a.h, m.h - 2 * EDGE);
    return { zone: { x: f.x + EDGE * K, y: f.y + EDGE * K, w: f.W - 2 * EDGE * K, h: f.H - 2 * EDGE * K }, perMm: K,
      logo: [15, Math.min(bw, bh), 70], logoBox: [bw, bh], textBox: true };
  }
  function cm(mm) { return String(Math.round(mm) / 10).replace(/\.0$/, ''); }
  var mid = place('medium');

  var SIZES = TIERS.map(function (k) {
    var m = MATS[k], name = m.label + ': ' + cm(m.w) + ' x ' + cm(m.h) + ' cm';
    return { key: k, label: m.label, ecwid: [name], mc: m.mc, price: m.price, summary: m.label + ', ' + cm(m.w) + ' × ' + cm(m.h) + ' cm', places: { pad: place(k) } };
  });
  var CUSTOM = { key: 'custom', label: 'Custom', ecwid: [''], mc: '', price: 0, summary: '', places: { pad: null } };
  SIZES.push(CUSTOM);
  // Sets the custom size's store spelling ("Medium: 70 x 40 cm, cut to 66 x 38 cm", so the checkout prices it as the
  // medium mat), price, MarketCenter mat, summary and engraving place from custom.
  function setCustom() {
    var t = tierFor(custom.w, custom.h), m = MATS[t], std = SIZES.filter(function (z) { return z.key === t; })[0];
    var size = cm(custom.w) + ' × ' + cm(custom.h) + ' cm';
    CUSTOM.label = 'Custom ' + size + ' (cut from the ' + m.label.toLowerCase() + ' mat)';
    CUSTOM.ecwid = [std.ecwid[0] + ', cut to ' + cm(custom.w) + ' x ' + cm(custom.h) + ' cm'];
    CUSTOM.mc = m.mc;
    CUSTOM.price = std.price;
    CUSTOM.summary = 'Custom, ' + size;
    CUSTOM.places.pad = place('custom');
    return std;
  }
  setCustom();

  window.VL_PRODUCT_DESIGN = {
    id: 900000005,
    name: 'personalized leather desk mat',
    label: 'Desk mat',
    mc: 'desk-pad-mediano-70-40',   // MarketCenter's name for it (per size below)
    price: 130,
    viewBox: '0 0 1000 560',
    desc: 'The leather desk mat on a desk, seen from above',
    extraEngravings: false,  // every engraving is included in the price
    oneAdd: true,
    sizes: SIZES,
    drawKey: function (size) { return size === 'custom' ? custom.w + 'x' + custom.h : ''; },
    // One place: the whole mat, less its edge.
    places: {
      pad: {
        label: 'Mat', long: 'the mat',
        zone: mid.zone, perMm: K,
        text: [8, 60, 20], logo: mid.logo, logoBox: mid.logoBox, textBox: true
      }
    },
    // Draws the desk and the mat into g. t = the leather tone; h.size = the size chosen.
    draw: function (g, t, s, h) {
      var el = h.el, defs = el('defs', {}, g), f = frame(h.size), m = dims(h.size);
      var gr = el('linearGradient', { id: 'pd-mat', x1: 0, y1: 0, x2: 1, y2: 1 }, defs);
      el('stop', { offset: '0', 'stop-color': t.hi }, gr);
      el('stop', { offset: '.45', 'stop-color': t.hex }, gr);
      el('stop', { offset: '1', 'stop-color': t.edge }, gr);
      // Grain: a faint mottled texture over the leather.
      var flt = el('filter', { id: 'pd-grain', x: 0, y: 0, width: 1, height: 1 }, defs);
      el('feTurbulence', { type: 'fractalNoise', baseFrequency: '.012 .03', numOctaves: 3, seed: 7, result: 'n' }, flt);
      el('feColorMatrix', { in: 'n', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .22 0', result: 'g' }, flt);
      el('feComposite', { in: 'g', in2: 'SourceAlpha', operator: 'in' }, flt);   // grain only inside the shape

      // The desk: light wood, with its front edge at the bottom.
      el('rect', { x: 0, y: 0, width: 1000, height: 560, fill: '#e9dfd1' }, g);
      for (var i = 0; i < 9; i++) el('path', { d: 'M0,' + (30 + i * 58) + ' C300,' + (20 + i * 58) + ' 700,' + (44 + i * 58) + ' 1000,' + (28 + i * 58), stroke: '#dccfbe', 'stroke-width': 2, fill: 'none' }, g);
      el('rect', { x: 0, y: 532, width: 1000, height: 28, fill: '#cdbda8' }, g);

      // The mat: its shadow, the leather, the grain and its cut edge.
      el('rect', { x: f.x + 6, y: f.y + 9, width: f.W, height: f.H, rx: 10, fill: '#000', opacity: '.16' }, g);
      el('rect', { x: f.x, y: f.y, width: f.W, height: f.H, rx: 10, fill: 'url(#pd-mat)', stroke: t.edge, 'stroke-width': 2 }, g);
      el('rect', { x: f.x, y: f.y, width: f.W, height: f.H, rx: 10, fill: '#fff', filter: 'url(#pd-grain)', opacity: '.9' }, g);
      el('rect', { x: f.x + 3, y: f.y + 3, width: f.W - 6, height: f.H - 6, rx: 8, fill: 'none', stroke: t.hi, 'stroke-width': 1.4, opacity: '.5' }, g);

      var label = { 'text-anchor': 'middle', fill: '#6f6258', 'font-family': 'Inter, system-ui, sans-serif', 'font-size': 18, 'font-weight': 600 };
      el('text', Object.assign({ x: 500, y: 552 }, label), g).textContent = cm(m.w) + ' × ' + cm(m.h) + ' cm';
    }
  };

  // The page's custom size boxes (#pd-cw, #pd-ch, in cm): shown while "Custom" is chosen; a change redraws the mat.
  document.addEventListener('DOMContentLoaded', function () {
    var form = document.getElementById('pd-form'), box = document.getElementById('pd-custom');
    var cw = document.getElementById('pd-cw'), ch = document.getElementById('pd-ch'), note = document.getElementById('pd-custom-note');
    if (!form || !box || !cw || !ch) return;
    function radio() { return form.querySelector('input[name="size"][value="custom"]'); }
    function show() { var r = radio(); box.hidden = !(r && r.checked); }
    function read(input, lo, hi) {
      var v = Math.round(parseFloat(String(input.value).replace(',', '.')) * 10);
      if (!(v > 0)) v = hi;
      return Math.min(hi, Math.max(lo, v));
    }
    function apply(final) {
      custom.w = read(cw, MIN.w, MAX.w);
      custom.h = read(ch, MIN.h, MAX.h);
      if (final) { cw.value = cm(custom.w); ch.value = cm(custom.h); }
      var std = setCustom();
      if (note) note.textContent = 'Priced as the ' + std.label.toLowerCase() + ' mat (' + cm(MATS[std.key].w) + ' × ' + cm(MATS[std.key].h) +
        ' cm), the smallest one your size fits in, and cut to ' + cm(custom.w) + ' × ' + cm(custom.h) + ' cm.';
      // Redraw only when the size really changed (leaving a box fires "change" again, and a redraw then would
      // rebuild the engraving boxes the customer is clicking into).
      var r = radio(), now = custom.w + 'x' + custom.h;
      if (r && r.checked && now !== last) { last = now; r.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    var last = '';
    cw.value = cm(custom.w); ch.value = cm(custom.h);
    [cw, ch].forEach(function (input) {
      input.addEventListener('input', function () { apply(false); });
      input.addEventListener('change', function () { apply(true); });
    });
    form.addEventListener('change', function (e) { if (e.target.name === 'size') { show(); last = custom.w + 'x' + custom.h; } });
    show();
    apply(true);
  });
})();
