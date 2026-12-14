/* Virtual Leather — the leather goods made by Juan Miguel's workshop (MarketCenter), for the product designer
   (product-designer.js). One file for all of them: the page says which one with data-goods on this script's tag.

   Each product is the pieces MarketCenter engraves, with their real sizes and engraving areas in millimetres (its
   /api/catalogo, read 12 Dec 2026): so a design made here is exactly what the workshop can engrave, and the order
   Worker sends it to MarketCenter piece by piece ("1", "2"...). Each piece is drawn as it looks on the finished
   product (a tote's front with its handles, a passport cover with its strap...), at its own scale; a product with
   more than one piece shows one at a time (views). */
(function () {
  var me = document.currentScript, which = me && me.getAttribute('data-goods');

  /* ---------- The products ---------- */
  // id: our product id (src/data/products.json). mc: MarketCenter's product (or per size). pieces: MarketCenter's
  // pieces in order (piece "1" first): w × h in mm, area (x, y, w, h in mm from the top left corner) where it's
  // engraved, look (how it's drawn, below). label / long: what the customer sees.
  var GOODS = {
    tote: { id: 900000001, name: 'personalized leather tote bag', label: 'Tote bag', price: 185, mc: 'bolso-tote',
      desc: 'The front of the leather tote bag',
      pieces: [{ key: 'front', label: 'Front', long: 'the front of the bag', w: 470, h: 400, area: { x: 171, y: 47, w: 128, h: 102 }, look: 'tote' }] },
    trunk: { id: 900000002, name: 'personalized hair-on leather trunk bag', label: 'Trunk bag', price: 185, mc: 'bolso-baul',
      desc: 'The trunk bag: its handle and the leather inside it',
      pieces: [
        { key: 'handle', label: 'Handle', long: 'the top handle', w: 143.2, h: 14.7, area: { x: 18, y: 1.8, w: 107.2, h: 11.1 }, look: 'strap', lines: 1 },
        { key: 'inside', label: 'Inside', long: 'the leather inside the bag', w: 333.5, h: 395.6, area: { x: 97, y: 84, w: 139, h: 77 }, look: 'inside', lines: 1 }] },
    boho: { id: 900000003, name: 'personalized boho leather bag', label: 'Boho bag', price: 195, mc: 'bolso-boho',
      desc: 'The leather tag of the boho bag',
      pieces: [{ key: 'tag', label: 'Tag', long: 'the leather tag', w: 70, h: 90.3, area: { x: 10, y: 62, w: 50, h: 21 }, look: 'tag' }] },
    halfmoon: { id: 900000004, name: 'personalized half-moon leather bag', label: 'Half-moon bag', price: 125, mc: 'bolso-media-luna',
      desc: 'The half-moon bag: its flap and its body',
      pieces: [
        { key: 'front', label: 'Flap', long: 'the front flap', w: 250, h: 168.3, area: { x: 76, y: 75, w: 98, h: 72 }, look: 'moon', n: 2 },
        { key: 'body', label: 'Body', long: 'the band along the bottom of the body', w: 250.5, h: 250.1, area: { x: 37, y: 180.5, w: 176, h: 29 }, look: 'moonbody', lines: 1, n: 1 }] },
    sleeve: { id: 900000006, name: 'personalized leather laptop sleeve', label: 'Laptop sleeve', price: 120, mc: 'estuche-de-portatil',
      desc: 'The front of the leather laptop sleeve, with its flap',
      pieces: [{ key: 'front', label: 'Front', long: 'the front of the sleeve', w: 849, h: 353.7, area: { x: 554, y: 189, w: 191, h: 154 }, look: 'sleeve', lines: 2 }] },
    dopp: { id: 900000007, name: 'personalized leather dopp kit', label: 'Dopp kit', price: 95, mc: 'traveldopp',
      desc: 'The dopp kit: its side and its carry strap',
      pieces: [
        { key: 'body', label: 'Side', long: 'the side of the bag', w: 370, h: 317, area: { x: 118, y: 44, w: 134, h: 69 }, look: 'dopp', lines: 1 },
        { key: 'strap', label: 'Strap', long: 'the carry strap', w: 225, h: 25, area: { x: 75, y: 2.5, w: 75, h: 20 }, look: 'strap' }] },
    passport: { id: 900000008, name: 'personalized leather passport holder', label: 'Passport holder', price: 50, mc: 'portapasaporte-sencillo',
      desc: 'The passport holder: its front and its back',
      sizes: [
        { key: 'single', label: 'Single', ecwid: ['Single: one passport'], mc: 'portapasaporte-sencillo', price: 50, summary: 'Single, for one passport' },
        { key: 'double', label: 'Double', ecwid: ['Double: two passports'], mc: 'portapasaporte', price: 65, summary: 'Double, for two passports',
          back: { x: 20, y: 14, w: 65, h: 107.1 } }],
      pieces: [
        { key: 'front', label: 'Front', long: 'the front cover', w: 95, h: 135.1, area: { x: 9.5, y: 13.5, w: 76, h: 108.1 }, look: 'passport' },
        { key: 'back', label: 'Back', long: 'the back cover', w: 95, h: 135.1, area: { x: 10, y: 14, w: 75, h: 107.1 }, look: 'passportback' }] },
    cards: { id: 900000009, name: 'personalized leather card holder', label: 'Card holder', price: 40, mc: 'tarjetero',
      desc: 'The leather card holder, closed, with its flap',
      pieces: [{ key: 'flap', label: 'Flap', long: 'the flap', w: 280.9, h: 99.5, area: { x: 197, y: 8.2, w: 71, h: 43.8 }, look: 'cards', lines: 1 }] },
    boxbag: { id: 900000010, name: 'personalized leather box bag', label: 'Box bag', price: 170, mc: 'maleta-retal-pequena',
      desc: 'The box bag: one of its leather squares and its round end',
      sizes: [
        { key: 'small', label: 'Small', ecwid: ['Small'], mc: 'maleta-retal-pequena', price: 170, summary: 'Small', end: 242, endArea: { x: 61, y: 61, w: 120, h: 120 } },
        { key: 'medium', label: 'Medium', ecwid: ['Medium'], mc: 'maleta-retal-mediana', price: 185, summary: 'Medium', end: 275, endArea: { x: 77.5, y: 77.5, w: 120, h: 120 } }],
      pieces: [
        { key: 'square', label: 'A square', long: 'one of the sewn squares', w: 125, h: 130.8, area: { x: 25, y: 10.4, w: 75, h: 110 }, look: 'square' },
        { key: 'end', label: 'Round end', long: 'the round end', w: 242, h: 242, area: { x: 61, y: 61, w: 120, h: 120 }, look: 'round' }] },
    tablet: { id: 900000011, name: 'personalized leather iPad case', label: 'Tablet case', price: 100, mc: 'estuche-de-ipad',
      desc: 'The front of the leather tablet case',
      pieces: [{ key: 'front', label: 'Front', long: 'the front of the case', w: 490, h: 275, area: { x: 270, y: 60, w: 200, h: 205 }, look: 'tablet' }] },
    mousepad: { id: 900000012, name: 'personalized leather mouse pad', label: 'Mouse pad', price: 50, mc: 'pad-mouse',
      desc: 'The leather mouse pad on a desk',
      pieces: [{ key: 'pad', label: 'Pad', long: 'the mouse pad', w: 250, h: 221.5, area: { x: 45, y: 83.5, w: 197, h: 132.5 }, look: 'pad' }] },
    valet: { id: 900000013, name: 'personalized leather valet box', label: 'Valet box', price: 50, mc: 'caja-multifuncional',
      desc: 'The leather valet box, seen from above',
      pieces: [{ key: 'base', label: 'Base', long: 'the base, inside the box', w: 250, h: 200, area: { x: 68, y: 36, w: 114, h: 128 }, look: 'valet' }] },
    envelope: { id: 900000014, name: 'personalized large leather envelope case', label: 'Envelope case', price: 85, mc: 'sobre-grande',
      desc: 'The large leather envelope case, closed',
      pieces: [{ key: 'front', label: 'Front', long: 'the front', w: 400, h: 427.8, area: { x: 122.5, y: 321, w: 155, h: 65 }, look: 'envelope', lines: 1 }] }
  };
  var G = GOODS[which];
  if (!G) return;
  // Hair-on cowhide (the bags that come in it; the engraving goes on their smooth leather parts). ecwid: the
  // name in products.json "colors", which the cart line carries.
  var HAIR = {
    hairwhite: { label: 'Hair-on white & gold', ecwid: 'Hair-on: white and gold', hex: '#e9e1d3', hi: '#fbf7ef', edge: '#a89a83', engrave: '#3b2a1e' },
    haircow: { label: 'Hair-on brown & white', ecwid: 'Hair-on: brown and white', hex: '#9a6a46', hi: '#d9c3a8', edge: '#4e3220', engrave: '#2a170c' },
    hairmulti: { label: 'Hair-on multicolor', ecwid: 'Hair-on: multicolor', hex: '#b99a7a', hi: '#e8d3c0', edge: '#6b5440', engrave: '#2a170c' }
  };

  /* ---------- Layout: each piece in its own region, at its own scale ---------- */
  var RW = 1000, RH = 640, PAD = 40;   // a region (drawing units) and the room around the piece
  // room: drawing units kept free above the piece (a tote's handles, a bag's strap).
  var ROOM = { tote: 190, moonbody: 150, tag: 110 };
  function scaleOf(pc) { return Math.min((RW - 2 * PAD) / pc.w, (RH - 2 * PAD - (ROOM[pc.look] || 0)) / pc.h); }
  function frameOf(pc, i) {
    var k = scaleOf(pc), W = pc.w * k, H = pc.h * k, room = ROOM[pc.look] || 0;
    return { k: k, x: (RW - W) / 2, y: i * RH + room + (RH - room - H) / 2, W: W, H: H };
  }
  function placeOf(pc, i, area) {
    var f = frameOf(pc, i), a = area || pc.area, k = f.k, small = Math.min(a.w, a.h);
    var tMax = Math.max(4, Math.min(60, a.h * (pc.lines === 1 ? 0.9 : 0.6))), tMin = Math.min(6, tMax);
    return {
      label: pc.label, long: pc.long, perMm: k,
      zone: { x: f.x + a.x * k, y: f.y + a.y * k, w: a.w * k, h: a.h * k },
      text: [tMin, tMax, Math.max(tMin, Math.min(tMax, Math.round(a.h * 0.25)))],
      logo: [Math.min(10, small), small, Math.round(small * 0.6)], logoBox: [a.w, a.h],
      view: G.pieces.length > 1 ? pc.key : undefined, n: pc.n || (i + 1)
    };
  }
  var places = {}, views = G.pieces.length > 1 ? {} : null;
  G.pieces.forEach(function (pc, i) {
    places[pc.key] = placeOf(pc, i);
    if (views) views[pc.key] = { label: pc.label, box: '0 ' + (i * RH) + ' ' + RW + ' ' + RH };
  });
  // Sizes whose engraving areas differ (the double passport's back, the box bag's round end).
  (G.sizes || []).forEach(function (z) {
    z.places = {};
    if (z.back) z.places.back = placeOf(G.pieces[1], 1, z.back);
    if (z.endArea) z.places.end = placeOf({ key: 'end', label: 'Round end', long: 'the round end', w: z.end, h: z.end, area: z.endArea }, 1);
  });

  /* ---------- Drawing ---------- */
  function draw(g, t, s, h) {
    var el = h.el, defs = el('defs', {}, g);
    var gr = el('linearGradient', { id: 'pd-leather', x1: 0, y1: 0, x2: 1, y2: 1 }, defs);
    el('stop', { offset: '0', 'stop-color': t.hi }, gr);
    el('stop', { offset: '.5', 'stop-color': t.hex }, gr);
    el('stop', { offset: '1', 'stop-color': t.edge }, gr);
    var flt = el('filter', { id: 'pd-grain', x: 0, y: 0, width: 1, height: 1 }, defs);
    el('feTurbulence', { type: 'fractalNoise', baseFrequency: '.012 .03', numOctaves: 3, seed: 5, result: 'n' }, flt);
    el('feColorMatrix', { in: 'n', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .2 0', result: 'g' }, flt);
    el('feComposite', { in: 'g', in2: 'SourceAlpha', operator: 'in' }, flt);   // grain only inside the shape
    var dark = { hex: '#3f2a22', hi: '#5c4036', edge: '#22150f' };   // contrast leather (straps, handles)
    var metal = '#c9b48a', metalEdge = '#7a6640';
    var size = (G.sizes || []).filter(function (z) { return z.key === h.size; })[0];

    G.pieces.forEach(function (pc0, i) {
      var pc = pc0;
      if (pc.key === 'end' && size && size.end) pc = Object.assign({}, pc0, { w: size.end, h: size.end });
      var f = frameOf(pc, i), k = f.k, x = f.x, y = f.y, W = f.W, H = f.H;
      el('rect', { x: 0, y: i * RH, width: RW, height: RH, fill: '#f1e9de' }, g);
      function leather(d, tone) {
        el('path', { d: d, fill: '#000', opacity: '.14', transform: 'translate(5,8)' }, g);
        el('path', { d: d, fill: tone ? tone.hex : 'url(#pd-leather)', stroke: (tone || t).edge, 'stroke-width': 2 }, g);
        el('path', { d: d, fill: '#fff', filter: 'url(#pd-grain)', opacity: '.85' }, g);
      }
      function rect(x0, y0, w0, h0, r) {
        r = Math.min(r || 0, w0 / 2, h0 / 2);
        return 'M' + (x0 + r) + ',' + y0 + 'H' + (x0 + w0 - r) + 'Q' + (x0 + w0) + ',' + y0 + ' ' + (x0 + w0) + ',' + (y0 + r) + 'V' + (y0 + h0 - r) +
          'Q' + (x0 + w0) + ',' + (y0 + h0) + ' ' + (x0 + w0 - r) + ',' + (y0 + h0) + 'H' + (x0 + r) + 'Q' + x0 + ',' + (y0 + h0) + ' ' + x0 + ',' + (y0 + h0 - r) +
          'V' + (y0 + r) + 'Q' + x0 + ',' + y0 + ' ' + (x0 + r) + ',' + y0 + 'Z';
      }
      function stitch(d) { el('path', { d: d, fill: 'none', stroke: t.hi, 'stroke-width': 1.6, 'stroke-dasharray': '6 5', opacity: '.75' }, g); }
      function rivet(cx, cy, r) { el('circle', { cx: cx, cy: cy, r: r || 6, fill: metal, stroke: metalEdge, 'stroke-width': 1.5 }, g); }
      var mm = function (v) { return v * k; }, inset = mm(5);

      switch (pc.look) {
        case 'tote':
          // Two braided handles over the top, then the front panel.
          [0.3, 0.7].forEach(function (p, j) {
            var cx = x + W * p, w2 = W * 0.13;
            el('path', { d: 'M' + (cx - w2) + ',' + (y + 4) + ' C' + (cx - w2) + ',' + (y - 230 + j * 6) + ' ' + (cx + w2) + ',' + (y - 230 + j * 6) + ' ' + (cx + w2) + ',' + (y + 4),
              fill: 'none', stroke: dark.hex, 'stroke-width': 16, 'stroke-linecap': 'round' }, g);
            el('path', { d: 'M' + (cx - w2) + ',' + (y + 4) + ' C' + (cx - w2) + ',' + (y - 230 + j * 6) + ' ' + (cx + w2) + ',' + (y - 230 + j * 6) + ' ' + (cx + w2) + ',' + (y + 4),
              fill: 'none', stroke: dark.hi, 'stroke-width': 4, 'stroke-dasharray': '10 8', opacity: '.7' }, g);
          });
          leather('M' + x + ',' + y + 'H' + (x + W) + 'L' + (x + W - mm(12)) + ',' + (y + H) + 'H' + (x + mm(12)) + 'Z');
          [0.3, 0.7].forEach(function (p) { var cx = x + W * p, w2 = W * 0.13; rivet(cx - w2, y + mm(18)); rivet(cx + w2, y + mm(18)); });
          break;
        case 'strap':
          leather(rect(x, y, W, H, H / 2));
          stitch(rect(x + inset * 0.4, y + H * 0.15, W - inset * 0.8, H * 0.7, H / 2));
          rivet(x + H * 0.5, y + H / 2, Math.min(7, H * 0.25)); rivet(x + W - H * 0.5, y + H / 2, Math.min(7, H * 0.25));
          break;
        case 'inside':
          leather(rect(x, y, W, H, mm(18)));
          stitch(rect(x + inset, y + inset, W - 2 * inset, H - 2 * inset, mm(14)));
          break;
        case 'tag':
          // The bag's soft body behind, then its leather tag on a cord.
          el('path', { d: 'M' + (x - 260) + ',' + (y + 40) + ' Q' + (x + W / 2) + ',' + (y - 80) + ' ' + (x + W + 260) + ',' + (y + 40) + ' L' + (x + W + 300) + ',' + (y + H + 70) + ' Q' + (x + W / 2) + ',' + (y + H + 130) + ' ' + (x - 300) + ',' + (y + H + 70) + 'Z',
            fill: t.edge, opacity: '.35' }, g);
          leather(rect(x, y, W, H, mm(6)));
          el('circle', { cx: x + W / 2, cy: y + mm(14), r: mm(4), fill: '#f1e9de', stroke: t.edge, 'stroke-width': 2 }, g);
          el('path', { d: 'M' + (x + W / 2) + ',' + (y + mm(10)) + ' Q' + (x + W / 2 - 30) + ',' + (y - 60) + ' ' + (x + W / 2 - 80) + ',' + (y - 90), fill: 'none', stroke: dark.hex, 'stroke-width': 5 }, g);
          break;
        case 'moon':
          leather('M' + x + ',' + y + 'H' + (x + W) + 'A' + (W / 2) + ',' + H + ' 0 0 1 ' + x + ',' + y + 'Z');
          stitch('M' + (x + inset) + ',' + (y + inset) + 'H' + (x + W - inset) + 'A' + (W / 2 - inset) + ',' + (H - 2 * inset) + ' 0 0 1 ' + (x + inset) + ',' + (y + inset));
          rivet(x + W / 2, y + H - mm(12), 7);
          break;
        case 'moonbody':
          leather('M' + x + ',' + (y + H * 0.5) + 'A' + (W / 2) + ',' + (H * 0.5) + ' 0 0 1 ' + (x + W) + ',' + (y + H * 0.5) + 'V' + (y + H * 0.88) + 'Q' + (x + W) + ',' + (y + H) + ' ' + (x + W - mm(12)) + ',' + (y + H) + 'H' + (x + mm(12)) + 'Q' + x + ',' + (y + H) + ' ' + x + ',' + (y + H * 0.88) + 'Z');
          el('path', { d: 'M' + (x - 40) + ',' + (y + H * 0.5) + ' C' + (x - 80) + ',' + (y - 160) + ' ' + (x + W + 80) + ',' + (y - 160) + ' ' + (x + W + 40) + ',' + (y + H * 0.5), fill: 'none', stroke: dark.hex, 'stroke-width': 12 }, g);
          break;
        case 'sleeve':
        case 'tablet':
          // Folded: the front (the right half of the piece, where the area is) with the flap over its top.
          leather(rect(x, y, W, H, mm(6)));
          stitch(rect(x + inset, y + inset, W - 2 * inset, H - 2 * inset, mm(4)));
          el('path', { d: 'M' + (x + W / 2) + ',' + y + 'V' + (y + H), stroke: t.edge, 'stroke-width': 1.5, 'stroke-dasharray': '3 6', opacity: '.5' }, g);
          if (pc.look === 'sleeve') { rivet(x + W * 0.75, y + mm(20)); }
          break;
        case 'dopp':
          leather(rect(x, y + H * 0.08, W, H * 0.92, mm(30)));
          el('path', { d: 'M' + (x + mm(20)) + ',' + (y + H * 0.08) + 'H' + (x + W - mm(20)), stroke: '#1b1512', 'stroke-width': 8, 'stroke-linecap': 'round' }, g);
          el('path', { d: 'M' + (x + mm(22)) + ',' + (y + H * 0.08) + 'H' + (x + W - mm(22)), stroke: '#8d847c', 'stroke-width': 4, 'stroke-dasharray': '2 3' }, g);
          stitch(rect(x + inset, y + H * 0.08 + inset, W - 2 * inset, H * 0.92 - 2 * inset, mm(26)));
          break;
        case 'passport':
        case 'passportback':
          leather(rect(x, y, W, H, mm(5)));
          stitch(rect(x + mm(3), y + mm(3), W - mm(6), H - mm(6), mm(3)));
          if (pc.look === 'passport') {
            el('path', { d: rect(x + W - mm(4), y + H / 2 - mm(8), mm(22), mm(16), mm(6)), fill: dark.hex, stroke: dark.edge, 'stroke-width': 1.5 }, g);
            rivet(x + W + mm(10), y + H / 2, 6);
          }
          break;
        case 'cards':
          // Opened out flat: the card pockets on the left, the flap (the engraved part) on the right, with its
          // cut corner; dashed lines where it folds.
          leather('M' + (x + mm(4)) + ',' + y + 'H' + (x + W - mm(4)) + 'Q' + (x + W) + ',' + y + ' ' + (x + W) + ',' + (y + mm(4)) +
            'V' + (y + H * 0.55) + 'L' + (x + W * 0.86) + ',' + (y + H) + 'H' + (x + mm(4)) + 'Q' + x + ',' + (y + H) + ' ' + x + ',' + (y + H - mm(4)) +
            'V' + (y + mm(4)) + 'Q' + x + ',' + y + ' ' + (x + mm(4)) + ',' + y + 'Z');
          [0.36, 0.68].forEach(function (p) {
            el('path', { d: 'M' + (x + W * p) + ',' + (y + mm(2)) + 'V' + (y + H - mm(2)), stroke: t.edge, 'stroke-width': 2, 'stroke-dasharray': '8 6', opacity: '.6' }, g);
          });
          el('text', { x: x + W / 2, y: y + H + 34, 'text-anchor': 'middle', 'font-size': 22, fill: '#7a6a5c', 'font-family': 'sans-serif' }, g).textContent = 'Shown opened out flat; it folds along the dashed lines';
          break;
        case 'square':
          // One of the sewn squares, with a strip of its neighbours around it.
          [-1, 1].forEach(function (d) { el('path', { d: rect(x + d * (W + 8), y, W, H, 4), fill: 'url(#pd-leather)', opacity: '.55', stroke: t.edge }, g); });
          leather(rect(x, y, W, H, 4));
          stitch(rect(x + mm(3), y + mm(3), W - mm(6), H - mm(6), 2));
          break;
        case 'round':
          leather('M' + (x + W / 2) + ',' + y + 'A' + (W / 2) + ',' + (H / 2) + ' 0 1 1 ' + (x + W / 2 - 0.1) + ',' + y + 'Z');
          stitch('M' + (x + W / 2) + ',' + (y + inset) + 'A' + (W / 2 - inset) + ',' + (H / 2 - inset) + ' 0 1 1 ' + (x + W / 2 - 0.1) + ',' + (y + inset));
          break;
        case 'pad':
          leather(rect(x, y, W, H, mm(10)));
          break;
        case 'valet':
          // Seen from above: the base, and the four sides folded up with a snap at each corner.
          var d0 = mm(35);
          leather(rect(x - d0 * 0.5, y - d0 * 0.5, W + d0, H + d0, mm(8)));
          el('path', { d: rect(x, y, W, H, mm(3)), fill: 'url(#pd-leather)', stroke: t.edge, 'stroke-width': 2 }, g);
          el('path', { d: rect(x, y, W, H, mm(3)), fill: '#000', opacity: '.08' }, g);
          [[x, y], [x + W, y], [x, y + H], [x + W, y + H]].forEach(function (c) { rivet(c[0], c[1], 8); });
          break;
        case 'envelope':
          leather(rect(x, y, W, H, mm(4)));
          // The flap closes from the bottom (its two clasps near its edge).
          el('path', { d: 'M' + x + ',' + (y + H * 0.62) + 'L' + (x + W / 2) + ',' + (y + H * 0.5) + 'L' + (x + W) + ',' + (y + H * 0.62), fill: 'none', stroke: t.edge, 'stroke-width': 2, opacity: '.6' }, g);
          rivet(x + W * 0.3, y + H * 0.95, 7); rivet(x + W * 0.7, y + H * 0.95, 7);
          break;
        default:
          leather(rect(x, y, W, H, mm(4)));
      }
    });
  }

  window.VL_PRODUCT_DESIGN = {
    id: G.id, name: G.name, label: G.label, mc: G.mc, price: G.price,
    viewBox: '0 0 ' + RW + ' ' + RH,
    desc: G.desc,
    extraEngravings: false,   // every engraving is included in the price
    oneAdd: true,
    sizes: G.sizes,
    colors: HAIR,
    views: views || undefined,
    // MarketCenter's piece number for each place (the order Worker sends it as the engraving's spot).
    pieces: Object.keys(places).reduce(function (o, k) { o[k] = String(places[k].n); return o; }, {}),
    places: places,
    draw: draw
  };
})();
