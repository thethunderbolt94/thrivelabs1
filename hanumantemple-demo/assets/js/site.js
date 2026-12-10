/* Sri Yoga Hanuman Temple: shared behaviour.
   Menu, open-now status, the darshan curtain, the give card, copy buttons,
   the temple bell and the 108-bead garland. No libraries. */
(function () {
  'use strict';
  var doc = document, win = window;
  var $ = function (sel, root) { return (root || doc).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); };
  var reduced = win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- links to a section ---------- */
  // Photos and the events list change the page's height while it loads, so the browser's first jump can miss.
  var toHash = function () {
    if (!location.hash || location.hash.length < 2) return;
    var target = null;
    try { target = doc.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) {}
    if (target && target.scrollIntoView) target.scrollIntoView();
  };
  var touched = false;   // once the visitor is moving the page themself, leave it alone
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (t) {
    win.addEventListener(t, function () { touched = true; }, { passive: true, once: true });
  });
  var settle = function () { if (!touched) toHash(); doc.documentElement.classList.add('is-settled'); };
  if (doc.readyState === 'complete') settle(); else win.addEventListener('load', settle);
  doc.addEventListener('ev:drawn', function () { if (!touched) toHash(); });

  /* ---------- header and menu ---------- */
  var top = $('[data-top]'), burger = $('[data-burger]'), menu = $('#menu');
  if (top) {
    var onScroll = function () { top.classList.toggle('is-stuck', win.scrollY > 12); };
    win.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
  if (burger && menu) {
    var setMenu = function (open) {
      burger.setAttribute('aria-expanded', String(open));
      menu.classList.toggle('is-open', open);
      doc.body.classList.toggle('menu-open', open);
      // keep keyboard and screen-reader focus inside the open menu
      $$('main, footer, [data-givebar]').forEach(function (el) { el.inert = open; });
      if (open) { var firstLink = $('a', menu); if (firstLink) firstLink.focus(); }
    };
    burger.addEventListener('click', function () { setMenu(burger.getAttribute('aria-expanded') !== 'true'); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && burger.getAttribute('aria-expanded') === 'true') { setMenu(false); burger.focus(); }
    });
    var wide = win.matchMedia('(min-width: 62rem)');
    var onWide = function (m) { if (m.matches && burger.getAttribute('aria-expanded') === 'true') setMenu(false); };
    if (wide.addEventListener) wide.addEventListener('change', onWide); else if (wide.addListener) wide.addListener(onWide);
  }
  $$('[data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); });

  /* ---------- temple hours, in Vancouver time ---------- */
  // minutes from midnight; day 0 is Sunday
  var SPLIT = [[570, 780], [900, 1230]], FULL = [[570, 1230]];
  var HOURS = [SPLIT, SPLIT, FULL, [], SPLIT, SPLIT, FULL];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var CHANT_DAYS = [2, 6], CHANT_AT = 1080;

  function vancouverNow() {
    try {
      var parts = {};
      new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
      var day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
      if (day > -1) return { day: day, mins: (+parts.hour % 24) * 60 + (+parts.minute) };
    } catch (e) { /* fall through to the visitor's own clock */ }
    var t = new Date();
    return { day: t.getDay(), mins: t.getHours() * 60 + t.getMinutes() };
  }
  function clock(m) {
    var h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    return h + (mm ? ':' + (mm < 10 ? '0' : '') + mm : '') + ' ' + ap;
  }
  function nextOpening(day) {
    for (var i = 1; i <= 7; i++) {
      var d = (day + i) % 7;
      if (HOURS[d].length) return { label: i === 1 ? 'tomorrow' : DAYS[d], at: HOURS[d][0][0] };
    }
    return null;
  }
  function describe(now) {
    var today = HOURS[now.day], i, s;
    for (i = 0; i < today.length; i++) {
      s = today[i];
      if (now.mins >= s[0] && now.mins < s[1]) {
        var later = today[i + 1];
        return { state: 'open', short: 'Open now until ' + clock(s[1]),
          long: 'Open now until ' + clock(s[1]) + (later ? ', and again from ' + clock(later[0]) : '') };
      }
      if (now.mins < s[0]) {
        return i === 0
          ? { state: 'closed', short: 'Opens today at ' + clock(s[0]), long: 'Opens today at ' + clock(s[0]) }
          : { state: 'closed', short: 'Opens again at ' + clock(s[0]), long: 'Closed for the afternoon. Opens again at ' + clock(s[0]) };
      }
    }
    var n = nextOpening(now.day);
    var when = n ? 'Opens ' + n.label + ' at ' + clock(n.at) : '';
    if (!today.length) return { state: 'closed', short: 'Closed today. ' + when, long: 'Closed on Wednesdays. ' + when };
    return { state: 'closed', short: 'Closed now. ' + when, long: 'Closed for the night. ' + when };
  }
  function todayHours(now) {
    var today = HOURS[now.day];
    if (!today.length) return 'Closed on Wednesdays.';
    return DAYS[now.day] + ' hours: ' + today.map(function (s) { return clock(s[0]) + ' to ' + clock(s[1]); }).join(' and ') + '.';
  }
  function nextChant(now) {
    for (var i = 0; i <= 7; i++) {
      var d = (now.day + i) % 7;
      if (CHANT_DAYS.indexOf(d) === -1) continue;
      if (i === 0 && now.mins >= CHANT_AT) continue;
      if (i === 0) return 'Today at 6 pm';
      return (i === 1 ? 'Tomorrow' : DAYS[d]) + ' at 6 pm';
    }
    return 'Tuesday and Saturday at 6 pm';
  }
  function paintHours() {
    var now = vancouverNow(), d = describe(now);
    $$('[data-open-status]').forEach(function (el) {
      el.setAttribute('data-open-state', d.state);
      el.textContent = '';
      var dot = doc.createElement('span'); dot.className = 'dot'; dot.setAttribute('aria-hidden', 'true');
      el.appendChild(dot);
      el.appendChild(doc.createTextNode(el.getAttribute('data-open-style') === 'short' ? d.short : d.long));
    });
    $$('[data-today-status]').forEach(function (el) { el.textContent = d.short; });
    $$('[data-today-hours]').forEach(function (el) {
      var link = el.querySelector('a');
      el.textContent = todayHours(now) + ' ';
      if (link) el.appendChild(link);
    });
    $$('[data-next-chant]').forEach(function (el) { el.textContent = nextChant(now); });
    $$('[data-hours] [data-days]').forEach(function (row) {
      row.classList.toggle('is-today', row.getAttribute('data-days').split(' ').indexOf(String(now.day)) > -1);
    });
  }
  paintHours();
  win.setInterval(paintHours, 60000);

  /* ---------- the darshan curtain ---------- */
  var darshan = $('[data-darshan]');
  if (darshan) {
    var img = $('.arch__img img', darshan);
    var open = function () { darshan.classList.add('is-open'); };
    if (reduced || !img) open();
    else {
      var timer = win.setTimeout(open, 2200);
      var ready = function () { win.clearTimeout(timer); win.requestAnimationFrame(function () { win.setTimeout(open, 120); }); };
      if (img.complete && img.naturalWidth) ready();
      else { img.addEventListener('load', ready, { once: true }); img.addEventListener('error', ready, { once: true }); }
    }
  }

  /* ---------- give card: monthly or one time ---------- */
  $$('[data-give]').forEach(function (card) {
    var tabs = $$('[data-give-mode]', card), panels = $$('[data-give-panel]', card);
    var select = function (mode, focus) {
      tabs.forEach(function (t) {
        var on = t.getAttribute('data-give-mode') === mode;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        if (on && focus) t.focus();
      });
      panels.forEach(function (p) { p.hidden = p.getAttribute('data-give-panel') !== mode; });
    };
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(t.getAttribute('data-give-mode')); });
      t.addEventListener('keydown', function (e) {
        var next;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        else if (e.key === 'Home') next = tabs[0];
        else if (e.key === 'End') next = tabs[tabs.length - 1];
        else return;
        e.preventDefault();
        select(next.getAttribute('data-give-mode'), true);
      });
    });
    var fromHash = function () {
      if (location.hash === '#monthly') select('monthly');
      if (location.hash === '#once') select('once');
    };
    select('monthly');
    card.setAttribute('data-give-ready', '');
    fromHash();
    win.addEventListener('hashchange', fromHash);
  });

  /* ---------- one polite live region for short confirmations ---------- */
  var say = function (msg) {
    var region = $('[data-live]');
    if (!region) return;
    region.textContent = '';
    win.setTimeout(function () { region.textContent = msg; }, 40);
  };

  /* ---------- the moving line can be paused ---------- */
  $$('[data-ticker-pause]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var paused = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(paused));
      var line = btn.closest('[data-ticker]');
      if (line) line.classList.toggle('is-paused', paused);
    });
  });

  /* ---------- copy buttons ---------- */
  $$('[data-copy]').forEach(function (btn) {
    var label = btn.textContent;
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy');
      var done = function (ok) {
        btn.textContent = ok ? 'Copied' : 'Press and hold to copy';
        say(ok ? 'Email address copied.' : 'Copying did not work. Press and hold the address to copy it.');
        btn.classList.toggle('is-done', ok);
        win.setTimeout(function () { btn.textContent = label; btn.classList.remove('is-done'); }, 2200);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
      else {
        var ta = doc.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        doc.body.appendChild(ta); ta.select();
        var ok = false;
        try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
        doc.body.removeChild(ta); done(ok);
      }
    });
  });

  /* ---------- mobile give bar ---------- */
  var bar = $('[data-givebar]');
  if (bar) {
    var cardInView = false;
    var paintBar = function () { bar.classList.toggle('is-on', win.scrollY > win.innerHeight * 0.7 && !cardInView); };
    if ('IntersectionObserver' in win) {
      var seen = {};
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { seen[e.target.dataset.ioId] = e.isIntersecting; });
        cardInView = Object.keys(seen).some(function (k) { return seen[k]; });
        paintBar();
      }, { threshold: 0.25 });
      $$('[data-give], .foot__give').forEach(function (el, i) { el.dataset.ioId = String(i); io.observe(el); });
    }
    win.addEventListener('scroll', paintBar, { passive: true });
    paintBar();
  }

  /* ---------- sound: a small brass bell, synthesised ---------- */
  var audio = null;
  function ctx() {
    var AC = win.AudioContext || win.webkitAudioContext;
    if (!AC) return null;
    try {   // a browser that refuses sound must not stop the bell swinging or the count going up
      if (!audio) audio = new AC();
      if (audio.state === 'suspended') { var woke = audio.resume(); if (woke && woke.catch) woke.catch(function () {}); }
    } catch (e) { return null; }
    return audio;
  }
  function ring(level, pitch) { try { strike(level, pitch); } catch (e) { /* no sound: carry on */ } }
  function strike(level, pitch) {
    var ac = ctx();
    if (!ac) return;
    var t = ac.currentTime, out = ac.createGain();
    out.gain.value = level == null ? 0.5 : level;
    out.connect(ac.destination);
    var f0 = pitch || 830;
    // inharmonic partials of a struck bell, each fading at its own rate
    [[1, 1, 3.4], [2.01, 0.55, 2.6], [2.76, 0.42, 1.9], [4.07, 0.26, 1.3], [5.43, 0.16, 0.9], [0.5, 0.25, 3.8]].forEach(function (p) {
      var osc = ac.createOscillator(), g = ac.createGain();
      osc.type = 'sine'; osc.frequency.value = f0 * p[0];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22 * p[1], t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
      osc.connect(g); g.connect(out);
      osc.start(t); osc.stop(t + p[2] + 0.05);
    });
  }
  function tick() { try { tock(); } catch (e) { /* no sound: carry on */ } }
  function tock() {
    var ac = ctx();
    if (!ac) return;
    var t = ac.currentTime, osc = ac.createOscillator(), g = ac.createGain();
    osc.type = 'sine'; osc.frequency.value = 1320;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    osc.connect(g); g.connect(ac.destination);
    osc.start(t); osc.stop(t + 0.4);
  }
  $$('[data-bell]').forEach(function (bell) {
    bell.addEventListener('click', function () {
      ring(0.55);
      bell.classList.remove('is-ringing');
      void bell.offsetWidth;
      bell.classList.add('is-ringing');
    });
  });

  /* ---------- the garland of 108 ---------- */
  var mala = $('[data-mala]');
  if (mala && $('[data-mala-beads]', mala) && $('[data-mala-tap]', mala) && $('[data-mala-count]')) {
    var TOTAL = 108, KEY = 'syht-japa';
    var beadsBox = $('[data-mala-beads]', mala), tap = $('[data-mala-tap]', mala);
    var countEl = $('[data-mala-count]'), hint = $('[data-mala-hint]'), live = $('[data-mala-live]');
    var doneBox = $('[data-mala-done]'), soundBtn = $('[data-mala-sound]'), resetBtn = $('[data-mala-reset]');
    var beads = [], count = 0, sound = false, NS = 'http://www.w3.org/2000/svg';
    for (var b = 0; b < TOTAL; b++) {
      var a = (b / TOTAL) * Math.PI * 2 - Math.PI / 2;
      var c = doc.createElementNS(NS, 'circle');
      c.setAttribute('class', 'bead');
      c.setAttribute('cx', (200 + Math.cos(a) * 186).toFixed(2));
      c.setAttribute('cy', (200 + Math.sin(a) * 186).toFixed(2));
      c.setAttribute('r', b % 27 === 0 ? '6.2' : '4.3');
      beadsBox.appendChild(c);
      beads.push(c);
    }
    try { count = Math.max(0, Math.min(TOTAL, parseInt(win.localStorage.getItem(KEY), 10) || 0)); } catch (e) { count = 0; }
    var paint = function (fresh) {
      beads.forEach(function (el, i) {
        el.classList.toggle('is-lit', i < count);
        el.classList.toggle('is-new', fresh && i === count - 1);
      });
      countEl.textContent = String(count);
      var full = count >= TOTAL;
      tap.classList.toggle('is-full', full);
      if (hint) hint.textContent = full ? 'Jai Sri Ram' : count ? (TOTAL - count) + ' to go' : 'Tap to chant Sri Rama Jayam';
      if (doneBox) doneBox.hidden = !full;
      try { win.localStorage.setItem(KEY, String(count)); } catch (e) { /* private mode: keep counting in memory */ }
    };
    tap.addEventListener('click', function () {
      if (count >= TOTAL) return;
      count++;
      paint(true);
      if (count === TOTAL) {
        ring(0.5); win.setTimeout(function () { ring(0.35, 622); }, 420);
        if (live) live.textContent = 'One hundred and eight. Your garland is complete.';
      } else {
        if (sound) { if (count % 27 === 0) ring(0.32); else tick(); }
        if (live && count % 27 === 0) live.textContent = count + ' of 108';
      }
    });
    if (soundBtn) soundBtn.addEventListener('click', function () {
      sound = !sound;
      soundBtn.textContent = sound ? 'Turn the bell off' : 'Turn the bell on';
      if (sound) tick();
    });
    if (resetBtn) resetBtn.addEventListener('click', function () {
      count = 0; paint(false);
      if (live) live.textContent = 'Garland cleared.';
      tap.focus();
    });
    paint(false);
  }
})();
