/* Today's panchangam, in the home page's Today strip: the third cell, and the whole day below the strip.

   The numbers come from panchang-calc.js (window.Panchang), worked out in the visitor's browser with
   astronomy-engine (vendor/astronomy.browser.min.js). Both load just before this file (the home page's
   "js:" line). Nothing is fetched and nothing is stored.

   Place: Drik Panchang's point for Surrey, BC, the one the calculation was checked against (16 days: every
   name the same, every time within a minute; docs/panchangam.md). The temple on Comber Way is about 4 km
   away, which moves the times by less than 20 seconds.

   Time: B.C. has kept UTC-7 all year since 8 March 2026. site.js knows this as SYHT.vancouver(date). This
   file uses it for "today" and for every time it writes, and never asks the browser for America/Vancouver.
   Times are rounded to the nearest minute, as Drik shows them, and written the way the site writes times:
   "8:30 am", "6 pm", and "tomorrow" for anything after midnight.

   The day is named by the tithi at sunrise, the usual convention (and Drik's). A tithi or nakshatra that
   ends before the next sunrise is given with its end time and what follows, so nothing reads as current
   after it has ended. If anything fails, the cell says the panchangam is unavailable and nothing half-drawn
   stays. Without JavaScript the cell and the whole-day view are hidden (home.css).
   In Node (tests/panchang.test.js) the file only exports its formatting. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.run(root);
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  // Drik Panchang's Surrey: 49°06'22" N, 122°49'30" W
  var SURREY = { lat: 49 + 6 / 60 + 22 / 3600, lon: -(122 + 49 / 60 + 30 / 3600), height: 82 };
  var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var BC_UTC7_FROM = Date.UTC(2026, 2, 8, 10);   // the same moment as in site.js

  // Minutes east of UTC in Vancouver at a moment: SYHT.vancouver when the page has it, otherwise the same
  // rule (UTC-7 from 8 March 2026; before that, the old daylight-saving dates).
  function offsetAt(ms, win) {
    if (win && win.SYHT && win.SYHT.vancouver) return win.SYHT.vancouver(new Date(ms)).offset;
    if (ms >= BC_UTC7_FROM) return -420;
    var y = new Date(ms).getUTCFullYear();
    var sunday = function (mon, n) { return 1 + (7 - new Date(Date.UTC(y, mon, 1)).getUTCDay()) % 7 + 7 * (n - 1); };
    return ms >= Date.UTC(y, 2, sunday(2, 2), 10) && ms < Date.UTC(y, 10, sunday(10, 1), 9) ? -420 : -480;
  }

  // Today's date in Vancouver, { y, m, d }
  function today(win) {
    var v = win && win.SYHT && win.SYHT.vancouver ? win.SYHT.vancouver(new Date()) : null;
    if (v && v.y) return { y: v.y, m: v.m, d: v.d };
    var t = Date.now(), at = new Date(t + offsetAt(t, win) * 60000);
    return { y: at.getUTCFullYear(), m: at.getUTCMonth() + 1, d: at.getUTCDate() };
  }

  // "8:30 am", "6 pm", "12:05 am tomorrow": a moment in Vancouver time, to the nearest minute.
  // `day` is the date being described ({ y, m, d }); a time on a later date says so.
  function clock(date, day, off) {
    var t = +date, at = new Date(t + off(t) * 60000 + 30000);   // 30 seconds on, then whole minutes: the nearest minute
    var h = at.getUTCHours(), mm = at.getUTCMinutes();
    var s = (h % 12 || 12) + (mm ? ':' + (mm < 10 ? '0' : '') + mm : '') + ' ' + (h < 12 ? 'am' : 'pm');
    var later = Math.round((Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()) - Date.UTC(day.y, day.m - 1, day.d)) / 864e5);
    if (later === 1) s += ' tomorrow';
    else if (later) s += ' on ' + WEEKDAYS[at.getUTCDay()];
    return s;
  }
  var span = function (s, day, off) { return clock(s.start, day, off) + ' to ' + clock(s.end, day, off); };

  // "Shukla Panchami"; Purnima and Amavasya need no paksha
  var fullTithi = function (t) { return /^(Purnima|Amavasya)$/.test(t.name) ? t.name : t.paksha + ' ' + t.name; };
  // the first tithi with or without its paksha; a later one with it only when the paksha has changed
  var tithiNames = function (list, firstFull) {
    return function (t, i) {
      if (!i) return firstFull ? fullTithi(t) : t.name;
      return t.paksha !== list[i - 1].paksha ? fullTithi(t) : t.name;
    };
  };
  var plain = function (x) { return x.name; };

  // "Panchami until 6:45 am tomorrow, then Shashthi". Each one that ends before the next sunrise is given
  // with its end time, then the one that follows. One that lasts past the next sunrise has its end time alone.
  function sequence(list, nameOf, day, off) {
    if (list.length === 1) return nameOf(list[0], 0) + ' until ' + clock(list[0].end, day, off);
    var out = [];
    for (var i = 0; i < list.length - 1; i++) out.push(nameOf(list[i], i) + ' until ' + clock(list[i].end, day, off));
    return out.join(', ') + ', then ' + nameOf(list[list.length - 1], list.length - 1);
  }

  // A line in the cell: the one at sunrise until it ends, then the one that follows. On the few days when a
  // second one also ends before the next sunrise, it does so after midnight (a tithi or nakshatra lasts at
  // least 19 hours), so "then X" holds for the rest of today; the whole-day view gives every end time.
  function firstThen(list, lead, next, day, off) {
    var s = lead + ' ' + clock(list[0].end, day, off);
    return (list.length > 1 ? s + ', then ' + next : s) + '.';
  }

  // Everything the page shows for one day, as text. p is Panchang.computeDay(...) for that day.
  function view(p, day, off) {
    var t = p.tithi, n = p.nakshatra, weekday = new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay();
    return {
      tithi: fullTithi(t[0]),
      phase: (t[0].number - 0.5) * 12,   // degrees past new moon, the middle of the day's tithi
      lines: [
        // under the tithi's name: "Until 6:45 am tomorrow, then Shashthi."
        firstThen(t, 'Until', t[1] && tithiNames(t, false)(t[1], 1), day, off),
        firstThen(n, n[0].name + ' nakshatra until', n[1] && n[1].name, day, off),
        'Rahu kalam is ' + span(p.rahuKalam, day, off) + '.'
      ],
      fields: {
        vaara: p.vara + ' (' + WEEKDAYS[weekday] + ')',
        tithi: sequence(t, tithiNames(t, true), day, off),
        nakshatra: sequence(p.nakshatra, plain, day, off),
        yoga: sequence(p.yoga, plain, day, off),
        karana: sequence(p.karana, plain, day, off),
        sunrise: clock(p.sunrise, day, off),
        sunset: clock(p.sunset, day, off),
        rahu: span(p.rahuKalam, day, off),
        yama: span(p.yamagandam, day, off),
        gulika: span(p.gulikaKalam, day, off),
        abhijit: p.abhijit.observedToday ? span(p.abhijit, day, off) : 'None on Wednesdays',
        masa: p.masa + ' (amanta)',   // months run new moon to new moon, as South Indian panchangams count them
        samvatsara: p.samvatsara + ' (Shaka ' + p.shakaYear + ')'
      }
    };
  }

  // The small moon beside the tithi: lit from the right while it waxes, from the left while it wanes.
  // e is degrees past new moon; the path sits on a circle of radius r centred at 0,0.
  function moonPath(e, r) {
    e = ((e % 360) + 360) % 360;
    var k = (Math.abs(Math.cos(e * Math.PI / 180)) * r).toFixed(2);
    var waxing = e < 180, bulgeRight = waxing ? e < 90 : e < 270;
    return 'M0 ' + -r + 'A' + r + ' ' + r + ' 0 0 ' + (waxing ? 1 : 0) + ' 0 ' + r +
      'A' + k + ' ' + r + ' 0 0 ' + (bulgeRight ? 0 : 1) + ' 0 ' + -r + 'Z';
  }

  function run(win) {
    var doc = win.document;
    var cell = doc.querySelector('[data-pan]');
    if (!cell) return;
    var big = cell.querySelector('[data-pan-big]'), moon = cell.querySelector('[data-pan-moon]');
    var lines = cell.querySelectorAll('[data-pan-line]'), toggle = cell.querySelector('[data-pan-toggle]');
    var panel = doc.getElementById(toggle.getAttribute('aria-controls'));
    var label = toggle.querySelector('[data-pan-label]');
    var fields = panel.querySelectorAll('[data-pan-f]');
    var off = function (ms) { return offsetAt(ms, win); };
    var painted = '';

    var setOpen = function (open) {
      toggle.setAttribute('aria-expanded', String(open));
      label.textContent = open ? 'Hide the whole day' : 'See the whole day';
      panel.hidden = !open;
    };
    var fill = function (v) {
      big.textContent = v ? v.tithi : '';
      moon.setAttribute('d', v ? moonPath(v.phase, 11) : '');
      for (var i = 0; i < lines.length; i++) lines[i].textContent = v ? v.lines[i] : (i ? '' : 'The panchangam is unavailable right now. Please look again later.');
      for (var j = 0; j < fields.length; j++) fields[j].textContent = v ? v.fields[fields[j].getAttribute('data-pan-f')] || '' : '';
    };
    var paint = function () {
      var day = today(win), key = day.y + '-' + day.m + '-' + day.d;
      if (key === painted) return;
      painted = key;   // once a day, also after a failure: the library will not arrive later
      try {
        if (!win.Panchang || !win.Panchang.computeDay) throw new Error('the calculation did not load');
        fill(view(win.Panchang.computeDay(day.y, day.m, day.d, SURREY, off), day, off));
        cell.setAttribute('data-pan', 'ready');
        cell.removeAttribute('data-pan-error');
      } catch (e) {
        // say so quietly, and leave nothing half-drawn
        try { fill(null); } catch (e2) { /* the cell keeps its waiting words */ }
        setOpen(false);
        cell.setAttribute('data-pan', 'off');
        cell.setAttribute('data-pan-error', String((e && e.message) || e).slice(0, 200));
      }
      cell.removeAttribute('aria-busy');
    };

    toggle.addEventListener('click', function () { setOpen(toggle.getAttribute('aria-expanded') !== 'true'); });
    var escape = function (e) {
      if ((e.key === 'Escape' || e.key === 'Esc') && toggle.getAttribute('aria-expanded') === 'true') { setOpen(false); toggle.focus(); }
    };
    toggle.addEventListener('keydown', escape);
    panel.addEventListener('keydown', escape);

    paint();
    // a page left open past midnight turns to the new day
    win.setInterval(paint, 60000);
    doc.addEventListener('visibilitychange', function () { if (!doc.hidden) paint(); });
  }

  return {
    run: run, SURREY: SURREY, offsetAt: offsetAt, today: today, clock: clock, span: span,
    sequence: sequence, fullTithi: fullTithi, tithiNames: tithiNames, firstThen: firstThen, view: view, moonPath: moonPath
  };
});
