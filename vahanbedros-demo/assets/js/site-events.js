/* Events, kept in one list that Vahan edits himself (a Google Sheet published as CSV).
   On every page this fills the [data-ev] slots; on the Events page it also draws the cards.
   The HTML already carries the dates from the last build, so if the list cannot be read nothing breaks.

   Columns (header row, any order, extra columns ignored): type, title, date, time, venue, link, note.
   A heading counts as the first of those words it contains, so "Date (the day it happens)" is the date column.
     type   "workshop" or "cohort" (anything else shows as a plain event)
     date   2027-01-20, 1/20/2027 or "January 20, 2027"
   Events whose date has passed (Vancouver time) move to a closed "Past events" list on the Events page (latest six). How-to: docs/events-howto.md */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.run(root);
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  // Paste the sheet's "Publish to web > CSV" link here. Empty = read assets/data/events.csv.
  var SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRFrLS-bid2unPRIG1yWYZhSOiqBnSApIfdqfALs94WPLWQhPAeCn7wzHPuUIDZmLIU_5c31soaZj_s/pub?gid=1954599385&single=true&output=csv';

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var COLUMNS = ['type', 'title', 'date', 'time', 'venue', 'link', 'note'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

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

  function kind(s) {
    s = String(s || '').toLowerCase();
    if (s.indexOf('workshop') > -1) return 'workshop';
    if (s.indexOf('cohort') > -1 || s.indexOf('temple') > -1) return 'cohort';
    return 'other';
  }

  function safeLink(s) {
    s = String(s || '').trim();
    return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : '';
  }

  // CSV text -> events with a readable date, oldest first
  function readEvents(text) {
    var rows = parseCSV(text);
    if (!rows.length) return [];
    var head = rows[0].map(function (h) {
      var words = h.toLowerCase().match(/[a-z]+/g) || [];
      for (var i = 0; i < words.length; i++) if (COLUMNS.indexOf(words[i]) > -1) return words[i];
      return '';
    });
    var col = function (r, name) { var i = head.indexOf(name); return i > -1 && r[i] != null ? String(r[i]).trim() : ''; };
    var out = [];
    rows.slice(1).forEach(function (r) {
      var date = parseDate(col(r, 'date'));
      if (!date) return;
      var k = kind(col(r, 'type'));
      out.push({
        type: k, date: date,
        title: col(r, 'title') || (k === 'workshop' ? 'Intro workshop' : k === 'cohort' ? 'Temple of Speak' : 'Event'),
        time: col(r, 'time'), venue: col(r, 'venue'), link: safeLink(col(r, 'link')), note: col(r, 'note')
      });
    });
    out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return out;
  }

  // False when the list has filled rows but none could be read: better to keep the last good dates than show "no events".
  function usable(text) {
    var filled = parseCSV(text).slice(1).filter(function (r) { return r.join('').trim() !== ''; });
    return !filled.length || readEvents(text).length > 0;
  }

  // What the button for an event's own page says, by where the link goes.
  function linkLabel(link) {
    if (/facebook\.com|fb\.me/i.test(link)) return 'Sign up on Facebook';
    if (/eventbrite\./i.test(link)) return 'Get tickets on Eventbrite';
    if (/lu\.ma|luma\.com/i.test(link)) return 'Sign up on Luma';
    if (/meetup\.com/i.test(link)) return 'Sign up on Meetup';
    return 'Sign up for this event';
  }

  function upcoming(events, today) { return events.filter(function (e) { return e.date >= today; }); }

  // The most recent few that have happened, newest first, for the "Past events" list.
  function past(events, today, max) {
    return events.filter(function (e) { return e.date < today; }).reverse().slice(0, max || 6);
  }

  function field(ev, name) {
    var p = ev.date.split('-'), y = +p[0], mo = +p[1] - 1, d = +p[2];
    var wd = DAYS[new Date(Date.UTC(y, mo, d)).getUTCDay()];
    switch (name) {
      case 'full': return wd + ', ' + MONTHS[mo] + ' ' + d + ', ' + y;
      case 'when': return wd + ', ' + MONTHS[mo] + ' ' + d + ', ' + y + (ev.time ? ', ' + ev.time : '');
      case 'long': return MONTHS[mo] + ' ' + d + ', ' + y;
      case 'short': return MONTHS[mo].slice(0, 3) + ' ' + d;
      case 'monthday': return MONTHS[mo] + ' ' + d;
      case 'month': return MONTHS[mo];
      case 'monthyear': return MONTHS[mo] + ' ' + y;
      case 'day': return String(d);
      case 'weekday': return wd;
      case 'weekdays': return wd + 's';
      case 'title': return ev.title;
      case 'time': return ev.time;
      case 'venue': return ev.venue;
      default: return '';
    }
  }

  // The next event of each kind; "next" is the soonest of any kind.
  function nextOf(list) {
    var n = { next: list[0] || null, workshop: null, cohort: null };
    list.forEach(function (e) { if (n[e.type] === null) n[e.type] = e; });
    return n;
  }

  /* ---------- page ---------- */

  function fillSlots(doc, n) {
    var all = function (sel) { return Array.prototype.slice.call(doc.querySelectorAll(sel)); };
    // whole sentences that only make sense while there is a date
    all('[data-ev-for]').forEach(function (el) {
      if (!n[el.getAttribute('data-ev-for')] && el.hasAttribute('data-ev-none')) el.textContent = el.getAttribute('data-ev-none');
    });
    all('[data-ev]').forEach(function (el) {
      var p = el.getAttribute('data-ev').split('.'), ev = n[p[0]];
      if (ev) { var v = field(ev, p[1]); if (v) el.textContent = v; }
      else if (el.hasAttribute('data-ev-none')) el.textContent = el.getAttribute('data-ev-none');
    });
    all('[data-ev-hide]').forEach(function (el) { el.hidden = !n[el.getAttribute('data-ev-hide')]; });
  }

  var COPY = {
    workshop: {
      chip: '', when: 'When', runs: 'Three hours',
      text: 'A three-hour workshop to learn public speaking basics in a warm and cozy storytelling and poetry reading experience.'
    },
    cohort: {
      chip: 'Open Seats', when: 'Starts', runs: 'Ten weeks, once a week, three hours each time',
      text: 'A 10-week, in-person, emotional embodiment and vocal empowerment cohort for all those who desire to develop authentic self-expression, leadership, confidence, and overcome fears of speaking.'
    },
    other: { chip: '', when: 'When', runs: '', text: '' }
  };

  function drawCards(doc, box, list, rootUrl) {
    var el = function (tag, cls, text) {
      var e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      return e;
    };
    var btn = function (cls, href, text, external) {
      var a = el('a', cls, text);
      a.href = href;
      if (external) {
        a.target = '_blank'; a.rel = 'noopener';
        a.appendChild(el('span', 'sr-only', ' (opens in a new tab)'));
      }
      return a;
    };
    var mail = function (subject) { return 'mailto:vahanbedros@gmail.com?subject=' + encodeURIComponent(subject); };

    box.textContent = '';
    if (!list.length) {
      var empty = el('div', 'ev-empty');
      empty.appendChild(el('h2', 'display display--sm ev-empty__title', 'No dates announced yet.'));
      empty.appendChild(el('p', 'ev-empty__text', 'Join the waitlist and you will hear first.'));
      var ctas0 = el('div', 'ev-card__ctas');
      ctas0.appendChild(btn('btn', mail('Temple of Speak waitlist'), 'Join the waitlist'));
      ctas0.appendChild(btn('btn btn--ghost', 'https://calendly.com/vahanbedros/30min', 'Book a discovery call', true));
      empty.appendChild(ctas0);
      box.appendChild(empty);
      return;
    }

    list.forEach(function (ev, i) {
      var c = COPY[ev.type], id = 'ev-' + ev.type + '-' + ev.date + (i ? '-' + i : '');
      var card = el('article', 'ev-card');
      card.id = ev.type + '-' + ev.date + (doc.getElementById(ev.type + '-' + ev.date) ? '-' + i : '');
      card.setAttribute('aria-labelledby', id);

      var door = el('div', 'ev-door');
      door.setAttribute('aria-hidden', 'true');
      door.appendChild(el('span', 'ev-door__month', field(ev, 'monthyear')));
      door.appendChild(el('span', 'ev-door__year', field(ev, 'day')));
      card.appendChild(door);

      var body = el('div', 'ev-card__body');
      var chip = el('p', 'chip ev-card__chip');
      var dot = el('span', 'ev-card__dot');
      dot.setAttribute('aria-hidden', 'true');
      chip.appendChild(dot);
      // the chip says where the event stands; the title below says what it is
      chip.appendChild(doc.createTextNode([i === 0 ? 'Next up' : (c.chip ? '' : 'Coming up'), c.chip].filter(Boolean).join(' · ')));
      body.appendChild(chip);

      var h = el('h2', 'display display--sm ev-card__title', ev.title);
      h.id = id;
      h.appendChild(el('span', 'sr-only', ': ' + field(ev, 'full')));
      body.appendChild(h);

      var text = ev.note || c.text;
      if (text) body.appendChild(el('p', 'ev-card__text', text));

      var facts = el('dl', 'ev-facts');
      var fact = function (k, v) {
        if (!v) return;
        var d = el('div');
        d.appendChild(el('dt', '', k));
        d.appendChild(el('dd', '', v));
        facts.appendChild(d);
      };
      fact(c.when, field(ev, 'when'));
      fact('Runs', c.runs);
      fact('Where', ev.venue || 'In person, in Vancouver');
      fact('With', 'Vahan Bedros');
      body.appendChild(facts);

      var ctas = el('div', 'ev-card__ctas');
      var linkText = linkLabel(ev.link);
      if (ev.type === 'cohort') {
        // with a sign-up link: the main button goes there and the second one is an email; without one: email, then a call
        if (ev.link) {
          ctas.appendChild(btn('btn', ev.link, 'Join the next Cohort', true));
          ctas.appendChild(btn('btn btn--ghost', mail('Temple of Speak cohort'), 'Ask me about it'));
        } else {
          ctas.appendChild(btn('btn', mail('Temple of Speak cohort'), 'Join the next Cohort'));
          ctas.appendChild(btn('btn btn--ghost', 'https://calendly.com/vahanbedros/30min', 'Book a discovery call', true));
        }
      } else {
        if (ev.link) ctas.appendChild(btn('btn', ev.link, linkText, true));
        ctas.appendChild(btn(ev.link ? 'btn btn--ghost' : 'btn', mail(ev.title + ' ' + field(ev, 'monthday')), 'Ask me about it'));
      }
      body.appendChild(ctas);

      if (ev.type === 'cohort') {
        var more = el('p', 'ev-card__more');
        more.appendChild(btn('link-arrow', rootUrl + 'temple-of-speak/', 'Read about Temple of Speak'));
        body.appendChild(more);
      }
      card.appendChild(body);
      box.appendChild(card);
    });
  }

  // A closed "Past events" row under the cards; it opens on click. Hidden while there is nothing to list.
  function drawPast(doc, box, list) {
    box.textContent = '';
    box.hidden = !list.length;
    if (!list.length) return;
    var el = function (tag, cls, text) {
      var e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      return e;
    };
    var details = el('details', 'ev-past');
    var summary = el('summary', 'ev-past__summary');
    summary.appendChild(el('span', 'ev-past__label', 'Past events'));
    summary.appendChild(el('span', 'ev-past__count', String(list.length)));
    details.appendChild(summary);
    var ul = el('ul', 'ev-past__list');
    list.forEach(function (ev) {
      var li = el('li', 'ev-past__item');
      li.appendChild(el('span', 'ev-past__date', (ev.type === 'cohort' ? 'Started ' : '') + field(ev, 'long')));
      li.appendChild(el('span', 'ev-past__title', ev.title));
      if (ev.venue) li.appendChild(el('span', 'ev-past__venue', ev.venue));
      ul.appendChild(li);
    });
    details.appendChild(ul);
    box.appendChild(details);
  }

  function vancouverToday() {
    try {
      var parts = {};
      new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', year: 'numeric', month: '2-digit', day: '2-digit' })
        .formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
      if (parts.year) return parts.year + '-' + parts.month + '-' + parts.day;
    } catch (e) { /* fall through */ }
    var t = new Date();
    return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
  }

  function run(win) {
    var doc = win.document;
    if (!doc || !win.fetch) return;
    var me = doc.currentScript || doc.querySelector('script[src*="assets/js/site-events.js"]');
    var rootUrl = me ? me.src.replace(/assets\/js\/site-events\.js.*$/, '') : './';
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
    var apply = function (text) {
      var all = readEvents(text), today = vancouverToday();
      var list = upcoming(all, today);
      fillSlots(doc, nextOf(list));
      var box = doc.querySelector('[data-ev-list]');
      if (box) drawCards(doc, box, list, rootUrl);
      var pastBox = doc.querySelector('[data-ev-past]');
      if (pastBox) drawPast(doc, pastBox, past(all, today));
      doc.documentElement.setAttribute('data-ev-ready', String(list.length));
      if (win.VB && win.VB.refresh) win.VB.refresh();
    };
    var start = function () {
      (SHEET_URL ? get(SHEET_URL).catch(function () { return get(local); }) : get(local))
        .then(apply).catch(function () { /* keep the dates built into the page */ });
    };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
    else start();
  }

  return { run: run, parseCSV: parseCSV, parseDate: parseDate, readEvents: readEvents, upcoming: upcoming, past: past, usable: usable, linkLabel: linkLabel, field: field, nextOf: nextOf, safeLink: safeLink };
});
