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
    trunk: { id: 900000002, name: 'personalized hair-on leather trunk bag', label: 'Trunk bag', price: 185, mc: 'bolso-baul', accent: ['Smooth leather', 'smooth leather'],
      desc: 'The hair-on trunk bag with its braided strap and top handle, and its leather inside',
      pieces: [
        { key: 'handle', label: 'Handle', long: 'the top handle', w: 143.2, h: 14.7, area: { x: 18, y: 1.8, w: 107.2, h: 11.1 }, look: 'strap', lines: 1 },
        { key: 'inside', label: 'Inside', long: 'the leather inside the bag', w: 333.5, h: 395.6, area: { x: 97, y: 84, w: 139, h: 77 }, look: 'inside', lines: 1 }] },
    boho: { id: 900000003, name: 'personalized boho leather bag', label: 'Boho bag', price: 195, mc: 'bolso-boho',
      desc: 'The boho bag, with its leather tag folded over the top edge at the front',
      pieces: [{ key: 'tag', label: 'Tag', long: 'the leather tag', w: 70, h: 90.3, area: { x: 10, y: 62, w: 50, h: 21 }, look: 'tag' }] },
    halfmoon: { id: 900000004, name: 'personalized half-moon leather bag', label: 'Half-moon bag', price: 125, mc: 'bolso-media-luna',
      desc: 'The half-moon bag, from the front with its flap closed, and from the back',
      pieces: [
        { key: 'front', label: 'Flap', long: 'the front flap', w: 250, h: 168.3, area: { x: 76, y: 75, w: 98, h: 72 }, look: 'moon', n: 2 },
        { key: 'body', label: 'Body', long: 'the band along the bottom of the body', w: 250.5, h: 250.1, area: { x: 37, y: 180.5, w: 176, h: 29 }, look: 'moonbody', lines: 1, n: 1 }] },
    sleeve: { id: 900000006, name: 'personalized leather laptop sleeve', label: 'Laptop sleeve', price: 120, mc: 'estuche-de-portatil',
      desc: 'The leather laptop sleeve, closed with its flap, and its back',
      pieces: [{ key: 'front', label: 'Front', long: 'the front of the sleeve', w: 849, h: 353.7, area: { x: 554, y: 189, w: 191, h: 154 }, look: 'sleeve', lines: 2 }] },
    dopp: { id: 900000007, name: 'personalized leather dopp kit', label: 'Dopp kit', price: 95, mc: 'traveldopp', accent: ['Strap', 'strap'],
      desc: 'The dopp kit, seen from its side, its back and its end with the carry strap',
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
      desc: 'The leather card holder, closed: its flap side and its triangle side',
      pieces: [{ key: 'flap', label: 'Flap', long: 'the flap', w: 280.9, h: 99.5, area: { x: 197, y: 8.2, w: 71, h: 43.8 }, look: 'cards', lines: 1 }] },
    boxbag: { id: 900000010, name: 'personalized leather box bag', label: 'Box bag', price: 170, mc: 'maleta-retal-pequena',
      desc: 'The box bag: one of its leather squares and its round end',
      sizes: [
        { key: 'small', label: 'Small', ecwid: ['Small'], mc: 'maleta-retal-pequena', price: 170, summary: 'Small', end: 242, endArea: { x: 61, y: 61, w: 120, h: 120 } },
        { key: 'medium', label: 'Medium', ecwid: ['Medium'], mc: 'maleta-retal-mediana', price: 185, summary: 'Medium', end: 275, endArea: { x: 77.5, y: 77.5, w: 120, h: 120 } }],
      pieces: [
        { key: 'square', label: 'A square', long: 'one of the sewn squares', w: 125, h: 130.8, area: { x: 25, y: 10.4, w: 75, h: 110 }, look: 'square' },
        { key: 'end', label: 'Round end', long: 'the round end', w: 242, h: 242, area: { x: 61, y: 61, w: 120, h: 120 }, look: 'round' }] },
    tablet: { id: 900000011, name: 'personalized leather iPad case', label: 'Tablet case', price: 95, mc: 'estuche-de-ipad',
      desc: 'The front of the leather tablet case',
      pieces: [{ key: 'front', label: 'Front', long: 'the front of the case', w: 490, h: 275, area: { x: 270, y: 60, w: 200, h: 205 }, look: 'tablet' }] },
    mousepad: { id: 900000012, name: 'personalized leather mouse pad', label: 'Mouse pad', price: 50, mc: 'pad-mouse',
      desc: 'The leather mouse pad on a desk',
      pieces: [{ key: 'pad', label: 'Pad', long: 'the mouse pad', w: 250, h: 221.5, area: { x: 45, y: 83.5, w: 197, h: 132.5 }, look: 'pad' }] },
    valet: { id: 900000013, name: 'personalized leather valet box', label: 'Valet box', price: 50, mc: 'caja-multifuncional',
      desc: 'The leather valet box, seen from above',
      pieces: [{ key: 'base', label: 'Base', long: 'the base, inside the box', w: 250, h: 200, area: { x: 68, y: 36, w: 114, h: 128 }, look: 'valet' }] },
    envelope: { id: 900000014, name: 'personalized large leather envelope case', label: 'Envelope case', price: 80, mc: 'sobre-grande',
      desc: 'The large leather envelope case, closed',
      pieces: [{ key: 'front', label: 'Front', long: 'the front', w: 400, h: 427.8, area: { x: 122.5, y: 321, w: 155, h: 65 }, look: 'envelope', lines: 1 }] }
  };
  var G = GOODS[which];
  if (!G) return;
  // Hair-on cowhide (the bags that come in it; the engraving goes on their smooth leather parts). ecwid: the
  // name in products.json "colors", which the cart line carries.
  var HAIR = {
    // the workshop's three: "Oro Blanco" (white hair with gold leaf), "Vaca" (brown cow patches), "De colores"
    // (metallic drops of colour); pelo, spot and smudge paint them (hairSpots). On a hair-on bag the engraving goes on
    // its smooth tan leather (the tag, the strap), hence the tan engraving colour.
    hairwhite: { label: 'Hair-on white & gold', ecwid: 'Hair-on: white and gold', pelo: 'oro', hex: '#ECE6DB', hi: '#FBF8F2', edge: '#C4B9A7', spot: '#B98A2E', smudge: '#7E7469', engrave: '#3b170a' },
    haircow: { label: 'Hair-on brown & white', ecwid: 'Hair-on: brown and white', pelo: 'vaca', hex: '#EFE9DF', hi: '#FBF8F3', edge: '#C7BBA9', spot: '#7C4C27', smudge: '#9C7752', engrave: '#3b170a' },
    hairmulti: { label: 'Hair-on multicolor', ecwid: 'Hair-on: multicolor', pelo: 'colores', hex: '#EEEEEB', hi: '#FCFCFA', edge: '#C6C4C0', spot: '#C2408A', smudge: '#9AA6BC', engrave: '#3b170a' }
  };

  /* ---------- Assembled products: drawn finished, like the workshop's own designer ----------
     The dopp kit and the boho bag are drawn as the finished bag, from the workshop's own drawings (its designer's
     measurements, in mm), in views like its designer's: each view a window (mm) of a drawing. A place is a piece's
     engraving area where that piece sits in the drawing (at: the piece's top left corner, in the drawing's mm). */
  var TAN = { hex: '#b5592f', hi: '#c97a50', edge: '#5e2a14', engrave: '#3b170a' };
  function fx(v) { return (Math.round(v * 10) / 10).toString(); }
  function rnd(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  // A soft round blot (hair-on spots): n points around (x, y), each at rad × (1 ± jit / 2), joined by curves.
  function blob(r, x, y, rad, n, jit) {
    var pts = [], i, d;
    for (i = 0; i < n; i++) { var a = i / n * 2 * Math.PI, l = rad * (1 - jit / 2 + jit * r()); pts.push([x + Math.cos(a) * l, y + Math.sin(a) * l]); }
    function mid(p, q) { return fx((p[0] + q[0]) / 2) + ',' + fx((p[1] + q[1]) / 2); }
    d = 'M' + mid(pts[n - 1], pts[0]);
    for (i = 0; i < n; i++) d += 'Q' + fx(pts[i][0]) + ',' + fx(pts[i][1]) + ' ' + mid(pts[i], pts[(i + 1) % n]);
    return d + 'Z';
  }
  // Rounded box with its long sides a little bulged (a stuffed leather face).
  function pillow(x0, y0, x1, y1, r, bu) {
    var ym = (y0 + y1) / 2;
    return 'M' + fx(x0 + r) + ',' + fx(y0) + 'H' + fx(x1 - r) + 'Q' + fx(x1) + ',' + fx(y0) + ' ' + fx(x1) + ',' + fx(y0 + r) + 'Q' + fx(x1 + bu) + ',' + fx(ym) + ' ' + fx(x1) + ',' + fx(y1 - r) +
      'Q' + fx(x1) + ',' + fx(y1) + ' ' + fx(x1 - r) + ',' + fx(y1) + 'H' + fx(x0 + r) + 'Q' + fx(x0) + ',' + fx(y1) + ' ' + fx(x0) + ',' + fx(y1 - r) + 'Q' + fx(x0 - bu) + ',' + fx(ym) + ' ' + fx(x0) + ',' + fx(y0 + r) +
      'Q' + fx(x0) + ',' + fx(y0) + ' ' + fx(x0 + r) + ',' + fx(y0) + 'Z';
  }
  // The hair-on looks, as the workshop paints them: white hair with gold leaf (pelo 'oro'), brown cow patches ('vaca')
  // or drops of metallic colours ('colores'). b: the box to cover (mm), sc: their size.
  var DROPS = [['#D2369A', '#F79AD0'], ['#8A47C8', '#C9A0F2'], ['#3B6FD9', '#9DB8F7'], ['#D6A23A', '#F6DC8C'], ['#E57E2E', '#FFC48A'], ['#EE6FA8', '#FFC1DD'], ['#2FA9B6', '#93E3EA'], ['#B05BD6', '#E4B8F5']];
  function hairSpots(el, g, t, b, sc, gold) {
    var r, d = '', i;
    if (t.pelo === 'vaca') {
      r = rnd(211);
      var big = Math.max(b.w, b.h);
      for (i = 0; i < 11; i++) d += blob(r, b.x + r() * b.w, b.y + r() * b.h, big * (0.09 + r() * 0.11), 11, 0.9);
      for (i = 0; i < 22; i++) d += blob(r, b.x + r() * b.w, b.y + r() * b.h, big * (0.02 + r() * 0.045), 9, 0.8);
      el('path', { d: d, fill: t.spot }, g);
      return;
    }
    r = rnd(47);
    var smudge = '', flecks = '';
    if (t.pelo === 'oro') {
      for (i = 0; i < 46; i++) smudge += blob(r, b.x + r() * b.w, b.y + b.h * (0.35 + 0.65 * r()), sc * (3 + r() * 11), 7, 0.7);
      el('path', { d: smudge, fill: t.smudge, opacity: '.1' }, g);
      for (i = 0; i < 165; i++) {
        var x = b.x + r() * b.w, y = b.y + b.h * (i < 90 ? 0.38 * Math.pow(r(), 0.8) : r()), rad = sc * (2 + Math.pow(r(), 1.8) * 8.5);
        flecks += blob(r, x, y, rad, 7, 0.55);
        if (r() < 0.55) for (var j = 0, n = 1 + Math.floor(r() * 3); j < n; j++) { var a = r() * 2 * Math.PI, dd = rad * (1.4 + r() * 1.6); flecks += blob(r, x + Math.cos(a) * dd, y + Math.sin(a) * dd, sc * (0.4 + r() * 0.9), 5, 0.4); }
      }
      el('path', { d: flecks, fill: 'url(#' + gold + ')' }, g);
      return;
    }
    r = rnd(173);
    var by = DROPS.map(function () { return ''; }), lit = by.slice();
    for (i = 0; i < 190; i++) {
      var x2 = b.x + r() * b.w, y2 = b.y + b.h * Math.pow(r(), 1.15), rad2 = sc * (2.2 + Math.pow(r(), 1.5) * 5.5), c = Math.floor(r() * DROPS.length);
      by[c] += blob(r, x2, y2, rad2, 7, 0.35);
      lit[c] += blob(r, x2 - rad2 * 0.28, y2 - rad2 * 0.3, rad2 * 0.42, 5, 0.3);
    }
    DROPS.forEach(function (cc, k) { el('path', { d: by[k], fill: cc[0], opacity: '.9' }, g); el('path', { d: lit[k], fill: cc[1], opacity: '.65' }, g); });
  }

  // A drawing kit for one view: gradients, grain, shadows and metal, in the view's mm (the group is scaled).
  function kit(h, g, id, k) {
    var el = h.el, defs = el('defs', {}, g), n = 0;
    function grad(stops, x2, y2) {
      var gid = 'pd-' + id + '-g' + (n++), lg = el('linearGradient', { id: gid, x1: 0, y1: 0, x2: x2, y2: y2 }, defs);
      stops.forEach(function (s) { el('stop', { offset: s[0], 'stop-color': s[1], 'stop-opacity': s[2] == null ? 1 : s[2] }, lg); });
      return 'url(#' + gid + ')';
    }
    function radial(stops, cx, cy, r) {
      var gid = 'pd-' + id + '-g' + (n++), rg = el('radialGradient', { id: gid, cx: cx, cy: cy, r: r }, defs);
      stops.forEach(function (s) { el('stop', { offset: s[0], 'stop-color': s[1], 'stop-opacity': s[2] == null ? 1 : s[2] }, rg); });
      return 'url(#' + gid + ')';
    }
    function clip(d, rule) { var cid = 'pd-' + id + '-c' + (n++); el('path', { d: d, 'clip-rule': rule || 'nonzero' }, el('clipPath', { id: cid }, defs)); return 'url(#' + cid + ')'; }
    var grain = el('filter', { id: 'pd-' + id + '-grain', x: 0, y: 0, width: 1, height: 1 }, defs);
    el('feTurbulence', { type: 'fractalNoise', baseFrequency: (0.012 * k).toFixed(4) + ' ' + (0.03 * k).toFixed(4), numOctaves: 3, seed: 5, result: 'n' }, grain);
    el('feColorMatrix', { in: 'n', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .2 0', result: 'g' }, grain);
    el('feComposite', { in: 'g', in2: 'SourceAlpha', operator: 'in' }, grain);
    var K = {
      el: el, grainId: 'pd-' + id + '-grain', grad: grad, radial: radial, clip: clip,
      shadow: radial([[0, '#000', 0.28], [1, '#000', 0]], 0.5, 0.5, 0.5),
      metal: radial([[0, '#f4ead0'], [0.45, '#c9b48a'], [1, '#6e5a33']], 0.35, 0.32, 0.75),
      steel: grad([[0, '#e9e6e1'], [0.5, '#a7a39c'], [1, '#6c6862']], 1, 1),
      gold: radial([[0, '#FFF3C2'], [0.45, '#D6AA48'], [1, '#755519']], 0.35, 0.32, 0.75),
      silver: radial([[0, '#ffffff'], [0.45, '#c9c6c0'], [1, '#6c6862']], 0.35, 0.32, 0.75),
      // a leather shape: its fill, the grain, and the hair-on spots (b: their box, sc: their size)
      leather: function (d, fill, tone, b, sc, parent) {
        var p = parent || K.g;
        el('path', { d: d, fill: fill }, p);
        if (tone && tone.pelo) hairSpots(el, el('g', { 'clip-path': clip(d) }, p), tone, b, sc, K.gold.slice(5, -1));
        el('path', { d: d, fill: '#fff', filter: 'url(#' + K.grainId + ')', opacity: tone && tone.pelo ? '.35' : '.85' }, p);
      },
      rivet: function (x, y, r, parent, silver) {
        el('circle', { cx: fx(x + 0.3), cy: fx(y + 0.5), r: fx(r + 0.5), fill: '#000', opacity: '.32' }, parent || K.g);
        el('circle', { cx: fx(x), cy: fx(y), r: fx(r), fill: silver ? K.silver : K.metal, stroke: silver ? '#3A3631' : '#5A4214', 'stroke-opacity': '.6', 'stroke-width': '.3' }, parent || K.g);
      },
      goldRivet: function (x, y, r) {
        el('circle', { cx: fx(x + 0.3), cy: fx(y + 0.5), r: fx(r + 0.5), fill: '#000', opacity: '.32' }, K.g);
        el('circle', { cx: fx(x), cy: fx(y), r: fx(r), fill: K.gold, stroke: '#5A4214', 'stroke-opacity': '.6', 'stroke-width': '.3' }, K.g);
      },
      stitch: function (d, w, parent) { el('path', { d: d, fill: 'none', stroke: '#e9dccb', 'stroke-opacity': '.75', 'stroke-width': w || 0.55, 'stroke-dasharray': '1.6 1.2', 'stroke-linecap': 'round' }, parent || K.g); }
    };
    K.g = g;
    return K;
  }
  // The tone's light, base and dark (hair-on: the hair's own).
  function shades(t) { return [t.hi, t.hex, t.edge]; }

  /* The dopp kit (the workshop's "travel dopp": 21 × 9 × 9 cm). Its body piece (370 × 317 mm) wraps the bag: in the
     drawing it sits at (0, 0) and the side face shown is x 80 to 290, y 37.5 to 119.5 (its zip above, its round end
     below); the strap (225 × 25) comes out of the left end, loops round and its tip with 2 rivets lies on the face. */
  var TD = { x0: 80, x1: 290, y0: 37.5, y1: 119.5, E: 78, yc: 80.75, cw: 25, rem: [92, 110], tip: 122, flap: [62.9, 42.3], remEnd: [26, 71], remSide: 15 };
  var DOPP = (function () {
    var Hf = TD.y1 - TD.y0, L = 0.4 * TD.E, lid = 0.12 * TD.E, m = 0.05 * (TD.x1 - TD.x0), cy = TD.yc - TD.y0, ov = 0.06 * TD.E, me = 0.08 * TD.E;
    var side = { x0: TD.x0 - L - m, y0: TD.y0 - lid - m, x1: TD.x1 + m, y1: TD.y1 + 0.17 * TD.E };
    return {
      rh: 640, layout: 2,
      views: [
        { key: 'side', label: 'Side', win: side },
        { key: 'back', label: 'Back', win: { x0: TD.x0 - m, y0: side.y0, x1: TD.x1 + L + m, y1: side.y1 } },
        { key: 'strap', label: 'Strap', win: { x0: -ov - me, y0: -me, x1: TD.E + ov + me, y1: Hf + 0.15 * TD.E } }],
      // n: the workshop's piece; zone: its own zone on that piece (the back is zone z1 of the body piece, "Atrás").
      places: {
        body: { label: 'Front side', long: 'the front side of the bag', view: 0, area: { x: 118, y: 44, w: 134, h: 69 }, n: 1, lines: 2, start: 11 },
        back: { label: 'Back side', long: 'the back side of the bag', view: 1, area: { x: 118, y: 44, w: 134, h: 69 }, n: 1, zone: 'z1', lines: 2, start: 11 },
        strap: { label: 'Strap', long: 'the carry strap', view: 2, area: { x: TD.E / 2 - 112.5 + 75, y: cy - 12.5 + 2.5, w: 75, h: 20 }, n: 2, lines: 1, start: 10 }},
      // Hair-on bodies: the laser engraves only the smooth strap.
      off: function (t) { return t.pelo ? ['body', 'back'] : []; },
      ink: function (place) { return place === 'strap' ? 'straps' : 'main'; },
      art: function (K, g, v, t, s) {
        var el = K.el, pelo = !!t.pelo, b = shades(t), sb = shades(s), h2 = TD.cw / 2;
        var nb = K.grad([[0, b[0]], [0.35, b[1]], [0.85, b[1]], [1, b[2]]], 0, 1), nt = K.grad([[0, b[1]], [1, b[0]]], 0, 1);
        var nc = K.grad([[0, sb[0]], [0.45, sb[1]], [1, sb[2]]], 0, 1), nv = K.grad([[0, '#000', 0.42], [0.1, '#000', 0], [0.9, '#000', 0], [1, '#000', 0.42]], 1, 0);
        function strap(d, bx) {
          el('path', { d: d, fill: nc }, g);
          el('path', { d: d, fill: '#fff', filter: 'url(#' + K.grainId + ')', opacity: '.85' }, g);
          el('path', { d: d, fill: 'none', stroke: s.edge, 'stroke-width': '.7', 'stroke-linejoin': 'round' }, g);
        }
        function edge(d, w) { el('path', { d: d, fill: 'none', stroke: t.edge, 'stroke-opacity': pelo ? '.6' : '1', 'stroke-width': w || 0.8, 'stroke-linejoin': 'round' }, g); }
        function zipper(xa, ya, xb, yb, w) {
          var d = 'M' + fx(xa) + ',' + fx(ya) + 'L' + fx(xb) + ',' + fx(yb), o = w / 2 + 0.9, vert = xa === xb;
          el('path', { d: d, fill: 'none', stroke: pelo ? '#3a2f28' : t.edge, 'stroke-width': fx(w) }, g);
          el('path', { d: d, fill: 'none', stroke: '#D8D1C4', 'stroke-opacity': '.8', 'stroke-width': fx(w * 0.42), 'stroke-dasharray': '.55 .55' }, g);
          [-o, o].forEach(function (k) { K.stitch(vert ? 'M' + fx(xa + k) + ',' + fx(ya) + 'V' + fx(yb) : 'M' + fx(xa) + ',' + fx(ya + k) + 'H' + fx(xb)); });
        }
        function slider(x, y, w, deg) {
          el('rect', { x: fx(x - w / 2), y: fx(y - w * 0.55), width: fx(w), height: fx(w * 1.1), rx: fx(w * 0.3), fill: K.steel, stroke: '#3A3631', 'stroke-opacity': '.55', 'stroke-width': '.3' }, g);
          el('rect', { x: fx(x - w * 0.22), y: fx(y), width: fx(w * 0.44), height: fx(w * 2.2), rx: fx(w * 0.2), fill: K.steel, stroke: '#3A3631', 'stroke-opacity': '.55', 'stroke-width': '.3', transform: 'rotate(' + deg + ' ' + fx(x) + ' ' + fx(y) + ')' }, g);
        }
        if (v === 2) {
          // The strap's view: the bag's round end, its two side flaps meeting in a V with the zip running down
          // between them, 4 rivets, and the strap crossing it (its middle, where it's engraved, on the end).
          var E = TD.E, cyy = cy, r = 0.14 * E, face = pillow(0, 0, E, Hf, r, 0.02 * E), dx = TD.flap[0], dy = TD.flap[1], vTip = 0.6 + dy / dx * (E / 2);
          el('ellipse', { cx: fx(E / 2), cy: fx(Hf + 0.03 * E), rx: fx(E * 0.66), ry: fx(0.075 * E), fill: K.shadow }, g);
          el('path', { d: face, fill: '#000', opacity: '.22', transform: 'translate(1.2 2.4)' }, g);
          K.leather(face, nb, t, { x: 0, y: 0, w: E, h: Hf }, 0.7);
          var fc = el('g', { 'clip-path': K.clip(face) }, g);
          var left = 'M-1,-.4L' + fx(dx) + ',' + fx(dy + 0.6) + 'Q' + fx(E * 0.97) + ',' + fx(dy + 0.2 * Hf) + ' ' + fx(E + 1) + ',' + fx(0.92 * Hf) + 'V' + fx(Hf + 1) + 'H-1Z';
          var right = 'M' + fx(E + 1) + ',-.4L' + fx(E - dx) + ',' + fx(dy + 0.6) + 'Q' + fx(E * 0.03) + ',' + fx(dy + 0.2 * Hf) + ' -1,' + fx(0.92 * Hf) + 'V' + fx(Hf + 1) + 'H' + fx(E + 1) + 'Z';
          [left, right].forEach(function (d, i) {
            el('path', { d: d, fill: '#000', opacity: '.25', transform: 'translate(' + (i ? '.6' : '-.6') + ' 1.4)' }, fc);
            K.leather(d, nb, t, { x: 0, y: 0, w: E, h: Hf }, 0.7, fc);
            el('path', { d: d.replace(/V[^Z]*Z$/, ''), fill: 'none', stroke: t.edge, 'stroke-opacity': '.7', 'stroke-width': '.5' }, fc);
          });
          var zg = g; g = K.g = el('g', { 'clip-path': K.clip('M-1,-1H' + fx(E + 1) + 'V.6L' + fx(E / 2) + ',' + fx(vTip) + 'L-1,.6Z') }, zg);
          zipper(E / 2, -1, E / 2, vTip + 2, 0.075 * E);
          g = K.g = zg;
          el('path', { d: face, fill: nv, opacity: '.35' }, g);
          edge(face, 0.6);
          slider(E / 2, 0.08 * Hf, 0.055 * E, 0);
          TD.remEnd.forEach(function (y) { K.rivet(TD.remSide, y, 2.4); K.rivet(E - TD.remSide, y, 2.4); });
          var band = 'M' + fx(-ov) + ',' + fx(cyy - h2) + 'H' + fx(E + ov) + 'A' + fx(ov * 0.55) + ',' + fx(h2) + ' 0 0 1 ' + fx(E + ov) + ',' + fx(cyy + h2) + 'H' + fx(-ov) + 'A' + fx(ov * 0.55) + ',' + fx(h2) + ' 0 0 1 ' + fx(-ov) + ',' + fx(cyy - h2) + 'Z';
          el('path', { d: band, fill: '#000', opacity: '.3', transform: 'translate(.8 2.4)' }, g);
          strap(band);
          el('path', { d: 'M0,' + fx(cyy - h2 + 0.7) + 'H' + fx(E), stroke: s.hi, 'stroke-width': '.9', 'stroke-opacity': '.6' }, g);
          el('path', { d: band, fill: nv }, g);
          return;
        }
        // Side (v 0) and back (v 1, the same bag from the other side: mirrored, strap out of the right end).
        var x0 = TD.x0, x1 = TD.x1, y0 = TD.y0, y1 = TD.y1, yc = TD.yc, rr = 0.1 * Hf, k = 0.5 * rr, lx = x0 - L, root = g;
        if (v === 1) g = K.g = el('g', { transform: 'translate(' + (x0 + x1) + ' 0) scale(-1 1)' }, root);
        el('ellipse', { cx: fx((x0 + x1) / 2 - L * 0.3), cy: fx(y1 + 0.03 * TD.E), rx: fx((x1 - x0) * 0.6), ry: fx(0.075 * TD.E), fill: K.shadow }, g);
        function loop(dy) { return 'M' + fx(x0 + 2) + ',' + fx(yc - h2 + dy) + 'H' + fx(lx + h2) + 'A' + fx(h2) + ',' + fx(h2) + ' 0 0 0 ' + fx(lx + h2) + ',' + fx(yc + h2 + dy) + 'H' + fx(x0 + 2) + 'Z'; }
        var back = loop(0.24 * TD.cw), front = loop(0);
        el('path', { d: back, fill: s.edge }, g);
        el('path', { d: back, fill: '#000', opacity: '.2' }, g);
        strap(front);
        el('path', { d: front, fill: '#000', opacity: '.1' }, g);
        var cara = pillow(x0, y0, x1, y1, rr, 0.022 * Hf);
        var tapa = 'M' + fx(x0 + k) + ',' + fx(y0 + 1) + 'Q' + fx(x0 + k * 0.6) + ',' + fx(y0 - lid) + ' ' + fx(x0 + rr + k) + ',' + fx(y0 - lid) + 'H' + fx(x1 - rr - k) + 'Q' + fx(x1 - k * 0.6) + ',' + fx(y0 - lid) + ' ' + fx(x1 - k) + ',' + fx(y0 + 1) + 'Z';
        K.leather(tapa, nt, t, { x: x0, y: y0 - lid, w: x1 - x0, h: lid + 1 }, 0.84);
        el('path', { d: cara, fill: '#000', opacity: '.22', transform: 'translate(1.2 2.4)' }, g);
        K.leather(cara, nb, t, { x: x0, y: y0 - lid, w: x1 - x0, h: y1 - y0 + lid }, 0.84);
        el('path', { d: cara, fill: nv, opacity: '.5' }, g);
        el('path', { d: 'M' + fx(x0 + rr) + ',' + fx(y0 + 0.7) + 'H' + fx(x1 - rr), stroke: '#fff', 'stroke-opacity': '.35', 'stroke-width': '1.1' }, g);
        edge(cara, 0.9); edge(tapa, 0.6);
        zipper(x0 + rr + k, y0 - lid * 0.55, x1 - rr - k, y0 - lid * 0.55, 0.34 * lid);
        slider(x0 + rr * 0.8, y0 - lid * 0.55, 0.42 * lid, 35);
        var tab = 'M' + fx(x0 - 1.5) + ',' + fx(yc - h2) + 'H' + fx(TD.tip - h2) + 'A' + fx(h2) + ',' + fx(h2) + ' 0 0 1 ' + fx(TD.tip - h2) + ',' + fx(yc + h2) + 'H' + fx(x0 - 1.5) + 'Z';
        el('path', { d: tab, fill: '#000', opacity: '.3', transform: 'translate(.8 1.6)' }, g);
        strap(tab);
        TD.rem.forEach(function (x) { K.rivet(x, yc, 2.4); });
        g = K.g = root;
      }
    };
  })();

  /* The boho bag (40 cm wide at the bottom, 35 at the top, 34 tall, its handle rising 30 cm), in mm from the bag's
     centre (x) and its top line (y, down). Its tag (70 × 90.3) is folded over the edge of the mouth, at the front in
     the middle: the part below the fold, with the engraving, hangs outside. Views: the whole bag, and the tag up close
     (the same drawing). The underside of the handle is grey suede. */
  var BOHO = { bottom: 400, top: 350, tall: 340, handle: 300, handleBase: 90, handleTop: 42, narrows: 90, mouth: 45, mouthBack: 12, tagW: 70, tagH: 90.3, foldSide: 53.9, foldMid: 58.8 };
  var BOHO_DRAW = (function () {
    var A0 = BOHO.bottom / 2, m = 0.055 * BOHO.bottom, rh = 1100;
    var all = { x0: -A0 - m, y0: -BOHO.handle - m, x1: A0 + m, y1: BOHO.tall + 1.6 * m };
    // the close-up: 2.2 × the tag's width, as tall as the region's shape, with the tag's visible part a bit above the middle
    var cw = 2.2 * BOHO.tagW, ch = cw * rh / 1000, cx = 0, cyy = BOHO.mouth + (BOHO.tagH - BOHO.foldMid) / 2;
    var at = { x: -BOHO.tagW / 2, y: BOHO.mouth - BOHO.foldMid };
    return {
      rh: rh, layout: 2, shared: true,
      views: [
        { key: 'bag', label: 'The bag', win: all },
        { key: 'tag', label: 'The tag', win: { x0: cx - cw / 2, y0: cyy - 0.45 * ch, x1: cx + cw / 2, y1: cyy + 0.55 * ch }, zoom: true }],
      places: { tag: { label: 'Tag', long: 'the leather tag', area: { x: at.x + 10, y: at.y + 62, w: 50, h: 21 }, n: 1, lines: 1, start: 12 } },
      art: function (K, g, v, t) {
        var el = K.el, pelo = !!t.pelo, b = shades(t), A1 = BOHO.top / 2, H = BOHO.tall, T = BOHO.handle, ib = A1 - BOHO.handleBase;
        var bo = BOHO.mouth, ba = BOHO.mouthBack, r = 26, bulge = 7, i;
        // the handle: its centre line, an arc with nearly straight legs, from one side of the body to the other, narrowing
        var w0 = BOHO.handleBase, w1 = BOHO.handleTop, la = A1 - w0 / 2, c = [], d0 = [0];
        for (i = 0; i <= 160; i++) {
          var u = i / 160, cs = Math.cos(Math.PI * u), sn = Math.sin(Math.PI * u);
          c.push([-la * Math.sign(cs) * Math.pow(Math.abs(cs), 0.8), -(T - w1 / 2) * Math.pow(sn, 0.8)]);
          if (i) d0.push(d0[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]));
        }
        var len = d0[d0.length - 1], O = [], I = [];
        c.forEach(function (q, i2) {
          var a = c[Math.max(0, i2 - 1)], bb = c[Math.min(c.length - 1, i2 + 1)], tx = bb[0] - a[0], ty = bb[1] - a[1], l = Math.hypot(tx, ty) || 1, nx = ty / l, ny = -tx / l;
          var hw = (w1 + (w0 - w1) * Math.pow(Math.max(0, 1 - Math.min(d0[i2], len - d0[i2]) / BOHO.narrows), 1.6)) / 2;
          O.push([q[0] + nx * hw, q[1] + ny * hw]); I.push([q[0] - nx * hw, q[1] - ny * hw]);
        });
        function line(pts) { return pts.map(function (q) { return fx(q[0]) + ',' + fx(q[1]); }).join('L'); }
        var outer = 'M' + fx(-A0) + ',' + fx(H - r) + 'L' + line(O) + 'L' + fx(A0) + ',' + fx(H - r) + 'Q' + fx(A0) + ',' + fx(H) + ' ' + fx(A0 - r) + ',' + fx(H + bulge * 0.4) +
          'Q0,' + fx(H + bulge) + ' ' + fx(-A0 + r) + ',' + fx(H + bulge * 0.4) + 'Q' + fx(-A0) + ',' + fx(H) + ' ' + fx(-A0) + ',' + fx(H - r) + 'Z';
        var mouth = 'C' + fx(-ib + 6) + ',' + fx(0.6 * bo) + ' ' + fx(-0.45 * ib) + ',' + fx(bo) + ' 0,' + fx(bo) + 'C' + fx(0.45 * ib) + ',' + fx(bo) + ' ' + fx(ib - 6) + ',' + fx(0.6 * bo) + ' ' + fx(ib) + ',0';
        var hole = 'M' + fx(-ib) + ',0' + mouth + 'L' + line(I.slice().reverse()) + 'Z', body = outer + hole;
        el('ellipse', { cx: 0, cy: fx(H + bulge * 0.7), rx: fx(A0 * 1.12), ry: 12, fill: K.shadow }, g);
        // through the mouth: the inside of the back
        var inside = 'M' + fx(-ib) + ',0' + mouth + 'C' + fx(ib - 6) + ',' + fx(0.6 * ba) + ' ' + fx(0.45 * ib) + ',' + fx(ba) + ' 0,' + fx(ba) + 'C' + fx(-0.45 * ib) + ',' + fx(ba) + ' ' + fx(-ib + 6) + ',' + fx(0.6 * ba) + ' ' + fx(-ib) + ',0Z';
        el('path', { d: inside, fill: K.grad([[0, '#9A938B'], [0.55, '#5E5751'], [1, '#2E2925']], 0, 1) }, g);
        el('path', { d: inside, fill: 'none', stroke: '#2E2925', 'stroke-opacity': '.5', 'stroke-width': '.7', 'stroke-linejoin': 'round' }, g);
        // the suede underside of the handle, showing along its inner edge
        var handleIn = 'M' + line(I);
        el('path', { d: handleIn, fill: 'none', stroke: '#000', 'stroke-opacity': '.18', 'stroke-width': 15, 'stroke-linecap': 'round', transform: 'translate(1.5 2)' }, g);
        el('path', { d: handleIn, fill: 'none', stroke: '#8E877F', 'stroke-width': 14, 'stroke-linecap': 'round' }, g);
        // the bag: its leather (or hair), light and shade, the edge of the mouth and its outline
        el('path', { d: body, fill: '#000', opacity: '.22', 'fill-rule': 'evenodd', transform: 'translate(1.6 3)' }, g);
        var hb = K.grad([[0, b[2]], [0.12, b[1]], [0.34, b[0]], [0.64, b[1]], [0.9, b[1]], [1, b[2]]], 1, 0);
        var bg = el('g', { 'clip-path': K.clip(body, 'evenodd') }, g);
        el('rect', { x: -A0 - 2, y: -T - 2, width: 2 * A0 + 4, height: T + H + bulge + 4, fill: hb }, bg);
        if (pelo) { hairSpots(el, bg, t, { x: -A0, y: -10, w: 2 * A0, h: H + bulge + 10 }, 1, K.gold.slice(5, -1)); hairSpots(el, bg, t, { x: -A1, y: -T, w: 2 * A1, h: T }, 1, K.gold.slice(5, -1)); }
        el('rect', { x: -A0 - 2, y: -T - 2, width: 2 * A0 + 4, height: T + H + bulge + 4, fill: '#fff', filter: 'url(#' + K.grainId + ')', opacity: pelo ? '.3' : '.85' }, bg);
        el('rect', { x: -A0 - 2, y: -T - 2, width: 2 * A0 + 4, height: T + H + bulge + 4, fill: K.grad([[0, '#fff', 0.06], [0.5, '#000', 0], [1, '#000', 0.26]], 0, 1) }, bg);
        el('path', { d: 'M' + fx(-ib) + ',0' + mouth, fill: 'none', stroke: pelo ? '#fff' : t.hi, 'stroke-opacity': '.6', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, g);
        el('path', { d: body, fill: 'none', stroke: t.edge, 'stroke-opacity': pelo ? '.45' : '.9', 'stroke-width': '.9', 'stroke-linejoin': 'round' }, g);
        // the tag (smooth leather: on a hair-on bag, tan): below the fold, its shadow on the bag, the fold riding the edge
        var tt = pelo ? TAN : t, W = BOHO.tagW, Hh = BOHO.tagH, re = 7, yl = BOHO.foldSide, yc = BOHO.foldMid, canto = 1.4;
        var tag = 'M' + re + ',0H' + (W - re) + 'Q' + W + ',0 ' + W + ',' + re + 'V' + fx(Hh - re) + 'Q' + W + ',' + Hh + ' ' + (W - re) + ',' + Hh + 'H' + re + 'Q0,' + Hh + ' 0,' + fx(Hh - re) + 'V' + re + 'Q0,0 ' + re + ',0Z';
        var fold = 'M0,' + yl + 'Q' + (W / 2) + ',' + fx(2 * yc - yl) + ' ' + W + ',' + yl;
        var tg = el('g', { transform: 'translate(' + fx(at.x) + ' ' + fx(at.y) + ')' }, g);
        el('path', { d: tag, fill: '#000', opacity: '.26', transform: 'translate(.8 2.2)', 'clip-path': K.clip('M-2,' + yl + 'Q' + (W / 2) + ',' + fx(2 * yc - yl) + ' ' + (W + 2) + ',' + yl + 'V' + (Hh + 8) + 'H-2Z') }, tg);
        var seen = el('g', { 'clip-path': K.clip('M-2,' + fx(yl - canto) + 'Q' + (W / 2) + ',' + fx(2 * yc - yl - canto) + ' ' + (W + 2) + ',' + fx(yl - canto) + 'V' + (Hh + 8) + 'H-2Z') }, tg);
        K.leather(tag, K.grad([[0, tt.hi], [0.45, tt.hex], [1, tt.edge]], 0.5, 1), null, null, 1, seen);
        el('path', { d: tag, fill: 'none', stroke: tt.edge, 'stroke-width': '.7', 'stroke-linejoin': 'round' }, seen);
        el('path', { d: fold, fill: 'none', stroke: '#000', 'stroke-opacity': '.3', 'stroke-width': '.7', transform: 'translate(0 .7)' }, seen);
        el('path', { d: fold, fill: 'none', stroke: tt.hi, 'stroke-opacity': '.7', 'stroke-width': 1.1, transform: 'translate(0 ' + (-canto / 2) + ')' }, seen);
        el('path', { d: fold, fill: 'none', stroke: tt.edge, 'stroke-width': '.6', transform: 'translate(0 ' + (-canto) + ')' }, seen);
      }
    };
  })();

  /* The trunk bag (always hair-on: the workshop's "soloPeludo"), seen from the front and a little from above: its
     body (front 158.8 × 74 mm, lid and flap, in the hair) with the round smooth sides, the turn clasp, the braided strap
     on its gold hooks, and the smooth handle on the lid (piece 1, engraved). Inside (piece 2, the smooth lining, read
     the right way up): the lid open behind, engraved inside it (zone z1), and the floor (its main area). */
  var BAUL_DRAW = (function () {
    var W = 158.8, top = 98 * 0.5, front = 74 * 0.866, flap = 53.6 * 0.866, e = 1.5, at = { x: (W - 143.2) / 2, y: top / 2 - 14.7 / 2 - 3 };
    var side = { r: 37.1 / 2, rx: 6.5, cy: top + 0.42 * front, xs: [-e - 1.4, W + e + 1.4] }, m = 0.1 * W;
    var rr = 4.2, ry = side.cy - side.r - rr * 0.35, sw = 0.095 * W, rise = 0.95 * W;
    var tw = sw * 0.8, hw = tw / 2, hl = hw * 17 / 8, th = tw * 1.3, hy1 = ry + rr * 0.55, hy0 = hy1 - hl, eyeY1 = hy0 - hw * 0.3, eyeY0 = eyeY1 - hw * 0.75;
    var tab = { y0: eyeY0 + hw * 0.75 * 0.55 - th, y1: eyeY0 + hw * 0.75 * 0.55 }, base = tab.y0;
    // inside: the lining strip 158.8 wide (x 87.3 to 246.1 of the piece): lid 241 to 395.6 (shown open, at the top), floor 74 to 171
    var Wi = 158.8, band = 8, lid = 395.6 - 241, floor0 = lid + band, floor1 = floor0 + 171 - 74, rim = 8, mi = 0.08 * Wi;
    function flip(a, aty) { return { x: -87.4 + 333.5 - a.x - a.w, y: aty + 395.6 - a.y - a.h, w: a.w, h: a.h }; }
    return {
      rh: 1000, layout: 2,
      views: [
        { key: 'outside', label: 'With its handle', win: { x0: side.xs[0] - sw * 0.75 - m, y0: base - rise - sw * 0.75 - m, x1: side.xs[1] + sw * 0.75 + m, y1: top + front + m } },
        { key: 'inside', label: 'Inside', win: { x0: -rim - mi, y0: -mi, x1: Wi + rim + mi, y1: floor1 + rim + mi } }],
      places: {
        handle: { label: 'Handle', long: 'the top handle', view: 0, area: { x: at.x + 18, y: at.y + 1.8, w: 107.2, h: 11.1 }, n: 1, lines: 1, start: 7 },
        inside: { label: 'Inside', long: 'the leather inside the bag', view: 1, area: flip({ x: 97, y: 84, w: 139, h: 77 }, floor0 - (395.6 - 171)), n: 2, lines: 1, start: 12 },
        lid: { label: 'Inside the lid', long: 'the inside of the lid', view: 1, area: flip({ x: 102, y: 304, w: 129, h: 66 }, 0), n: 2, zone: 'z1', lines: 1, start: 12 }},
      ink: function () { return 'straps'; },
      art: function (K, g, v, t, s) {
        var el = K.el, b = shades(t), sb = shades(s), sc = W / 250;
        function rrect(x0, y0, x1, y1, a, c) {
          return 'M' + fx(x0 + a) + ',' + fx(y0) + 'H' + fx(x1 - a) + 'Q' + fx(x1) + ',' + fx(y0) + ' ' + fx(x1) + ',' + fx(y0 + a) + 'V' + fx(y1 - c) + 'Q' + fx(x1) + ',' + fx(y1) + ' ' + fx(x1 - c) + ',' + fx(y1) +
            'H' + fx(x0 + c) + 'Q' + fx(x0) + ',' + fx(y1) + ' ' + fx(x0) + ',' + fx(y1 - c) + 'V' + fx(y0 + a) + 'Q' + fx(x0) + ',' + fx(y0) + ' ' + fx(x0 + a) + ',' + fx(y0) + 'Z';
        }
        var smooth = K.grad([[0, sb[0]], [0.4, sb[1]], [1, sb[2]]], 0.6, 1);
        function liso(d, fill) { K.leather(d, fill || smooth, null); el('path', { d: d, fill: 'none', stroke: s.edge, 'stroke-width': '.8', 'stroke-linejoin': 'round' }, K.g); }
        function goldRivet(x, y, r) {
          el('circle', { cx: fx(x + 0.3), cy: fx(y + 0.5), r: fx(r + 0.5), fill: '#000', opacity: '.32' }, g);
          el('circle', { cx: fx(x), cy: fx(y), r: fx(r), fill: K.gold, stroke: '#5A4214', 'stroke-opacity': '.6', 'stroke-width': '.3' }, g);
        }
        if (v === 1) {
          // Inside: the hair-on rim of the body round the mouth, the lid open behind (hair outside, smooth lining
          // inside, with the handle's two rivets through it and the clasp plate near its tip) and the smooth floor.
          var R = 0.3 * Wi, ee = 1.6;
          el('ellipse', { cx: fx(Wi / 2), cy: fx(floor1 + rim), rx: fx(Wi * 0.62), ry: fx(0.04 * Wi), fill: K.shadow }, g);
          var body = rrect(-rim, lid - band * 0.4, Wi + rim, floor1 + rim, rim, 1.6 * rim);
          el('path', { d: body, fill: '#000', opacity: '.22', transform: 'translate(1.2 2.4)' }, g);
          K.leather(body, K.grad([[0, b[0]], [0.45, b[1]], [1, b[2]]], 0.6, 1), t, { x: -rim, y: lid - band, w: Wi + 2 * rim, h: floor1 - lid + 2 * rim }, sc);
          el('path', { d: body, fill: 'none', stroke: t.edge, 'stroke-width': '.8' }, g);
          var outer = rrect(-ee, -ee, Wi + ee, lid + 0.5, R + ee, 0), inner = rrect(0, 0, Wi, lid, R, 0);
          el('path', { d: outer, fill: '#000', opacity: '.25', transform: 'translate(1 2)' }, g);
          K.leather(outer, K.grad([[0, b[0]], [0.45, b[1]], [1, b[2]]], 0.6, 1), t, { x: -ee, y: -ee, w: Wi + 2 * ee, h: lid + ee }, sc);
          liso(inner);
          el('rect', { x: 0, y: fx(lid - 5), width: fx(Wi), height: 5, fill: '#000', opacity: '.16' }, g);
          [[246.1 - 113.8, 395.6 - 296.4], [246.1 - 219.7, 395.6 - 296.4]].forEach(function (q) { goldRivet(q[0], q[1], 2); });
          var cx = 246.1 - 166.8, cy = 395.6 - 382.8;
          el('rect', { x: fx(cx - 8), y: fx(cy - 4.5), width: 16, height: 9, rx: 1.6, fill: K.gold, stroke: '#5A4214', 'stroke-opacity': '.6', 'stroke-width': '.35' }, g);
          [-1, 1].forEach(function (k) { goldRivet(cx + k * 5.4, cy, 1.3); });
          var floor = rrect(0, floor0, Wi, floor1, 3, 3);
          liso(floor);
          el('path', { d: floor, fill: K.grad([[0, '#000', 0.42], [0.22, '#000', 0.08], [0.8, '#000', 0], [1, '#000', 0.18]], 0, 1) }, g);
          el('path', { d: floor, fill: K.grad([[0, '#000', 0.3], [0.12, '#000', 0], [0.88, '#000', 0], [1, '#000', 0.3]], 1, 0) }, g);
          return;
        }
        var r = 7, R2 = 20, y1 = top + front, fy = top + flap;
        el('ellipse', { cx: fx(W / 2), cy: fx(y1 + 0.01 * W), rx: fx(W * 0.62), ry: fx(0.045 * W), fill: K.shadow }, g);
        // the round smooth sides, seen edge-on
        side.xs.forEach(function (x, i) {
          var d = 'M' + fx(x) + ',' + fx(side.cy - side.r) + 'A' + side.rx + ',' + fx(side.r) + ' 0 1 ' + (i ? 1 : 0) + ' ' + fx(x) + ',' + fx(side.cy + side.r) + 'A' + fx(side.rx * 0.35) + ',' + fx(side.r) + ' 0 1 ' + (i ? 1 : 0) + ' ' + fx(x) + ',' + fx(side.cy - side.r) + 'Z';
          el('path', { d: d, fill: '#000', opacity: '.25', transform: 'translate(.8 1.6)' }, g);
          liso(d, K.grad([[0, sb[2]], [0.5, sb[1]], [1, sb[2]]], 1, 0));
        });
        // the body in the hair: the front, the lid on top and its flap down the front
        var cara = 'M0,' + fx(top) + 'H' + fx(W) + 'V' + fx(y1 - r) + 'Q' + fx(W) + ',' + fx(y1) + ' ' + fx(W - r) + ',' + fx(y1) + 'H' + r + 'Q0,' + fx(y1) + ' 0,' + fx(y1 - r) + 'Z';
        var k = 0.05 * W, lidD = 'M' + fx(-e + k) + ',2Q' + fx(-e + k) + ',0 ' + fx(k + 2) + ',0H' + fx(W - k - 2) + 'Q' + fx(W + e - k) + ',0 ' + fx(W + e - k) + ',2L' + fx(W + e) + ',' + fx(top) + 'H' + fx(-e) + 'Z';
        var sol = 'M' + fx(-e) + ',' + fx(top) + 'H' + fx(W + e) + 'V' + fx(fy - R2) + 'Q' + fx(W + e) + ',' + fx(fy) + ' ' + fx(W + e - R2) + ',' + fx(fy) + 'H' + fx(R2 - e) + 'Q' + fx(-e) + ',' + fx(fy) + ' ' + fx(-e) + ',' + fx(fy - R2) + 'Z';
        var hair = K.grad([[0, b[0]], [0.4, b[1]], [1, b[2]]], 0.6, 1), box = { x: -e, y: 0, w: W + 2 * e, h: y1 };
        el('path', { d: cara, fill: '#000', opacity: '.22', transform: 'translate(1.2 2.4)' }, g);
        K.leather(cara, hair, t, box, sc);
        el('path', { d: cara, fill: '#000', opacity: '.06' }, g);
        K.leather(lidD, K.grad([[0, b[0]], [1, b[1]]], 0, 1), t, box, sc);
        el('path', { d: sol, fill: '#000', opacity: '.3', transform: 'translate(.8 2.2)' }, g);
        K.leather(sol, hair, t, box, sc);
        [cara, lidD].forEach(function (d) { el('path', { d: d, fill: 'none', stroke: t.edge, 'stroke-opacity': '.7', 'stroke-width': '.8', 'stroke-linejoin': 'round' }, g); });
        // the smooth lining showing at the edge of the flap
        var rimD = 'M' + fx(W + e) + ',' + fx(top) + 'V' + fx(fy - R2) + 'Q' + fx(W + e) + ',' + fx(fy) + ' ' + fx(W + e - R2) + ',' + fx(fy) + 'H' + fx(R2 - e) + 'Q' + fx(-e) + ',' + fx(fy) + ' ' + fx(-e) + ',' + fx(fy - R2) + 'V' + fx(top);
        el('path', { d: rimD, fill: 'none', stroke: s.hex, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }, g);
        el('path', { d: rimD, fill: 'none', stroke: s.edge, 'stroke-width': '.6' }, g);
        // the braided strap, ring to ring over the bag, on its gold hooks
        var pts = [];
        for (var i = 0; i <= 120; i++) {
          var u = i / 120, cs = Math.cos(Math.PI * u), sn = Math.sin(Math.PI * u);
          pts.push(fx((side.xs[0] + side.xs[1]) / 2 - (side.xs[1] - side.xs[0]) / 2 * Math.sign(cs) * Math.pow(Math.abs(cs), 0.8)) + ',' + fx(base - rise * Math.pow(sn, 0.8)));
        }
        var arc = 'M' + pts.join('L');
        el('path', { d: arc, fill: 'none', stroke: '#000', 'stroke-opacity': '.25', 'stroke-width': fx(sw), transform: 'translate(1 2.5)' }, g);
        el('path', { d: arc, fill: 'none', stroke: s.edge, 'stroke-width': fx(sw) }, g);
        // (its links: blocks of smooth leather and of the hair, as in the workshop's photos)
        var L = sw * 0.62;
        el('path', { d: arc, fill: 'none', stroke: s.hex, 'stroke-width': fx(sw * 0.86) }, g);
        el('path', { d: arc, fill: 'none', stroke: t.hex, 'stroke-width': fx(sw * 0.86), 'stroke-dasharray': fx(5 * L) + ' ' + fx(5 * L), 'stroke-dashoffset': fx(2.5 * L) }, g);
        if (t.pelo !== 'vaca') el('path', { d: arc, fill: 'none', stroke: t.pelo === 'oro' ? '#D6AA48' : '#8A47C8', 'stroke-opacity': '.55', 'stroke-width': fx(sw * 0.25), 'stroke-dasharray': fx(0.4) + ' ' + fx(L * 1.3), 'stroke-linecap': 'round' }, g);
        else el('path', { d: arc, fill: 'none', stroke: t.spot, 'stroke-width': fx(sw * 0.86), 'stroke-dasharray': fx(2 * L) + ' ' + fx(8 * L), 'stroke-dashoffset': fx(1.5 * L) }, g);
        el('path', { d: arc, fill: 'none', stroke: '#000', 'stroke-opacity': '.45', 'stroke-width': fx(sw * 0.86), 'stroke-dasharray': '.7 ' + fx(L - 0.7) }, g);
        el('path', { d: arc, fill: 'none', stroke: s.hi, 'stroke-opacity': '.45', 'stroke-width': fx(sw * 0.12), transform: 'translate(0 ' + fx(-sw * 0.25) + ')' }, g);
        side.xs.forEach(function (x) {
          var tabD = rrect(x - tw / 2, tab.y0 - 2, x + tw / 2, tab.y1, 1.5, 2.5);
          liso(tabD);
          goldRivet(x, (tab.y0 + tab.y1) / 2, 1.3);
          el('rect', { x: fx(x - hw * 0.43), y: fx(eyeY0), width: fx(hw * 0.86), height: fx(eyeY1 - eyeY0), rx: 1.2, fill: 'none', stroke: K.gold, 'stroke-width': 1.3 }, g);
          el('path', { d: 'M' + fx(x - hw * 0.3) + ',' + fx(hy0) + 'L' + fx(x - hw / 2) + ',' + fx(hy1 - hw / 2) + 'A' + fx(hw / 2) + ',' + fx(hw / 2) + ' 0 0 0 ' + fx(x + hw / 2) + ',' + fx(hy1 - hw / 2) + 'L' + fx(x + hw * 0.3) + ',' + fx(hy0) + 'Z',
            fill: K.gold, stroke: '#5A4214', 'stroke-opacity': '.6', 'stroke-width': '.3' }, g);
          el('circle', { cx: fx(x), cy: fx(ry), r: rr, fill: 'none', stroke: K.gold, 'stroke-width': 1.4 }, g);
        });
        // the gold turn clasp under the edge of the flap
        var cw = 15, ch = 11, cy0 = fy - 3.5;
        el('rect', { x: fx(W / 2 - cw / 2 + 0.5), y: fx(cy0 + 1.2), width: cw, height: ch, rx: 1.5, fill: '#000', opacity: '.3' }, g);
        el('rect', { x: fx(W / 2 - cw / 2), y: fx(cy0), width: cw, height: ch, rx: 1.5, fill: K.gold, stroke: '#5A4214', 'stroke-opacity': '.6', 'stroke-width': '.35' }, g);
        el('rect', { x: fx(W / 2 - 3.2), y: fx(cy0 + ch * 0.3), width: 6.4, height: fx(ch * 0.5), rx: 1.2, fill: K.metal, stroke: '#5A4214', 'stroke-opacity': '.7', 'stroke-width': '.3' }, g);
        // the handle on the lid (raised: its shadow falls lower), smooth, with its two gold rivets
        var hd = rrect(at.x, at.y, at.x + 143.2, at.y + 14.7, 7.35, 7.35);
        el('path', { d: hd, fill: '#000', opacity: '.22', transform: 'translate(1 5)' }, g);
        liso(hd);
        [9.7, 133.5].forEach(function (x) { goldRivet(at.x + x, at.y + 7.35, 2); });
      }
    };
  })();

  /* ---------- More of the workshop's assembled views ---------- */
  function lisoOf(t) { return t.pelo ? TAN : t; }   // the smooth leather of a hair-on piece
  function snapAt(K, x, y, r) {
    K.rivet(x, y, r, null, true);
    K.el('circle', { cx: fx(x), cy: fx(y), r: fx(r * 0.56), fill: 'none', stroke: '#fff', 'stroke-opacity': '.4', 'stroke-width': '.35' }, K.g);
  }
  function rrect(x0, y0, x1, y1, a, c) {
    return 'M' + fx(x0 + a) + ',' + fx(y0) + 'H' + fx(x1 - a) + 'Q' + fx(x1) + ',' + fx(y0) + ' ' + fx(x1) + ',' + fx(y0 + a) + 'V' + fx(y1 - c) + 'Q' + fx(x1) + ',' + fx(y1) + ' ' + fx(x1 - c) + ',' + fx(y1) +
      'H' + fx(x0 + c) + 'Q' + fx(x0) + ',' + fx(y1) + ' ' + fx(x0) + ',' + fx(y1 - c) + 'V' + fx(y0 + a) + 'Q' + fx(x0) + ',' + fx(y0) + ' ' + fx(x0 + a) + ',' + fx(y0) + 'Z';
  }
  function ptsD(pts) { return 'M' + pts.map(function (v) { return fx(v[0]) + ',' + fx(v[1]); }).join('L') + 'Z'; }
  // A leather shape with its fill (light to dark), grain, sheen and edge; tone: its leather (hair-on: with its spots).
  function hide(K, d, tone, b, sc, parent) {
    var p = parent || K.g, sh = shades(tone);
    K.el('path', { d: d, fill: '#000', opacity: '.22', transform: 'translate(1.2 2.4)' }, p);
    K.leather(d, K.grad([[0, sh[0]], [0.35, sh[1]], [0.8, sh[1]], [1, sh[2]]], 0.7, 1), tone, b, sc, p);
    K.el('path', { d: d, fill: K.grad([[0, '#fff', 0.06], [0.55, '#000', 0], [1, '#000', 0.2]], 0, 1) }, p);
    K.el('path', { d: d, fill: 'none', stroke: tone.edge, 'stroke-opacity': tone.pelo ? '.6' : '1', 'stroke-width': '.8', 'stroke-linejoin': 'round' }, p);
  }
  function toneStitch(K, d, tone) {
    K.el('path', { d: d, fill: 'none', stroke: tone.pelo ? '#d9d2c4' : tone.hi, 'stroke-opacity': '.85', 'stroke-width': '.8', 'stroke-dasharray': '3.4 2.6', 'stroke-linecap': 'round' }, K.g);
  }
  // The braided strap on its gold hooks (the trunk bag's, the half-moon's): from ring to ring over the bag. xs: the
  // rings' x, ry: their y, rr: their radius, sw: the strap's width, rise: how high it goes.
  function braidedStrap(K, xs, ry, rr, sw, rise, hair, liso) {
    var el = K.el, g = K.g, tw = sw * 0.8, hw = tw / 2, hl = hw * 17 / 8, th = tw * 1.3, hy1 = ry + rr * 0.55, hy0 = hy1 - hl, eyeY1 = hy0 - hw * 0.3, eyeY0 = eyeY1 - hw * 0.75;
    var tab = { y0: eyeY0 + hw * 0.75 * 0.55 - th, y1: eyeY0 + hw * 0.75 * 0.55 }, base = tab.y0, pts = [];
    for (var i = 0; i <= 120; i++) {
      var u = i / 120, cs = Math.cos(Math.PI * u), sn = Math.sin(Math.PI * u);
      pts.push(fx((xs[0] + xs[1]) / 2 - (xs[1] - xs[0]) / 2 * Math.sign(cs) * Math.pow(Math.abs(cs), 0.8)) + ',' + fx(base - rise * Math.pow(sn, 0.8)));
    }
    var arc = 'M' + pts.join('L'), L = sw * 0.62;
    el('path', { d: arc, fill: 'none', stroke: '#000', 'stroke-opacity': '.25', 'stroke-width': fx(sw), transform: 'translate(1 2.5)' }, g);
    el('path', { d: arc, fill: 'none', stroke: liso.edge, 'stroke-width': fx(sw) }, g);
    // (its links: blocks of smooth leather and of the hair, as in the workshop's photos)
    el('path', { d: arc, fill: 'none', stroke: liso.hex, 'stroke-width': fx(sw * 0.86) }, g);
    if (hair && hair.pelo) {
      el('path', { d: arc, fill: 'none', stroke: hair.hex, 'stroke-width': fx(sw * 0.86), 'stroke-dasharray': fx(5 * L) + ' ' + fx(5 * L), 'stroke-dashoffset': fx(2.5 * L) }, g);
      if (hair.pelo !== 'vaca') el('path', { d: arc, fill: 'none', stroke: hair.pelo === 'oro' ? '#D6AA48' : '#8A47C8', 'stroke-opacity': '.55', 'stroke-width': fx(sw * 0.25), 'stroke-dasharray': '.4 ' + fx(L * 1.3), 'stroke-linecap': 'round' }, g);
      else el('path', { d: arc, fill: 'none', stroke: hair.spot, 'stroke-width': fx(sw * 0.86), 'stroke-dasharray': fx(2 * L) + ' ' + fx(8 * L), 'stroke-dashoffset': fx(1.5 * L) }, g);
    }
    el('path', { d: arc, fill: 'none', stroke: '#000', 'stroke-opacity': '.45', 'stroke-width': fx(sw * 0.86), 'stroke-dasharray': '.7 ' + fx(L - 0.7) }, g);
    el('path', { d: arc, fill: 'none', stroke: liso.hi, 'stroke-opacity': '.45', 'stroke-width': fx(sw * 0.12), transform: 'translate(0 ' + fx(-sw * 0.25) + ')' }, g);
    return function hooks() {
      xs.forEach(function (x) {
        var tabD = rrect(x - tw / 2, tab.y0 - 2, x + tw / 2, tab.y1, 1.5, 2.5);
        K.leather(tabD, liso.hex, null);
        el('path', { d: tabD, fill: 'none', stroke: liso.edge, 'stroke-width': '.8' }, g);
        K.goldRivet(x, (tab.y0 + tab.y1) / 2, 1.3);
        el('rect', { x: fx(x - hw * 0.43), y: fx(eyeY0), width: fx(hw * 0.86), height: fx(eyeY1 - eyeY0), rx: 1.2, fill: 'none', stroke: K.gold, 'stroke-width': 1.3 }, g);
        el('path', { d: 'M' + fx(x - hw * 0.3) + ',' + fx(hy0) + 'L' + fx(x - hw / 2) + ',' + fx(hy1 - hw / 2) + 'A' + fx(hw / 2) + ',' + fx(hw / 2) + ' 0 0 0 ' + fx(x + hw / 2) + ',' + fx(hy1 - hw / 2) + 'L' + fx(x + hw * 0.3) + ',' + fx(hy0) + 'Z',
          fill: K.gold, stroke: '#5A4214', 'stroke-opacity': '.6', 'stroke-width': '.3' }, g);
        el('circle', { cx: fx(x), cy: fx(ry), r: rr, fill: 'none', stroke: K.gold, 'stroke-width': 1.4 }, g);
      });
    };
  }
  // where a braided strap's top tab starts, for the window
  function strapBase(ry, rr, sw) { var tw = sw * 0.8, hw = tw / 2; return ry + rr * 0.55 - hw * 17 / 8 - hw * 0.3 - hw * 0.75 + hw * 0.75 * 0.55 - tw * 1.3; }

  /* The half-moon bag, from the front with its flap closed (the body piece's lower part folds over and closes on the
     front piece's snap: its engraving area lands on the flap) and from the back (the body's back, its zone z1
     "Reverso"). On a hair-on bag the front piece is the hair, and isn't engraved. */
  var LUNA_DRAW = (function () {
    var cuerda = 168.3, doblez = (225.65 + cuerda - 42.1) / 2, baja = 2 * doblez - cuerda, top = cuerda - doblez, W = 250, sw = 0.08 * W, rr = 0.026 * W, m = 0.06 * W;
    var ear = { y0: top - 0.05 * W, y1: top + 0.03 * W, w: 0.056 * W }, ry = ear.y0 + rr * 0.15, base = strapBase(ry, rr, sw), rise = 0.8 * W;
    var win = { x0: Math.min(0, 26 - sw * 0.75) - m, y0: base - rise - sw * 0.75 - m, x1: Math.max(W, 224 + sw * 0.75) + m, y1: cuerda + 0.09 * W };
    function chordX(cy, y) { var h = Math.sqrt(125 * 125 - Math.pow(y - cy, 2)); return [125 - h, 125 + h]; }
    return {
      rh: 1000, layout: 2,
      views: [{ key: 'front', label: 'From the front', win: win }, { key: 'back', label: 'From the back', win: win }],
      places: {
        body: { label: 'Flap', long: 'the flap', view: 0, area: { x: 37, y: 180.5 - baja, w: 176, h: 29 }, n: 1, lines: 1, start: 14 },
        front: { label: 'Front', long: 'the front, under the flap', view: 0, area: { x: 76, y: 75, w: 98, h: 72 }, n: 2, lines: 2, start: 14 },
        back: { label: 'Back', long: 'the back of the bag', view: 1, area: { x: 250 - 38 - 174, y: cuerda - 39.5 - 116.5, w: 174, h: 116.5 }, n: 1, zone: 'z1', lines: 2, start: 16 }},
      off: function (t) { return t.pelo ? ['front'] : []; },
      art: function (K, g, v, t) {
        var el = K.el, liso = lisoOf(t), xs = [26, 224];
        el('ellipse', { cx: W / 2, cy: fx(cuerda + 0.015 * W), rx: W * 0.5, ry: fx(0.04 * W), fill: K.shadow }, g);
        var hooks = braidedStrap(K, xs, ry, rr, sw, rise, null, liso);
        function earD(x, y1) { var r = ear.w / 2; return 'M' + fx(x - r) + ',' + fx(y1) + 'V' + fx(ear.y0 + r) + 'A' + fx(r) + ',' + fx(r) + ' 0 0 1 ' + fx(x + r) + ',' + fx(ear.y0 + r) + 'V' + fx(y1) + 'Z'; }
        if (v === 1) {
          var c = chordX(43.25, top), back = 'M' + fx(c[0]) + ',' + fx(top) + 'A125,125 0 1 0 ' + fx(c[1]) + ',' + fx(top) + 'Z';
          hide(K, back, liso, { x: 0, y: top, w: W, h: cuerda - top }, 1);
          el('path', { d: 'M' + fx(c[0] + 1.5) + ',' + fx(top + 0.8) + 'H' + fx(c[1] - 1.5), stroke: liso.hi, 'stroke-opacity': '.6', 'stroke-width': 1.3 }, g);
          [224, 26].forEach(function (x) { hide(K, earD(x, cuerda - 160.1 + 6.6), liso, null, 1); K.rivet(x, cuerda - 160.1, 3); });
          hooks();
          return;
        }
        xs.forEach(function (x) { hide(K, earD(x, ear.y1), liso, null, 1); });
        var f = chordX(cuerda - 125, 0), front = 'M' + fx(f[0]) + ',0A125,125 0 1 0 ' + fx(f[1]) + ',0Z';
        hide(K, front, t, { x: 0, y: 0, w: W, h: cuerda }, 1);
        var fl = chordX(125.05 - baja, top), flap = 'M' + fx(fl[0]) + ',' + fx(top) + 'A125,125 0 0 0 ' + fx(fl[1]) + ',' + fx(top) + 'Z';
        el('path', { d: flap, fill: '#000', opacity: '.3', transform: 'translate(.9 2.4)' }, g);
        hide(K, flap, liso, null, 1);
        el('path', { d: 'M' + fx(fl[0] + 1.5) + ',' + fx(top + 0.8) + 'H' + fx(fl[1] - 1.5), stroke: liso.hi, 'stroke-opacity': '.7', 'stroke-width': 1.3 }, g);
        snapAt(K, 125, 42.1, 3);
        hooks();
      }
    };
  })();

  /* The laptop sleeve (one piece: its back with the pointed flap on top, x 0 to 399, and its front, x 450 to 849, from
     y 80, with the notch): closed, from the front, with the flap folded over it (turned 180°: its zone z1 reads the
     right way up) and its snap; and from the back (zone z2). On a hair-on sleeve the front is the hair. */
  var FUNDA_DRAW = (function () {
    var F = { x0: 450, y0: 80, x1: 849, y1: 353.7 }, T = { x0: 0, x1: 399, y1: 353.7 }, dz = 70.15, Fc = 649.5, Tc = 199.5, m = 0.06 * 399;
    var flap = [[2.69, 70.15], [12, 36], [30, 24], [199.5, 0], [369, 24], [387, 36], [396.31, 70.15]].map(function (q) { return [Fc + Tc - q[0], 2 * dz - q[1]]; });
    return {
      rh: 800, layout: 2,
      views: [{ key: 'front', label: 'Closed', win: { x0: F.x0 - m, y0: dz - m, x1: F.x1 + m, y1: F.y1 + m * 1.4 } }, { key: 'back', label: 'From the back', win: { x0: T.x0 - m, y0: dz - m, x1: T.x1 + m, y1: T.y1 + m * 1.4 } }],
      places: {
        front: { label: 'Front', long: 'the front of the sleeve', view: 0, area: { x: 554, y: 189, w: 191, h: 154 }, n: 1, lines: 2, start: 16 },
        flap: { label: 'Flap', long: 'the flap', view: 0, area: { x: Fc + Tc - 25 - 349, y: 2 * dz - 35 - 25, w: 349, h: 25 }, n: 1, zone: 'z1', lines: 1, start: 12 },
        back: { label: 'Back', long: 'the back of the sleeve', view: 1, area: { x: 104, y: 189, w: 191, h: 154 }, n: 1, zone: 'z2', lines: 2, start: 16 }},
      off: function (t) { return t.pelo ? ['front'] : []; },
      art: function (K, g, v, t) {
        var el = K.el, liso = lisoOf(t);
        if (v === 1) {
          var tr = 9.9, body = rrect(T.x0, dz, T.x1, T.y1, 0.01, tr);
          el('ellipse', { cx: Tc, cy: fx(T.y1 + 0.012 * 399), rx: fx(399 * 0.56), ry: fx(0.035 * 399), fill: K.shadow }, g);
          hide(K, body, liso, null, 1);
          toneStitch(K, 'M2,' + fx(dz + 6) + 'V' + fx(T.y1 - 2 - tr) + 'Q2,' + fx(T.y1 - 2) + ' ' + fx(2 + tr) + ',' + fx(T.y1 - 2) + 'H' + fx(T.x1 - 2 - tr) + 'Q' + fx(T.x1 - 2) + ',' + fx(T.y1 - 2) + ' ' + fx(T.x1 - 2) + ',' + fx(T.y1 - 2 - tr) + 'V' + fx(dz + 6), liso);
          return;
        }
        var r = 0.035 * 273.7, pts = [[F.x0, F.y0], [Fc - 31, F.y0]];
        for (var i = 0; i <= 12; i++) { var a = Math.PI - Math.PI * i / 12; pts.push([Fc + 31 * Math.cos(a), F.y0 + 26.7 * Math.sin(a)]); }
        pts.push([Fc + 31, F.y0], [F.x1, F.y0], [F.x1, F.y1 - r], [F.x1 - r, F.y1], [F.x0 + r, F.y1], [F.x0, F.y1 - r]);
        el('ellipse', { cx: Fc, cy: fx(F.y1 + 0.012 * 399), rx: fx(399 * 0.56), ry: fx(0.035 * 399), fill: K.shadow }, g);
        hide(K, ptsD(pts), t, { x: F.x0, y: F.y0, w: 399, h: 273.7 }, 399 / 300);
        toneStitch(K, 'M' + fx(F.x0 + 2) + ',' + fx(F.y0 + 6) + 'V' + fx(F.y1 - 2 - r) + 'Q' + fx(F.x0 + 2) + ',' + fx(F.y1 - 2) + ' ' + fx(F.x0 + 2 + r) + ',' + fx(F.y1 - 2) + 'H' + fx(F.x1 - 2 - r) + 'Q' + fx(F.x1 - 2) + ',' + fx(F.y1 - 2) + ' ' + fx(F.x1 - 2) + ',' + fx(F.y1 - 2 - r) + 'V' + fx(F.y0 + 6), t);
        var fd = ptsD(flap);
        el('path', { d: fd, fill: '#000', opacity: '.3', transform: 'translate(.9 2.6)' }, g);
        hide(K, fd, liso, null, 1);
        el('path', { d: 'M' + fx(F.x0 + 3) + ',' + fx(dz + 0.8) + 'H' + fx(F.x1 - 3), stroke: liso.hi, 'stroke-opacity': '.6', 'stroke-width': 1.4 }, g);
        snapAt(K, Fc, 121.8, 4.4);
      }
    };
  })();

  /* The tablet case (two faces 240 × 275 with a round notch at the top; the front is x 250 to 490), standing, from
     the front: the tablet's dark edge and screen show through the notch. */
  var IPAD_DRAW = (function () {
    var F = { x0: 250, y0: 0, x1: 490, y1: 275 }, Fc = 370, m = 0.06 * 240;
    return {
      rh: 760, layout: 2,
      views: [{ key: 'front', label: 'From the front', win: { x0: F.x0 - m, y0: F.y0 - m, x1: F.x1 + m, y1: F.y1 + m * 1.4 } }],
      places: { front: { label: 'Front', long: 'the front of the case', view: 0, area: { x: 270, y: 60, w: 200, h: 205 }, n: 1, lines: 2, start: 18 } },
      art: function (K, g, v, t) {
        var el = K.el, r = 0.035 * 240, pts = [[F.x0, F.y0], [Fc - 25, F.y0]];
        el('ellipse', { cx: Fc, cy: fx(F.y1 + 3), rx: fx(240 * 0.56), ry: fx(0.035 * 240), fill: K.shadow }, g);
        el('rect', { x: F.x0 + 7, y: 9, width: 226, height: fx(275 * 0.5), rx: 13.6, fill: '#2E3034' }, g);
        el('rect', { x: F.x0 + 8.2, y: 10.2, width: 223.6, height: fx(275 * 0.5), rx: 12, fill: '#15171A' }, g);
        for (var i = 0; i <= 12; i++) { var a = Math.PI - Math.PI * i / 12; pts.push([Fc + 25 * Math.cos(a), F.y0 + 25 * Math.sin(a)]); }
        pts.push([Fc + 25, F.y0], [F.x1, F.y0], [F.x1, F.y1 - r], [F.x1 - r, F.y1], [F.x0 + r, F.y1], [F.x0, F.y1 - r]);
        hide(K, ptsD(pts), t, null, 1);
        toneStitch(K, 'M' + (F.x0 + 4) + ',4V' + fx(F.y1 - 4 - 4.4) + 'Q' + (F.x0 + 4) + ',' + (F.y1 - 4) + ' ' + fx(F.x0 + 8.4) + ',' + (F.y1 - 4) + 'H' + fx(F.x1 - 8.4) + 'Q' + (F.x1 - 4) + ',' + (F.y1 - 4) + ' ' + (F.x1 - 4) + ',' + fx(F.y1 - 8.4) + 'V4', t);
      }
    };
  })();

  /* The card holder (closed: 90 × 55 mm). From the flap's side: the bills showing, the body and the flap crossing it
     on the diagonal to its snap (engraved there); from the triangle's side: the triangle rising from the bottom to its
     snap, and above it zone z1 ("Arriba del triángulo"). */
  var TARJ_DRAW = (function () {
    var hb = 55, bw = 90, f2 = 189.3, sol = { y0: 2.25, k: (34.27 - 2.25) / (278.88 - 189.3), bx: 274.8 - 189.3, by: 44.38 }, fl = 90, off1 = 138.07 - bw / 2;
    var win = { x0: -9, y0: -0.36 * hb, x1: bw + 9, y1: hb * 1.26 };
    return {
      rh: 820, layout: 2,
      views: [{ key: 'flap', label: 'The flap', win: win }, { key: 'triangle', label: 'The triangle', win: win }],
      // (the flap's area has a diagonal top edge, 25.4 mm lower on the right: kept to the part below its middle)
      places: {
        flap: { label: 'Flap', long: 'the flap', view: 0, area: { x: 197 - f2, y: 8.2 + 12.7, w: 71, h: 43.8 - 12.7 }, n: 1, lines: 2, start: 8 },
        top: { label: 'Above the triangle', long: 'the band above the triangle', view: 1, area: { x: 98.5 - off1, y: 3, w: 79.1, h: 12.4 }, n: 1, zone: 'z1', lines: 1, start: 8 }},
      art: function (K, g, v, t) {
        var el = K.el, r = 1.6, body = rrect(0, 0, bw, hb, r, r);
        function bill(x, y, w, h) {
          el('rect', { x: fx(x), y: fx(y), width: fx(w), height: fx(h), rx: 1.2, fill: '#DDE6D9', stroke: '#AFC0AC', 'stroke-width': '.5' }, g);
          el('rect', { x: fx(x + 3), y: fx(y + 3), width: fx(w - 6), height: fx(h - 6), rx: 1, fill: 'none', stroke: '#B9CBB6', 'stroke-width': '.45' }, g);
        }
        el('ellipse', { cx: bw / 2, cy: hb + 2.5, rx: fx(bw * 0.58), ry: 4.5, fill: K.shadow }, g);
        if (!v) {
          el('rect', { x: bw - 16, y: fx(0.28 * hb), width: 22, height: fx(0.42 * hb), rx: 1.2, fill: '#ECE9E2', stroke: '#C9C3B8', 'stroke-width': '.5' }, g);
          bill(bw * 0.24, -0.32 * hb, bw * 0.6, hb * 0.6);
          hide(K, body, t, null, 1);
          var rr = 1.6, yAt = function (x) { return sol.y0 + sol.k * x; };
          var d = 'M0,' + fx(sol.y0) + 'L' + fx(fl - rr) + ',' + fx(yAt(fl - rr)) + 'Q' + fl + ',' + fx(yAt(fl)) + ' ' + fl + ',' + fx(yAt(fl) + rr) + 'V' + fx(hb - rr) + 'Q' + fl + ',' + hb + ' ' + fx(fl - rr) + ',' + hb + 'H0Z';
          el('path', { d: d, fill: '#000', opacity: '.3', transform: 'translate(.9 1.6)' }, g);
          hide(K, d, t, null, 1);
          el('path', { d: 'M.4,' + fx(sol.y0 + 0.6) + 'V' + fx(hb - 0.6), stroke: t.hi, 'stroke-opacity': '.5', 'stroke-width': 1 }, g);
          snapAt(K, Math.min(sol.bx, fl - 3.2), sol.by, 3.5);
          return;
        }
        bill(bw * 0.2, -0.24 * hb, bw * 0.58, hb * 0.6); bill(bw * 0.24, hb * 0.6, bw * 0.5, hb * 0.55);
        hide(K, body, t, null, 1);
        var ar = hb * 0.07, ay = 16.96 - 0.2 * ar, tri = 'M1.5,' + hb + 'L' + fx(bw / 2 - ar) + ',' + fx(ay + ar * 0.6) + 'Q' + (bw / 2) + ',' + fx(ay - ar * 0.2) + ' ' + fx(bw / 2 + ar) + ',' + fx(ay + ar * 0.6) + 'L' + (bw - 1.5) + ',' + hb + 'Z';
        el('path', { d: tri, fill: '#000', opacity: '.3', transform: 'translate(.6 -1.2)' }, g);
        hide(K, tri, t, null, 1);
        snapAt(K, bw / 2, 23.05, 3.5);
      }
    };
  })();

  /* The valet box (250 × 200), from above: the floor (engraved), its four walls folded up, and at each corner the
     pinched ear with its snap. */
  var CAJA_DRAW = (function () {
    var W = 250, H = 200, hw = 30, fl = 13.5, ear = 20, ri = hw - fl, sag = fl * 0.55, e = hw - fl - ear - 5;
    return {
      rh: 820, layout: 2,
      views: [{ key: 'top', label: 'From above', win: { x0: e, y0: e, x1: W - e, y1: H - e } }],
      places: { base: { label: 'Base', long: 'the base, inside the box', view: 0, area: { x: 68, y: 36, w: 114, h: 128 }, n: 1, lines: 2, start: 14 } },
      art: function (K, g, v, t) {
        var el = K.el, sh = shades(t), C = [W / 2, H / 2], B = [[hw, hw], [W - hw, hw], [W - hw, H - hw], [hw, H - hw]], R = [[ri, ri], [W - ri, ri], [W - ri, H - ri], [ri, H - ri]];
        function mid(u, w) { var x = (u[0] + w[0]) / 2, y = (u[1] + w[1]) / 2, dx = C[0] - x, dy = C[1] - y, l = Math.hypot(dx, dy); return [x + dx / l * sag, y + dy / l * sag]; }
        function at(q, tp, k) { return [q[0] + (tp[0] - q[0]) * k, q[1] + (tp[1] - q[1]) * k]; }
        var rim = 'M' + fx(R[0][0]) + ',' + fx(R[0][1]) + R.map(function (q, i) { var n = R[(i + 1) % 4], c = mid(q, n); return 'Q' + fx(c[0]) + ',' + fx(c[1]) + ' ' + fx(n[0]) + ',' + fx(n[1]); }).join('') + 'Z';
        var tips = R.map(function (q) { return [q[0] + Math.sign(q[0] - C[0]) * ear * 0.8, q[1] + Math.sign(q[1] - C[1]) * ear * 0.8]; }), apex = 0.5 * 2.3 - 0.28125;
        el('path', { d: rim, fill: '#000', opacity: '.22', transform: 'translate(2.2 3.6)' }, g);
        R.forEach(function (q, i) {
          var tp = tips[i], e2 = ear * 0.9, sx = Math.sign(C[0] - q[0]), sy = Math.sign(C[1] - q[1]), c = at(q, tp, 2.3), end = at(q, tp, apex * 0.84);
          var d = 'M' + fx(q[0] + sx * e2) + ',' + fx(q[1]) + 'Q' + fx(c[0]) + ',' + fx(c[1]) + ' ' + fx(q[0]) + ',' + fx(q[1] + sy * e2) + 'Z';
          el('path', { d: d, fill: '#000', opacity: '.28', transform: 'translate(1 1.8)' }, g);
          K.leather(d, sh[1], null);
          el('path', { d: d, fill: '#000', opacity: '.08' }, g);
          el('path', { d: d, fill: 'none', stroke: sh[0], 'stroke-opacity': '.6', 'stroke-width': '.9', 'stroke-linejoin': 'round' }, g);
          el('path', { d: 'M' + fx(end[0]) + ',' + fx(end[1]) + 'L' + fx(B[i][0]) + ',' + fx(B[i][1]), stroke: sh[2], 'stroke-width': '.8', 'stroke-linecap': 'round' }, g);
        });
        K.leather(rim, sh[1], null);
        var wg = el('g', { 'clip-path': K.clip(rim) }, g);
        [[0, 1, '#000', 0.2], [1, 2, '#fff', 0.05], [2, 3, '#fff', 0.09], [3, 0, '#000', 0.13]].forEach(function (w) {
          var i = w[0], j = w[1], c = mid(R[i], R[j]);
          el('path', { d: 'M' + fx(B[i][0]) + ',' + fx(B[i][1]) + 'L' + fx(B[j][0]) + ',' + fx(B[j][1]) + 'L' + fx(R[j][0]) + ',' + fx(R[j][1]) + 'Q' + fx(c[0]) + ',' + fx(c[1]) + ' ' + fx(R[i][0]) + ',' + fx(R[i][1]) + 'Z', fill: w[2], opacity: w[3] }, wg);
        });
        var bot = 'M' + hw + ',' + hw + 'H' + (W - hw) + 'V' + (H - hw) + 'H' + hw + 'Z';
        K.leather(bot, K.radial([[0, sh[0]], [0.6, sh[1]], [1, sh[2]]], 0.42, 0.4, 0.75), null);
        el('path', { d: bot, fill: K.radial([[0.55, '#000', 0], [1, '#000', 0.22]], 0.5, 0.5, 0.7) }, g);
        el('path', { d: bot, fill: 'none', stroke: sh[2], 'stroke-opacity': '.5', 'stroke-width': '.8' }, g);
        el('path', { d: rim, fill: 'none', stroke: sh[0], 'stroke-opacity': '.6', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }, g);
        el('path', { d: rim, fill: 'none', stroke: sh[2], 'stroke-width': '.5', transform: 'translate(.4 .6)' }, g);
        tips.forEach(function (tp, i) { var s = at(R[i], tp, apex * 0.5); snapAt(K, s[0], s[1], 3.4); });
      }
    };
  })();

  /* The mouse pad, laid flat on a desk (the workshop's: no strap, not rolled). */
  var PAD_DRAW = (function () {
    var W = 250, H = 221.5, m = 0.09 * W;
    return {
      rh: 820, layout: 2,
      views: [{ key: 'desk', label: 'On the desk', win: { x0: -m, y0: -m, x1: W + m, y1: H + m * 1.6 } }],
      places: { pad: { label: 'Pad', long: 'the mouse pad', view: 0, area: { x: 45, y: 83.5, w: 197, h: 132.5 }, n: 1, lines: 2, start: 16 } },
      art: function (K, g, v, t) {
        var el = K.el, sh = shades(t), rr = 0.05 * H, d = rrect(0, 0, W, H, rr, rr);
        el('rect', { x: -W, y: -m - 20, width: 3 * W, height: H + m * 2.6 + 40, fill: K.grad([[0, '#EEEAE4'], [1, '#E0D9CF']], 0, 1) }, g);
        el('rect', { x: -W, y: fx(H + m * 1.25), width: 3 * W, height: fx(m * 0.35 + 1), fill: '#CBC1B4' }, g);
        el('path', { d: d, fill: '#000', opacity: '.1', transform: 'translate(' + fx(m * 0.06) + ' ' + fx(m * 0.12) + ')' }, g);
        el('path', { d: d, fill: '#000', opacity: '.2', transform: 'translate(.8 1.6)' }, g);
        K.leather(d, K.grad([[0, sh[0]], [0.3, sh[1]], [0.78, sh[1]], [1, sh[2]]], 0.7, 1), null);
        el('path', { d: d, fill: 'none', stroke: sh[0], 'stroke-opacity': '.5', 'stroke-width': 1, transform: 'translate(.5 .5)' }, g);
        el('path', { d: d, fill: 'none', stroke: sh[2], 'stroke-width': '.8' }, g);
      }
    };
  })();

  /* The large envelope case, closed, from the front (the 241.7 × 193.3 panel; mm from its top left corner): the side
     flaps, the bottom flap folded up (zone z1, "Frente") and over it the closing flap (its main area) with its two
     eyelets on the silver snaps. */
  var SOBRE_DRAW = (function () {
    var x0 = 79.2, ew = 241.7, f1 = 112.6, f2 = 305.9, eh = f2 - f1;
    var CIERRA = [[79.2, 305.9], [320.9, 305.9], [320.9, 346.2], [258.5, 427.8], [141.5, 427.8], [79.2, 346.2]];
    return {
      rh: 820, layout: 2,
      views: [{ key: 'closed', label: 'Closed', win: { x0: -0.035 * ew, y0: -0.035 * ew, x1: ew * 1.035, y1: eh + 0.07 * ew } }],
      places: {
        flap: { label: 'Flap', long: 'the closing flap', view: 0, area: { x: 122.5 - x0, y: 321 - f2, w: 155, h: 65 }, n: 1, lines: 2, start: 14 },
        front: { label: 'Front', long: 'the front, below the flap', view: 0, area: { x: 94 - x0, y: 51.5 + eh - f1, w: 212, h: 46 }, n: 1, zone: 'z1', lines: 1, start: 14 }},
      art: function (K, g, v, t) {
        var el = K.el;
        function cierra(q) { return [q[0] - x0, q[1] - f2]; }
        function frente(q) { return [q[0] - x0, q[1] + eh - f1]; }
        el('ellipse', { cx: fx(ew / 2), cy: fx(eh + 0.02 * ew), rx: fx(ew * 0.56), ry: fx(0.04 * ew), fill: K.shadow }, g);
        var panel = 'M0,0H' + fx(ew) + 'V' + fx(eh) + 'H0Z';
        hide(K, panel, t, null, 1); el('path', { d: panel, fill: '#000', opacity: '.1' }, g);
        // the side flaps, pointing at the snaps
        var side = function (sgn) {
          var pts = [[79.2, 112.6], [2.5, 202.1], [0, 209.6], [2.5, 216.4], [79.2, 305.9]].map(function (q) { var x = x0 - q[0], y = q[1] - f1; return [sgn < 0 ? x : ew - x, y]; });
          return 'M' + pts.map(function (q) { return fx(q[0]) + ',' + fx(q[1]); }).join('L') + 'Z';
        };
        [-1, 1].forEach(function (sgn) { var d = side(sgn); hide(K, d, t, null, 1); el('path', { d: d, fill: '#000', opacity: '.12' }, g); });
        var fp = [[79.2, 112.6], [79.2, 57.4], [82, 49], [135.3, 3.5], [144.8, 0], [255.3, 0], [264.6, 3.5], [318, 49], [320.9, 57.4], [320.9, 112.6]].map(frente);
        var dF = ptsD(fp);
        el('path', { d: dF, fill: '#000', opacity: '.26', transform: 'translate(.8 -1.6)' }, g);
        hide(K, dF, t, null, 1);
        el('path', { d: 'M.8,' + fx(eh - 0.9) + 'H' + fx(ew - 0.8), stroke: t.hi, 'stroke-opacity': '.6', 'stroke-width': 1.2 }, g);
        var dC = ptsD(CIERRA.map(cierra));
        el('path', { d: dC, fill: '#000', opacity: '.3', transform: 'translate(.9 2.2)' }, g);
        hide(K, dC, t, null, 1);
        el('path', { d: 'M.8,.8H' + fx(ew - 0.8), stroke: t.hi, 'stroke-opacity': '.7', 'stroke-width': 1.4 }, g);
        [[145.7, 401.9], [254.7, 401.9]].forEach(function (q) {
          var c = cierra(q);
          el('path', { d: 'M' + fx(c[0]) + ',' + fx(395.2 - f2) + 'V' + fx(400.4 - f2), stroke: '#000', 'stroke-opacity': '.6', 'stroke-width': '.7', 'stroke-linecap': 'round' }, g);
          snapAt(K, c[0], c[1], 2.6);
        });
      }
    };
  })();
  var ASM = { dopp: DOPP, boho: BOHO_DRAW, trunk: BAUL_DRAW, halfmoon: LUNA_DRAW, sleeve: FUNDA_DRAW, tablet: IPAD_DRAW, cards: TARJ_DRAW, valet: CAJA_DRAW, mousepad: PAD_DRAW, envelope: SOBRE_DRAW }[which];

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
  if (!ASM) G.pieces.forEach(function (pc, i) {
    places[pc.key] = placeOf(pc, i);
    if (views) views[pc.key] = { label: pc.label, box: '0 ' + (i * RH) + ' ' + RW + ' ' + RH };
  });
  // An assembled product: each view a window of its drawing, fitted in its own region (shared: all views are windows
  // of one drawing, in region 0). maps: per view, mm to drawing units (k units per mm, then ox, oy).
  var maps = [];
  if (ASM) {
    var rh = ASM.rh;
    ASM.views.forEach(function (vw, i) {
      var win = ASM.shared ? ASM.views[0].win : vw.win, w = win.x1 - win.x0, h = win.y1 - win.y0, reg = ASM.shared ? 0 : i;
      var k = Math.min((RW - 2 * PAD) / w, (rh - 2 * PAD) / h), m = { k: k, ox: (RW - w * k) / 2 - win.x0 * k, oy: reg * rh + (rh - h * k) / 2 - win.y0 * k, region: reg };
      maps.push(m);
      var box = ASM.shared && i ? [m.ox + vw.win.x0 * k, m.oy + vw.win.y0 * k, (vw.win.x1 - vw.win.x0) * k, (vw.win.y1 - vw.win.y0) * k] : [0, reg * rh, RW, rh];
      views = views || {};
      views[vw.key] = { label: vw.label, box: box.map(function (v) { return Math.round(v * 10) / 10; }).join(' ') };
    });
    if (ASM.views.length < 2) views = null;
    Object.keys(ASM.places).forEach(function (key) {
      var q = ASM.places[key], m = maps[q.view || 0], a = q.area, k = m.k, small = Math.min(a.w, a.h);
      var tMax = Math.max(4, Math.min(60, a.h * (q.lines === 1 ? 0.9 : 0.6))), tMin = Math.min(6, tMax);
      places[key] = {
        label: q.label, long: q.long, perMm: k,
        zone: { x: m.ox + a.x * k, y: m.oy + a.y * k, w: a.w * k, h: a.h * k },
        text: [tMin, tMax, Math.max(tMin, Math.min(tMax, q.start || Math.round(a.h * 0.25)))],
        logo: [Math.min(10, small), small, Math.round(small * 0.6)], logoBox: [a.w, a.h],
        view: ASM.shared || ASM.views.length < 2 ? undefined : ASM.views[q.view || 0].key, n: q.n
      };
    });
  }
  // Sizes whose engraving areas differ (the double passport's back, the box bag's round end).
  (G.sizes || []).forEach(function (z) {
    z.places = {};
    if (z.back) z.places.back = placeOf(G.pieces[1], 1, z.back);
    if (z.endArea) z.places.end = placeOf({ key: 'end', label: 'Round end', long: 'the round end', w: z.end, h: z.end, area: z.endArea }, 1);
  });

  /* ---------- Drawing ---------- */
  function drawAssembled(g, t, s, h) {
    var el = h.el, rh = ASM.rh, off = ASM.off ? ASM.off(t) : [];
    ASM.views.forEach(function (vw, i) {
      if (ASM.shared && i) return;
      var m = maps[i];
      el('rect', { x: 0, y: m.region * rh, width: RW, height: rh, fill: '#f1e9de' }, g);
      var grp = el('g', { transform: 'translate(' + m.ox.toFixed(2) + ' ' + m.oy.toFixed(2) + ') scale(' + m.k.toFixed(5) + ')' }, g);
      ASM.art(kit(h, grp, 'v' + i, m.k), grp, i, t, s);
    });
    // Where the engraving goes (dashed, like the workshop's designer), on the places this leather can take.
    Object.keys(places).forEach(function (key) {
      if (off.indexOf(key) !== -1) return;
      var z = places[key].zone;
      el('rect', { x: z.x, y: z.y, width: z.w, height: z.h, rx: 3, fill: '#fff', 'fill-opacity': '.06', stroke: '#fff', 'stroke-opacity': '.8', 'stroke-width': 1.3, 'stroke-dasharray': '5 4', 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }, g);
    });
  }
  function draw(g, t, s, h) {
    if (ASM) return drawAssembled(g, t, s, h);
    var el = h.el, defs = el('defs', {}, g);
    var gr = el('linearGradient', { id: 'pd-leather', x1: 0, y1: 0, x2: 1, y2: 1 }, defs);
    el('stop', { offset: '0', 'stop-color': t.hi }, gr);
    el('stop', { offset: '.5', 'stop-color': t.hex }, gr);
    el('stop', { offset: '1', 'stop-color': t.edge }, gr);
    var flt = el('filter', { id: 'pd-grain', x: 0, y: 0, width: 1, height: 1 }, defs);
    el('feTurbulence', { type: 'fractalNoise', baseFrequency: '.012 .03', numOctaves: 3, seed: 5, result: 'n' }, flt);
    el('feColorMatrix', { in: 'n', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .2 0', result: 'g' }, flt);
    el('feComposite', { in: 'g', in2: 'SourceAlpha', operator: 'in' }, flt);   // grain only inside the shape
    var gl = el('radialGradient', { id: 'pd-goldleaf', cx: '.35', cy: '.32', r: '.75' }, defs), hc = 0;
    [['0', '#FFF3C2'], ['.45', '#D6AA48'], ['1', '#755519']].forEach(function (q) { el('stop', { offset: q[0], 'stop-color': q[1] }, gl); });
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
        // hair-on: its spots, as the workshop paints them
        if (!tone && t.pelo) {
          var cid = 'pd-hc' + (hc++);
          el('path', { d: d }, el('clipPath', { id: cid }, defs));
          hairSpots(el, el('g', { 'clip-path': 'url(#' + cid + ')' }, g), t, { x: x - 40, y: y - 40, w: W + 80, h: H + 80 }, k, 'pd-goldleaf');
        }
        el('path', { d: d, fill: '#fff', filter: 'url(#pd-grain)', opacity: !tone && t.pelo ? '.3' : '.85' }, g);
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
    viewBox: '0 0 ' + RW + ' ' + (ASM ? ASM.rh : RH),
    layout: ASM ? ASM.layout : 1,
    // Places a leather can't take (the dopp kit's hair-on sides), and which tone each place's engraving is on.
    placesOff: ASM && ASM.off ? function (main) { return ASM.off(HAIR[main] || {}); } : undefined,
    inkTone: ASM && ASM.ink ? function (place, main, straps) { return ASM.ink(place) === 'straps' ? straps : main; } : undefined,
    accent: G.accent,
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
