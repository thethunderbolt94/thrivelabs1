// The Zeffy mortgage form on the Give page (#mortgage). Zeffy's own embed script draws the form in an
// iframe and resizes it as the donor moves through the steps. It is loaded only when the form comes near
// the screen (or at once when the page is opened at #mortgage), so the rest of the page stays quick.
// If the script cannot load, the plain iframe from Zeffy's snippet is shown instead, and the
// "open it on Zeffy" link under the form always works.
(function () {
  'use strict';
  var box = document.querySelector('[data-zeffy-embed]');
  if (!box) return;
  var SRC = 'https://www.zeffy.com/embed/v2/zeffy-embed.js';
  var started = false;
  function fallback() {
    var list = document.querySelectorAll('[data-zeffy-embed-fallback]');
    for (var i = 0; i < list.length; i++) {
      list[i].hidden = false;
      var frames = list[i].querySelectorAll('iframe[data-zeffy-embed-src]');
      for (var j = 0; j < frames.length; j++) frames[j].src = frames[j].getAttribute('data-zeffy-embed-src');
    }
    box.hidden = true;
  }
  function load() {
    if (started) return;
    started = true;
    var s = document.createElement('script');
    s.src = SRC;
    s.async = true;
    s.onerror = fallback;
    document.head.appendChild(s);
  }
  if (!('IntersectionObserver' in window) || location.hash === '#mortgage') { load(); return; }
  var io = new IntersectionObserver(function (entries) {
    for (var i = 0; i < entries.length; i++) if (entries[i].isIntersecting) { io.disconnect(); load(); return; }
  }, { rootMargin: '900px 0px' });
  io.observe(box);
})();
