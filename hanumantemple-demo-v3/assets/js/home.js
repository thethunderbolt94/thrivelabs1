/* Sri Yoga Hanuman Temple: the home page only.
   On a computer, a soft lamp light follows the pointer across each seva tile, a little behind it, like a lamp
   carried in the hand. It moves only with the pointer: nothing runs on a phone, or for visitors who ask for less motion. */
(function () {
  'use strict';
  var mq = window.matchMedia;
  if (!mq || !mq('(hover: hover) and (pointer: fine)').matches || mq('(prefers-reduced-motion: reduce)').matches) return;

  Array.prototype.forEach.call(document.querySelectorAll('.sevaq__item'), function (tile) {
    var light = document.createElement('span');
    light.className = 'sevaq__aarti';
    light.setAttribute('aria-hidden', 'true');
    tile.insertBefore(light, tile.firstChild);

    var frame = 0, x = 0, y = 0;
    var at = function (e) { var r = tile.getBoundingClientRect(); x = Math.round(e.clientX - r.left); y = Math.round(e.clientY - r.top); };
    var place = function () { frame = 0; light.style.setProperty('--mx', x + 'px'); light.style.setProperty('--my', y + 'px'); };

    // the light starts where the pointer came in, then follows it
    tile.addEventListener('pointerenter', function (e) {
      at(e);
      light.classList.remove('is-on');
      place();
      void light.offsetWidth;
      light.classList.add('is-on');
    });
    tile.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      at(e);
      if (!frame) frame = window.requestAnimationFrame(place);
    });
  });
})();
