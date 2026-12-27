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

   A second list, with the same columns, holds activities outside the temple (a blood donation drive, a
   food drive). Its rows are marked as community. Either list can fail without taking the other with it.
   On the home page the two share one spotlight, one event at a time ([data-ev-layout="spotlight"]).
   A list box can ask for one of them only: data-ev-from="temple" or "community" (default: both).

   Each card on the Events page offers "Add to my calendar": an .ics file made in the browser (a Blob,
   text/calendar), which iPhone and Android calendars open. A clear time ("6 pm", "6 to 8 pm", "18:30")
   makes a timed event, written in UTC from B.C.'s fixed UTC-7 (no time zone name, so no calendar can
   apply an old daylight-saving rule); anything else, and any festival over several days, is whole days
   with the time kept in the description. The UID comes from the date and title, so adding the same event
   twice updates it. "Add to Google Calendar" stays beside it for Android phones that do not open .ics files.
   The card's page address comes from data-ev-page on the list box (build.py's address for the page).
   How-to for volunteers: docs/events-howto.md */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.run(root);
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  // Paste the sheet's "Publish to web > CSV" link here. Empty = read assets/data/events.csv.
  var SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQfh649eRMDHeK9lLfwtidxySdCPETRoXOeOsWU7cFZn77gPfRie6tq05yHJaI4uKmSSrqrg1hwVAmO/pub?gid=296902156&single=true&output=csv';
  // The same for the community sheet (activities outside the temple). Empty = read assets/data/community.csv.
  var COMMUNITY_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRMwTdXo_luseIPGXLS9y7Na_Gi4V7v1BmHqq0z1Fn6Tgucup4yyceXgUqMy3wXtmyokNPfUfRrp6vo/pub?gid=1221146154&single=true&output=csv';

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var COLUMNS = ['title', 'date', 'end', 'time', 'type', 'venue', 'note', 'poster', 'link', 'example'];
  var ALIASES = { details: 'note', info: 'note', information: 'note', description: 'note', about: 'note',
    photo: 'poster', picture: 'poster', image: 'poster', flyer: 'poster' };
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var TEMPLE_ADDRESS = 'Sri Yoga Hanuman Temple, #4, 13415 Comber Way, Surrey, BC V3W 5V8';
  var WHATSAPP = 'https://whatsapp.com/channel/0029VbAVSZd0lwgxDHMPMT0H';  // the temple's official channel (same as build.py)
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

  /* ---------- adding an event to a calendar ---------- */
  // Each card offers "Add to my calendar" (an .ics file made in the browser, which iPhone, Mac and Outlook
  // calendars open, and most Android calendars) and "Add to Google Calendar" (a link, for Android phones whose
  // only calendar is Google's: its app does not open a downloaded .ics). Both carry the same event:
  //  - one day with a time that reads clearly ("6 pm", "6:30 pm", "6 to 8 pm", "10 am to 1 pm"): that time,
  //    an hour long when only the start is given. Times are written in UTC from B.C.'s fixed UTC-7, never as
  //    a time zone name, so no calendar can read them in the old winter time.
  //  - anything else (several days, no time, "After the evening aarti", a bare "6:30" that could be morning
  //    or evening): whole days, from the first day to the last, with the time as written in the description.
  var BC_OFFSET_MIN = -420;

  // "6 pm" -> { start: 1080, end: 1140 }, minutes after midnight (an end past midnight is over 1440).
  // A part without am or pm borrows the other part's ("6 to 8 pm"), unless that would put the start after the
  // end ("11 to 1 pm" is 11 am). A 24-hour time ("18:30") needs neither. Anything else: null.
  function timeRange(s) {
    var T = '(\\d{1,2})(?::([0-5]\\d))?\\s*(?:([ap])\\.?\\s*m\\.?)?|(noon)';
    var m = new RegExp('^(?:from\\s+|at\\s+)?(?:' + T + ')(?:\\s*(?:to|until|till|-|\u2013)\\s*(?:' + T + '))?$', 'i')
      .exec(String(s || '').trim().replace(/\s+/g, ' '));
    if (!m) return null;
    var part = function (h, min, ap, noon) {
      if (noon) return { min: 720, ap: 'p' };
      if (h == null) return null;
      h = +h; min = +(min || 0);
      if (ap) return h >= 1 && h <= 12 ? { min: (h % 12 + (/p/i.test(ap) ? 12 : 0)) * 60 + min, ap: ap } : false;
      if (h === 0 || (h >= 13 && h <= 23)) return { min: h * 60 + min, ap: '24' };   // 24-hour
      return h >= 1 && h <= 12 ? { min: (h % 12) * 60 + min, ap: '' } : false;          // no am or pm yet
    };
    var a = part(m[1], m[2], m[3], m[4]), b = part(m[5], m[6], m[7], m[8]);
    if (a === false || b === false) return null;
    if (!b) return a.ap ? { start: a.min, end: a.min + 60 } : null;
    if (!a.ap && !b.ap) return null;
    // borrow the other part's am or pm; if that puts the start after the end, it was the morning
    if (!a.ap) { if (/p/i.test(b.ap)) a.min += 720; if (a.min > b.min && a.min >= 720) a.min -= 720; }
    if (!b.ap) { if (/p/i.test(a.ap)) b.min += 720; if (b.min <= a.min && b.min < 720) b.min += 720; }
    if (b.min <= a.min) b.min += 1440;   // runs past midnight
    return { start: a.min, end: b.min };
  }

  var two = function (n) { return (n < 10 ? '0' : '') + n; };
  var ymd = function (iso) { return iso.replace(/-/g, ''); };
  function dayAfter(iso) {
    var p = parts(iso), d = new Date(Date.UTC(p.y, p.mo, p.d + 1));
    return d.getUTCFullYear() + '-' + two(d.getUTCMonth() + 1) + '-' + two(d.getUTCDate());
  }
  // 20270115T010000Z: minutes after local midnight on a date, in UTC
  function utcStamp(iso, minutes) {
    var p = parts(iso), d = new Date(Date.UTC(p.y, p.mo, p.d, 0, minutes - BC_OFFSET_MIN));
    return d.getUTCFullYear() + two(d.getUTCMonth() + 1) + two(d.getUTCDate()) + 'T' + two(d.getUTCHours()) + two(d.getUTCMinutes()) + '00Z';
  }

  // The event as a calendar sees it: timed (start and end in UTC) or whole days (first day, day after the last).
  function calendarEvent(ev, page) {
    var t = ev.end ? null : timeRange(ev.time);
    var desc = [ev.note];
    if (!t && ev.time) desc.push('Time: ' + ev.time);
    if (ev.link) desc.push('Details or registration: ' + ev.link);
    if (page) desc.push('On the temple website: ' + page);
    return {
      title: ev.title,
      timed: !!t,
      start: t ? utcStamp(ev.date, t.start) : ymd(ev.date),
      end: t ? utcStamp(ev.date, t.end) : ymd(dayAfter(lastDay(ev))),
      // an activity in the community is not at the temple: with no place given, the calendar gets none
      where: ev.venue || (ev.community ? '' : TEMPLE_ADDRESS),
      description: desc.filter(Boolean).join('\n\n')
    };
  }

  // Google Calendar link: the same event. Google wants an all-day end to be the day after the last day.
  function calendarUrl(ev, page) {
    var c = calendarEvent(ev, safeLink(page));
    var url = 'https://calendar.google.com/calendar/render?action=TEMPLATE'
      + '&text=' + encodeURIComponent(c.title)
      + '&dates=' + c.start + '/' + c.end;
    if (c.where) url += '&location=' + encodeURIComponent(c.where);
    if (c.description) url += '&details=' + encodeURIComponent(c.description);
    return url;
  }

  // RFC 5545 text: backslash, semicolon, comma and line breaks escaped; other control characters dropped
  function icsText(s) {
    return String(s || '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
      .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  }
  // RFC 5545 folding: no line longer than 75 octets of UTF-8; a longer one goes on in lines that start with a
  // space. A character is never split, not even one made of two UTF-16 halves, and neither is an escape
  // such as "\n" (allowed by the standard, but some calendars read it wrongly).
  function icsFold(line) {
    var out = '', used = 0;
    for (var i = 0; i < line.length; i++) {
      var c = line.charCodeAt(i), ch = line.charAt(i), n = c < 0x80 ? 1 : c < 0x800 ? 2 : 3;
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < line.length) { ch += line.charAt(++i); n = 4; }
      else if (ch === '\\' && i + 1 < line.length) { ch += line.charAt(++i); n = 2; }
      if (used + n > 75) { out += '\r\n '; used = 1; }
      out += ch; used += n;
    }
    return out;
  }
  // The same event every time it is added, so a calendar that sees it twice updates it rather than doubling it
  function icsUid(ev) {
    var h = 0x811c9dc5, s = ev.date + '|' + ev.title;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return 'ev-' + ev.date + '-' + ('0000000' + h.toString(16)).slice(-8) + '@yogahanuman.org';
  }
  // "vaikuntha-ekadashi-2026-12-20.ics"
  function icsName(ev) {
    var slug = String(ev.title || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '');
    return (slug || 'event') + '-' + ev.date + '.ics';
  }
  // The whole file. page is the event's own address on the Events page (https only); now is the time it is made.
  function icsFor(ev, page, now) {
    page = safeLink(page);
    var c = calendarEvent(ev, page), n = now || new Date();
    var stamp = n.getUTCFullYear() + two(n.getUTCMonth() + 1) + two(n.getUTCDate()) + 'T' + two(n.getUTCHours()) + two(n.getUTCMinutes()) + two(n.getUTCSeconds()) + 'Z';
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sri Yoga Hanuman Temple//Events//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT', 'UID:' + icsUid(ev), 'DTSTAMP:' + stamp,
      c.timed ? 'DTSTART:' + c.start : 'DTSTART;VALUE=DATE:' + c.start,
      c.timed ? 'DTEND:' + c.end : 'DTEND;VALUE=DATE:' + c.end,
      'SUMMARY:' + icsText(c.title)];
    if (c.where) lines.push('LOCATION:' + icsText(c.where));
    if (c.description) lines.push('DESCRIPTION:' + icsText(c.description));
    if (page) lines.push('URL:' + page);
    lines.push('END:VEVENT', 'END:VCALENDAR');
    return lines.map(icsFold).join('\r\n') + '\r\n';
  }
  // Hand the file to the browser: a phone offers to add it to its calendar, a computer saves it.
  function saveIcs(win, ev, page) {
    var doc = win.document, url = win.URL.createObjectURL(new win.Blob([icsFor(ev, page)], { type: 'text/calendar;charset=utf-8' }));
    var a = doc.createElement('a');
    a.href = url; a.download = icsName(ev); a.hidden = true;
    doc.body.appendChild(a);
    a.click();
    doc.body.removeChild(a);
    win.setTimeout(function () { win.URL.revokeObjectURL(url); }, 60000);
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

  // The temple's events and the community activities as one list, in date order. Community rows are
  // marked; on the same day the temple's event comes first. The lists given are not changed.
  function merge(temple, community) {
    var mark = function (list, isCommunity) {
      return (list || []).map(function (e) {
        var c = {};
        for (var k in e) if (Object.prototype.hasOwnProperty.call(e, k)) c[k] = e[k];
        c.community = isCommunity;
        return c;
      });
    };
    var all = mark(temple, false).concat(mark(community, true));
    // sort by date, keeping the order above for a tie (sort() is stable, but say it plainly)
    return all.map(function (e, i) { return { e: e, i: i }; })
      .sort(function (a, b) { return a.e.date < b.e.date ? -1 : a.e.date > b.e.date ? 1 : a.i - b.i; })
      .map(function (x) { return x.e; });
  }

  // The small label in words on every slide
  function label(ev) { return ev.community ? 'In the community' : 'At the temple'; }

  // Where a slide goes: a community activity with its own link opens that link in a new tab;
  // everything else opens the event on the Events page.
  function slideLink(ev, id, rootUrl) {
    if (ev.community && ev.link) return { href: ev.link, newTab: true };
    return { href: (rootUrl || '') + 'events/#' + id, newTab: false };
  }

  // Read both lists side by side. Each loader returns a promise of CSV text. A list that fails is read
  // as empty, so the other still shows; only when both fail is the whole thing a failure.
  function gather(loadTemple, loadCommunity) {
    var safe = function (load) {
      return Promise.resolve().then(load).then(function (text) { return readEvents(text); }, function () { return null; });
    };
    return Promise.all([safe(loadTemple), safe(loadCommunity)]).then(function (got) {
      if (got[0] === null && got[1] === null) throw new Error('events: neither list could be read');
      return { temple: got[0] || [], community: got[1] || [], templeOk: got[0] !== null, communityOk: got[1] !== null };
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
    empty.appendChild(el(doc, 'p', '', 'The weekly chanting carries on every Tuesday and Saturday at 6 pm. For a festival or pooja date, follow the temple\'s WhatsApp channel or call the temple.'));
    var row = el(doc, 'div', 'btn-row');
    row.appendChild(newTab(doc, 'btn btn--maroon', WHATSAPP, 'Follow the WhatsApp channel'));
    var tel = el(doc, 'a', 'btn btn--line', 'Call ' + PHONE);
    tel.href = TEL;
    row.appendChild(tel);
    empty.appendChild(row);
    box.appendChild(empty);
  }

  // "Add to my calendar": a real button with a small calendar-and-plus drawn beside the words
  function addButton(doc, ev, page) {
    var b = el(doc, 'button', 'btn btn--line btn--sm ev-add');
    b.type = 'button';
    b.setAttribute('data-haptic', 'tick');
    var NS = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(NS, 'svg'), path = doc.createElementNS(NS, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'ev-add__icon');
    path.setAttribute('d', 'M8 3v3.5M16 3v3.5M4 9.5h16M5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5ZM12 12.5v5M9.5 15h5');
    svg.appendChild(path);
    b.appendChild(svg);
    b.appendChild(doc.createTextNode('Add to my calendar'));
    b.addEventListener('click', function () { saveIcs(doc.defaultView, ev, page); });
    return b;
  }

  function drawCards(doc, box, list, allIds) {
    var level = /^h[1-6]$/i.test(box.getAttribute('data-ev-heading') || '') ? box.getAttribute('data-ev-heading').toLowerCase() : 'h3';
    var max = parseInt(box.getAttribute('data-ev-max'), 10);
    var shown = max > 0 ? list.slice(0, max) : list;
    var brief = box.getAttribute('data-ev-layout') === 'grid';
    // the Events page's own address as built (data-ev-page="{{og_url}}"), for each event's link in a calendar
    var pageUrl = safeLink(box.getAttribute('data-ev-page')).replace(/#.*$/, '');

    box.textContent = '';
    box.className = (box.className.replace(/\bev-list(--grid)?\b/g, '').trim() + ' ev-list' + (box.getAttribute('data-ev-layout') === 'grid' ? ' ev-list--grid' : '')).trim();
    if (!shown.length) { drawEmpty(doc, box, level); return; }

    var featureAt = -1;
    if (box.hasAttribute('data-ev-feature')) shown.some(function (e, i) { if (e.poster) { featureAt = i; return true; } return false; });

    shown.forEach(function (ev, i) {
      var feature = i === featureAt;
      var titleId = allIds[i] + '-title';
      var card = el(doc, 'article', 'ev-card' + (feature ? ' ev-card--feature' : '') + (ev.community ? ' ev-card--community' : ''));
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
      var kind = ev.community ? label(ev) : i === 0 ? (ev.type ? 'Coming next: ' + ev.type : 'Coming next') : ev.type;
      if (kind || ev.example) {
        var kindP = body.appendChild(el(doc, 'p', 'ev-card__kind', kind || ''));
        // a made-up row from the bundled file says so on the card itself
        if (ev.example) kindP.appendChild(el(doc, 'span', 'ev-eg', 'Example'));
      }
      var h = el(doc, level, 'ev-card__title', ev.title);
      h.id = titleId;
      body.appendChild(h);
      body.appendChild(el(doc, 'p', 'ev-card__when', field(ev, 'when')));
      // a temple event with no place is at the temple; a community activity with no place says nothing
      if (ev.venue || !ev.community) body.appendChild(el(doc, 'p', 'ev-card__text', field(ev, 'venue')));
      // the home page shows the opening lines only; the Events page shows everything
      var paras = paragraphs(ev.note);
      (brief ? paras.slice(0, 1) : paras).forEach(function (para) {
        body.appendChild(el(doc, 'p', 'ev-card__text' + (brief ? ' ev-card__text--brief' : ''), para));
      });

      var ctas = el(doc, 'div', 'ev-card__ctas');
      if (ev.link) ctas.appendChild(newTab(doc, 'btn btn--maroon btn--sm', ev.link, linkLabel(ev.link)));
      var page = pageUrl ? pageUrl + '#' + allIds[i] : '';
      ctas.appendChild(addButton(doc, ev, page));
      ctas.appendChild(newTab(doc, 'link', calendarUrl(ev, page), 'Add to Google Calendar'));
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

  /* ---------- the home page spotlight: one event at a time ---------- */

  var CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9.5 5.5 16 12l-6.5 6.5"/></svg>';
  var PAUSE_ICONS = '<svg class="spot__ico spot__ico--pause" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6v12M15 6v12"/></svg>'
    + '<svg class="spot__ico spot__ico--play" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8.5 5.8v12.4L18 12z"/></svg>';

  // Every slide sits in the same grid cell, so the tallest one sets the height and nothing below moves.
  function drawSpotlight(doc, box, list, allIds, rootUrl) {
    var level = /^h[1-6]$/i.test(box.getAttribute('data-ev-heading') || '') ? box.getAttribute('data-ev-heading').toLowerCase() : 'h3';
    var max = parseInt(box.getAttribute('data-ev-max'), 10);
    var shown = max > 0 ? list.slice(0, max) : list, n = shown.length;
    box.textContent = '';
    box.className = (box.className.replace(/\bev-list(--grid)?\b|\bev-spot\b/g, '').trim() + ' ev-spot').trim();
    if (!n) { drawEmpty(doc, box, level); return null; }

    var spot = el(doc, 'div', 'spot');
    spot.setAttribute('role', 'region');
    spot.setAttribute('aria-roledescription', 'carousel');
    spot.setAttribute('aria-label', 'Coming up, one event at a time');
    var stage = el(doc, 'div', 'spot__stage');
    stage.setAttribute('aria-live', 'off');

    shown.forEach(function (ev, i) {
      var slide = el(doc, 'div', 'spot__slide' + (ev.community ? ' spot__slide--community' : '') + (i === 0 ? ' is-on' : ''));
      slide.setAttribute('role', 'group');
      slide.setAttribute('aria-roledescription', 'slide');
      slide.setAttribute('aria-label', (i + 1) + ' of ' + n);
      var go = slideLink(ev, allIds[i], rootUrl);
      var a = el(doc, 'a', 'spot__link' + (ev.poster ? ' spot__link--poster' : ''));
      a.href = go.href;
      if (go.newTab) { a.target = '_blank'; a.rel = 'noopener'; }
      if (i) { slide.setAttribute('aria-hidden', 'true'); slide.inert = true; a.tabIndex = -1; }

      // the date as a block: month, day, weekday (or the last day of a festival that runs on)
      var p = parts(ev.date);
      var date = el(doc, 'span', 'spot__date');
      var face = el(doc, 'span', 'spot__face');
      face.setAttribute('aria-hidden', 'true');
      face.appendChild(el(doc, 'span', 'spot__mon', MONTHS[p.mo].slice(0, 3)));
      face.appendChild(el(doc, 'span', 'spot__day', String(p.d)));
      var below = p.wd;
      if (ev.end) { var b = parts(ev.end); below = 'to ' + (b.mo !== p.mo ? MONTHS[b.mo].slice(0, 3) + ' ' : '') + b.d; }
      face.appendChild(el(doc, 'span', 'spot__wd', below));
      date.appendChild(face);
      date.appendChild(el(doc, 'span', 'sr-only', field(ev, 'full') + '. '));
      a.appendChild(date);

      var body = el(doc, 'span', 'spot__body');
      var tags = el(doc, 'span', 'spot__tags');
      tags.appendChild(el(doc, 'span', 'spot__where', label(ev)));
      if (ev.example) tags.appendChild(el(doc, 'span', 'spot__eg', 'Example'));
      body.appendChild(tags);
      var h = el(doc, level, 'spot__title', ev.title);
      body.appendChild(h);
      var meta = [ev.time, ev.venue].filter(Boolean).join(', ');
      if (meta) body.appendChild(el(doc, 'span', 'spot__meta', meta));
      var line = paragraphs(ev.note)[0];
      if (line) body.appendChild(el(doc, 'span', 'spot__note', line));
      var cta = el(doc, 'span', 'spot__go', go.newTab ? linkLabel(ev.link) : 'More on the events page');
      cta.insertAdjacentHTML('beforeend', CHEVRON);
      if (go.newTab) cta.appendChild(el(doc, 'span', 'sr-only', ' (opens in a new tab)'));
      body.appendChild(cta);
      a.appendChild(body);

      if (ev.poster) {
        var img = el(doc, 'img', 'spot__poster');
        img.alt = '';   // the title says what it is; the picture is the event's own poster
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', function () { if (img.parentNode) img.parentNode.removeChild(img); a.classList.remove('spot__link--poster'); });
        img.src = ev.poster;
        a.appendChild(img);
      }
      slide.appendChild(a);
      stage.appendChild(slide);
    });
    spot.appendChild(stage);

    if (n > 1) {
      var marks = el(doc, 'div', 'spot__marks');
      marks.setAttribute('role', 'group');
      marks.setAttribute('aria-label', 'Choose an event');
      shown.forEach(function (ev, i) {
        var m = el(doc, 'button', 'spot__mark');
        m.type = 'button';
        m.setAttribute('aria-label', ev.title + ', ' + field(ev, 'long'));
        if (i === 0) m.setAttribute('aria-current', 'true');
        m.appendChild(el(doc, 'i', 'spot__fill'));
        marks.appendChild(m);
      });
      spot.appendChild(marks);

      var ctrls = el(doc, 'div', 'spot__ctrls');
      var pause = el(doc, 'button', 'spot__pause');
      pause.type = 'button';
      pause.innerHTML = PAUSE_ICONS;
      pause.appendChild(el(doc, 'span', 'spot__pausetext', 'Pause'));
      ctrls.appendChild(pause);
      var count = el(doc, 'span', 'spot__count', '1 of ' + n);
      count.setAttribute('aria-hidden', 'true');
      ctrls.appendChild(count);
      [['prev', 'Previous event'], ['next', 'Next event']].forEach(function (d) {
        var btn = el(doc, 'button', 'spot__arrow spot__arrow--' + d[0]);
        btn.type = 'button';
        btn.setAttribute('aria-label', d[1]);
        btn.innerHTML = CHEVRON;
        ctrls.appendChild(btn);
      });
      spot.appendChild(ctrls);
    }
    box.appendChild(spot);
    return spot;
  }

  // Turns by itself every 6 seconds (the length of the fill animation in home.css), and stops while the
  // visitor holds it, points at it, has focus in it, has it off screen, or has asked for less motion.
  function runSpotlight(win, spot) {
    var doc = win.document;
    var q = function (sel) { return Array.prototype.slice.call(spot.querySelectorAll(sel)); };
    var slides = q('.spot__slide'), marks = q('.spot__mark'), n = slides.length;
    if (n < 2) return;
    var stage = spot.querySelector('.spot__stage'), count = spot.querySelector('.spot__count');
    var pause = spot.querySelector('.spot__pause'), pauseText = spot.querySelector('.spot__pausetext');
    var still = !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var at = 0, leaving = null, turn = 0;
    spot.classList.add(still ? 'is-still' : 'is-turning');

    var setOn = function (s, on) {
      var a = s.querySelector('.spot__link');
      s.classList.toggle('is-on', on);
      s.inert = !on;
      if (on) { s.removeAttribute('aria-hidden'); a.removeAttribute('tabindex'); }
      else { s.setAttribute('aria-hidden', 'true'); a.tabIndex = -1; }
    };
    // start the current mark's fill from empty; the slide moves on when it is full
    var restart = function () {
      marks.forEach(function (m, i) {
        var f = m.firstChild;
        f.classList.remove('is-run');
        m.classList.toggle('is-done', i < at);
      });
      if (still) return;
      void marks[at].firstChild.offsetWidth;   // let the browser see the fill start again
      marks[at].firstChild.classList.add('is-run');
    };
    var show = function (i, dir, byHand) {
      i = (i + n) % n;
      stage.setAttribute('aria-live', byHand ? 'polite' : 'off');
      if (i === at) { restart(); return; }
      // a change still under way ends at once, so the card never holds more than two events
      if (leaving) leaving.classList.remove('is-leaving');
      // the card stays; the next event's words wait on the side they come from, and the browser sees them there first
      stage.style.setProperty('--dir', String(dir));
      void slides[i].offsetWidth;
      leaving = slides[at];
      leaving.classList.add('is-leaving');
      setOn(leaving, false);
      var gone = leaving, mine = ++turn;
      win.setTimeout(function () { if (mine !== turn) return; gone.classList.remove('is-leaving'); leaving = null; }, 600);
      setOn(slides[i], true);
      marks[at].removeAttribute('aria-current');
      marks[i].setAttribute('aria-current', 'true');
      at = i;
      if (count) count.textContent = (at + 1) + ' of ' + n;
      restart();
    };

    spot.addEventListener('animationend', function (e) {
      if (still || !e.target.classList || !e.target.classList.contains('is-run')) return;
      show(at + 1, 1, false);
    });
    marks.forEach(function (m, i) { m.addEventListener('click', function () { show(i, i >= at ? 1 : -1, true); }); });
    spot.querySelector('.spot__arrow--prev').addEventListener('click', function () { show(at - 1, -1, true); });
    spot.querySelector('.spot__arrow--next').addEventListener('click', function () { show(at + 1, 1, true); });
    pause.addEventListener('click', function () {
      var paused = spot.classList.toggle('is-paused');
      pauseText.textContent = paused ? 'Play' : 'Pause';
    });

    // a thumb on it holds it; a sideways swipe moves to the next or the previous event
    var x0 = null, y0 = 0, swiped = false;
    stage.addEventListener('touchstart', function (e) {
      var t = e.touches[0];
      x0 = t.clientX; y0 = t.clientY; swiped = false;
      spot.classList.add('is-held');
    }, { passive: true });
    var lift = function (e) {
      spot.classList.remove('is-held');
      if (x0 === null) return;
      var t = e.changedTouches && e.changedTouches[0];
      if (t) {
        var dx = t.clientX - x0, dy = t.clientY - y0;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) { swiped = true; show(dx < 0 ? at + 1 : at - 1, dx < 0 ? 1 : -1, true); }
      }
      x0 = null;
    };
    stage.addEventListener('touchend', lift, { passive: true });
    stage.addEventListener('touchcancel', lift, { passive: true });
    // a swipe is not a tap on the link under it
    stage.addEventListener('click', function (e) { if (swiped) { e.preventDefault(); swiped = false; } }, true);

    // rest while off the screen, or while the tab is in the background
    if ('IntersectionObserver' in win) {
      new win.IntersectionObserver(function (seen) {
        spot.classList.toggle('is-off', !seen[seen.length - 1].isIntersecting);
      }, { threshold: 0.35 }).observe(spot);
    }
    doc.addEventListener('visibilitychange', function () { spot.classList.toggle('is-away', doc.hidden); });
    restart();
  }

  // Today's date in Vancouver, "2026-12-13". B.C. has kept UTC-7 all year since 8 March 2026, and phones with
  // older time-zone data still say UTC-8 in winter, so the browser is not asked: site.js knows the rule
  // (SYHT.vancouver). Without site.js (tests in Node) the same rule is applied here.
  function vancouverToday() {
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    try {
      var g = typeof window !== 'undefined' ? window : null;
      var v = g && g.SYHT && g.SYHT.vancouver ? g.SYHT.vancouver(new Date()) : null;
      if (v && v.y) return v.y + '-' + two(v.m) + '-' + two(v.d);
    } catch (e) { /* fall back below */ }
    var t = new Date(Date.now() - 7 * 3600000);   // UTC-7
    return t.getUTCFullYear() + '-' + two(t.getUTCMonth() + 1) + '-' + two(t.getUTCDate());
  }

  function run(win) {
    var doc = win.document;
    if (!doc || !win.fetch) return;
    var me = doc.currentScript || doc.querySelector('script[src*="assets/js/events.js"]');
    var rootUrl = me && me.src ? me.src.replace(/assets\/js\/events\.js.*$/, '') : './';
    var local = rootUrl + 'assets/data/events.csv';
    var localCommunity = rootUrl + 'assets/data/community.csv';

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
    var each = function (sel, fn) { Array.prototype.forEach.call(doc.querySelectorAll(sel), fn); };
    var apply = function (got) {
      var all = merge(got.temple, got.community), today = vancouverToday();
      var list = upcoming(all, today), allIds = ids(list);
      // the "next festival" slots speak of the temple's own events
      var nextAt = -1;
      list.some(function (e, i) { if (!e.community) { nextAt = i; return true; } return false; });
      var next = nextAt > -1 ? list[nextAt] : null;
      fillSlots(doc, next, rootUrl, next ? allIds[nextAt] : '');
      each('[data-ev-list]', function (box) {
        var from = box.getAttribute('data-ev-from') || 'all';
        var pick = [], pickIds = [];
        list.forEach(function (e, i) {
          if (from === 'all' || (from === 'community') === !!e.community) { pick.push(e); pickIds.push(allIds[i]); }
        });
        if (box.getAttribute('data-ev-layout') === 'spotlight') {
          var spot = drawSpotlight(doc, box, pick, pickIds, rootUrl);
          if (spot) runSpotlight(win, spot);
        } else if (from === 'community' && !pick.length) box.textContent = '';
        else drawCards(doc, box, pick, pickIds);
      });
      // the "In the community" group on the Events page shows only when there is something in it
      var ups = list.filter(function (e) { return e.community; }).length;
      each('[data-ev-group="community"]', function (g) { g.hidden = !ups; });
      // Made-up rows from a bundled file say so on the page: the note while any is listed,
      // and the "(example date)" beside the next festival when that one is made up.
      var anyExample = list.some(function (e) { return e.example; });
      each('[data-ev-sample]', function (n) { n.hidden = n.classList.contains('ev-sample') ? !anyExample : !(next && next.example); });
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
      // A sheet nobody has added to yet (or one that cannot be reached) leaves the labelled examples in place.
      var source = function (sheetUrl, file) {
        var bundled = function () { return get(file); };
        if (!sheetUrl) return bundled;
        return function () {
          return get(sheetUrl).then(function (text) {
            if (!hasRows(text)) throw new Error('events: the sheet has no rows yet');
            return text;
          }).catch(bundled);
        };
      };
      gather(source(SHEET_URL, local), source(COMMUNITY_URL, localCommunity))
        .then(apply).catch(function () {
          // neither list could be read: say so rather than leave a blank space
          fillSlots(doc, null, rootUrl, '');
          each('[data-ev-list]', function (box) {
            if (box.getAttribute('data-ev-from') === 'community') { box.textContent = ''; return; }
            if (!box.querySelector('.ev-card, .spot')) drawCards(doc, box, [], []);
          });
        });
    };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
    else start();
  }

  return {
    run: run, parseCSV: parseCSV, parseDate: parseDate, readEvents: readEvents, upcoming: upcoming, past: past,
    usable: usable, tidyTime: tidyTime, hasRows: hasRows, paragraphs: paragraphs, linkLabel: linkLabel, field: field, posterUrl: posterUrl, safeLink: safeLink,
    calendarUrl: calendarUrl, ids: ids, vancouverToday: vancouverToday,
    timeRange: timeRange, calendarEvent: calendarEvent, icsFor: icsFor, icsText: icsText, icsFold: icsFold, icsUid: icsUid, icsName: icsName,
    merge: merge, label: label, slideLink: slideLink, gather: gather, COMMUNITY_URL: COMMUNITY_URL
  };
});
