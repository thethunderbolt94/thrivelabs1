/* Room 6: Voices from the room.
   Each voice lights its chair in the ring as it comes into view and the chair stays lit. Desktop: the voices
   stack and the active one is the last whose top has passed 62% of the screen. Phones: the voices are a
   scroll-snap row and the active one is the card nearest the middle of the row.
   Markup without this script is the finished state (every voice chair lit). */
(function () {
  'use strict';

  var win = window, doc = document;
  var root = doc.getElementById('voices');
  if (!root) return;

  try { run(); } catch (e) { try { console.error('[voices]', e); } catch (_) { /* ignore */ } }

  function run() {
    var list = root.querySelector('[data-vlist]');
    var cards = Array.prototype.slice.call(root.querySelectorAll('.vc__card'));
    var chairs = Array.prototype.slice.call(root.querySelectorAll('.vc__chair'));
    if (!list || !cards.length || !chairs.length) return;

    var phone = win.matchMedia ? win.matchMedia('(max-width: 759.98px)') : null;
    var shown = -2, queued = 0;

    function chairFor(v) {
      for (var i = 0; i < chairs.length; i++) if (chairs[i].getAttribute('data-voice') === String(v)) return chairs[i];
      return null;
    }
    var byVoice = cards.map(function (c) { return chairFor(c.getAttribute('data-voice')); });

    function show(n) {
      if (n === shown) return;
      shown = n;
      cards.forEach(function (c, i) {
        c.classList.toggle('is-active', i === n);
        var ch = byVoice[i];
        if (!ch) return;
        ch.classList.toggle('is-lit', i <= n);
        ch.classList.toggle('is-active', i === n);
      });
    }

    function activeDesktop() {
      var h = win.innerHeight || doc.documentElement.clientHeight || 800, n = -1;
      for (var i = 0; i < cards.length; i++) {
        var r = cards[i].getBoundingClientRect();
        if (r.top < h * 0.62) n = i;
      }
      return n;
    }

    function activeTrack() {
      var box = list.getBoundingClientRect(), mid = box.left + box.width / 2, best = 0, bestD = Infinity;
      // the first card sits at the left edge, so a track that has not moved is "card 0"
      if (list.scrollLeft < 8) return 0;
      for (var i = 0; i < cards.length; i++) {
        var r = cards[i].getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - mid);
        if (d < bestD) { bestD = d; best = i; }
      }
      // at the far end the last card can never reach the middle
      if (list.scrollLeft + list.clientWidth >= list.scrollWidth - 8) best = cards.length - 1;
      return best;
    }

    // On phones the row of voices scrolls sideways: let keyboard users reach it and say what it is
    function sync() {
      var on = !!(phone && phone.matches);
      if (on) { list.setAttribute('tabindex', '0'); list.setAttribute('role', 'region'); list.setAttribute('aria-label', 'Voices from the room'); }
      else { list.removeAttribute('tabindex'); list.removeAttribute('role'); list.removeAttribute('aria-label'); }
    }

    // reduced motion: the finished state stays (every voice chair lit); only the keyboard help below runs
    if (win.VB && win.VB.reduced) {
      sync();
      win.addEventListener('resize', sync);
      return;
    }

    function update() {
      queued = 0;
      sync();
      show(phone && phone.matches ? activeTrack() : activeDesktop());
    }
    function schedule() {
      if (queued) return;
      queued = win.requestAnimationFrame ? win.requestAnimationFrame(update) : win.setTimeout(update, 16);
      if (!win.requestAnimationFrame) return;
      win.setTimeout(function () { if (queued) { queued = 0; update(); } }, 140);   // rAF is paused in hidden tabs
    }

    win.addEventListener('scroll', schedule, { passive: true });
    win.addEventListener('resize', schedule);
    win.addEventListener('load', schedule);
    list.addEventListener('scroll', schedule, { passive: true });
    if (doc.fonts && doc.fonts.ready && doc.fonts.ready.then) doc.fonts.ready.then(schedule, function () { /* ignore */ });
    win.setTimeout(schedule, 900);
    win.setTimeout(schedule, 2500);

    update();
  }
})();
