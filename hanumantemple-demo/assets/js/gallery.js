(function () {
  var buttons = Array.prototype.slice.call(document.querySelectorAll('.wall__btn'));
  if (!buttons.length || typeof HTMLDialogElement === 'undefined') return;

  var chev = function (d) {
    return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  };

  var dlg = document.createElement('dialog');
  dlg.className = 'lightbox';
  dlg.setAttribute('aria-label', 'Photo viewer');
  dlg.innerHTML =
    '<div class="lightbox__stage"><img alt="" decoding="async"></div>' +
    '<div class="lightbox__bar">' +
      '<p class="lightbox__cap" aria-live="polite"></p>' +
      '<div class="lightbox__nav">' +
        '<button type="button" data-prev aria-label="Previous photo">' + chev('M15 5l-7 7 7 7') + '</button>' +
        '<button type="button" data-next aria-label="Next photo">' + chev('M9 5l7 7-7 7') + '</button>' +
        '<button type="button" class="lightbox__close" data-close aria-label="Close photo viewer">Close</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(dlg);

  var img = dlg.querySelector('img');
  var cap = dlg.querySelector('.lightbox__cap');
  var current = 0, opener = null, token = 0;

  function show(i) {
    current = (i + buttons.length) % buttons.length;
    var btn = buttons[current];
    var thumb = btn.querySelector('img');
    var full = btn.getAttribute('data-full');
    var mine = ++token;
    img.alt = thumb.alt;
    img.classList.add('is-loading');
    img.src = thumb.currentSrc || thumb.src; // placeholder while the large one loads
    cap.textContent = btn.getAttribute('data-cap') + ' (' + (current + 1) + ' of ' + buttons.length + ')';
    var big = new Image();
    big.onload = function () {
      if (mine !== token) return;
      img.src = full;
      img.classList.remove('is-loading');
    };
    big.onerror = function () { if (mine === token) img.classList.remove('is-loading'); };
    big.src = full;
  }

  buttons.forEach(function (btn, i) {
    btn.addEventListener('click', function () {
      opener = btn;
      show(i);
      dlg.showModal();
      dlg.querySelector('[data-close]').focus();
    });
  });

  dlg.querySelector('[data-prev]').addEventListener('click', function () { show(current - 1); });
  dlg.querySelector('[data-next]').addEventListener('click', function () { show(current + 1); });
  dlg.querySelector('[data-close]').addEventListener('click', function () { dlg.close(); });

  dlg.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(current - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); show(current + 1); }
  });

  // swipe sideways for the next or previous photo
  var downX = null, downY = null;
  dlg.addEventListener('touchstart', function (e) { var t = e.changedTouches[0]; downX = t.clientX; downY = t.clientY; }, { passive: true });
  dlg.addEventListener('touchend', function (e) {
    if (downX === null) return;
    var t = e.changedTouches[0], dx = t.clientX - downX, dy = t.clientY - downY;
    downX = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > 1.5 * Math.abs(dy)) show(current + (dx < 0 ? 1 : -1));
  }, { passive: true });

  // a click on the backdrop lands on the dialog element itself
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });

  dlg.addEventListener('close', function () {
    token++;
    if (opener) opener.focus();
  });
})();
