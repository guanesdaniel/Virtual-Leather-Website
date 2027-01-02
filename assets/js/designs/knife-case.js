/* Virtual Leather — the leather knife roll for the product designer (product-designer.js).
   Two views, as on marketcenterco.com's knife case: rolled up (the outside) and open (the inside).
   Drawing units: rolled, the case's 45 cm length is 640 units; open, the small case's flap (306 × 200 mm) is 418 × 273 units.
   The large case (76 cm) is drawn the same, at its own scale. */
window.VL_PRODUCT_DESIGN = {
  id: 619492031,
  name: 'personalized leather knife roll',
  label: 'Knife roll',
  mc: 'estuche',   // MarketCenter's name for it (the order Worker sends it to Juan Miguel's workshop)
  price: 170,
  viewBox: '0 0 1000 940',
  desc: 'The knife roll',
  accent: ['Straps and handle', 'straps'],
  // Both engravings (outside and inside) are included: no "Extra engraving" in the cart.
  extraEngravings: false,
  // The preview shows one view at a time (box: the part of the drawing it shows); choosing an
  // engraving shows its view.
  views: {
    outside: { label: 'Rolled up', box: '130 0 740 400' },
    inside: { label: 'Open', box: '120 455 760 485' }
  },
  // Sizes (the Ecwid "Size" option). ecwid: the store's spelling of the choice, with fall-backs tried in
  // turn if the cart doesn't take it. places: where a size's real limits differ from the small case's.
  // The limits are Juan Miguel's (MarketCenter's estuche.js, read 6 Dec 2026), so his workshop can engrave
  // every web design as drawn: our Small is his "Pequeño", our Large his "Grande".
  sizes: [
    { key: 'small', label: 'Small', ecwid: ['Small: 45cm x 36 cm', 'Small: 45cm x 36 cm​'], price: 170, scale: 1,
      summary: 'Small, 45 × 36 cm open, 6 knives' },
    // Medium: sold only with our own Stripe checkout (the Ecwid product has no Medium; its radio button is .stripe-only).
    // Juan Miguel's "Mediano" (estuche.js, read 12 Dec 2026): flap 471.5 × 236 mm, 8 knives, shoulder strap, a logo
    // inside up to 180 × 180 mm; the straps are as far apart as on the other sizes.
    { key: 'medium', label: 'Medium', ecwid: ['Medium: 64cm x 40 cm'], price: 180, scale: 45 / 64,
      summary: 'Medium, 64 × 40 cm open, 8 knives, shoulder strap',
      places: {
        outside: { perMm: 1.42 },
        inside: { perMm: 418 / 471.5, zone: { x: 391, y: 479, w: 400, h: 191 }, logo: [12, 180, 110], logoBox: [180, 180] }
      } },
    { key: 'large', label: 'Large', ecwid: ['Large: 76cm x 52 cm'], price: 190, scale: 45 / 76,
      summary: 'Large, 76 × 52 cm open, 7 knives, shoulder strap',
      places: {
        // Outside: the straps are 162 mm apart on every size, so the same 150 × 60 mm band as the small case.
        outside: { perMm: 1.42 },
        // Inside flap: 636 × 361 mm (drawn on the same flap); a logo up to 200 × 200 mm.
        inside: { perMm: 418 / 636, zone: { x: 389, y: 494, w: 405, h: 224 }, logo: [12, 200, 120], logoBox: [200, 200] }
      } }
  ],
  // Where engravings can go. zone: a box (x, y, w, h) the engraving stays inside; view: the view it's on.
  // perMm: drawing units per millimetre there (small case). text / logo: height in mm (min, max, starting size);
  // logoBox: the largest a logo can be, [width, height] in mm.
  places: {
    outside: {
      label: 'Outside', long: 'the outside, between the straps', view: 'outside',
      // 150 × 60 mm, centred between the straps (6 mm clear of each).
      zone: { x: 394, y: 203, w: 213, h: 85 }, perMm: 1.42,
      text: [8, 40, 16], logo: [12, 60, 40], logoBox: [150, 60]
    },
    inside: {
      label: 'Inside flap', long: 'the inside flap', view: 'inside',
      // The flap is 306 × 200 mm; engravings stay 10 mm from its edges (286 × 180 mm); a logo up to 140 × 140 mm.
      zone: { x: 396, y: 484, w: 391, h: 246 }, perMm: 418 / 306,
      text: [8, 50, 18], logo: [12, 140, 90], logoBox: [140, 140]
    }
  },
  // Suggested designs for "Image or logo" (artwork in design-art.js, the apron designer's).
  ideas: [
    { key: 'grillemblem', label: 'Grill Master emblem' },
    { key: 'dadlegend', label: 'Dad Legend' },
    { key: 'bestdad', label: 'Best Dad Ever' }
  ],
  // The cart: the store's own options for the knife roll.
  cartOptions: function (o, d) {
    return {
      'Size': o.Size,
      'Main Color': o['Main Color'],
      'Secondary Color (Straps)': d.straps.ecwid,
      'Front Personalized Text (Rolled)': d.lines('outside') || 'None',
      'Interior Personalization Description': d.description,
      'Email for design confirmation': o['Email for design confirmation'],
      'Phone Number for shipping confirmation': o['Phone Number for shipping confirmation']
    };
  },
  // Draws the case into g (an empty SVG group). t = the leather tone of the case, s = the straps;
  // each has hex, hi (highlight), edge (shadow). h.el(name, attrs, parent) makes an SVG element;
  // h.size is the chosen size's key.
  draw: function (g, t, s, h) {
    var el = h.el, defs = el('defs', {}, g), large = h.size === 'large', strap = h.size === 'large' || h.size === 'medium';
    function grad(id, tone, stops, across) {
      var gr = el('linearGradient', across ? { id: id, x1: 0, y1: 0, x2: 1, y2: 0 } : { id: id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      stops.forEach(function (st) { el('stop', { offset: st[0], 'stop-color': tone[st[1]], 'stop-opacity': st[2] == null ? 1 : st[2] }, gr); });
    }
    // Leather grain: long streaks along the roll, softer clouds on the open case.
    function grain(id, freq, strength) {
      var f = el('filter', { id: id, x: 0, y: 0, width: 1, height: 1, 'color-interpolation-filters': 'sRGB' }, defs);
      el('feTurbulence', { type: 'fractalNoise', baseFrequency: freq, numOctaves: 3, seed: 7, result: 'n' }, f);
      el('feColorMatrix', { in: 'n', type: 'matrix', values: '0 0 0 0 0.12  0 0 0 0 0.05  0 0 0 0 0.02  ' + strength + ' 0 0 0 ' + (-strength * .45).toFixed(2), result: 'd' }, f);
      el('feComposite', { in: 'd', in2: 'SourceAlpha', operator: 'in', result: 'dg' }, f);
      var m = el('feMerge', {}, f);
      el('feMergeNode', { in: 'SourceGraphic' }, m);
      el('feMergeNode', { in: 'dg' }, m);
    }
    grad('pd-roll', t, [['0', 'edge'], ['.12', 'hex'], ['.3', 'hi'], ['.5', 'hex'], ['.82', 'hex'], ['1', 'edge']]);
    // Darker towards the left end, so the roll looks round there too.
    var ends = el('linearGradient', { id: 'pd-ends', x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
    [['0', .2], ['.08', 0], ['1', 0]].forEach(function (st) { el('stop', { offset: st[0], 'stop-color': '#000', 'stop-opacity': st[1] }, ends); });
    var end = el('radialGradient', { id: 'pd-end', cx: .45, cy: .45, r: .6 }, defs);
    [['0', 'hi'], ['.7', 'hex'], ['1', 'edge']].forEach(function (st) { el('stop', { offset: st[0], 'stop-color': t[st[1]] }, end); });
    var stud = el('radialGradient', { id: 'pd-stud', cx: .35, cy: .35, r: .7 }, defs);
    [['0', '#ffffff'], ['.5', '#cfcbc4'], ['1', '#65625d']].forEach(function (st) { el('stop', { offset: st[0], 'stop-color': st[1] }, stud); });
    grad('pd-strap', s, [['0', 'edge'], ['.3', 'hi'], ['.7', 'hex'], ['1', 'edge']], true);
    grad('pd-strapv', s, [['0', 'hi'], ['.5', 'hex'], ['1', 'edge']]);
    grad('pd-tube', t, [['0', 'edge'], ['.22', 'hex'], ['.45', 'hi'], ['.8', 'hex'], ['1', 'edge']], true);
    grad('pd-flap', t, [['0', 'hi'], ['.6', 'hex'], ['1', 'hex']]);
    grad('pd-steel', { a: '#8d949b', b: '#e6eaee', c: '#b4bbc2' }, [['0', 'a'], ['.4', 'b'], ['1', 'c']], true);
    grad('pd-wood', { a: '#5a3418', b: '#a8723f', c: '#7a4a22' }, [['0', 'a'], ['.45', 'b'], ['1', 'c']], true);
    grain('pd-grain-roll', '0.005 0.022', 0.55);
    grain('pd-grain-flat', '0.008 0.014', 0.9);
    function rivet(x, y, r) {
      el('circle', { cx: x, cy: y, r: r || 4.5, fill: 'url(#pd-stud)', stroke: '#76716a', 'stroke-width': 1 }, g);
    }
    function stitch(d, tone, op) { el('path', { d: d, fill: 'none', stroke: tone, 'stroke-width': 1.4, 'stroke-dasharray': '5 5', opacity: op || '.5' }, g); }

    /* ---- Rolled up (the outside) ---- */
    // A short, plump roll (45 cm long = 640 units), like the real one: rounded at the left, the rolled-up
    // end showing on the right, two straps round it and a flat carry handle on top.
    var X0 = 170, X1 = 810, T = 150, B = 340, CY = (T + B) / 2;
    el('ellipse', { cx: (X0 + X1) / 2 + 10, cy: B + 14, rx: (X1 - X0) / 2 + 30, ry: 13, fill: '#000', opacity: '.13' }, g);
    // Shoulder strap (large case): from one end over the top to the other.
    if (strap) {
      var sh = 'M' + (X0 + 44) + ',' + (T + 6) + ' C' + (X0 + 90) + ',-24 ' + (X1 - 110) + ',-24 ' + (X1 - 40) + ',' + (T + 6);
      el('path', { d: sh, fill: 'none', stroke: s.edge, 'stroke-width': 22, 'stroke-linecap': 'round' }, g);
      el('path', { d: sh, fill: 'none', stroke: s.hex, 'stroke-width': 17, 'stroke-linecap': 'round' }, g);
    }
    // The carry handle: a flat leather strap in an arch.
    var hd = 'M392,' + (T + 6) + ' C392,26 608,26 608,' + (T + 6);
    el('path', { d: hd, fill: 'none', stroke: s.edge, 'stroke-width': 40 }, g);
    el('path', { d: hd, fill: 'none', stroke: s.hex, 'stroke-width': 34 }, g);
    el('path', { d: 'M392,' + T + ' C392,34 608,34 608,' + T, fill: 'none', stroke: s.hi, 'stroke-width': 1.4, opacity: '.55' }, g);
    // The body.
    var body = 'M' + (X0 + 20) + ',' + T + ' H' + X1 + ' V' + B + ' H' + (X0 + 20) + ' Q' + X0 + ',' + B + ' ' + X0 + ',' + (B - 22) +
      ' V' + (T + 22) + ' Q' + X0 + ',' + T + ' ' + (X0 + 20) + ',' + T + ' Z';
    var roll = el('g', { filter: 'url(#pd-grain-roll)' }, g);
    el('path', { d: body, fill: 'url(#pd-roll)' }, roll);
    el('path', { d: body, fill: 'url(#pd-ends)' }, g);
    el('path', { d: body, fill: 'none', stroke: t.edge, 'stroke-width': 1.6 }, g);
    // The edge of the outer flap, wrapped round near the bottom.
    el('path', { d: 'M' + (X0 + 4) + ',' + (B - 26) + ' H' + X1, stroke: t.edge, 'stroke-width': 2, opacity: '.6' }, g);
    el('path', { d: 'M' + (X0 + 4) + ',' + (B - 23) + ' H' + X1, stroke: t.hi, 'stroke-width': 1.2, opacity: '.35' }, g);
    // The rolled-up end: the leather spiralling in to a dark middle.
    el('ellipse', { cx: X1, cy: CY, rx: 28, ry: (B - T) / 2, fill: 'url(#pd-end)', stroke: t.edge, 'stroke-width': 1.6 }, g);
    var sp = '', turns = 3.2, n = 90;
    for (var k = 0; k <= n; k++) {
      var a = k / n * turns * 2 * Math.PI, r = 1 - k / n * .86;
      sp += (k ? 'L' : 'M') + (X1 + 3 + Math.cos(a) * 24 * r).toFixed(1) + ',' + (CY + Math.sin(a) * ((B - T) / 2 - 6) * r).toFixed(1);
    }
    el('path', { d: sp, fill: 'none', stroke: t.edge, 'stroke-width': 1.3, opacity: '.55' }, g);
    el('ellipse', { cx: X1 + 4, cy: CY, rx: 3, ry: 8, fill: '#1b1410', opacity: '.85' }, g);
    // Tabs: the handle's, and one at each end of the top.
    [X0 + 24, 370, 586, X1 - 66].forEach(function (x) {
      el('rect', { x: x, y: T - 6, width: 44, height: 50, rx: 4, fill: 'url(#pd-strapv)', stroke: s.edge, 'stroke-width': 1.2 }, g);
      rivet(x + 22, T + 8, 3.8); rivet(x + 22, T + 30, 3.8);
    });
    // The two straps round the roll, each with a stud.
    [270, 680].forEach(function (x) {
      el('rect', { x: x, y: T - 10, width: 52, height: B - T + 20, rx: 8, fill: 'url(#pd-strap)', stroke: s.edge, 'stroke-width': 1.5 }, g);
      el('path', { d: 'M' + (x + 6) + ',' + (T - 2) + ' V' + (B + 2), stroke: s.hi, 'stroke-width': 1, 'stroke-dasharray': '4 4', opacity: '.45' }, g);
      el('path', { d: 'M' + (x + 46) + ',' + (T - 2) + ' V' + (B + 2), stroke: s.hi, 'stroke-width': 1, 'stroke-dasharray': '4 4', opacity: '.45' }, g);
      el('circle', { cx: x + 26, cy: CY + 22, r: 6, fill: 'url(#pd-stud)', stroke: '#5d6266', 'stroke-width': 1.2 }, g);
      el('path', { d: 'M' + (x + 26) + ',' + (CY + 29) + ' v10', stroke: '#2a201b', 'stroke-width': 3, 'stroke-linecap': 'round' }, g);
    });

    /* ---- Open (the inside) ---- */
    // Drawn 120 units lower than its own numbers, below the rolled-up view.
    g = el('g', { transform: 'translate(0,120)' }, g);
    var L = 200, R = 800, T = 350, B = 810, FX = 382, FB = 623, pockets = large ? 7 : h.size === 'medium' ? 8 : 6;
    // Strap ends showing at the sides.
    [440, 712].forEach(function (y) {
      el('rect', { x: L - 22, y: y - 14, width: 30, height: 28, rx: 9, fill: 'url(#pd-strapv)', stroke: s.edge, 'stroke-width': 1.2 }, g);
      el('rect', { x: R - 8, y: y - 14, width: 30, height: 28, rx: 9, fill: 'url(#pd-strapv)', stroke: s.edge, 'stroke-width': 1.2 }, g);
    });
    var flat = el('g', { filter: 'url(#pd-grain-flat)' }, g);
    el('rect', { x: L, y: T, width: R - L, height: B - T, rx: 14, fill: t.hex }, flat);
    el('rect', { x: L, y: T, width: R - L, height: B - T, rx: 14, fill: 'none', stroke: t.edge, 'stroke-width': 2 }, g);
    // The strap rivets down the left panel.
    [378, 492, 618, 762].forEach(function (y) { rivet(288, y, 3.4); rivet(304, y, 3.4); });
    // Knife blades (steel) showing between the flap and the pockets.
    var pw = (R - 12 - (FX + 4)) / pockets;
    for (var i = 0; i < pockets; i++) {
      var cx = FX + 4 + pw * (i + .5);
      if (large && i === pockets - 1) continue;
      el('rect', { x: cx - pw * .2, y: FB - 10, width: pw * .4, height: 62, fill: 'url(#pd-steel)', stroke: '#6f767d', 'stroke-width': 1 }, g);
      el('rect', { x: cx - pw * .26, y: FB + 40, width: pw * .52, height: 12, rx: 2, fill: '#2d3236' }, g);
    }
    // The flap over the blades, with its shadow and stitching along the top.
    el('rect', { x: FX - 4, y: T + 4, width: R - FX + 4, height: FB - T + 4, rx: 14, fill: '#000', opacity: '.18' }, g);
    var flap = el('g', { filter: 'url(#pd-grain-flat)' }, g);
    el('path', { d: 'M' + FX + ',' + T + ' H' + (R - 14) + ' Q' + R + ',' + T + ' ' + R + ',' + (T + 14) + ' V' + (FB - 14) + ' Q' + R + ',' + FB + ' ' + (R - 14) + ',' + FB +
      ' H' + (FX + 14) + ' Q' + FX + ',' + FB + ' ' + FX + ',' + (FB - 14) + ' Z', fill: 'url(#pd-flap)' }, flap);
    el('path', { d: 'M' + FX + ',' + T + ' H' + (R - 14) + ' Q' + R + ',' + T + ' ' + R + ',' + (T + 14) + ' V' + (FB - 14) + ' Q' + R + ',' + FB + ' ' + (R - 14) + ',' + FB +
      ' H' + (FX + 14) + ' Q' + FX + ',' + FB + ' ' + FX + ',' + (FB - 14) + ' Z', fill: 'none', stroke: t.edge, 'stroke-width': 1.6 }, g);
    stitch('M' + (FX + 10) + ',' + (T + 12) + ' H' + (R - 10), t.hi, '.7');
    // The pockets: a leather tube for each knife, with a window showing the handle.
    var top = FB + 46, bot = B - 6;
    for (var j = 0; j < pockets; j++) {
      var x0 = FX + 4 + pw * j, x1 = x0 + pw, mid = (x0 + x1) / 2, isFlat = large && j === pockets - 1;
      el('path', { d: 'M' + x0 + ',' + bot + ' V' + (top + 12) + ' C' + (x0 + pw * .15) + ',' + (top - 8) + ' ' + (x1 - pw * .15) + ',' + (top - 8) + ' ' + x1 + ',' + (top + 12) + ' V' + bot + ' Z',
        fill: isFlat ? t.hex : 'url(#pd-tube)', stroke: t.edge, 'stroke-width': 1.4 }, g);
      if (!isFlat) {
        el('rect', { x: mid - pw * .17, y: top + 58, width: pw * .34, height: 64, rx: pw * .17, fill: t.edge, opacity: '.7' }, g);
        el('rect', { x: mid - pw * .12, y: top + 62, width: pw * .24, height: 56, rx: pw * .12, fill: 'url(#pd-wood)' }, g);
      }
      [top + 12, (top + bot) / 2, bot - 10].forEach(function (y) { rivet(x0 + 5, y, 3.2); });
      if (j === pockets - 1) [top + 12, (top + bot) / 2, bot - 10].forEach(function (y) { rivet(x1 - 5, y, 3.2); });
    }
    [top + 76].forEach(function (y) { rivet(FX + 9, y, 3.2); rivet(R - 13, y, 3.2); });
  }
};
