/* Virtual Leather — the leather duffle bag for the product designer (product-designer.js).
   Two views, like Juan Miguel's designer (Daniel, 14 Dec 2026): "Side" (the bag from the side, between its two
   handle bands, with the round end on the right) and "Round end" (the bag turned towards you, its round end in
   front). Drawing units: each view is 1000 × 720; the side view is 760 units for the bag's 50 cm length
   (1.52 per mm); the round end is 440 units across for its 27.5 cm (1.6 per mm). */
(function () {
  var H = 720;                                  // height of one view; the round end view starts at y = H
  // Side view: the body from x 100 to 860, top 260, bottom 670; bands at 270 and 668 (42 wide).
  var SIDE = { top: 260, bot: 670, x0: 170, x1: 860, bands: [270, 668], bw: 42 };
  // Round end view: its centre F, radius R, and where the far end sits (F + D).
  var F = { x: 600, y: H + 452 }, R = 220, D = { x: -290, y: -145 };
  // Juan Miguel's sizes and engraving areas (MarketCenter /api/catalogo, 12 Dec 2026): side 200 × 170 / 220 × 175 /
  // 250 × 200 mm, round end 156 × 130 / 172 × 172 / 180 × 200 mm on ends 242 / 275 / 314 mm across.
  var BODY = { x: 323, y: 332, w: 334, h: 266 };   // the side's engraving area as drawn (220 × 175 mm on the medium bag)
  function lidZone(mmAcross, a) {
    var k = 2 * R / mmAcross, w = a.w * k, h = a.h * k;
    return { zone: { x: F.x - w / 2, y: F.y - h / 2, w: w, h: h }, perMm: k };
  }
  var LID = { small: lidZone(242, { w: 156, h: 130 }), medium: lidZone(275, { w: 172, h: 172 }), large: lidZone(314.3, { w: 180, h: 200 }) };

  window.VL_PRODUCT_DESIGN = {
    id: 619501024,
    name: 'personalized leather duffle bag',
    label: 'Duffle bag',
    mc: 'maleta-mediana',   // MarketCenter's name for it (the order Worker sends it to Juan Miguel's workshop)
    price: 180,
    // layout: bump when the drawing changes, so drafts saved on this device start their engravings centred again.
    layout: 2,
    // oneLogo: one image or logo per place (side, round end), as in the workshop's own designer.
    oneLogo: true,
    viewBox: '0 0 1000 ' + 2 * H,
    desc: 'The duffle bag from the side, and turned to show its round end',
    // One "add an engraving" button: each engraving picks text or image/logo, and the side or the round end.
    oneAdd: true,
    views: {
      side: { label: 'Side', box: '0 0 1000 ' + H },
      lid: { label: 'Round end', box: '0 ' + H + ' 1000 ' + H }
    },
    // Sizes. Medium is the bag the Ecwid shop sells (ecwid null: no Size option there); Small and Large are sold only
    // with our own Stripe checkout (their buttons are .stripe-only). The drawing stays the same; each size's mm per
    // drawing unit follows its engraving area.
    sizes: [
      { key: 'small', label: 'Small', ecwid: ['Small: 40 x 24 cm'], mc: 'maleta-pequena', price: 160, summary: 'Small, 40 × 24 cm',
        places: { body: { perMm: 1.52 * 220 / 200, logo: [30, 130, 80] }, lid: { zone: LID.small.zone, perMm: LID.small.perMm, logo: [30, 130, 90] } } },
      { key: 'medium', label: 'Medium', ecwid: [null], mc: 'maleta-mediana', price: 180, summary: 'Medium, 50 × 27 cm' },
      { key: 'large', label: 'Large', ecwid: ['Large: 57 x 31 cm'], mc: 'maleta-grande', price: 250, summary: 'Large, 57 × 31 cm',
        places: { body: { perMm: 1.52 * 220 / 250, logo: [30, 190, 110] }, lid: { zone: LID.large.zone, perMm: LID.large.perMm, logo: [30, 175, 110] } } }
    ],
    // Where engravings can go. zone: the box (x, y, w, h) the engraving stays inside (Juan Miguel's area).
    // perMm: drawing units per millimetre there. text / logo: height in mm (min, max, starting size).
    places: {
      body: {
        label: 'Side', long: 'the side, between the bands', view: 'side',
        zone: BODY, perMm: 1.52,
        text: [10, 60, 30], logo: [30, 150, 90]
      },
      lid: {
        label: 'Round end', long: 'the round end', view: 'lid',
        zone: LID.medium.zone, perMm: LID.medium.perMm,
        text: [10, 50, 24], logo: [30, 160, 100]
      }
    },
    // Draws the bag into g (an empty SVG group). t = the leather tone of the bag, s = straps and handles;
    // each has hex, hi (highlight), edge (shadow). h.el(name, attrs, parent) makes an SVG element.
    draw: function (g, t, s, h) {
      var el = h.el, defs = el('defs', {}, g);
      function lin(id, stops, x1, y1, x2, y2, units) {
        var gr = el('linearGradient', { id: id, x1: x1, y1: y1, x2: x2, y2: y2, gradientUnits: units || 'objectBoundingBox' }, defs);
        stops.forEach(function (st) { el('stop', { offset: st[0], 'stop-color': st[1] }, gr); });
      }
      function rad(id, tone, cx, cy) {
        var gr = el('radialGradient', { id: id, cx: cx, cy: cy, r: '.75' }, defs);
        el('stop', { offset: '0', 'stop-color': tone.hi }, gr);
        el('stop', { offset: '.55', 'stop-color': tone.hex }, gr);
        el('stop', { offset: '1', 'stop-color': tone.edge }, gr);
      }
      lin('pd-body', [['0', t.hi], ['.35', t.hex], ['.8', t.edge], ['1', t.edge]], 0, 0, 0, 1);
      lin('pd-band', [['0', s.edge], ['.3', s.hi], ['.7', s.hex], ['1', s.edge]], 0, 0, 1, 0);
      lin('pd-strap', [['0', s.hi], ['.5', s.hex], ['1', s.edge]], 0, 0, 0, 1);
      rad('pd-end', t, '.4', '.35');
      var grain = el('filter', { id: 'pd-grain', x: 0, y: 0, width: 1, height: 1 }, defs);
      el('feTurbulence', { type: 'fractalNoise', baseFrequency: '.008 .02', numOctaves: 3, seed: 3, result: 'n' }, grain);
      el('feColorMatrix', { in: 'n', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .22 0', result: 'g' }, grain);
      el('feComposite', { in: 'g', in2: 'SourceAlpha', operator: 'in' }, grain);
      function leather(d, fill, stroke) {
        el('path', { d: d, fill: fill, stroke: stroke || t.edge, 'stroke-width': 2 }, g);
        el('path', { d: d, fill: '#fff', filter: 'url(#pd-grain)' }, g);
      }
      function strap(d, w) {
        el('path', { d: d, fill: 'none', stroke: s.edge, 'stroke-width': w + 4, 'stroke-linecap': 'round' }, g);
        el('path', { d: d, fill: 'none', stroke: s.hex, 'stroke-width': w, 'stroke-linecap': 'round' }, g);
        el('path', { d: d, fill: 'none', stroke: s.hi, 'stroke-width': w * .28, 'stroke-linecap': 'round', opacity: '.45' }, g);
      }
      var metal = '#c8c3bb', metalEdge = '#6f6a62';

      /* ---------- View 1: the side ---------- */
      var top = SIDE.top, bot = SIDE.bot, cy = (top + bot) / 2, ry = (bot - top) / 2;
      el('rect', { x: 0, y: 0, width: 1000, height: H, fill: '#f4efe8' }, g);
      el('ellipse', { cx: 500, cy: bot + 16, rx: 430, ry: 16, fill: '#000', opacity: '.13' }, g);
      // Shoulder strap behind the bag: from the far left of the top, over to the ring on the round end.
      strap('M205,' + (top + 10) + ' C330,' + (top - 120) + ' 640,' + (top - 200) + ' 860,' + (top - 205) + ' C960,' + (top - 208) + ' 965,' + (top - 120) + ' 925,' + (top - 4), 40);
      // Back handle (a little higher and to the right), then the body.
      strap('M' + (SIDE.bands[0] + 40) + ',' + (top + 6) + ' C' + (SIDE.bands[0] + 70) + ',' + (top - 205) + ' ' + (SIDE.bands[1] + 30) + ',' + (top - 205) + ' ' + (SIDE.bands[1] + 50) + ',' + (top + 6), 34);
      var body = 'M' + SIDE.x0 + ',' + top + ' H' + SIDE.x1 + ' V' + bot + ' H' + SIDE.x0 + ' A70,' + ry + ' 0 0 1 ' + SIDE.x0 + ',' + top + ' Z';
      leather(body, 'url(#pd-body)');
      // The round end on the right, seen at an angle: piping, then the stitched face.
      el('ellipse', { cx: SIDE.x1, cy: cy, rx: 78, ry: ry, fill: 'url(#pd-end)', stroke: t.edge, 'stroke-width': 5 }, g);
      el('ellipse', { cx: SIDE.x1, cy: cy, rx: 78, ry: ry, fill: '#fff', filter: 'url(#pd-grain)' }, g);
      el('ellipse', { cx: SIDE.x1, cy: cy, rx: 64, ry: ry - 16, fill: 'none', stroke: t.edge, 'stroke-width': 1.6, 'stroke-dasharray': '6 6', opacity: '.7' }, g);
      el('path', { d: 'M' + (SIDE.x1 - 50) + ',' + (top + 40) + ' V' + (bot - 40), stroke: t.edge, 'stroke-width': 1.4, 'stroke-dasharray': '6 6', opacity: '.5' }, g);
      // The zip along the top, with its two pulls in the middle.
      el('rect', { x: SIDE.x0 + 20, y: top + 6, width: SIDE.x1 - SIDE.x0 - 40, height: 14, rx: 3, fill: '#2a1d16' }, g);
      el('path', { d: 'M' + (SIDE.x0 + 24) + ',' + (top + 13) + ' H' + (SIDE.x1 - 24), stroke: '#6d5c50', 'stroke-width': 8, 'stroke-dasharray': '2 3' }, g);
      [-14, 14].forEach(function (dx) { el('rect', { x: 490 + dx - 7, y: top + 8, width: 14, height: 40, rx: 6, fill: '#1e1a17', stroke: '#000', 'stroke-width': 1 }, g); });
      // Front handle: over the top, from band to band.
      strap('M' + (SIDE.bands[0] + SIDE.bw / 2) + ',' + (top + 30) + ' C' + (SIDE.bands[0] + 10) + ',' + (top - 190) + ' ' + (SIDE.bands[1] + 32) + ',' + (top - 190) + ' ' + (SIDE.bands[1] + SIDE.bw / 2) + ',' + (top + 30), 38);
      // The two leather bands down the side, with stitching and rivets.
      SIDE.bands.forEach(function (x) {
        el('rect', { x: x, y: top - 6, width: SIDE.bw, height: bot - top + 12, rx: 5, fill: 'url(#pd-band)', stroke: s.edge, 'stroke-width': 1.5 }, g);
        [x + 6, x + SIDE.bw - 6].forEach(function (sx) {
          el('path', { d: 'M' + sx + ',' + (top + 4) + ' V' + (bot - 4), stroke: s.hi, 'stroke-width': 1.4, 'stroke-dasharray': '6 6', opacity: '.55' }, g);
        });
        [top + 80, top + 260].forEach(function (y) { el('circle', { cx: x + SIDE.bw / 2, cy: y, r: 5, fill: metal, stroke: metalEdge, 'stroke-width': 1.5 }, g); });
      });
      // The ring the shoulder strap hangs from, on top of the round end.
      el('rect', { x: 915, y: top - 14, width: 20, height: 26, rx: 5, fill: 'none', stroke: metal, 'stroke-width': 5 }, g);
      el('rect', { x: 914, y: top + 8, width: 22, height: 38, rx: 4, fill: s.hex, stroke: s.edge, 'stroke-width': 1.5 }, g);

      /* ---------- View 2: the round end, in front ---------- */
      el('rect', { x: 0, y: H, width: 1000, height: H, fill: '#f4efe8' }, g);
      var B = { x: F.x + D.x, y: F.y + D.y }, len = Math.sqrt(D.x * D.x + D.y * D.y), n = { x: -D.y / len * R, y: D.x / len * R };
      // n points up and to the right... flip so it points to the top of the bag.
      if (n.y > 0) { n.x = -n.x; n.y = -n.y; }
      function pt(p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }
      function add(p, q, k) { return { x: p.x + q.x * (k == null ? 1 : k), y: p.y + q.y * (k == null ? 1 : k) }; }
      el('ellipse', { cx: F.x - 60, cy: F.y + R - 4, rx: 420, ry: 22, fill: '#000', opacity: '.13' }, g);
      // The far end and the body between the two ends.
      lin('pd-tube', [['0', t.hi], ['.3', t.hex], ['.85', t.edge], ['1', t.edge]], add(F, n).x, add(F, n).y, add(F, n, -1).x, add(F, n, -1).y, 'userSpaceOnUse');
      // The half of a ring around the body that faces the far end (the part you see), as a path: centre c, radius r.
      var u = { x: D.x / len, y: D.y / len }, a0 = Math.atan2(n.y, n.x);
      function halfRing(c, r) {
        var pts = [], dir = Math.cos(a0 + Math.PI / 2) * u.x + Math.sin(a0 + Math.PI / 2) * u.y > 0 ? 1 : -1;
        for (var i = 0; i <= 36; i++) { var a = a0 + dir * Math.PI * i / 36; pts.push((c.x + r * Math.cos(a)).toFixed(1) + ',' + (c.y + r * Math.sin(a)).toFixed(1)); }
        return 'M' + pts.join(' L');
      }
      // The body: from the far end's outline to the round end in front.
      leather(halfRing(B, R) + ' L' + pt(add(F, n, -1)) + ' L' + pt(add(F, n)) + ' Z', 'url(#pd-tube)');
      // The piping of the far end, and a dark band near the front end, where you see them.
      el('path', { d: halfRing(B, R - 4), fill: 'none', stroke: s.edge, 'stroke-width': 10, opacity: '.85' }, g);
      el('path', { d: halfRing(add(F, D, .1), R - 3), fill: 'none', stroke: s.edge, 'stroke-width': 14, opacity: '.85' }, g);
      // The zip along the top of the body.
      var z0 = add(add(B, n, .93), D, -.08), z1 = add(add(F, n, .93), D, .12);
      el('path', { d: 'M' + pt(z0) + ' L' + pt(z1), stroke: '#2a1d16', 'stroke-width': 12, 'stroke-linecap': 'round' }, g);
      el('path', { d: 'M' + pt(z0) + ' L' + pt(z1), stroke: '#cfc6bb', 'stroke-width': 7, 'stroke-dasharray': '2 3' }, g);
      // The two handles over the top.
      [0.38, 0.62].forEach(function (k, i) {
        var a = add(add(F, D, k + 0.18), n, .97), b = add(add(F, D, k - 0.18), n, .97), lift = 160 - i * 10;
        strap('M' + pt(a) + ' C' + (a.x + 10) + ',' + (a.y - lift) + ' ' + (b.x + 10) + ',' + (b.y - lift) + ' ' + pt(b), 34);
      });
      // The round end in front: piping, the leather, its stitching.
      el('circle', { cx: F.x, cy: F.y, r: R + 6, fill: t.edge }, g);
      el('circle', { cx: F.x, cy: F.y, r: R, fill: 'url(#pd-end)', stroke: t.edge, 'stroke-width': 2 }, g);
      el('circle', { cx: F.x, cy: F.y, r: R, fill: '#fff', filter: 'url(#pd-grain)' }, g);
      el('circle', { cx: F.x, cy: F.y, r: R - 18, fill: 'none', stroke: t.edge, 'stroke-width': 1.6, 'stroke-dasharray': '6 6', opacity: '.7' }, g);
      el('circle', { cx: F.x, cy: F.y, r: R - 8, fill: 'none', stroke: t.edge, 'stroke-width': 1.2, opacity: '.5' }, g);
      // The tab and ring at the top of the round end (where the shoulder strap clips on).
      var tab = { x: F.x + 0.36 * R, y: F.y - 0.93 * R };
      el('path', { d: 'M' + (tab.x - 14) + ',' + (tab.y - 30) + ' a14,14 0 0 1 28,0 v14 h-28 Z', fill: 'none', stroke: metal, 'stroke-width': 6 }, g);
      el('rect', { x: tab.x - 22, y: tab.y - 18, width: 44, height: 56, rx: 6, fill: s.hex, stroke: s.edge, 'stroke-width': 2 }, g);
      [tab.y - 2, tab.y + 20].forEach(function (y) { el('circle', { cx: tab.x, cy: y, r: 4.5, fill: metal, stroke: metalEdge, 'stroke-width': 1.2 }, g); });
    }
  };
})();
