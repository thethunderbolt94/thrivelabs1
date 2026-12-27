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
  var SPLIT = [[510, 780], [900, 1230]], FULL = [[510, 1230]];
  var HOURS = [SPLIT, SPLIT, FULL, [], SPLIT, SPLIT, FULL];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var CHANT_DAYS = [2, 6], CHANT_AT = 1080;
  var CHANT_NAME = { 2: 'Hanuman Chalisa Paarayanam', 6: 'Vishnu Sahasranamam' };   // Tuesday, Saturday

  /* ---------- Vancouver time, shared with events.js and panchang.js as SYHT.vancouver(date) ---------- */
  // B.C. has stayed on UTC-7 all year since 8 March 2026 (no fall-back on 1 Nov 2026). Phones and browsers with
  // older time-zone data still say UTC-8 in winter, so from that date the offset is fixed here instead of asked
  // of the browser. If B.C. ever changes its clocks again, this is the one place to change.
  var BC_UTC7_FROM = Date.UTC(2026, 2, 8, 10);   // 2 am PST on 8 March 2026
  function vancouverParts(date) {
    var t = (date || new Date()).getTime(), v;
    if (t >= BC_UTC7_FROM) {
      v = new Date(t - 7 * 3600000);
      return { y: v.getUTCFullYear(), m: v.getUTCMonth() + 1, d: v.getUTCDate(), day: v.getUTCDay(), mins: v.getUTCHours() * 60 + v.getUTCMinutes(), offset: -420 };
    }
    try {
      var parts = {};
      new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(new Date(t)).forEach(function (p) { parts[p.type] = p.value; });
      var day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
      if (day > -1) {
        var mins = (+parts.hour % 24) * 60 + (+parts.minute);
        return { y: +parts.year, m: +parts.month, d: +parts.day, day: day, mins: mins, offset: Math.round((Date.UTC(+parts.year, +parts.month - 1, +parts.day) + mins * 60000 - t) / 60000) };
      }
    } catch (e) { /* fall through to the visitor's own clock */ }
    v = new Date(t);
    return { y: v.getFullYear(), m: v.getMonth() + 1, d: v.getDate(), day: v.getDay(), mins: v.getHours() * 60 + v.getMinutes(), offset: -v.getTimezoneOffset() };
  }
  window.SYHT = window.SYHT || {};
  window.SYHT.vancouver = vancouverParts;
  function vancouverNow() { return vancouverParts(new Date()); }
  function clock(m) {
    var h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    return h + (mm ? ':' + (mm < 10 ? '0' : '') + mm : '') + '\u00a0' + ap;   // a no-break space keeps "8:30 pm" on one line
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
  function nextChant(now) {   // { when: 'Tomorrow at 6 pm', what: 'Vishnu Sahasranamam' }
    for (var i = 0; i <= 7; i++) {
      var d = (now.day + i) % 7;
      if (CHANT_DAYS.indexOf(d) === -1) continue;
      if (i === 0 && now.mins >= CHANT_AT) continue;
      return { when: (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DAYS[d]) + ' at 6 pm', what: CHANT_NAME[d] };
    }
    return { when: 'Tuesday and Saturday at 6 pm', what: '' };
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
    var chant = nextChant(now);
    $$('[data-next-chant]').forEach(function (el) { el.textContent = chant.when; });
    if (chant.what) $$('[data-next-chant-name]').forEach(function (el) { el.textContent = chant.what; });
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
      // once the curtain has parted the two bells take turns to dip, silently, as if a finger had pressed them,
      // to show they can be rung: only while the shrine is on screen, a few times, and never again once one has been rung
      var bells = $$('[data-bell]', darshan), hints = 0, shown = true;
      if (bells.length && 'IntersectionObserver' in win) {
        new win.IntersectionObserver(function (e) { shown = e[e.length - 1].isIntersecting; }, { threshold: 0.35 }).observe(darshan);
      }
      var hint = function () {
        if (hints >= 8 || bells.some(function (b) { return b.hasAttribute('data-rung'); })) return;
        var bell = bells[hints % bells.length];
        if (shown && !doc.hidden) {
          hints++;
          bell.classList.add('is-hint');
          win.setTimeout(function () { bell.classList.remove('is-hint'); }, 1400);
        }
        win.setTimeout(hint, 4200);
      };
      if (bells.length && !reduced) win.setTimeout(hint, 2900);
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

    // Suggested amounts, the same four as on the temple's Zeffy form. Zeffy reads ?amount= from its address, so its
    // page opens with the chosen amount already picked. "Another amount" opens it as it is.
    var amounts = $$('[data-amts] input', card), go = $('[data-give-label]', card);
    var next = $('[data-give-next]', card), et = $('[data-give-et]', card);
    var LAMP = { '99': 0.9, '199': 1, '499': 1.12, '999': 1.26 };
    var form = go ? go.parentNode.getAttribute('href') : '';
    var paintAmount = function (animate) {
      var picked = amounts.filter(function (r) { return r.checked; })[0];
      var v = picked ? picked.value : '';
      if (go) {
        go.textContent = v ? 'Give $' + v + ' every month' : 'Give Monthly on Zeffy';
        var btn = go.parentNode;
        btn.setAttribute('href', v ? form + '?amount=' + v : form);
        btn.classList.remove('is-swap');
        if (animate) { void btn.offsetWidth; btn.classList.add('is-swap'); }
      }
      if (next) next.textContent = v ? 'Zeffy, the temple\'s giving page, opens with $' + v + ' a month already chosen.' : 'You choose your amount on Zeffy, the temple\'s giving page.';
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
  // One rhythm everywhere: a piece rises a short way as it is reached, and pieces reached together follow one another
  // (--i, read by site.css). Nothing is hidden until the watcher has answered once, and whatever that first look finds
  // on screen or above it stays as it is: so nothing on screen blinks at load, and if the watcher never answers nothing
  // is ever hidden. The watch reaches far above the screen, so a piece passed over in a jump or a fast scroll is shown
  // too. Coming back to the page, without this script, or with less motion asked for, nothing is hidden at all.
  var reveals = $$('[data-reveal]');
  var arrival = '';
  try { arrival = win.performance.getEntriesByType('navigation')[0].type; } catch (e) {}
  if (reveals.length && !reduced && arrival !== 'back_forward' && 'IntersectionObserver' in win) {
    var looked = false;
    var rio = new IntersectionObserver(function (entries) {
      var h = win.innerHeight, n = 0;
      entries.sort(function (a, b) { return reveals.indexOf(a.target) - reveals.indexOf(b.target); }).forEach(function (e) {
        var r = e.boundingClientRect;
        if (looked ? !e.isIntersecting : r.top >= h) return;
        if (looked) e.target.style.setProperty('--i', String(r.bottom > 0 && r.top < h ? Math.min(n++, 4) : 0));
        e.target.classList.add('is-in');
        rio.unobserve(e.target);
      });
      if (!looked) { looked = true; doc.documentElement.classList.add('reveal-ready'); }
    }, { rootMargin: '99999px 0px -6% 0px' });
    reveals.forEach(function (el) { rio.observe(el); });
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
  // Other scripts use it as SYHT.haptic('tick'), and only from inside a tap: a phone ignores it at any other time.
  var HAPTICS = {
    tick: 10,                      // a light tap: the main buttons
    firm: 22,                      // a choice made: an amount, a pooja, a form sent
    bead: 8,                       // a chant by hand
    round: [30, 60, 30, 60, 50],   // a round of 108 complete
    bell: [28, 46, 14]             // the strike of a bell, then its echo
  };
  var hapticSwitch = null, lastBuzz = 0;
  var coarse = win.matchMedia ? win.matchMedia('(pointer: coarse)') : null;
  function haptic(kind) {
    var pattern = typeof kind === 'string' ? HAPTICS[kind] : kind;
    if (!pattern) return false;
    lastBuzz = Date.now();
    try {
      if (navigator.vibrate) return navigator.vibrate(pattern) !== false;
      if (!coarse || !coarse.matches) return false;   // the switch only does anything on a touch screen
      if (!hapticSwitch) {
        // made once: out of the layout (display none), never focusable, never read out
        hapticSwitch = doc.createElement('label');
        hapticSwitch.setAttribute('aria-hidden', 'true');
        hapticSwitch.style.display = 'none';
        var sw = doc.createElement('input');
        sw.type = 'checkbox'; sw.setAttribute('switch', ''); sw.tabIndex = -1;
        hapticSwitch.appendChild(sw);
        // its own click, and the switch's, stop here, so no listener on the page takes them for a tap somewhere else
        ['click', 'input', 'change'].forEach(function (t) { hapticSwitch.addEventListener(t, function (e) { e.stopPropagation(); }); });
        doc.body.appendChild(hapticSwitch);
      }
      hapticSwitch.click();
      return true;
    } catch (e) { return false; /* no haptics: carry on */ }
  }
  window.SYHT.haptic = haptic;

  // The main taps of every page give a light tick, found by what they are rather than wired one by one.
  // This is the one list. A tap that buzzes in its own way (a bell, the lamp of the garland, a coin) is not
  // buzzed twice, and two taps closer together than a finger can tell apart give one buzz.
  // Markup can join in with data-haptic="tick" or "firm", or stay out with data-haptic="off".
  var TAPS = [
    '.top__give, .menu__give a, [data-givebar] a, .foot__give',   // Donate in the header; Give in the menu, the give bar and the footer
    'a.btn[href*="donate/"], a.btn[href*="#monthly"], a.btn[href*="#once"], a.btn[href*="zeffy.com"]',   // every other give button, and every button on to Zeffy
    '.seg__btn, .copybtn',                        // the give card: "Every month" or "One time", and Copy beside the e-Transfer address
    '.sevaq__list a, a[data-seva]',               // the home page's three seva tiles, and every seva on the Sevas page
    '.spot__arrow, .spot__mark, .spot__pause',    // Coming up: the arrows, the marks and Pause
    '[data-pan-toggle], [data-burger], [data-mala-auto]'   // the panchangam's "See the whole day", the menu, "Count for me"
  ].join(', ');
  var FIRM = '.amt, [data-seva-pick], button[type="submit"], input[type="submit"]';   // an amount, a quick pick of a pooja, a form sent
  var OWN = '[data-bell], [data-mala-tap]';   // these buzz in their own way, below
  doc.addEventListener('click', function (e) {
    var t = e.target;
    if (e.isTrusted === false || !t || !t.closest) return;   // a real tap or key press only, never a click made by a script
    var hit = t.closest('[data-haptic], ' + OWN + ', ' + FIRM + ', ' + TAPS);
    if (!hit) return;
    var kind = hit.getAttribute('data-haptic') || (hit.matches(OWN) ? '' : hit.matches(FIRM) ? 'firm' : 'tick');
    if (!HAPTICS[kind] || Date.now() - lastBuzz < 120) return;
    haptic(kind);
  });
  // iPhone Safari shows a button's pressed look (:active, the press-in in site.css) only where a touch is listened for
  doc.addEventListener('touchstart', function () {}, { passive: true });

  $$('[data-bell]').forEach(function (bell) {
    var shrine = bell.closest ? bell.closest('[data-darshan]') : null;
    bell.addEventListener('click', function () {
      ring(0.55, +bell.getAttribute('data-pitch') || 0);   // the two bells are tuned a fourth apart
      haptic('bell');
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
      haptic('tick');
    });
  });

  /* ---------- the garland of 108: one round of Sri Rama Jayam ---------- */
  var mala = $('[data-mala]');
  if (mala && $('[data-mala-beads]', mala) && $('[data-mala-tap]', mala) && $('[data-mala-count]')) {
    var TOTAL = 108, STEP = 360 / TOTAL, BEAT = 2000, REST = 1600, R = 36, KEY = 'syht-japa', KEY_ROUNDS = 'syht-japa-rounds';
    var ARRIVE = 'cubic-bezier(.16,1,.3,1)';
    // the name in five writings, in the order they are chanted: language, font class, the words, size in hundredths of the stage
    var NAMES = [['ta', 's-ta', 'ஸ்ரீ ராம ஜெயம்', 6.5], ['en', 's-en', 'Sri Rama Jayam', 7.1], ['te', 's-te', 'శ్రీ రామ జయం', 6.8], ['hi', 's-hi', 'श्री राम जयम्', 7.5], ['kn', 's-kn', 'ಶ್ರೀ ರಾಮ ಜಯಂ', 6.8]];
    var stringEl = $('[data-mala-beads]', mala), tap = $('[data-mala-tap]', mala), twin = $('[data-mala-twin]', mala);
    var countEl = $('[data-mala-count]'), numEl = $('.mala__count', mala), hint = $('[data-mala-hint]'), live = $('[data-mala-live]');
    var doneBox = $('[data-mala-done]'), roundEl = $('[data-mala-round]');
    var soundBtn = $('[data-mala-sound]'), resetBtn = $('[data-mala-reset]'), autoBtn = $('[data-mala-auto]');
    var nearEl = $('[data-mala-near]', mala), farEl = $('[data-mala-far]', mala), still = $('[data-mala-still]', mala);
    var pulseEl = $('.mala__pulse', mala), flareEl = $('.mala__flare', mala);
    var beads = [], count = 0, rounds = 0, turn = 0, timer = 0, restAt = 0, sound = false, waits = [];
    var S = mala.style, canMove = !reduced && !!mala.animate && !!nearEl && !!farEl;

    // 108 beads on a ring. Bead i sits i steps to the left of the front, so each chant turns the
    // string one step and the next bead arrives at the front, nearest the viewer.
    var frag = doc.createDocumentFragment();
    for (var b = 1; b <= TOTAL; b++) {
      var ang = b * STEP * Math.PI / 180, bead = doc.createElement('i');
      bead.className = b % 27 === 0 && b < TOTAL ? 'bead bead--mark' : 'bead';
      bead.style.cssText = '--x:' + (-R * Math.sin(ang)).toFixed(3) + ';--y:' + (R * Math.cos(ang)).toFixed(3) + ';--r:' + ((b * 67) % 40) + 'deg';
      frag.appendChild(bead);
      beads[b] = bead;
    }
    stringEl.appendChild(frag);
    var size = function () { var w = mala.clientWidth; if (w) S.setProperty('--u', (w / 100) + 'px'); };
    size();
    if ('ResizeObserver' in win) new win.ResizeObserver(size).observe(mala); else win.addEventListener('resize', size);

    var recall = function (key, most) {
      try { return Math.max(0, Math.min(most, parseInt(win.localStorage.getItem(key), 10) || 0)); } catch (e) { return 0; }
    };
    var keep = function (key, n) {
      try { win.localStorage.setItem(key, String(n)); } catch (e) { /* private mode: keep counting in memory */ }
    };
    count = recall(KEY, TOTAL);
    rounds = recall(KEY_ROUNDS, 99999);
    if (count >= TOTAL && rounds < 1) rounds = 1;
    turn = count;   // the string has turned one bead for each chant

    // 108 places for rays. Each chant lights the next one about a golden angle further round,
    // so the sun fills in evenly from every side and no ray moves once it is lit.
    var rayPaint = function (n) {
      if (!n) return 'none';
      var lit = [], out = [], G = 'rgba(248,213,113,.8) ', T = 'rgba(248,213,113,0) ';
      for (var i = 0; i < n; i++) lit[(i * 41) % TOTAL] = 1;
      for (var j = 0; j < TOTAL; j++) if (lit[j]) {
        var a = j * STEP;
        out.push(T + a.toFixed(2) + 'deg', G + (a + .4).toFixed(2) + 'deg', G + (a + 1.4).toFixed(2) + 'deg', T + (a + 1.8).toFixed(2) + 'deg');
      }
      return 'conic-gradient(from -.9deg,' + out.join(',') + ')';
    };

    var paint = function () {
      var full = count >= TOTAL, c = count / TOTAL, gold = c * c * c, ember = count ? Math.min(1, .24 + 3.2 * c) : 0;
      for (var e = 1; e <= TOTAL; e++) {
        var d = ((turn - e) % TOTAL + TOTAL) % TOTAL;
        beads[e].classList.toggle('is-lit', d < count);
        beads[e].classList.toggle('is-now', d === 0 && count > 0);
      }
      S.setProperty('--turn', (turn * STEP).toFixed(3));
      // the charge of the lamp: an ember that widens from the centre, then the whole sphere fills with gold,
      // and its light reaches further over the stage and into the ring of the mala
      S.setProperty('--full', gold.toFixed(3));
      S.setProperty('--ember', ember.toFixed(3));
      S.setProperty('--emberk', (.6 + .95 * Math.pow(c, .8)).toFixed(3));
      S.setProperty('--halo', count ? (.3 + .6 * c).toFixed(3) : '0');
      S.setProperty('--halok', (full ? 1 : .62 + .3 * c).toFixed(3));
      S.setProperty('--rayo', count ? (.4 + .5 * c).toFixed(3) : '0');
      S.setProperty('--rayg', rayPaint(count));
      S.setProperty('--wash', count ? (.2 + .72 * c).toFixed(3) : '0');
      S.setProperty('--pool', count ? (.16 + .8 * c).toFixed(3) : '0');
      // past this much light behind the numeral, maroon ink reads better than cream
      tap.classList.toggle('is-inked', 1 - (1 - gold) * (1 - .95 * ember) >= .5);
      tap.classList.toggle('is-full', full);
      countEl.textContent = String(count);
      if (twin) twin.textContent = String(count);
      if (hint) {
        hint.textContent = full ? (Date.now() < restAt ? 'Jai Sri Ram' : 'Tap for another round')
          : count ? (TOTAL - count) + ' to go' : timer ? 'Chant aloud' : 'Tap to chant Sri\u00a0Rama\u00a0Jayam';
      }
      if (doneBox) {
        doneBox.hidden = !full;
        if (full) doneBox.textContent = (rounds > 1 ? rounds + ' rounds' : 'One round') + ' complete. Jai Sri Ram.';
      }
      if (roundEl) { roundEl.hidden = full; roundEl.textContent = 'Round ' + (rounds + 1); }
      keep(KEY, count);
    };

    /* The names. Nothing is on the stage until a chant. Then three, four or five names leave the lamp,
       each in a different writing, come to rest around it at different depths, light up, and fade.
       Places a name can rest, in hundredths of the stage: [x, y, smallest size, largest size].
       The first six are near the viewer, in front of the mala: one row to itself above and one below
       (places 0 and 3, for the largest name), and two staggered pairs. The last four are far: smaller,
       dimmer, and drawn behind the lamp and the mala, so they come out from behind the lamp's rim. */
    var SLOTS = [[50, 9.5, .94, 1], [27, 19.6, .86, .86], [73, 23, .86, .86], [50, 92, .9, 1], [26, 78.6, .86, .86], [74, 82, .86, .86],
                 [16, 34, .56, .68], [84, 34, .56, .68], [15, 67.5, .56, .68], [85, 67.5, .56, .68]];
    var NEAR = 6, POOL = 14, IN = 300, OUT = 520, DRIFT = 2.8, pool = [], born = 0, lastChant = -1e9;
    var rnd = function (lo, hi) { return lo + Math.random() * (hi - lo); };
    var clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };
    var shuffle = function (list) {
      for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = list[i]; list[i] = list[j]; list[j] = t; }
      return list;
    };
    for (var p = 0; canMove && p < POOL; p++) {
      var el = doc.createElement('b'), tx = doc.createElement('span'), gl = doc.createElement('span');
      el.className = 'mala__name'; gl.className = 'mala__glow';
      el.appendChild(tx); el.appendChild(gl); nearEl.appendChild(el);
      pool.push({ el: el, tx: tx, gl: gl, an: null, ag: null, alive: false, slot: -1, born: 0, fadeAt: 0 });
    }
    var stopName = function (it) {
      if (it.an) { it.an.onfinish = null; it.an.cancel(); it.ag.cancel(); }
      it.alive = false; it.slot = -1;
    };
    var takeName = function () {
      var oldest = pool[0], i;
      for (i = 0; i < POOL; i++) if (!pool[i].alive) return pool[i];
      for (i = 1; i < POOL; i++) if (pool[i].born < oldest.born) oldest = pool[i];
      stopName(oldest);
      return oldest;
    };
    // one name: writing k, resting at SLOTS[slot], starting after `delay`, readable for `hold`
    var emit = function (k, slot, delay, hold, lead) {
      var it = takeName(), u1 = mala.clientWidth / 100, P = SLOTS[slot], far = slot >= NEAR;
      it.alive = true; it.slot = slot; it.born = ++born;
      it.el.lang = NAMES[k][0]; it.tx.textContent = it.gl.textContent = NAMES[k][2];
      it.el.className = 'mala__name ' + NAMES[k][1] + (far ? ' mala__name--far' : '');
      it.el.style.fontSize = (NAMES[k][3] * (lead ? P[3] : rnd(P[2], P[3])) * u1).toFixed(2) + 'px';
      (far ? farEl : nearEl).appendChild(it.el);
      var w = it.el.offsetWidth / u1, h = it.el.offsetHeight / u1, hw = w * .54 + 1.2, hh = h * .54 + 1;
      var x = P[0] + rnd(-1.5, 1.5), y = P[1] + rnd(-.6, .6) * (far ? 2 : 1);
      var dx = x - 50, dy = y - 50, d = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / d, uy = dy / d;
      // its resting place leaves room for the drift and the growth, so it never leaves the stage
      x = clamp(x, hw - Math.min(0, ux * DRIFT), 100 - hw - Math.max(0, ux * DRIFT));
      y = clamp(y, hh - Math.min(0, uy * DRIFT), 100 - hh - Math.max(0, uy * DRIFT));
      var r0 = far ? 9 : 17, op = far ? .7 : 1, T = IN + hold + OUT, t1 = IN / T, t2 = (IN + hold) / T;
      var at = function (px, py, sc) {
        return 'translate(' + (px * u1).toFixed(1) + 'px,' + (py * u1).toFixed(1) + 'px) translate(-50%,-50%) scale(' + sc + ')';
      };
      var an = it.el.animate([
        { offset: 0, opacity: 0, transform: at(50 + ux * r0, 50 + uy * r0, .4), easing: ARRIVE },
        { offset: t1, opacity: op, transform: at(x, y, 1), easing: 'linear' },
        { offset: t2, opacity: op, transform: at(x + ux * 1.2, y + uy * 1.2, far ? .985 : 1.03), easing: 'cubic-bezier(.4,0,1,1)' },
        { offset: 1, opacity: 0, transform: at(x + ux * DRIFT, y + uy * DRIFT, far ? .96 : 1.07) }
      ], { duration: T, delay: delay, fill: 'both' });
      var ag = it.gl.animate([
        { offset: 0, opacity: 0 },
        { offset: t1, opacity: .1 },
        { offset: t1 + (t2 - t1) * .6, opacity: 1 },
        { offset: 1, opacity: .85 }
      ], { duration: T, delay: delay, fill: 'both' });
      it.an = an; it.ag = ag; it.fadeAt = delay + IN + hold;
      an.onfinish = function () { an.cancel(); ag.cancel(); if (it.an === an) { it.alive = false; it.slot = -1; } };
    };
    // names still on the stage give way to the new ones; when the chants come quickly they go straight to their fading
    var hurry = function (atOnce) {
      for (var i = 0; i < pool.length; i++) if (pool[i].alive) {
        var it = pool[i];
        if (atOnce && it.an.currentTime < it.fadeAt) { it.an.currentTime = it.fadeAt; it.ag.currentTime = it.fadeAt; }
        it.an.playbackRate = it.ag.playbackRate = atOnce ? 2 : 2.6;
      }
    };
    var burst = function (k) {
      var now = Date.now(), quick = now - lastChant < 300, n = quick ? 2 : 3 + Math.floor(Math.random() * 3), i;
      lastChant = now;
      hurry(quick);
      var busy = [], near = [], away = [];
      for (i = 0; i < pool.length; i++) if (pool[i].alive) busy[pool[i].slot] = 1;
      for (i = 0; i < SLOTS.length; i++) if (!busy[i]) (i < NEAR ? near : away).push(i);
      shuffle(near); shuffle(away);
      // the writing of this chant is the largest and nearest, in a row of its own when one is free;
      // the others are drawn from the other four writings
      var own = near.filter(function (s) { return s === 0 || s === 3; }), lead = own.length ? own[0] : near.length ? near[0] : Math.random() < .5 ? 0 : 3;
      near = near.filter(function (s) { return s !== lead; });
      var rest = shuffle(near.concat(away.slice(0, 2))), others = shuffle([0, 1, 2, 3, 4].filter(function (j) { return j !== k; }));
      emit(k, lead, 0, rnd(950, 1150), true);
      for (i = 0; i < n - 1 && i < rest.length; i++) emit(others[i], rest[i], 80 + i * 85 + rnd(0, 50), rnd(800, 1100), false);
    };
    var clearMoments = function () {
      waits.forEach(function (t) { win.clearTimeout(t); }); waits = [];
      for (var i = 0; i < pool.length; i++) if (pool[i].alive) stopName(pool[i]);
      mala.classList.remove('is-wave');
    };
    // a finished round: a wave of light round all 108 beads, all five writings in front together, then five more further off
    var finale = function () {
      for (var e = 1; e <= TOTAL; e++) beads[e].style.setProperty('--d', ((turn - e) % TOTAL + TOTAL) % TOTAL);
      mala.classList.add('is-wave');
      waits.push(win.setTimeout(function () { mala.classList.remove('is-wave'); }, TOTAL * 12 + 500));
      hurry(false);
      var front = shuffle([0, 1, 2, 4, 5]), again = shuffle([0, 1, 2, 3, 4]);
      for (var i = 0; i < 5; i++) emit(i, front[i], 140 + i * 110, 1500, true);
      waits.push(win.setTimeout(function () {
        var away = shuffle([6, 7, 8, 9]);
        for (var j = 0; j < 4; j++) emit(again[j], away[j], j * 90, 1200, false);
        emit(again[4], 3, 360, 1300, true);
      }, 700));
    };
    var showStill = function (k) {
      if (!still) return;
      still.lang = NAMES[k][0]; still.className = 'mala__still ' + NAMES[k][1]; still.textContent = NAMES[k][2];
      still.style.fontSize = (NAMES[k][3] * mala.clientWidth / 100).toFixed(2) + 'px';
      still.hidden = false;
    };
    // the lamp answers every chant at once: a ring of light, a warm flush over the stage, and the numeral swells
    var pulseAnim = null, flareAnim = null, bumpAnim = null;
    var answer = function (big) {
      if (pulseAnim) pulseAnim.cancel();
      if (flareAnim) flareAnim.cancel();
      if (bumpAnim) bumpAnim.cancel();
      if (pulseEl) pulseAnim = pulseEl.animate([
        { opacity: 0, transform: 'scale(.8)' },
        { opacity: big ? 1 : .85, transform: 'scale(.9)', offset: .2 },
        { opacity: 0, transform: 'scale(' + (big ? 1.18 : 1.06) + ')' }
      ], { duration: big ? 1500 : 460, easing: ARRIVE });
      if (flareEl) flareAnim = flareEl.animate([{ opacity: 0 }, { opacity: big ? 1 : .6, offset: .16 }, { opacity: 0 }], { duration: big ? 1900 : 640, easing: ARRIVE });
      if (numEl) bumpAnim = numEl.animate([{ transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 280, easing: ARRIVE });
    };

    var stopAuto = function () {
      if (timer) { win.clearInterval(timer); timer = 0; }
      if (autoBtn) { autoBtn.setAttribute('aria-pressed', 'false'); autoBtn.textContent = 'Count for me'; }
    };

    var chant = function (byHand) {
      if (count >= TOTAL) return;
      var k = count % NAMES.length;   // Tamil, English, Telugu, Hindi, Kannada, and round again
      count++;
      turn++;
      var full = count === TOTAL;
      if (full) { rounds++; keep(KEY_ROUNDS, rounds); restAt = Date.now() + REST; stopAuto(); }
      paint();
      if (canMove) { if (still) still.hidden = true; answer(full); if (full) finale(); else burst(k); }
      else showStill(k);
      if (byHand) haptic(full ? 'round' : 'bead');   // a bead under the thumb
      if (full) {
        ring(0.5); win.setTimeout(function () { ring(0.35, 622); }, 420);
        if (live) live.textContent = 'One hundred and eight. ' + (rounds > 1 ? rounds + ' rounds' : 'One round') + ' complete.';
        win.setTimeout(paint, REST + 100);
      } else {
        if (sound) { if (count % 27 === 0) ring(0.32); else tick(); }
        if (live && count % 27 === 0) live.textContent = count + ' of 108';
      }
    };

    tap.addEventListener('click', function () {
      if (count < TOTAL) { chant(true); return; }
      if (Date.now() < restAt) return;   // a moment to take in the finished round before the next one
      clearMoments();
      count = 0;                         // the mala has come full circle, so the next round starts where it rests
      if (still) still.hidden = true;
      paint();
      if (live) live.textContent = 'Round ' + (rounds + 1) + '.';
    });

    if (autoBtn) {
      // chant aloud and the mala keeps count, one bead every two seconds
      autoBtn.addEventListener('click', function () {
        if (timer) { stopAuto(); paint(); return; }
        if (count >= TOTAL) { clearMoments(); count = 0; }
        timer = win.setInterval(function () { chant(false); }, BEAT);
        autoBtn.setAttribute('aria-pressed', 'true');
        autoBtn.textContent = 'Pause the count';
        paint();
        if (live) live.textContent = 'Counting one chant every two seconds.';
      });
      // the count waits when the page is put away or the garland is scrolled out of sight
      doc.addEventListener('visibilitychange', function () { if (doc.hidden && timer) { stopAuto(); paint(); } });
      if ('IntersectionObserver' in win) {
        new win.IntersectionObserver(function (seen) {
          if (timer && !seen[seen.length - 1].isIntersecting) { stopAuto(); paint(); }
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
      clearMoments();
      count = 0;   // the string stays where it is: the bead at the front is the new first bead
      if (still) still.hidden = true;
      paint();
      if (live) live.textContent = 'Garland cleared.';
      tap.focus();
    });

    // the mala leans a few degrees after the pointer, or a finger resting on it
    if (canMove) {
      var px = 0, py = 0, raf = 0;
      var aim = function () { raf = 0; S.setProperty('--ty', (px * 6).toFixed(2) + 'deg'); S.setProperty('--tx', (-py * 4).toFixed(2) + 'deg'); };
      var lean = function (x, y) { px = x; py = y; if (!raf) raf = win.requestAnimationFrame(aim); };
      mala.addEventListener('pointermove', function (e) {
        var r = mala.getBoundingClientRect();
        lean(clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1), clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1));
      }, { passive: true });
      mala.addEventListener('pointerleave', function () { lean(0, 0); });
      mala.addEventListener('pointercancel', function () { lean(0, 0); });
      mala.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') lean(0, 0); });
    }

    paint();
    // the turn and the light are animated only after the saved place has been restored
    win.requestAnimationFrame(function () { win.requestAnimationFrame(function () { mala.classList.add('is-ready'); }); });
  }
})();
