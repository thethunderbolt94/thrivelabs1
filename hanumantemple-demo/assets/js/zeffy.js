// Zeffy's donation forms on the page: the mortgage form on the Donate page (#mortgage) and, in the v3
// preview, the monthly form inside the giving card (#monthly). Zeffy's own embed script draws every
// [data-zeffy-embed] box as an iframe and resizes it as the donor moves through the steps. The script is
// loaded once, when any box comes near the screen (or at once when the page is opened at a link to a
// form), so the rest of the page stays quick. If it cannot load, the plain iframes from Zeffy's snippet
// are shown instead, and the "open it on Zeffy" link under each form always works.
// The v3 card brings this file with it, so the Donate page loads it twice; the second copy does nothing.
(function () {
  'use strict';
  if (window.zeffyEmbedStarted) return;
  window.zeffyEmbedStarted = true;
  var boxes = Array.prototype.slice.call(document.querySelectorAll('[data-zeffy-embed]'));
  if (!boxes.length) return;
  var SRC = 'https://www.zeffy.com/embed/v2/zeffy-embed.js';
  // Links that go straight to a form. #give is the home page section the v3 card sits in.
  var TO_FORM = ['#mortgage', '#monthly', '#once', '#give'];
  var started = false;
  function fallback() {
    var list = document.querySelectorAll('[data-zeffy-embed-fallback]');
    for (var i = 0; i < list.length; i++) {
      list[i].hidden = false;
      var frames = list[i].querySelectorAll('iframe[data-zeffy-embed-src]');
      for (var j = 0; j < frames.length; j++) frames[j].src = frames[j].getAttribute('data-zeffy-embed-src');
    }
    boxes.forEach(function (box) { box.hidden = true; });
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
  // Opened at one of those links, and the link leads to a form on this page: the section holding it,
  // or the block it sits in (#once is inside the v3 card, next to its form).
  function openedAtForm() {
    if (TO_FORM.indexOf(location.hash) < 0) return false;
    var target = document.getElementById(location.hash.slice(1));
    return !!target && boxes.some(function (box) {
      var block = box.parentNode.closest('[id]');
      return target.contains(box) || (!!block && block.contains(target));
    });
  }
  if (!('IntersectionObserver' in window) || openedAtForm()) { load(); return; }
  var io = new IntersectionObserver(function (entries) {
    for (var i = 0; i < entries.length; i++) if (entries[i].isIntersecting) { io.disconnect(); load(); return; }
  }, { rootMargin: '900px 0px' });
  boxes.forEach(function (box) { io.observe(box); });
})();
