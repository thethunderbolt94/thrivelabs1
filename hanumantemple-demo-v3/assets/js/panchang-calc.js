// Daily panchangam (South Indian conventions: Lahiri ayanamsa, amanta months,
// sunrise-to-sunrise day) built on astronomy-engine 2.1.19 (MIT, assets/js/vendor/).
// Works in Node (require; tests/panchang.test.js) and in the browser (vendor/astronomy.browser.min.js
// loads first and defines the global `Astronomy`; this file then defines `Panchang`).
// The home page shows it through assets/js/panchang.js. Accuracy, and how to recheck it: docs/panchangam.md.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require(process.env.ASTRONOMY_ENGINE || './vendor/astronomy.browser.min.js'));
  } else if (root.Astronomy) {
    // without the library (blocked or failed to load) there is no Panchang, and panchang.js says so on the page
    try { root.Panchang = factory(root.Astronomy); } catch (e) { root.Panchang = null; }
  }
})(typeof self !== 'undefined' ? self : this, function (A) {
  'use strict';
  // Delta-T (TT - UT). astronomy-engine's default extrapolation gives ~75.7 s for 2027; the observed
  // value is ~69 s (IERS). Use 69.2 s for 2024-2035 and the library default elsewhere.
  const defaultDeltaT = A.DeltaT_EspenakMeeus;
  A.SetDeltaTFunction((ut) => (ut > 8766 && ut < 12784 ? 69.2 : defaultDeltaT(ut)));

  const TITHI = ['Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami',
    'Ashtami', 'Navami', 'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi'];
  const NAKSHATRA = ['Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra', 'Punarvasu',
    'Pushya', 'Ashlesha', 'Magha', 'Purva Phalguni', 'Uttara Phalguni', 'Hasta', 'Chitra', 'Swati',
    'Vishakha', 'Anuradha', 'Jyeshtha', 'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana',
    'Dhanishtha', 'Shatabhisha', 'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati'];
  const YOGA = ['Vishkambha', 'Priti', 'Ayushmana', 'Saubhagya', 'Shobhana', 'Atiganda', 'Sukarma',
    'Dhriti', 'Shula', 'Ganda', 'Vriddhi', 'Dhruva', 'Vyaghata', 'Harshana', 'Vajra', 'Siddhi',
    'Vyatipata', 'Variyana', 'Parigha', 'Shiva', 'Siddha', 'Sadhya', 'Shubha', 'Shukla', 'Brahma',
    'Indra', 'Vaidhriti'];
  const KARANA_MOVABLE = ['Bava', 'Balava', 'Kaulava', 'Taitila', 'Garaja', 'Vanija', 'Vishti'];
  const MASA = ['Chaitra', 'Vaishakha', 'Jyeshtha', 'Ashadha', 'Shravana', 'Bhadrapada', 'Ashwina',
    'Kartika', 'Margashirsha', 'Pausha', 'Magha', 'Phalguna'];
  const VARA = ['Ravivara', 'Somavara', 'Mangalavara', 'Budhavara', 'Guruvara', 'Shukravara', 'Shanivara'];
  const SAMVATSARA = ['Prabhava', 'Vibhava', 'Shukla', 'Pramoda', 'Prajapati', 'Angirasa', 'Shrimukha',
    'Bhava', 'Yuva', 'Dhatu', 'Ishvara', 'Bahudhanya', 'Pramathi', 'Vikrama', 'Vrisha', 'Chitrabhanu',
    'Svabhanu', 'Tarana', 'Parthiva', 'Vyaya', 'Sarvajit', 'Sarvadhari', 'Virodhi', 'Vikriti', 'Khara',
    'Nandana', 'Vijaya', 'Jaya', 'Manmatha', 'Durmukhi', 'Hevilambi', 'Vilambi', 'Vikari', 'Sharvari',
    'Plava', 'Shubhakrit', 'Shobhakrit', 'Krodhi', 'Vishvavasu', 'Parabhava', 'Plavanga', 'Kilaka',
    'Saumya', 'Sadharana', 'Virodhikrit', 'Paridhavi', 'Pramadicha', 'Ananda', 'Rakshasa', 'Nala',
    'Pingala', 'Kalayukti', 'Siddharthi', 'Raudri', 'Durmati', 'Dundubhi', 'Rudhirodgari', 'Raktakshi',
    'Krodhana', 'Akshaya'];
  // 1-based eighth-of-daytime slot, indexed by weekday (0 = Sunday).
  const RAHU = [8, 2, 7, 5, 6, 4, 3];
  const YAMA = [5, 4, 3, 2, 1, 7, 6];
  const GULIKA = [7, 6, 5, 4, 3, 2, 1];

  const NAK_SPAN = 360 / 27;
  const norm = (x) => ((x % 360) + 360) % 360;

  // Lahiri (Chitrapaksha) ayanamsa, mean (no nutation), degrees.
  // Base: 23deg 15' 00.658" at 1956-03-21 0h TT (Indian Astronomical Ephemeris definition),
  // carried forward with the IAU 2006 general precession in longitude.
  // Two presets (see the accuracy notes):
  //  ASTRONOMICAL: IAE Lahiri (23d15'00.658" at 1956-03-21) plus nutation (the true ayanamsa), times as
  //  computed (match JPL Horizons to ~2 s).
  //  DRIK_COMPAT (default): the mean ayanamsa with no nutation, Lahiri 6.6" larger, and every end time
  //  (and the Sankranti moment) moved 69.2 s earlier (= Delta-T). Calibrated on 16 Drik Panchang days for
  //  Surrey and on Drik's 24 Sankranti moments for 2026 and 2027: every end time then agrees with Drik to
  //  within its whole-minute rounding, and every Sankranti to the minute or one minute early. (The sun moves
  //  13 times slower than the moon, so the Sankranti moments pin the ayanamsa far more tightly than the
  //  nakshatra ends; with nutation they drifted from 2 minutes early to 2 minutes late over the two years.)
  const PRESETS = {
    ASTRONOMICAL: { lahiriBase: 23.250182778, endTimeShiftSec: 0, nutation: true },
    DRIK_COMPAT: { lahiriBase: 23.2520, endTimeShiftSec: -69.2, nutation: false },
  };
  const config = Object.assign({}, PRESETS.DRIK_COMPAT);
  function lahiriMean(time) {
    const T = time.tt / 36525;                       // centuries of TT since J2000
    const T0 = (2435553.5 - 2451545.0) / 36525;      // 1956-03-21 0h TT
    const pA = (t) => 5028.796195 * t + 1.1054348 * t * t;   // arcsec
    return config.lahiriBase + (pA(T) - pA(T0)) / 3600;
  }

  // Sidereal (nirayana) longitudes. With config.nutation, tropical true-of-date longitude minus
  // (mean ayanamsa + nutation), which equals mean-of-date longitude minus mean ayanamsa. Without it
  // (DRIK_COMPAT), true-of-date longitude minus the mean ayanamsa, which is what Drik's Sankranti times fit.
  function sidereal(time) {
    const dpsi = config.nutation ? A.e_tilt(time).dpsi / 3600 : 0;   // nutation in longitude, degrees
    const ayan = lahiriMean(time) + dpsi;
    const moonTrop = A.EclipticGeoMoon(time).lon;
    const sunTrop = A.SunPosition(time).elon;
    return { moon: norm(moonTrop - ayan), sun: norm(sunTrop - ayan), ayanamsa: ayan, moonTrop, sunTrop };
  }

  // Moon minus Sun, apparent longitudes of date. (Astronomy.MoonPhase is NOT used: it omits solar
  // aberration, which makes every tithi end ~40 s late.)
  const elongation = (time) => norm(A.EclipticGeoMoon(time).lon - A.SunPosition(time).elon);

  // Generic monotone-angle crossing search: find when f(t) (degrees, increasing) reaches `target`.
  function findCrossing(f, target, start, ratePerDay) {
    let t = start;
    for (let i = 0; i < 30; i++) {
      let d = norm(target - f(t));
      if (d > 180) d -= 360;                       // allow small backward steps
      const step = d / ratePerDay;                   // days
      t = t.AddDays(step);
      if (Math.abs(step) < 0.1 / 86400) break;      // 0.1 s
      // refine the rate numerically for the next iteration
      const h = 0.01;
      ratePerDay = norm(f(t.AddDays(h)) - f(t)) / h;
    }
    return t;
  }

  const moonSid = (t) => sidereal(t).moon;
  const sunSid = (t) => sidereal(t).sun;
  const yogaAngle = (t) => { const s = sidereal(t); return norm(s.moon + s.sun); };

  // Every segment of an angle-divided quantity current during [t0, t1). Reported end times include
  // config.endTimeShiftSec; the window is shifted the opposite way so the element "at sunrise" is
  // chosen consistently with the reported times. With withStart, each segment also has its start
  // (for the first one, found by searching back from t0; for the rest, the end before it).
  function segments(angleFn, span, count, t0, t1, rate, withStart, most) {
    const sh = config.endTimeShiftSec / 86400;
    t0 = t0.AddDays(-sh); t1 = t1.AddDays(-sh);
    const out = [];
    let t = t0;
    let idx = Math.floor(angleFn(t0) / span) % count;
    let start = withStart ? findCrossing(angleFn, idx * span, t0, rate).AddDays(sh) : null;
    for (let guard = 0; guard < (most || 6); guard++) {
      const end = findCrossing(angleFn, ((idx + 1) * span) % 360, t, rate);
      out.push(withStart ? { index: idx, start, end: end.AddDays(sh) } : { index: idx, end: end.AddDays(sh) });
      if (end.ut >= t1.ut) break;
      t = end.AddDays(1 / 86400);
      start = end.AddDays(sh);
      idx = (idx + 1) % count;
    }
    return out;
  }

  const tithiName = (i) => (i === 14 ? 'Purnima' : i === 29 ? 'Amavasya' : TITHI[i % 15]);   // i = 0..29

  // Local midnight of a civil date, as an astronomy-engine time (the offset is looked up twice, so it is
  // the one in effect at that midnight).
  function localMidnight(y, m, d, offsetMinutes) {
    let mid = Date.UTC(y, m - 1, d);
    mid -= offsetMinutes(mid) * 60000;
    mid = Date.UTC(y, m - 1, d) - offsetMinutes(mid) * 60000;
    return A.MakeTime(new Date(mid));
  }

  function karanaName(k) {           // k = 0..59, half-tithi index from the new moon
    if (k === 0) return 'Kinstughna';
    if (k >= 57) return ['Shakuni', 'Chatushpada', 'Naga'][k - 57];
    return KARANA_MOVABLE[(k - 1) % 7];
  }

  function amantaMonth(t) {
    const e = elongation(t);
    const prevNM = findCrossing(elongation, 0, t.AddDays(-e / 12.19), 12.19);
    const nextNM = findCrossing(elongation, 0, t.AddDays((360 - e) / 12.19), 12.19);
    const r1 = Math.floor(sunSid(prevNM) / 30);
    const r2 = Math.floor(sunSid(nextNM) / 30);
    const idx = (r1 + 1) % 12;
    return { index: idx, name: MASA[idx], adhika: r1 === r2, startsAt: prevNM, endsAt: nextNM };
  }

  function samvatsara(month) {
    // Chaitra (start of the lunar year) began roughly `index` months before this month's new moon.
    const yearStart = month.startsAt.AddDays(-29.53 * month.index);
    const shaka = yearStart.date.getUTCFullYear() - 78;
    return { shaka, name: SAMVATSARA[(shaka + 11) % 60] };
  }

  /**
   * @param {number} y, m, d  civil date at the location (m = 1..12)
   * @param {{lat:number, lon:number, height?:number}} loc
   * @param {(utcMs:number)=>number} offsetMinutes  UTC offset (minutes) in effect at a UTC instant
   */
  function computeDay(y, m, d, loc, offsetMinutes) {
    const obs = new A.Observer(loc.lat, loc.lon, loc.height || 0);
    const t0 = localMidnight(y, m, d, offsetMinutes);

    const sunrise = A.SearchRiseSet(A.Body.Sun, obs, +1, t0, 1);
    const sunset = A.SearchRiseSet(A.Body.Sun, obs, -1, sunrise, 1);
    const nextSunrise = A.SearchRiseSet(A.Body.Sun, obs, +1, sunset, 1);
    const dayMs = sunset.date - sunrise.date;
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const slot = (n, parts) => ({
      start: new Date(+sunrise.date + dayMs * (n - 1) / parts),
      end: new Date(+sunrise.date + dayMs * n / parts),
    });

    const tithis = segments(elongation, 12, 30, sunrise, nextSunrise, 12.19, true).map((s) => ({
      name: tithiName(s.index), paksha: s.index < 15 ? 'Shukla' : 'Krishna', number: s.index + 1,
      start: s.start.date, end: s.end.date,
    }));
    const naks = segments(moonSid, NAK_SPAN, 27, sunrise, nextSunrise, 13.2).map((s) => ({
      name: NAKSHATRA[s.index], end: s.end.date,
    }));
    const yogas = segments(yogaAngle, NAK_SPAN, 27, sunrise, nextSunrise, 14.2).map((s) => ({
      name: YOGA[s.index], end: s.end.date,
    }));
    const karanas = segments(elongation, 6, 60, sunrise, nextSunrise, 12.19).map((s) => ({
      name: karanaName(s.index), end: s.end.date,
    }));
    const month = amantaMonth(sunrise);
    const samv = samvatsara(month);
    // Solar month: the sidereal rashi the sun is in at sunrise. If it enters the next one before the next
    // sunrise (a Sankranti), that one and the moment, on the same shifted clock as specialDays' Sankranti.
    const sh = config.endTimeShiftSec / 86400;
    const solarAt = (t) => Math.floor(sunSid(t.AddDays(-sh)) / 30);
    const solarIdx = solarAt(sunrise), solarNextIdx = solarAt(nextSunrise);
    const solarChange = solarNextIdx === solarIdx ? null
      : findCrossing(sunSid, solarNextIdx * 30, sunrise.AddDays(-sh), 0.99).AddDays(sh).date;

    return {
      date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      vara: VARA[weekday],
      sunrise: sunrise.date, sunset: sunset.date, nextSunrise: nextSunrise.date,
      tithi: tithis, nakshatra: naks, yoga: yogas, karana: karanas,
      paksha: tithis[0].paksha,
      rahuKalam: slot(RAHU[weekday], 8), yamagandam: slot(YAMA[weekday], 8), gulikaKalam: slot(GULIKA[weekday], 8),
      abhijit: Object.assign(slot(8, 15), { observedToday: weekday !== 3 }), // Drik shows none on Wednesdays
      masa: (month.adhika ? 'Adhika ' : '') + month.name, masaIsAdhika: month.adhika,
      shakaYear: samv.shaka, samvatsara: samv.name,
      solar: RASHI[solarIdx], solarNext: solarChange ? RASHI[solarNextIdx] : null, solarChange,
      ayanamsaAtSunrise: sidereal(sunrise).ayanamsa,
    };
  }

  const RASHI = ['Mesha', 'Vrishabha', 'Mithuna', 'Karka', 'Simha', 'Kanya', 'Tula', 'Vrishchika', 'Dhanu',
    'Makara', 'Kumbha', 'Meena'];
  const MARKED = { 11: 'Ekadashi', 26: 'Ekadashi', 15: 'Purnima', 30: 'Amavasya' };   // tithi number -> name

  /**
   * The special days that fall on one civil date: Ekadashi, Purnima, Amavasya and Sankranti.
   * Each is put on the day Drik Panchang lists it under (checked on every one from 2026 to 2027 and on the
   * rare cases in 2028 and 2029; docs/panchangam.md):
   *  - Purnima, Amavasya: the day the tithi is current at sunrise; if it is current at two sunrises, the
   *    first; if at none (it begins and ends between two sunrises), the day it falls in.
   *  - Ekadashi: the same, except that at two sunrises it is the second day, and when the Dwadashi after it
   *    touches no sunrise (Ekadashi, Dwadashi and Trayodashi all on one day) it is the day before, the day
   *    the Ekadashi tithi begins. This is the first date Drik lists. Drik sometimes gives a second fasting
   *    date for other traditions; nothing here says which day to fast.
   *  - Sankranti: the day whose span, from the middle of the night before to the middle of the night after,
   *    holds the moment the sun enters a new sidereal sign. A moment just after midnight belongs to the
   *    evening before, as Drik lists it.
   * @returns {Array} { kind: 'tithi', name, paksha, number, start, end } and/or
   *   { kind: 'sankranti', name ('Makara Sankranti'), rashi, time }, tithi first
   */
  function specialDays(y, m, d, loc, offsetMinutes) {
    const obs = new A.Observer(loc.lat, loc.lon, loc.height || 0);
    // the sunrises of the days from two before to three after (index 2 is the date asked for)
    const rise = [];
    let r = A.SearchRiseSet(A.Body.Sun, obs, +1, localMidnight(y, m, d, offsetMinutes).AddDays(-2), 1);
    for (let i = 0; i < 6; i++) { rise.push(r); r = A.SearchRiseSet(A.Body.Sun, obs, +1, r.AddDays(0.5), 1); }
    const R = rise.map((x) => +x.date);
    const holds = (s) => R.filter((x) => s.start <= x && x < s.end).map((x) => R.indexOf(x));
    const out = [];

    const ts = segments(elongation, 12, 30, rise[1], rise[5], 12.19, true, 12)
      .map((s) => ({ number: s.index + 1, start: +s.start.date, end: +s.end.date }));
    ts.forEach((s, i) => {
      const name = MARKED[s.number];
      if (!name) return;
      const at = holds(s);
      let day;
      if (!at.length) day = R.filter((x) => x <= s.start).length - 1;
      else if (name !== 'Ekadashi') day = at[0];
      else if (at.length > 1) day = at[1];
      else day = ts[i + 1] && !holds(ts[i + 1]).length ? at[0] - 1 : at[0];
      if (day === 2) {
        out.push({ kind: 'tithi', name, paksha: s.number <= 15 ? 'Shukla' : 'Krishna', number: s.number,
          start: new Date(s.start), end: new Date(s.end) });
      }
    });

    // the middle of the night before and of the night after
    const sunset = (k) => +A.SearchRiseSet(A.Body.Sun, obs, -1, rise[k], 1).date;
    const sh = config.endTimeShiftSec / 86400;
    const a = A.MakeTime(new Date((sunset(1) + R[2]) / 2)).AddDays(-sh);
    const b = A.MakeTime(new Date((sunset(2) + R[3]) / 2)).AddDays(-sh);
    const from = Math.floor(sunSid(a) / 30), to = Math.floor(sunSid(b) / 30);
    if (from !== to) {
      const at = findCrossing(sunSid, to * 30, a, 0.99).AddDays(sh);
      out.push({ kind: 'sankranti', name: RASHI[to] + ' Sankranti', rashi: RASHI[to], time: at.date });
    }
    return out;
  }

  return { computeDay, specialDays, sidereal, lahiriMean, config, PRESETS, RASHI };
});
