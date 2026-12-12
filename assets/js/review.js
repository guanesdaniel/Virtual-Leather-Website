/* The review page (/review/?o=<order>&t=<token>), opened from the email a website customer gets about a week after
 * delivery (worker/src/reviews.js). It asks the order Worker who the link is for, then sends the review there. The
 * photo goes to Cloudinary first (VL.uploadOrderFile in main.js). Nothing is shown on the site until the owner
 * approves it. */
(function () {
  'use strict';
  var C = window.VL_CONFIG || {};
  var $ = function (s) { return document.querySelector(s); };
  var form = $('[data-review-form]'), msg = $('[data-review-message]'), loading = $('[data-review-loading]');
  if (!form) return;
  var q = new URLSearchParams(location.search), o = q.get('o') || '', t = q.get('t') || '';
  var api = String(C.orderWorker || '').replace(/\/+$/, '') + '/review';
  var contact = ' If you need help, reply to our email or write to <a href="mailto:' + C.email + '">' + C.email + '</a>.';
  function show(html) { loading.hidden = true; form.hidden = true; msg.hidden = false; msg.innerHTML = html; msg.setAttribute('tabindex', '-1'); msg.focus(); }
  var NOT_OK = {
    used: '<p><strong>Thank you, we already have your review.</strong></p>',
    expired: '<p>This review link has expired.</p>',
    invalid: '<p>This review link isn\'t valid. Please use the link in your email exactly as it is.</p>'
  };
  if (!C.orderWorker || !o || !t || !window.fetch) { show(NOT_OK.invalid.replace('</p>', contact + '</p>')); return; }

  var products = [];
  fetch(api + '?o=' + encodeURIComponent(o) + '&t=' + encodeURIComponent(t))
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (!j.ok) return show((NOT_OK[j.error] || NOT_OK.invalid).replace('</p>', contact + '</p>'));
      products = j.products || [];
      loading.hidden = true;
      form.hidden = false;
      var group = function (id) { return ((C.products || {})[id] || {}).group; };
      // Aprons, bags and the knife roll first, the extras after them.
      products.sort(function (a, b) { return (group(a.id) === 'extras') - (group(b.id) === 'extras'); });
      $('[data-review-hello]').textContent = (j.first ? 'Hi ' + j.first + ', thank' : 'Thank') + ' you for your order. How do you like ' +
        (products.length === 1 ? 'your ' + products[0].name : 'it') + '?';
      if (products.length > 1) {
        var list = $('[data-review-product-list]');
        products.forEach(function (p, i) {
          var l = document.createElement('label'), r = document.createElement('input');
          l.className = 'review-product-choice';
          r.type = 'radio'; r.name = 'product'; r.value = p.id; r.checked = i === 0;
          l.appendChild(r); l.appendChild(document.createTextNode(p.name));
          list.appendChild(l);
        });
        $('[data-review-products]').hidden = false;
      }
      form.elements.name.value = j.showName || '';
    })
    .catch(function () { show('<p>We couldn\'t load your order just now. Please try again in a few minutes.' + contact + '</p>'); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var checked = form.querySelector('input[name="rating"]:checked'), err = $('[data-review-rating-error]');
    if (!checked) { err.textContent = 'Please choose from 1 to 5 stars.'; form.querySelector('#rv-5').focus(); return; }
    err.textContent = '';
    var btn = form.querySelector('button[type="submit"]');
    btn.disabled = true; btn.textContent = 'Sending…';
    var pick = form.querySelector('input[name="product"]:checked');
    var file = form.elements.photo.files && form.elements.photo.files[0];
    var upload = file && window.VL && VL.uploadOrderFile
      ? VL.uploadOrderFile(file, 'review-' + o + '.' + (file.name.split('.').pop() || 'jpg'), 'review-' + o).catch(function () { return ''; })
      : Promise.resolve('');
    upload.then(function (photo) {
      return fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({
        o: o, t: t, rating: Number(checked.value), text: form.elements.text.value, name: form.elements.name.value,
        productId: pick ? pick.value : (products[0] || {}).id, photo: photo || '' }) });
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j.ok) return show('<p><strong>Thank you for your review!</strong> It will appear on our website once we\'ve checked it.</p><p><a href="/">Back to Virtual Leather</a></p>');
      if (NOT_OK[j.error]) return show(NOT_OK[j.error].replace('</p>', contact + '</p>'));
      throw new Error(j.error || 'failed');
    }).catch(function () {
      btn.disabled = false; btn.textContent = 'Send my review';
      err.textContent = 'Sorry, your review didn\'t send. Please try again.';
    });
  });
})();
