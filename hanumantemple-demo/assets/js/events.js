/* Events for Sri Yoga Hanuman Temple, kept in one list that temple volunteers edit themselves
   (a Google Form writes rows into a Google Sheet, and the sheet is published as CSV).
   On every page this fills the [data-ev] slots; on the Events page it also draws the cards.
   The HTML already says what to do without the list (the noscript note, the weekly chanting), so if
   the list cannot be read nothing breaks and whatever is in the page stays.

   Columns (header row, any order, extra columns such as "Timestamp" ignored):
     title, date, end, time, type, venue, note, poster, link
   A heading counts as the first of those words it contains, as whole words, so "End date" is the end
   column, "Poster or flyer image link" is the poster, and "Timestamp" is nothing. Some headings go by
   other names: "Details", "Info" or "Description" is the note, and "Photo", "Picture", "Image" or
   "Flyer" is the poster. A photo uploaded through the form arrives as a Google Drive link.
     date    2027-01-14, 1/14/2027 or "January 14, 2027" (first or only day)
     end     optional last day of a festival that runs over several days
   An event stays upcoming until its last day has passed (Vancouver time). Past ones go to a closed list
   (latest eight). Only text is taken from the sheet, never HTML. Links and posters must be https.
   How-to for volunteers: docs/events-howto.md */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.run(root);
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  // Paste the sheet's "Publish to web > CSV" link here. Empty = read assets/data/events.csv.
  var SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQfh649eRMDHeK9lLfwtidxySdCPETRoXOeOsWU7cFZn77gPfRie6tq05yHJaI4uKmSSrqrg1hwVAmO/pub?gid=296902156&single=true&output=csv';

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var COLUMNS = ['title', 'date', 'end', 'time', 'type', 'venue', 'note', 'poster', 'link', 'example'];
  var ALIASES = { details: 'note', info: 'note', information: 'note', description: 'note', about: 'note',
    photo: 'poster', picture: 'poster', image: 'poster', flyer: 'poster' };
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var TEMPLE_ADDRESS = 'Sri Yoga Hanuman Temple, #4, 13415 Comber Way, Surrey, BC';
  var WHATSAPP = 'https://chat.whatsapp.com/LIwqp2LYYLUKSenubdQ9kr';
  var PHONE = '+1 778-780-1914';
  var TEL = 'tel:+17787801914';

  function parseCSV(text) {
    var rows = [], row = [], cell = '', q = false, i, c;
    text = String(text).replace(/^﻿/, '');
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // -> "YYYY-MM-DD" or ''
  function parseDate(s) {
    s = String(s || '').trim();
    var m, y, mo, d;
    var named = function (word) {
      var want = word.slice(0, 3).toLowerCase(), found = 0;
      MONTHS.forEach(function (name, i) { if (name.slice(0, 3).toLowerCase() === want) found = i + 1; });
      return found;
    };
    if ((m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(s))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = /^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4}|\d{2})\b/.exec(s))) {
      mo = +m[1]; d = +m[2]; y = +m[3];
      if (y < 100) y += 2000;
      if (mo > 12 && d <= 12) { var swap = mo; mo = d; d = swap; }   // 20/12/2026 can only be day first
    }
    else if ((m = /(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,})\.?,?\s+(\d{4})/.exec(s)) && named(m[2])) { d = +m[1]; mo = named(m[2]); y = +m[3]; }
    else if ((m = /([A-Za-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/.exec(s))) {
      mo = named(m[1]); d = +m[2]; y = +m[3];
    } else return '';
    if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return '';
    var t = new Date(Date.UTC(y, mo - 1, d));
    if (t.getUTCMonth() !== mo - 1) return '';
    return y + '-' + (mo < 10 ? '0' : '') + mo + '-' + (d < 10 ? '0' : '') + d;
  }

  // Only https links are kept, and nothing that could break out of an attribute.
  function safeLink(s) {
    s = String(s || '').trim();
    return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : '';
  }

  // A poster must be https. Google Drive share links become a thumbnail address the page can show.
  function posterUrl(s) {
    // the form's upload question can hold several files, as "link, link": the first one is the picture
    var url = safeLink(String(s || '').split(/[\s,;]+/).filter(Boolean)[0]);
    if (!url) return '';
    var m;
    if (/^https:\/\/drive\.google\.com\//i.test(url)) {
      m = /\/file\/d\/([\w-]+)/.exec(url) || /[?&]id=([\w-]+)/.exec(url);
      return m ? 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1200' : '';
    }
    return url;
  }

  // A sheet turns a typed time into "6:00:00 PM" or "18:30:00": show "6 pm" or "6:30 pm".
  // Anything else ("6 to 8 pm", "After the evening aarti", a bare "6:30") is left as written.
  function tidyTime(s) {
    s = String(s || '').trim();
    var m = /^(\d{1,2}):(\d{2})(:\d{2})?(?:\s*([ap])\.?m\.?)?$/i.exec(s);
    if (!m) return s;
    var h = +m[1], min = m[2], ap = m[4] ? m[4].toLowerCase() : '';
    if (h > 23 || +min > 59) return s;
    if (ap) { if (h < 1 || h > 12) return s; }
    else if (!m[3] && h <= 12) return s;   // "6:30" could be morning or evening
    else { ap = h >= 12 ? 'p' : 'a'; h = h % 12 || 12; }
    return h + (min === '00' ? '' : ':' + min) + ' ' + ap + 'm';
  }

  // CSV text -> events with a readable date, oldest first
  function readEvents(text) {
    var rows = parseCSV(text);
    if (!rows.length) return [];
    var head = rows[0].map(function (h) {
      var words = h.toLowerCase().match(/[a-z]+/g) || [];
      for (var i = 0; i < words.length; i++) {
        if (COLUMNS.indexOf(words[i]) > -1) return words[i];
        if (ALIASES.hasOwnProperty(words[i])) return ALIASES[words[i]];
      }
      return '';
    });
    var col = function (r, name) { var i = head.indexOf(name); return i > -1 && r[i] != null ? String(r[i]).trim() : ''; };
    var out = [];
    rows.slice(1).forEach(function (r) {
      var date = parseDate(col(r, 'date'));
      if (!date) return;
      var end = parseDate(col(r, 'end'));
      if (end <= date) end = '';   // an end that is blank, unreadable or not after the first day is no end
      out.push({
        title: col(r, 'title') || 'Event at the temple',
        date: date, end: end,
        time: tidyTime(col(r, 'time')), type: col(r, 'type'), venue: col(r, 'venue'), note: col(r, 'note'),
        poster: posterUrl(col(r, 'poster')), link: safeLink(col(r, 'link')),
        // only the bundled file has this column: it marks the made-up dates shown before the temple adds its own
        example: /^(yes|y|true|1)$/i.test(col(r, 'example'))
      });
    });
    out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return out;
  }

  // False when the list has filled rows but none could be read: better to keep what the page says than show "no events".
  function usable(text) {
    var filled = parseCSV(text).slice(1).filter(function (r) { return r.join('').trim() !== ''; });
    return !filled.length || readEvents(text).length > 0;
  }

  // True once the list holds at least one filled row. A brand-new sheet has only its headings.
  function hasRows(text) {
    return parseCSV(text).slice(1).some(function (r) { return r.join('').trim() !== ''; });
  }

  // The details a volunteer typed, one paragraph per line they left between thoughts.
  function paragraphs(note) {
    return String(note || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  // What the main button says, by where the link goes.
  function linkLabel(link) {
    if (/facebook\.com|fb\.me|fb\.com/i.test(link)) return 'See details on Facebook';
    if (/eventbrite\./i.test(link)) return 'Get tickets on Eventbrite';
    if (/zeffy\.com/i.test(link)) return 'Register on Zeffy';
    return 'See details';
  }

  function lastDay(e) { return e.end || e.date; }

  // Still to come, or happening today, or a multi-day event that has not finished (Vancouver time)
  function upcoming(events, today) { return events.filter(function (e) { return lastDay(e) >= today; }); }

  // The most recent few that are over, newest first. An example date that has gone by is dropped, never listed.
  function past(events, today, max) {
    return events.filter(function (e) { return !e.example && lastDay(e) < today; })
      .sort(function (a, b) { var x = lastDay(a), y = lastDay(b); return x < y ? 1 : x > y ? -1 : 0; })
      .slice(0, max || 8);
  }

  function parts(iso) {
    var p = iso.split('-'), y = +p[0], mo = +p[1] - 1, d = +p[2];
    return { y: y, mo: mo, d: d, wd: DAYS[new Date(Date.UTC(y, mo, d)).getUTCDay()] };
  }

  // "April 18 to 20, 2027", "March 31 to April 2, 2027", "December 30, 2026 to January 2, 2027"
  function range(ev, abbreviate) {
    var a = parts(ev.date), name = function (p) { return abbreviate ? MONTHS[p.mo].slice(0, 3) : MONTHS[p.mo]; };
    if (!ev.end) return name(a) + ' ' + a.d + (abbreviate ? '' : ', ' + a.y);
    var b = parts(ev.end);
    if (a.y !== b.y) return name(a) + ' ' + a.d + ', ' + a.y + ' to ' + name(b) + ' ' + b.d + ', ' + b.y;
    if (a.mo !== b.mo) return name(a) + ' ' + a.d + ' to ' + name(b) + ' ' + b.d + (abbreviate ? '' : ', ' + b.y);
    return name(a) + ' ' + a.d + ' to ' + b.d + (abbreviate ? '' : ', ' + b.y);
  }

  function field(ev, name) {
    var a = parts(ev.date);
    switch (name) {
      case 'full': return ev.end ? range(ev) : a.wd + ', ' + range(ev);
      case 'when': return (ev.end ? range(ev) : a.wd + ', ' + range(ev)) + (ev.time ? ', ' + ev.time : '');
      case 'long': return range(ev);
      case 'short': return range(ev, true);
      case 'monthday': return MONTHS[a.mo] + ' ' + a.d;
      case 'month': return MONTHS[a.mo];
      case 'day': return String(a.d);
      case 'weekday': return a.wd;
      case 'title': return ev.title;
      case 'time': return ev.time;
      case 'venue': return ev.venue || 'At the temple';
      case 'type': return ev.type;
      default: return '';
    }
  }

  // All-day Google Calendar link. Google wants the end date to be the day after the last day.
  function calendarUrl(ev) {
    var ymd = function (iso) { return iso.replace(/-/g, ''); };
    var l = parts(lastDay(ev)), after = new Date(Date.UTC(l.y, l.mo, l.d + 1));
    var endIso = after.getUTCFullYear() + '-' + ('0' + (after.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + after.getUTCDate()).slice(-2);
    var url = 'https://calendar.google.com/calendar/render?action=TEMPLATE'
      + '&text=' + encodeURIComponent(ev.title)
      + '&dates=' + ymd(ev.date) + '/' + ymd(endIso)
      + '&location=' + encodeURIComponent(ev.venue || TEMPLE_ADDRESS);
    if (ev.note) url += '&details=' + encodeURIComponent(ev.note);
    return url;
  }

  // Each event's anchor on the Events page: ev-2027-01-14, and ev-2027-01-14-2 for a second event that day
  function ids(list) {
    var seen = {};
    return list.map(function (e) {
      var base = 'ev-' + e.date;
      seen[base] = (seen[base] || 0) + 1;
      return seen[base] > 1 ? base + '-' + seen[base] : base;
    });
  }

  /* ---------- page ---------- */

  function el(doc, tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function newTab(doc, cls, href, text) {
    var a = el(doc, 'a', cls, text);
    a.href = href; a.target = '_blank'; a.rel = 'noopener';
    a.appendChild(el(doc, 'span', 'sr-only', ' (opens in a new tab)'));
    return a;
  }

  function fillSlots(doc, next, rootUrl, nextId) {
    var all = function (sel) { return Array.prototype.slice.call(doc.querySelectorAll(sel)); };
    all('[data-ev]').forEach(function (el) {
      var p = el.getAttribute('data-ev').split('.');
      if (p[0] !== 'next') return;
      if (next) { var v = field(next, p[1]); if (v) el.textContent = v; }
      else if (el.hasAttribute('data-ev-none')) el.textContent = el.getAttribute('data-ev-none');
    });
    all('[data-ev-hide]').forEach(function (el) { if (el.getAttribute('data-ev-hide') === 'next') el.hidden = !next; });
    all('[data-ev-link]').forEach(function (a) {
      if (a.getAttribute('data-ev-link') === 'next' && next) a.setAttribute('href', rootUrl + 'events/#' + nextId);
    });
  }

  function drawEmpty(doc, box, level) {
    var empty = el(doc, 'div', 'ev-empty');
    empty.appendChild(el(doc, level, 'display display--sm', 'No dates are listed just now.'));
    empty.appendChild(el(doc, 'p', '', 'The weekly chanting carries on every Tuesday and Saturday at 6 pm. For a festival or pooja date, join the community or call the temple.'));
    var row = el(doc, 'div', 'btn-row');
    row.appendChild(newTab(doc, 'btn btn--maroon', WHATSAPP, 'Join the WhatsApp community'));
    var tel = el(doc, 'a', 'btn btn--line', 'Call ' + PHONE);
    tel.href = TEL;
    row.appendChild(tel);
    empty.appendChild(row);
    box.appendChild(empty);
  }

  function drawCards(doc, box, list, allIds) {
    var level = /^h[1-6]$/i.test(box.getAttribute('data-ev-heading') || '') ? box.getAttribute('data-ev-heading').toLowerCase() : 'h3';
    var max = parseInt(box.getAttribute('data-ev-max'), 10);
    var shown = max > 0 ? list.slice(0, max) : list;
    var brief = box.getAttribute('data-ev-layout') === 'grid';

    box.textContent = '';
    box.className = (box.className.replace(/\bev-list(--grid)?\b/g, '').trim() + ' ev-list' + (box.getAttribute('data-ev-layout') === 'grid' ? ' ev-list--grid' : '')).trim();
    if (!shown.length) { drawEmpty(doc, box, level); return; }

    var featureAt = -1;
    if (box.hasAttribute('data-ev-feature')) shown.some(function (e, i) { if (e.poster) { featureAt = i; return true; } return false; });

    shown.forEach(function (ev, i) {
      var feature = i === featureAt;
      var titleId = allIds[i] + '-title';
      var card = el(doc, 'article', 'ev-card' + (feature ? ' ev-card--feature' : ''));
      card.id = allIds[i];
      card.setAttribute('aria-labelledby', titleId);

      if (ev.poster) {
        var img = el(doc, 'img', 'ev-card__poster');
        img.alt = 'Picture for ' + ev.title;
        img.loading = 'lazy';
        // Google Drive refuses a picture when the request names certain pages as its origin, so send none
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', function () {
          if (img.parentNode) img.parentNode.removeChild(img);
          if (feature) card.style.gridTemplateColumns = '1fr';
        });
        img.src = ev.poster;
        card.appendChild(img);
      }

      var holder = card;
      if (feature) { holder = el(doc, 'div', 'ev-card__main'); card.appendChild(holder); }

      var a = parts(ev.date);
      var date = el(doc, 'div', 'ev-date');
      date.setAttribute('aria-hidden', 'true');
      date.appendChild(el(doc, 'span', 'ev-date__mon', MONTHS[a.mo].slice(0, 3)));
      date.appendChild(el(doc, 'span', 'ev-date__day', String(a.d)));
      var below = a.wd.slice(0, 3);
      if (ev.end) { var b = parts(ev.end); below = 'to ' + (b.mo !== a.mo ? MONTHS[b.mo].slice(0, 3) + ' ' : '') + b.d; }
      date.appendChild(el(doc, 'span', 'ev-date__wd', below));
      holder.appendChild(date);

      var body = el(doc, 'div', 'ev-card__body');
      var kind = i === 0 ? (ev.type ? 'Coming next: ' + ev.type : 'Coming next') : ev.type;
      if (kind) body.appendChild(el(doc, 'p', 'ev-card__kind', kind));
      var h = el(doc, level, 'ev-card__title', ev.title);
      h.id = titleId;
      body.appendChild(h);
      body.appendChild(el(doc, 'p', 'ev-card__when', field(ev, 'when')));
      body.appendChild(el(doc, 'p', 'ev-card__text', field(ev, 'venue')));
      // the home page shows the opening lines only; the Events page shows everything
      var paras = paragraphs(ev.note);
      (brief ? paras.slice(0, 1) : paras).forEach(function (para) {
        body.appendChild(el(doc, 'p', 'ev-card__text' + (brief ? ' ev-card__text--brief' : ''), para));
      });

      var ctas = el(doc, 'div', 'ev-card__ctas');
      if (ev.link) ctas.appendChild(newTab(doc, 'btn btn--maroon btn--sm', ev.link, linkLabel(ev.link)));
      ctas.appendChild(newTab(doc, 'link', calendarUrl(ev), 'Add to Google Calendar'));
      body.appendChild(ctas);
      holder.appendChild(body);
      box.appendChild(card);
    });
  }

  // A closed "Past events" row under the cards; it opens on click. Hidden while there is nothing to list.
  function drawPast(doc, box, list) {
    box.textContent = '';
    box.hidden = !list.length;
    if (!list.length) return;
    var details = el(doc, 'details', 'ev-past');
    var summary = el(doc, 'summary', 'ev-past__summary');
    summary.appendChild(el(doc, 'span', '', 'Past events'));
    summary.appendChild(el(doc, 'span', 'ev-past__count', String(list.length)));
    details.appendChild(summary);
    var ul = el(doc, 'ul', 'ev-past__list');
    list.forEach(function (ev) {
      var li = el(doc, 'li', 'ev-past__item');
      li.appendChild(el(doc, 'span', 'ev-past__date', field(ev, 'long')));
      li.appendChild(el(doc, 'span', 'ev-past__title', ev.title));
      ul.appendChild(li);
    });
    details.appendChild(ul);
    box.appendChild(details);
  }

  function vancouverToday() {
    try {
      var p = {};
      new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', year: 'numeric', month: '2-digit', day: '2-digit' })
        .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
      if (p.year) return p.year + '-' + p.month + '-' + p.day;
    } catch (e) { /* fall through */ }
    var t = new Date();
    return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
  }

  function run(win) {
    var doc = win.document;
    if (!doc || !win.fetch) return;
    var me = doc.currentScript || doc.querySelector('script[src*="assets/js/events.js"]');
    var rootUrl = me && me.src ? me.src.replace(/assets\/js\/events\.js.*$/, '') : './';
    var local = rootUrl + 'assets/data/events.csv';

    var get = function (url) {
      var opts = { cache: 'no-store' };
      if (win.AbortController) {   // a stalled request should not leave the page waiting
        var stop = new win.AbortController();
        opts.signal = stop.signal;
        win.setTimeout(function () { stop.abort(); }, 8000);
      }
      return win.fetch(url, opts).then(function (r) {
        if (!r.ok) throw new Error('events: ' + r.status);
        return r.text();
      }).then(function (text) {
        if (/^\s*</.test(text)) throw new Error('events: not a CSV');   // a sign-in or error page
        if (!usable(text)) throw new Error('events: rows but no readable dates');   // e.g. a renamed heading
        return text;
      });
    };
    var apply = function (got) {
      var all = readEvents(got.text), today = vancouverToday();
      var list = upcoming(all, today), allIds = ids(list);
      fillSlots(doc, list[0] || null, rootUrl, allIds[0]);
      var box = doc.querySelector('[data-ev-list]');
      if (box) drawCards(doc, box, list, allIds);
      // While the page is showing the bundled sample file, say so on the page.
      if (got.samples && list.length) Array.prototype.forEach.call(doc.querySelectorAll('[data-ev-sample]'), function (n) { n.hidden = false; });
      var pastBox = doc.querySelector('[data-ev-past]');
      if (pastBox) drawPast(doc, pastBox, past(all, today, 8));
      doc.documentElement.dataset.evReady = String(list.length);
      if (doc.dispatchEvent && typeof win.Event === 'function') doc.dispatchEvent(new win.Event('ev:drawn'));
      // follow a #ev-... link that points at a card drawn just now
      if (win.location && win.location.hash && /^#ev-/.test(win.location.hash)) {
        var target = doc.getElementById(win.location.hash.slice(1));
        if (target && target.scrollIntoView) target.scrollIntoView();
      }
    };
    var start = function () {
      // on a slow connection, say something while the list is on its way
      var waiting = doc.querySelector('[data-ev-list]');
      if (waiting && !waiting.querySelector('.ev-card, .ev-wait')) waiting.appendChild(el(doc, 'p', 'ev-wait', 'Loading the dates…'));
      var bundled = function () { return get(local).then(function (text) { return { text: text, samples: true }; }); };
      // A sheet nobody has added to yet (or one that cannot be reached) leaves the labelled examples in place.
      var sheet = function () {
        return get(SHEET_URL).then(function (text) {
          if (!hasRows(text)) throw new Error('events: the sheet has no rows yet');
          return { text: text, samples: false };
        });
      };
      (SHEET_URL ? sheet().catch(bundled) : bundled())
        .then(apply).catch(function () {
          // the list could not be read: say so rather than leave a blank space
          fillSlots(doc, null, rootUrl, '');
          var box = doc.querySelector('[data-ev-list]');
          if (box && !box.querySelector('.ev-card')) drawCards(doc, box, [], []);
        });
    };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
    else start();
  }

  return {
    run: run, parseCSV: parseCSV, parseDate: parseDate, readEvents: readEvents, upcoming: upcoming, past: past,
    usable: usable, tidyTime: tidyTime, hasRows: hasRows, paragraphs: paragraphs, linkLabel: linkLabel, field: field, posterUrl: posterUrl, safeLink: safeLink,
    calendarUrl: calendarUrl, ids: ids, vancouverToday: vancouverToday
  };
});
