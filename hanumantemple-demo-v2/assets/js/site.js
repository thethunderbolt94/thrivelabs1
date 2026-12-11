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
    var open = function () {
      darshan.classList.add('is-open');
      // once the curtain has parted the bell sways, silently, to show it can be rung:
      // a few times, some seconds apart, and never again once someone has rung it
      var bell = $('[data-bell]', darshan), hints = 0;
      var hint = function () {
        if (bell.hasAttribute('data-rung') || hints >= 5) return;
        hints++;
        if (!bell.classList.contains('is-ringing')) {
          bell.classList.add('is-hint');
          win.setTimeout(function () { bell.classList.remove('is-hint'); }, 1700);
        }
        win.setTimeout(hint, 8000);
      };
      if (bell && !reduced) win.setTimeout(hint, 2900);
    };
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
    var tabs = $$('[data-give-mode]', card), panels = $$('[data-give-panel]', card), seg = $('[data-seg]', card);
    var current = null;
    var select = function (mode, focus) {
      tabs.forEach(function (t) {
        var on = t.getAttribute('data-give-mode') === mode;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        if (on && focus) t.focus();
      });
      card.setAttribute('data-mode', mode);            // small print that is only about Zeffy follows the mode
      if (seg) seg.setAttribute('data-mode', mode);   // the thumb slides to the chosen side
      panels.forEach(function (p) {
        var on = p.getAttribute('data-give-panel') === mode;
        p.hidden = !on;
        p.classList.remove('is-entering');
        if (on && current && current !== mode) { void p.offsetWidth; p.classList.add('is-entering'); }
      });
      current = mode;
    };

    // Suggested amounts. Zeffy takes the amount on its own page, so the card says which amount to enter there.
    var amounts = $$('[data-amts] input', card), go = $('[data-give-label]', card);
    var next = $('[data-give-next]', card), et = $('[data-give-et]', card);
    var LAMP = { '21': 0.9, '51': 1, '108': 1.12, '251': 1.26 };
    var paintAmount = function (animate) {
      var picked = amounts.filter(function (r) { return r.checked; })[0];
      var v = picked ? picked.value : '';
      if (go) {
        go.textContent = v ? 'Give $' + v + ' every month' : 'Give monthly on Zeffy';
        var btn = go.parentNode;
        btn.classList.remove('is-swap');
        if (animate) { void btn.offsetWidth; btn.classList.add('is-swap'); }
      }
      if (next) next.textContent = v ? 'Zeffy, the temple\'s giving page, opens next. Type $' + v + ' in the box marked Other.' : 'You choose your amount on Zeffy, the temple\'s giving page.';
      if (et) et.textContent = v ? 'Send $' + v + ' each month to' : 'Send your monthly gift to';
      card.style.setProperty('--lamp', String(LAMP[v] || 1));
    };
    amounts.forEach(function (r) { r.addEventListener('change', function () { paintAmount(true); }); });
    if (amounts.length) paintAmount(false);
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
    // the page behind the code on the temple wall opens on a one-time gift
    select(doc.body.classList.contains('page-give') ? 'once' : 'monthly');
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

  /* ---------- sections settle into place as they are reached ---------- */
  // Anything already on screen is shown at once. Without this script, or with less motion asked for, nothing is ever hidden.
  var reveals = $$('[data-reveal]');
  if (reveals.length && !reduced && 'IntersectionObserver' in win) {
    var families = [];
    reveals.forEach(function (el) {
      if (el.getBoundingClientRect().top < win.innerHeight * 0.94) el.classList.add('is-in');
      var at = families.indexOf(el.parentNode);   // neighbours follow one another
      if (at === -1) { families.push(el.parentNode); el.parentNode.revealCount = 0; }
      el.style.setProperty('--i', String(el.parentNode.revealCount++));
    });
    doc.documentElement.classList.add('reveal-ready');
    var rio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        rio.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.06 });
    reveals.forEach(function (el) { if (!el.classList.contains('is-in')) rio.observe(el); });
  }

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
      $$('[data-give], .foot__give, [data-bar-rest]').forEach(function (el, i) { el.dataset.ioId = String(i); io.observe(el); });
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
  /* ---------- a touch you can feel ---------- */
  // Android phones vibrate. Apple does not let a web page vibrate an iPhone. Flipping a hidden switch
  // gave a small tap on iOS 17.4 to 26.4, so that is tried too; where it does nothing, nothing breaks.
  var hapticSwitch = null;
  function haptic(pattern) {
    try {
      if (navigator.vibrate) { navigator.vibrate(pattern); return; }
      if (!hapticSwitch) {
        hapticSwitch = doc.createElement('label');
        hapticSwitch.setAttribute('aria-hidden', 'true');
        hapticSwitch.style.display = 'none';
        var sw = doc.createElement('input');
        sw.type = 'checkbox'; sw.setAttribute('switch', ''); sw.tabIndex = -1;
        hapticSwitch.appendChild(sw);
        doc.body.appendChild(hapticSwitch);
      }
      hapticSwitch.click();
    } catch (e) { /* no haptics: carry on */ }
  }

  $$('[data-bell]').forEach(function (bell) {
    var shrine = bell.closest ? bell.closest('[data-darshan]') : null;
    bell.addEventListener('click', function () {
      ring(0.55);
      haptic([28, 46, 14]);   // the strike, then its echo
      bell.setAttribute('data-rung', '');
      bell.classList.remove('is-ringing', 'is-hint');
      if (shrine) shrine.classList.remove('is-rung');
      void bell.offsetWidth;
      bell.classList.add('is-ringing');
      if (shrine && !reduced) shrine.classList.add('is-rung');   // the light behind the murti answers
    });
  });

  /* ---------- scrolls of names: a tap holds one still, and it rests while off the screen ---------- */
  $$('[data-scroll]').forEach(function (scroll) {
    var track = $('.scroll__track', scroll), set = $('.scroll__set', scroll), btn = $('[data-scroll-pause]', scroll);
    // every scroll passes at the same calm pace, however long its list is
    var pace = function () { if (set && set.offsetWidth) track.style.setProperty('--dur', Math.round(set.offsetWidth / (scroll.classList.contains('scroll--names') ? 62 : 44)) + 's'); };
    pace();
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(pace);
    scroll.addEventListener('click', function () {
      var held = scroll.classList.toggle('is-paused');
      if (btn) { btn.setAttribute('aria-pressed', String(held)); btn.textContent = held ? 'Let the words move again' : 'Pause the moving words'; }
    });
    if ('IntersectionObserver' in win) {
      new win.IntersectionObserver(function (seen) { scroll.classList.toggle('is-off', !seen[0].isIntersecting); }).observe(scroll);
    }
  });

  /* ---------- the Lakshmi coins: a touch spins one ---------- */
  $$('.tier').forEach(function (tier) {
    var coin = $('.tier__coin', tier);
    if (!coin || reduced) return;
    tier.addEventListener('click', function () {
      coin.classList.remove('is-spin');
      void coin.offsetWidth;
      coin.classList.add('is-spin');
      haptic(10);
    });
  });

  /* ---------- the garland of 108: one round of Sri Rama Jayam ---------- */
  var mala = $('[data-mala]');
  if (mala && $('[data-mala-beads]', mala) && $('[data-mala-tap]', mala) && $('[data-mala-count]')) {
    var TOTAL = 108, STEP = 360 / TOTAL, BEAT = 2000, KEY = 'syht-japa', KEY_ROUNDS = 'syht-japa-rounds';
    // the name in the four scripts of the footer, one for each quarter of a round
    var NAMES = [['ta', 's-ta', 'ஸ்ரீ ராம ஜெயம்'], ['te', 's-te', 'శ్రీ రామ జయం'], ['kn', 's-kn', 'ಶ್ರೀ ರಾಮ ಜಯಂ'], ['hi', 's-hi', 'श्री राम जयम्']];
    var beadsBox = $('[data-mala-beads]', mala), tap = $('[data-mala-tap]', mala), scriptEl = $('[data-mala-script]', mala);
    var countEl = $('[data-mala-count]'), hint = $('[data-mala-hint]'), live = $('[data-mala-live]');
    var doneBox = $('[data-mala-done]'), roundEl = $('[data-mala-round]');
    var soundBtn = $('[data-mala-sound]'), resetBtn = $('[data-mala-reset]'), autoBtn = $('[data-mala-auto]');
    var lotusBox = $('[data-mala-lotus]', mala), petalsOpen = [], lastRise = 0;
    var beads = [], count = 0, rounds = 0, turn = 0, timer = 0, restAt = 0, quarter = -1, sound = false;
    var NS = 'http://www.w3.org/2000/svg';
    for (var b = 0; b < TOTAL; b++) {
      var a = (b / TOTAL) * Math.PI * 2 - Math.PI / 2;
      var c = doc.createElementNS(NS, 'circle');
      c.setAttribute('class', 'bead');
      c.setAttribute('cx', (200 + Math.cos(a) * 186).toFixed(2));
      c.setAttribute('cy', (200 + Math.sin(a) * 186).toFixed(2));
      c.setAttribute('r', b % 27 === 0 ? '6.4' : '5');
      beadsBox.appendChild(c);
      beads.push(c);
    }
    // twelve petals around the centre; each opens after nine chants, on the side where the lit beads gather
    for (var k = 0; lotusBox && k < 12; k++) {
      var leaf = doc.createElementNS(NS, 'path');
      leaf.setAttribute('d', 'M200 86 C160 68 166 44 200 28 C234 44 240 68 200 86Z');
      leaf.setAttribute('transform', 'rotate(' + -(k * 30 + 15) + ' 200 200)');
      lotusBox.appendChild(leaf);
      petalsOpen.push(leaf);
    }
    var recall = function (key, most) {
      try { return Math.max(0, Math.min(most, parseInt(win.localStorage.getItem(key), 10) || 0)); } catch (e) { return 0; }
    };
    var keep = function (key, n) {
      try { win.localStorage.setItem(key, String(n)); } catch (e) { /* private mode: keep counting in memory */ }
    };
    count = recall(KEY, TOTAL);
    rounds = recall(KEY_ROUNDS, 99999);
    if (count >= TOTAL && rounds < 1) rounds = 1;
    turn = count * STEP;   // the mala turns one bead for each chant, so the next bead is always at the top

    var paint = function (fresh) {
      var full = count >= TOTAL;
      beads.forEach(function (el, i) {
        el.classList.toggle('is-lit', i < count);
        el.classList.toggle('is-new', !!fresh && i === count - 1);
      });
      petalsOpen.forEach(function (el, i) { el.classList.toggle('is-open', count >= (i + 1) * 9); });
      countEl.textContent = String(count);
      tap.classList.toggle('is-full', full);
      mala.style.setProperty('--turn', turn.toFixed(3));
      var q = Math.min(NAMES.length - 1, Math.floor(count / 27));
      if (scriptEl && q !== quarter) {
        quarter = q;
        scriptEl.lang = NAMES[q][0];
        scriptEl.className = 'mala__script ' + NAMES[q][1];
        scriptEl.textContent = NAMES[q][2];
      }
      if (hint) {
        hint.textContent = full ? (Date.now() < restAt ? 'Jai Sri Ram' : 'Tap for another round')
          : count ? (TOTAL - count) + ' to go' : timer ? 'Chant aloud' : 'Tap to chant Sri Rama Jayam';
      }
      if (doneBox) {
        doneBox.hidden = !full;
        if (full) doneBox.textContent = (rounds > 1 ? rounds + ' rounds' : 'One round') + ' complete. Jai Sri Ram.';
      }
      if (roundEl) { roundEl.hidden = full; roundEl.textContent = 'Round ' + (rounds + 1); }
      keep(KEY, count);
    };

    // the name lifts off the centre and rises with each chant
    var rise = function (name) {
      var now = Date.now();
      if (reduced || now - lastRise < 420) return;   // quick chanting sends up a few names, not a blur
      lastRise = now;
      var s = doc.createElement('span');
      s.className = 'mala__rise ' + name[1];
      s.lang = name[0];
      s.setAttribute('aria-hidden', 'true');
      s.textContent = name[2];
      s.style.setProperty('--dx', (count % 2 ? -1 : 1) * (6 + (count % 5) * 4) + 'px');
      s.style.setProperty('--up', Math.round(mala.offsetHeight * 0.25) + 'px');   // it fades before it reaches the beads
      s.addEventListener('animationend', function () { s.remove(); });
      mala.appendChild(s);
      var all = mala.querySelectorAll('.mala__rise');
      if (all.length > 3) all[0].remove();
    };

    // a finished round is showered with petals
    var petals = function () {
      if (reduced) return;
      var box = doc.createElement('span'), drop = Math.round(mala.offsetHeight * 1.08);
      box.className = 'mala__petals';
      box.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < 24; i++) {
        var p = doc.createElement('i');
        if (i % 3 === 0) p.className = 'is-pale';
        p.style.cssText = 'left:' + (3 + (i * 37) % 94) + '%;--drop:' + (drop - (i % 4) * 28) + 'px;--spin:' +
          ((i % 2 ? 1 : -1) * (140 + (i * 53) % 220)) + 'deg;animation-delay:' + ((i * 131) % 1100) + 'ms;animation-duration:' +
          (2300 + (i * 97) % 900) + 'ms';
        box.appendChild(p);
      }
      mala.appendChild(box);
      win.setTimeout(function () { box.remove(); }, 4800);
    };

    var stopAuto = function () {
      if (timer) { win.clearInterval(timer); timer = 0; }
      if (autoBtn) { autoBtn.setAttribute('aria-pressed', 'false'); autoBtn.textContent = 'Count for me'; }
    };

    var chant = function (byHand) {
      if (count >= TOTAL) return;
      var name = NAMES[Math.min(NAMES.length - 1, Math.floor(count / 27))];
      count++;
      turn += STEP;
      var full = count === TOTAL;
      if (full) { rounds++; keep(KEY_ROUNDS, rounds); restAt = Date.now() + 1600; stopAuto(); }
      paint(true);
      // a ring goes out from the centre, and phones that can give a small tap in the hand
      tap.classList.remove('is-tap'); void tap.offsetWidth; tap.classList.add('is-tap');
      rise(name);
      if (byHand) haptic(full ? [30, 60, 30, 60, 50] : 8);   // a bead under the thumb
      if (full) {
        ring(0.5); win.setTimeout(function () { ring(0.35, 622); }, 420);
        petals();
        if (live) live.textContent = 'One hundred and eight. ' + (rounds > 1 ? rounds + ' rounds' : 'One round') + ' complete.';
        win.setTimeout(function () { paint(false); }, 1700);
      } else {
        if (sound) { if (count % 27 === 0) ring(0.32); else tick(); }
        if (live && count % 27 === 0) live.textContent = count + ' of 108';
      }
    };

    tap.addEventListener('click', function () {
      if (count < TOTAL) { chant(true); return; }
      if (Date.now() < restAt) return;   // a moment to take in the finished round before the next one
      count = 0;                         // the mala has come full circle, so the next round starts where it rests
      paint(false);
      if (live) live.textContent = 'Round ' + (rounds + 1) + '.';
    });

    if (autoBtn) {
      // chant aloud and the mala keeps count, one bead every two seconds
      autoBtn.addEventListener('click', function () {
        if (timer) { stopAuto(); paint(false); return; }
        if (count >= TOTAL) count = 0;
        timer = win.setInterval(function () { chant(false); }, BEAT);
        autoBtn.setAttribute('aria-pressed', 'true');
        autoBtn.textContent = 'Pause the count';
        paint(false);
        if (live) live.textContent = 'Counting one chant every two seconds.';
      });
      // the count waits when the page is put away or the garland is scrolled out of sight
      doc.addEventListener('visibilitychange', function () { if (doc.hidden && timer) { stopAuto(); paint(false); } });
      if ('IntersectionObserver' in win) {
        new win.IntersectionObserver(function (seen) {
          if (timer && !seen[seen.length - 1].isIntersecting) { stopAuto(); paint(false); }
        }).observe(mala);
      }
    }
    if (soundBtn) soundBtn.addEventListener('click', function () {
      sound = !sound;
      soundBtn.textContent = sound ? 'Turn the bell off' : 'Turn the bell on';
      if (sound) tick();
    });
    if (resetBtn) resetBtn.addEventListener('click', function () {
      stopAuto();
      // the mala turns back to its first bead by the shorter way round
      if (count < TOTAL) turn += count <= TOTAL / 2 ? -count * STEP : (TOTAL - count) * STEP;
      count = 0;
      paint(false);
      if (live) live.textContent = 'Garland cleared.';
      tap.focus();
    });
    paint(false);
    // the turn is animated only after the saved place has been restored
    win.requestAnimationFrame(function () { win.requestAnimationFrame(function () { mala.classList.add('is-ready'); }); });
  }
})();
