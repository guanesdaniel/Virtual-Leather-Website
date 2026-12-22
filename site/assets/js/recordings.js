/* Virtual Leather — visit recordings and heatmaps (Microsoft Clarity).
 *
 * Shows the owner how visitors scroll, what they click and where they get stuck. analytics.js loads this file only
 * when clarityProjectId is set (src/config.json) and the visitor has agreed to recordings, after the page has
 * finished loading. Rules:
 *   - what visitors type is never recorded: Clarity always hides form fields, and PRIVATE below hides every other
 *     place where the designers and the cart repeat it (preview, summary, logo, cart lines). This holds whatever
 *     masking is chosen in Clarity's own settings;
 *   - pages about a real order (thank-you page, review form) are never recorded, nor is any address with a private
 *     key in it. Stripe's and PayPal's payment pages aren't ours, so they can't be recorded at all;
 *   - Microsoft is told not to store anything for advertising (ad_Storage: denied).
 * A new place that shows what a customer typed or uploaded must be added to PRIVATE.
 */
(function () {
  'use strict';
  var C = window.VL_CONFIG || {};
  if (!C.clarityProjectId || window.VL.recording) return;
  var agreed = window.VL.consent.get();
  if (!agreed || !agreed.recordings) return;   // changed their mind while this file was loading

  var PRIVATE = [
    '#apron-preview', '#pd-preview', '.mini-preview',       // the design being made: words and logo
    '#sum-engraving', '#pd-sum-engraving',                  // the same words in the summary
    '#sum-size', '#size-note',                              // height and weight
    '.logo-kept',                                           // the name of the logo file
    '#design-whatsapp', '#pd-whatsapp', '#logo-next', '#pd-logo-next',   // links carrying the design
    '[data-cart-lines]', '[data-edit-designs]'              // the cart's items, with their engraving and contact details
  ].join(',');

  var NEVER = /^\/(order-complete|review)\b/;
  var KEYED = /[?&#\/;](key|token|access_?token|auth|secret|session|session_id)=/i;
  function isPrivate(address) {
    var u;
    try { u = new URL(address); } catch (e) { return false; }
    return KEYED.test(u.href) || (u.host === location.host && NEVER.test(u.pathname));
  }
  // The page before counts too: Clarity notes its full address.
  if (isPrivate(location.href) || isPrivate(document.referrer)) return;

  Array.prototype.forEach.call(document.querySelectorAll(PRIVATE), function (n) { n.setAttribute('data-clarity-mask', 'true'); });

  // Clarity notes the address of every link clicked, even inside a hidden part. WhatsApp and email links carry the
  // customer's design, and "Edit design" links its reference, so scripts reading .href on those get the address
  // without what follows "?". The link itself (its attribute, which the browser follows) is untouched.
  // The window hears a click before Clarity, which listens on the document.
  function hideQuery(e) {
    var a = e.target && e.target.closest && e.target.closest('a[href*="wa.me/"], a[href^="mailto:"], a[href*="?edit="]');
    if (!a || Object.prototype.hasOwnProperty.call(a, 'href')) return;
    Object.defineProperty(a, 'href', {
      configurable: true,
      get: function () { return (a.getAttribute('href') || '').split('?')[0]; },
      set: function (v) { a.setAttribute('href', v); }
    });
  }
  window.addEventListener('click', hideQuery, true);
  window.addEventListener('contextmenu', hideQuery, true);

  window.VL.recording = true;
  window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
  window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.clarity.ms/tag/' + encodeURIComponent(C.clarityProjectId);
  document.head.appendChild(s);
})();
