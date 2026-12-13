/* Virtual Leather — the leather desk mat for the product designer (product-designer.js).
   Seen from above, flat on a desk (Juan Miguel: the desk pad is shown laid out, not rolled, and without its strap).
   Drawing units: 1.15 per millimetre on every size, so the smaller mats look smaller.
   Sizes and engraving areas are Juan Miguel's (MarketCenter /api/catalogo, read 12 Dec 2026): each mat is one
   piece, and the engraving goes in the area on its right-hand side (where a keyboard and mouse don't cover it). */
(function () {
  var K = 1.15, TOP = 50, MAXH = 400 * K;
  // MarketCenter's pieces: w × h of the mat, and its engraving area (x, y from the top left corner, w, h), in mm.
  var MATS = {
    small:  { mc: 'desk-pad-pequeno-62-35', w: 620, h: 350.1, area: { x: 380, y: 130, w: 223, h: 207 } },
    medium: { mc: 'desk-pad-mediano-70-40', w: 700, h: 400, area: { x: 430, y: 155, w: 252, h: 232 } },
    large:  { mc: 'desk-pad-grande-80-40', w: 800, h: 400, area: { x: 482, y: 155, w: 300, h: 232 } }
  };
  function frame(k) {
    var m = MATS[k], W = m.w * K, H = m.h * K;
    return { x: (1000 - W) / 2, y: TOP + (MAXH - H) / 2, W: W, H: H };
  }
  function place(k) {
    var m = MATS[k], f = frame(k), a = m.area;
    return { zone: { x: f.x + a.x * K, y: f.y + a.y * K, w: a.w * K, h: a.h * K }, perMm: K,
      logo: [15, Math.min(a.w, a.h), 70], logoBox: [a.w, a.h] };
  }
  var mid = place('medium');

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
    sizes: [
      { key: 'small', label: 'Small', ecwid: ['Small: 62 x 35 cm'], mc: MATS.small.mc, price: 130, summary: 'Small, 62 × 35 cm', places: { pad: place('small') } },
      { key: 'medium', label: 'Medium', ecwid: ['Medium: 70 x 40 cm'], mc: MATS.medium.mc, price: 130, summary: 'Medium, 70 × 40 cm', places: { pad: mid } },
      { key: 'large', label: 'Large', ecwid: ['Large: 80 x 40 cm'], mc: MATS.large.mc, price: 130, summary: 'Large, 80 × 40 cm', places: { pad: place('large') } }
    ],
    // One place: the engraving area on the right of the mat (Juan Miguel lets texts and logos go anywhere in it).
    places: {
      pad: {
        label: 'Mat', long: 'the right-hand side of the mat',
        zone: mid.zone, perMm: K,
        text: [8, 60, 20], logo: mid.logo, logoBox: mid.logoBox
      }
    },
    // Draws the desk and the mat into g. t = the leather tone; h.size = the size chosen.
    draw: function (g, t, s, h) {
      var el = h.el, defs = el('defs', {}, g), f = frame(MATS[h.size] ? h.size : 'medium');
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
      var m = MATS[MATS[h.size] ? h.size : 'medium'];
      el('text', Object.assign({ x: 500, y: 552 }, label), g).textContent = Math.round(m.w / 10) + ' × ' + Math.round(m.h / 10) + ' cm';
    }
  };
})();
