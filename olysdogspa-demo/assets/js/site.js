/* Oly's Dog Spa. No dependencies, nothing is sent or stored. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const idle = f => 'requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 900 }) : setTimeout(f, 250);
const loaded = f => document.readyState === 'complete' ? idle(f) : addEventListener('load', () => idle(f));
const SVGNS = 'http://www.w3.org/2000/svg';

/* ---------- open now, always in Abbotsford time ---------- */
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/* BC statutory holidays, any year. Months are 1 to 12; the weekday of a plain date does not depend on a time zone. */
function isHoliday(y, m, d) {
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(), nthMon = n => dow === 1 && Math.ceil(d / 7) === n;
  if (['1-1', '7-1', '9-30', '11-11', '12-25', '12-26'].includes(`${m}-${d}`)) return true;
  if ((m === 2 && nthMon(3)) || (m === 8 && nthMon(1)) || (m === 9 && nthMon(1)) || (m === 10 && nthMon(2))) return true; // Family, BC, Labour, Thanksgiving
  if (m === 5 && dow === 1 && d >= 18 && d <= 24) return true; // Victoria Day, the Monday before 25 May
  // Good Friday: Easter Sunday by the Gregorian computus, less two days
  const a = y % 19, b = y / 100 | 0, c = y % 100, h = (19 * a + b - (b >> 2) - ((b - ((b + 8) / 25 | 0) + 1) / 3 | 0) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - c % 4) % 7, k = h + l - 7 * ((a + 11 * h + 22 * l) / 451 | 0) + 114;
  const gf = new Date(Date.UTC(y, (k / 31 | 0) - 1, k % 31 + 1 - 2)); return gf.getUTCMonth() + 1 === m && gf.getUTCDate() === d;
}
function spaStatus(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Vancouver', year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]));
  const d = DAYS.indexOf(p.weekday), m = +p.hour * 60 + +p.minute, open = 540, close = 990;
  if (isHoliday(+p.year, +p.month, +p.day)) return { d, open: false, holiday: true, long: 'Holiday hours \u00b7 call first', short: 'Holiday hours \u00b7 call first' };
  if (d > 0 && m >= open && m < close) return { d, open: true, long: 'Open now \u00b7 closes 4:30', short: 'Open \u00b7 till 4:30' };
  if (d > 0 && m < open) return { d, open: false, long: 'Closed \u00b7 opens 9:00 am today', short: 'Closed \u00b7 opens 9' };
  const skip = d === 6 ? 2 : 1, n = (d + skip) % 7, t = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + skip));
  // never promise 9:00 on a day that is itself a holiday
  if (isHoliday(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())) return { d, open: false, long: `Closed \u00b7 holiday hours ${DAYS[n]}`, short: `Closed \u00b7 holiday hours ${DAYS[n]}` };
  return { d, open: false, long: `Closed \u00b7 opens 9:00 am ${DAYS[n]}`, short: `Closed \u00b7 opens ${DAYS[n]} 9` };
}
window.__spaStatus = spaStatus;
function paintStatus() {
  const s = spaStatus();
  $$('[data-status]').forEach(el => {
    el.classList.toggle('open', s.open); el.classList.toggle('shut', !s.open && !s.holiday);
    $('span', el).textContent = s.long;
    if (el.closest('.bar')) el.dataset.short = s.short;
  });
  $$('#hours tr').forEach(r => { const on = +r.dataset.d === s.d && !s.holiday; r.classList.toggle('now', on); on ? r.setAttribute('aria-current', 'date') : r.removeAttribute('aria-current'); });
}
paintStatus(); setInterval(paintStatus, 30000);

/* ---------- mobile menu ---------- */
const burger = $('.burger'), sheet = $('#sheet');
function menu(open) {
  sheet.hidden = !open; burger.setAttribute('aria-expanded', open); burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  document.documentElement.style.overflow = open ? 'hidden' : ''; for (const q of ['#main', '.foot', '#dock']) $(q).inert = open;
}
burger.addEventListener('click', () => menu(sheet.hidden));
sheet.addEventListener('click', e => { if (e.target.closest('a')) menu(false); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) { menu(false); burger.focus(); } });
matchMedia('(min-width:1021px)').addEventListener('change', e => { if (e.matches && !sheet.hidden) menu(false); });

/* ---------- soap bubbles ---------- */
let sprites;
function makeSprites() {
  // each colour is drawn at three sizes, so small bubbles stay crisp
  return sprites ||= [0, 70, 150, 215, 290].map(h => [64, 140, 320].map(px => {
    const S = 320, R = 150, c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d'); x.scale(px / S, px / S); x.translate(S / 2, S / 2);
    // thin-film colour, swirled round the rim
    const film = x.createConicGradient ? x.createConicGradient(h * Math.PI / 180, 0, 0) : x.createLinearGradient(-R, -R, R, R);
    ['#ff9ad5', '#ffe9a8', '#9df5d2', '#8fd0ff', '#c5a5ff', '#ffffff', '#ff9ad5'].forEach((k, i, a) => film.addColorStop(i / (a.length - 1), k));
    x.fillStyle = film; x.beginPath(); x.arc(0, 0, R, 0, 7); x.fill();
    x.globalCompositeOperation = 'destination-in';
    let g = x.createRadialGradient(R * .12, R * .14, R * .2, 0, 0, R);
    g.addColorStop(0, 'rgba(0,0,0,.05)'); g.addColorStop(.55, 'rgba(0,0,0,.13)'); g.addColorStop(.82, 'rgba(0,0,0,.42)'); g.addColorStop(.96, 'rgba(0,0,0,.92)'); g.addColorStop(1, 'rgba(0,0,0,.7)');
    x.fillStyle = g; x.fillRect(-S, -S, S * 2, S * 2);
    x.globalCompositeOperation = 'source-over';
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = px < 100 ? 6 : px < 200 ? 4 : 2.5; x.beginPath(); x.arc(0, 0, R - 3, 0, 7); x.stroke();
    // window light, top left, and its bounce, bottom right
    x.filter = `blur(${3 * px / S}px)`; x.lineCap = 'round';
    x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 19; x.beginPath(); x.arc(0, 0, R * .74, 3.5, 4.35); x.stroke();
    x.lineWidth = 13; x.beginPath(); x.arc(0, 0, R * .74, 4.62, 4.74); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 9; x.beginPath(); x.arc(0, 0, R * .82, .35, 1.15); x.stroke();
    x.filter = 'none';
    return c;
  }));
}
class Bubbles {
  constructor(cv, o = {}) {
    this.cv = cv; this.x = cv.getContext('2d'); this.o = o; this.b = []; this.bits = []; this.p = { x: -999, y: -999 }; this.on = false; this.last = 0; this.pops = 0;
    this.sp = makeSprites(); this.size();
    for (let i = 0; i < o.count; i++) this.b.push(this.spawn(true, i));
    this.tick = this.tick.bind(this);
  }
  size() { const r = this.cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); this.d = d; this.w = r.width; this.h = r.height; this.cv.width = this.w * d; this.cv.height = this.h * d; this.x.setTransform(d, 0, 0, d, 0, 0); }
  spawn(seed, i = 0) {
    const small = this.w < 760, big = Math.random() < .28, r = (big ? (small ? 24 + Math.random() * 10 : 34 + Math.random() * 38) : 9 + Math.random() * 21);
    const x = this.o.burst ? Math.random() * this.w : this.w * (Math.random() < (small ? .3 : .2) ? Math.random() : .42 + Math.random() * .6);
    return { r, bx: x, x, y: seed && !this.o.burst ? this.h * (.08 + .84 * ((i * .618) % 1)) : this.h + r + Math.random() * (this.o.burst ? this.h * .9 : 160), v: (this.o.burst ? 150 : 24) + Math.random() * 26 + 420 / r, s: Math.random() * 9, a: 8 + Math.random() * 22, k: Math.random() * 5 | 0, t: Math.random() * 9, px: 0, py: 0, age: seed ? 1 : 0 };
  }
  hit(x, y, slack) { for (let i = this.b.length - 1; i >= 0; i--) { const b = this.b[i]; if (Math.hypot(b.x - x, b.y - y) < b.r + slack) return i; } return -1; }
  pop(i) {
    const b = this.b[i], n = 9 + b.r / 5 | 0; this.bits.push({ ring: 1, x: b.x, y: b.y, r: b.r, l: 0 });
    for (let j = 0; j < n; j++) { const a = j / n * 6.28 + Math.random() * .4, s = 60 + Math.random() * 130 + b.r; this.bits.push({ x: b.x + Math.cos(a) * b.r, y: b.y + Math.sin(a) * b.r, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, r: 1.5 + Math.random() * 3.2, l: 0 }); }
    this.o.once || b.extra ? this.b.splice(i, 1) : this.b[i] = this.spawn(false); this.pops++; this.o.onpop?.(this.pops);
  }
  draw(dt) {
    const x = this.x; x.clearRect(0, 0, this.w, this.h);
    for (let i = this.b.length - 1; i >= 0; i--) {
      const b = this.b[i]; b.t += dt; b.age = Math.min(1, b.age + dt); b.y -= b.v * dt;
      const dx = b.x - this.p.x, dy = b.y - this.p.y, q = Math.hypot(dx, dy), reach = b.r + 90;
      if (q < reach && q > 1) { const f = (1 - q / reach) * 150 * dt; b.px += dx / q * f; b.py += dy / q * f; }
      b.px *= 1 - .9 * dt; b.py *= 1 - .9 * dt;
      b.x = b.bx + Math.sin(b.t * .7 + b.s) * b.a + b.px; b.y += b.py * dt;
      if (b.y < -b.r * 1.3) { if (this.o.once || b.extra) { this.b.splice(i, 1); continue; } this.b[i] = this.spawn(false); continue; }
      let seen = b.age * .96; const f = this.face;
      if (f) { // the smile is the point: slide bubbles off it, and fade any that still cross
        const ex = (b.x - f.x) / (f.rx + b.r), ey = (b.y - f.y) / (f.ry + b.r), e = Math.hypot(ex, ey);
        if (e < 1) { b.px += (ex < 0 ? -1 : 1) * (1 - e) * 190 * dt; seen *= clamp((e - .78) / .22, .05); }
      }
      const w = Math.sin(b.t * 2.1 + b.s) * .035, s = b.r * 2 * 320 / 300;
      x.save(); x.translate(b.x, b.y); x.rotate(Math.sin(b.t * .5 + b.s) * .25); x.scale(1 + w, 1 - w); x.globalAlpha = seen; x.drawImage(this.sp[b.k][s * this.d <= 70 ? 0 : s * this.d <= 170 ? 1 : 2], -s / 2, -s / 2, s, s); x.restore();
    }
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i]; b.l += dt / (b.ring ? .22 : .5); if (b.l >= 1) { this.bits.splice(i, 1); continue; }
      x.globalAlpha = 1 - b.l;
      if (b.ring) { x.strokeStyle = '#fff'; x.lineWidth = 3 * (1 - b.l) + .5; x.beginPath(); x.arc(b.x, b.y, b.r * (1 + b.l * .28), 0, 7); x.stroke(); }
      else { b.vy += 420 * dt; b.x += b.vx * dt; b.y += b.vy * dt; x.fillStyle = '#fff'; x.beginPath(); x.arc(b.x, b.y, b.r * (1 - b.l * .4), 0, 7); x.fill(); }
    }
    x.globalAlpha = 1;
  }
  tick(t) { if (!this.on) return; const dt = Math.min(.04, (t - this.last) / 1000 || .016); this.last = t; this.draw(dt); if (this.o.once && !this.b.length && !this.bits.length) { this.stop(); this.cv.remove(); return; } requestAnimationFrame(this.tick); }
  start() { if (this.on) return; this.on = true; this.last = performance.now(); requestAnimationFrame(this.tick); }
  stop() { this.on = false; }
}
loaded(() => {
  const cv = $('#bubbles'), hero = $('#hero'), note = $('#popped'), pup = $('.dog'); let noteT;
  const words = n => n === 1 ? 'One bubble down' : n === 10 ? '10 popped. Steady hands' : n === 25 ? '25 popped. The dog is impressed' : `${n} bubbles popped`;
  const bub = new Bubbles(cv, { count: innerWidth < 760 ? 10 : 18, onpop: n => { note.textContent = words(n); note.classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => note.classList.remove('on'), 1900); } });
  // measured from layout, so the dog's entrance does not throw it off (his left edge is centred by a transform)
  const findFace = () => { let x = pup.offsetLeft, y = pup.offsetTop, p = pup.offsetParent; const w = pup.offsetWidth, k = pup.offsetHeight; while (p && !p.contains(cv)) { x += p.offsetLeft; y += p.offsetTop; p = p.offsetParent; } bub.face = { x: x - w * .01, y: y + k * .35, rx: w * .38, ry: k * .36 }; };
  findFace();
  if (calm) bub.draw(0);
  else {
    let seen = true; const go = () => seen && !document.hidden ? bub.start() : bub.stop();
    new IntersectionObserver(e => { seen = e[0].isIntersecting; go(); }).observe(cv);
    document.addEventListener('visibilitychange', go); go();
    const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const onPup = (x, y) => { const f = bub.face; return Math.hypot((x - f.x) / (f.rx * 1.25), (y - f.y) / (f.ry * 1.3)) < 1; };
    if (fine) { hero.addEventListener('pointermove', e => { const [x, y] = at(e); bub.p = { x, y }; hero.style.cursor = !e.target.closest('a') && (bub.hit(x, y, 4) > -1 || onPup(x, y)) ? 'pointer' : ''; }); hero.addEventListener('pointerleave', () => bub.p = { x: -999, y: -999 }); }
    let side = 1;
    hero.addEventListener('pointerdown', e => { if (e.target.closest('a,button')) return; const [x, y] = at(e), i = bub.hit(x, y, fine ? 4 : 14); if (i > -1) return bub.pop(i);
      if (!onPup(x, y)) return;
      // pat the dog: a head tilt, and six bubbles up out of the suds
      side = -side; const t = a => `translateX(-50%) rotate(${a}deg)`;
      pup.animate([{ transform: t(0) }, { transform: t(3 * side), offset: .3 }, { transform: t(3 * side), offset: .62 }, { transform: t(0) }], { duration: 950, easing: 'cubic-bezier(.3,1.5,.5,1)' });
      const f = bub.face; if (bub.b.length < 44) for (let n = 0; n < 6; n++) { const b = bub.spawn(false); b.extra = 1; b.r = 12 + Math.random() * (fine ? 24 : 16); b.bx = b.x = f.x + (n % 2 ? 1 : -1) * f.rx * (.75 + Math.random() * .8); b.y = bub.h - 30 + Math.random() * 40; b.v = 110 + Math.random() * 90; b.age = .4; bub.b.push(b); } });
    if (fine) hero.addEventListener('mousedown', e => { if (hero.style.cursor) e.preventDefault(); });
  }
  let rw = innerWidth; addEventListener('resize', () => { if (innerWidth === rw && !fine) return; rw = innerWidth; bub.size(); findFace(); if (calm) bub.draw(0); });
  window.__bubbles = bub;
});
/* a few slow bubbles behind the finished card, nothing that looks like "booked" */
function drift() {
  $('.party')?.remove(); if (calm) return; const c = document.createElement('canvas'); c.className = 'party'; c.setAttribute('aria-hidden', 'true'); desk.append(c);
  new Bubbles(c, { count: innerWidth < 760 ? 7 : 12, once: true }).start();
}

/* ---------- scroll-linked: letters that settle, words that light, the leash ---------- */
const nerv = $('#nerv');
{ const txt = nerv.textContent, sr = document.createElement('span'), box = document.createElement('span'), letters = []; sr.className = 'sr'; sr.textContent = txt; box.setAttribute('aria-hidden', 'true');
  for (const word of txt.split(' ')) { const w = document.createElement('span'); w.className = 'nb'; for (const ch of word) { const s = document.createElement('span'); s.className = 'ch'; s.textContent = ch; w.append(s); letters.push(s); } if (box.childNodes.length) box.append(' '); box.append(w); }
  nerv.replaceChildren(sr, box);
  if (!calm && 'IntersectionObserver' in window && nerv.getBoundingClientRect().top > innerHeight) new IntersectionObserver((e, o) => { if (!e[0].isIntersecting) return; o.disconnect();
    // tense and trembling, then the word breathes out
    nerv.animate([{ fontStretch: '60%' }, { fontStretch: '60%', offset: .3 }, { fontStretch: '112%' }], { duration: 1300, easing: 'cubic-bezier(.4,0,.2,1)' });
    letters.forEach((s, i) => { const j = k => `translate(${Math.sin(i * 3.1 + k * 2.4) * 2.4}px,${Math.cos(i * 1.7 + k * 3) * 3}px) rotate(${Math.sin(i * 2.3 + k * 2) * 2.4}deg)`; s.animate([0, 1, 2, 3, 4, 5].map(k => ({ transform: j(k) })).concat({ transform: 'none' }), { duration: 760 + i * 28, easing: 'linear' }); });
  }, { threshold: .7 }).observe(nerv); }
const lit = $('#lit'), litW = [];
{ const words = lit.textContent.split(' '); lit.textContent = ''; words.forEach((w, i) => { const s = document.createElement('span'); s.textContent = w; lit.append(s, i < words.length - 1 ? ' ' : ''); litW.push(s); }); }

const walk = $('#walk'); let leash, leashLen = 0, tag;
function buildLeash() {
  $('.leash', walk)?.remove(); const o = walk.getBoundingClientRect();
  const pts = $$('.node', walk).map(n => { let x = n.offsetLeft, y = n.offsetTop, p = n.offsetParent; while (p && p !== walk) { x += p.offsetLeft; y += p.offsetTop; p = p.offsetParent; } return [x + n.offsetWidth / 2, y + n.offsetHeight / 2, n.offsetWidth]; });
  const col = pts[1][0] - pts[0][0] < 60, [hx, hy, hw] = pts[0];
  let d = `M${hx} ${hy}C${hx - hw * .95} ${hy - hw * .75} ${hx + hw * .35} ${hy - hw * 1.3} ${hx} ${hy}`; // the hand loop
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay, w] = pts[i - 1], [bx, by] = pts[i];
    if (col) { const k = (i % 2 ? -1 : 1) * w * .55, m = (by - ay); d += `C${ax + k} ${ay + m * .4} ${bx - k} ${by - m * .4} ${bx} ${by}`; }
    else if (by - ay > w) { const rx = ax + w * .86, gy = by - w * .66; d += `C${ax + w * .5} ${ay} ${rx} ${ay + w * .1} ${rx} ${ay + w * .55}L${rx} ${gy - w * .3}Q${rx} ${gy} ${rx - w * .3} ${gy}L${bx + w * .3} ${gy}Q${bx} ${gy} ${bx} ${by}`; } // round the words, not over them
    else { const mx = (ax + bx) / 2, my = (ay + by) / 2, up = -1, k = .55; // a loop in the slack, the way a leash really hangs
      d += `C${ax + w * .5} ${ay + up * w * .62} ${mx + w * .3 * k} ${my + up * w * .62} ${mx + w * .15 * k} ${my + up * w * .3}S${mx - w * .3 * k} ${my + up * w * .16} ${mx - w * .1 * k} ${my + up * w * .4}S${bx - w * .5} ${by + up * w * .7} ${bx} ${by}`; }
  }
  const [lx, ly, lw] = pts.at(-1), ex = col ? lx - lw * .16 : lx + lw * (lw < 230 ? .57 : .6), ey = col ? ly + lw * .64 : ly - lw * .06;
  d += col ? `C${lx + lw * .1} ${ly + lw * .3} ${ex} ${ey - lw * .2} ${ex} ${ey}` : `C${lx + lw * .4} ${ly - lw * .75} ${ex + lw * .03} ${ey - lw * .5} ${ex} ${ey}`;
  const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('class', 'leash'); s.setAttribute('aria-hidden', 'true');
  // strap: ink edge, cream webbing, stitches peeping out along both sides
  s.innerHTML = `<mask id="lm" maskUnits="userSpaceOnUse" x="-200" y="-200" width="${o.width + 400}" height="${o.height + 400}"><path d="${d}" stroke="#fff" stroke-width="26"/></mask><g mask="url(#lm)"><path d="${d}" stroke="#2B1410" stroke-width="17"/><path d="${d}" stroke="#FFF4E4" stroke-width="12"/><path d="${d}" stroke="#C67604" stroke-width="8" stroke-dasharray="5 5" style="stroke-linecap:butt"/><path d="${d}" stroke="#FFF4E4" stroke-width="5"/></g>
<g transform="translate(${ex} ${ey}) scale(${col ? .74 : lw < 230 ? .9 : 1.12})"><g class="tag"><path d="M0-6v14" stroke="#2B1410" stroke-width="17"/><path d="M0-6v14" stroke="#D9DEE2" stroke-width="10"/><path d="M-9 20a11 11 0 1 0 18 0c-2-4-6-6-9-9-3 3-7 5-9 9z" fill="none" style="fill:none" stroke="#2B1410" stroke-width="9"/><path d="M-9 20a11 11 0 1 0 18 0c-2-4-6-6-9-9-3 3-7 5-9 9z" stroke="#D9DEE2" stroke-width="4"/><circle cx="0" cy="62" r="27" fill="#FFC149" stroke="#2B1410" stroke-width="4" style="fill:#FFC149"/><circle cx="0" cy="42" r="3.500" style="fill:#2B1410"/><svg x="-15" y="48" width="30" height="30" style="color:#2B1410"><use href="#i-paw"/></svg></g></g>`;
  walk.prepend(s); leash = $('mask path', s); tag = $('.tag', s); leashLen = leash.getTotalLength(); leash.style.strokeDasharray = leashLen; leash.style.strokeDashoffset = 0;
}
const bar = $('.bar'), dock = $('#dock'), cta = $('.hero-cta'), req = $('#desk'), sb = $('#suds-b'), sf = $('#suds-f'), ovals = $('.ovals'), dog = $('.dog'), live = $('.live');
let queued = false;
const prog = (el, from, to) => { const r = el.getBoundingClientRect(), h = innerHeight; return clamp((h * from - r.top) / (h * (from - to))); };
function frame() {
  queued = false; const y = scrollY, h = innerHeight;
  bar.classList.toggle('stuck', y > 80);
  const rq = req.getBoundingClientRect();
  dock.classList.toggle('off', cta.getBoundingClientRect().bottom > 0 || (rq.top < h * .8 && rq.bottom > h * .4) || live.getBoundingClientRect().top < h - 96);
  if (calm) return;
  if (y < h * 1.1) { ovals.style.translate = `0 ${y * .1}px`; dog.style.translate = `0 ${y * .06}px`; const k = clamp(y / h); sb.style.translate = `${-k * 22}px ${-k * 6}px`; sf.style.translate = `0 ${-k * 14}px`; }
  if (inView(lit)) { const p = prog(lit, .88, .3); litW.forEach((s, i) => s.style.setProperty('--o', clamp(.55 + (p * (litW.length + 6) - i) * .2, .55, 1).toFixed(2))); }
  if (leash && inView(walk)) { const r = walk.getBoundingClientRect(); const p = clamp((h * .86 - r.top) / (r.height * (innerWidth > 1020 ? .72 : 1) + h * .04)); leash.style.strokeDashoffset = leashLen * (1 - p); tag.style.opacity = p > .97 ? 1 : 0; if (p > .97) leash.closest('svg').classList.add('swing'); }
}
function inView(el) { const r = el.getBoundingClientRect(); return r.bottom > -60 && r.top < innerHeight + 60; }
const ask = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
addEventListener('scroll', ask, { passive: true });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { buildLeash(); ask(); }, 160); });
ask(); loaded(() => (document.fonts?.ready || Promise.resolve()).then(() => { buildLeash(); ask(); }));

/* ---------- reveals: visible by default, three ways out ---------- */
{
  const fold = innerHeight, all = calm ? [] : $$('[data-r]').filter(el => el.getBoundingClientRect().top > fold * 1.05), wait = new Set(all);
  all.forEach(el => el.classList.add('rv'));
  const show = (el, quiet) => { if (!wait.delete(el)) return; if (!quiet) el.classList.add('rv-on'); el.classList.remove('rv'); setTimeout(() => el.classList.remove('rv-on'), 800); };
  const sweep = () => wait.forEach(el => { if (el.getBoundingClientRect().top < innerHeight * .94) show(el); });
  const strokes = el => $$('path[pathLength]', el).forEach((p, i) => p.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: el.matches('.door') ? 1200 : 420, delay: 250 + i * 130, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'backwards' }));
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; const el = e.target; io.unobserve(el);
      if (wait.has(el)) show(el); else el.animate([{ transform: 'translateY(44px)' }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' });
      strokes(el); if (el.matches('.c-nail')) el.classList.add('snip'); }), { rootMargin: '0px 0px -4% 0px' });
    all.forEach(el => io.observe(el));
  }
  addEventListener('scroll', sweep, { passive: true });
  setTimeout(() => wait.forEach(el => show(el, true)), 3000);
}
/* score: numbers stay real until the moment they roll */
if (!calm && 'IntersectionObserver' in window) {
  const score = $('.score'), part = $('.part');
  const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target);
    part.classList.add('zero'); void part.offsetWidth; setTimeout(() => part.classList.remove('zero'), 60);
    $$('[data-count]', score).forEach(n => { const to = +n.dataset.count, dp = to % 1 ? 1 : 0, t0 = performance.now(); (function step(t) { const p = clamp((t - t0) / 1100), v = to * (1 - Math.pow(1 - p, 3)); n.textContent = v.toFixed(dp); if (p < 1) requestAnimationFrame(step); else n.textContent = to; })(t0); setTimeout(() => n.textContent = to, 1600); });
  }), { threshold: .4 });
  io.observe(score);
}

/* ---------- before and after ---------- */
$$('[data-ba]').forEach(c => {
  const box = $('.ba-f', c), [B, A] = $$('.ba-p', c), fb = +B.style.getPropertyValue('--fx'), fa = +A.style.getPropertyValue('--fx');
  const foam = document.createElement('div'), range = document.createElement('input'), label = document.createElement('span'); let h = .5;
  foam.className = 'ba-foam'; foam.innerHTML = '<span class="ba-knob"><svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round" d="m8 6-6 6 6 6M16 6l6 6-6 6"/></svg></span>';
  Object.assign(range, { type: 'range', min: 0, max: 100, step: 5, className: 'ba-range' }); range.setAttribute('aria-label', `Before and after, ${c.dataset.name}`);
  label.className = 'ba-la'; label.textContent = 'After'; label.setAttribute('aria-hidden', 'true');
  // the window splits at h; each photo slides inside its half so that its dog's face stays in the middle of it
  const set = (v, glide) => { h = clamp(v); c.classList.toggle('glide', !!glide && !calm);
    box.style.setProperty('--h', h); box.style.setProperty('--sb', clamp(h / 2 - fb, h - 1, 0)); box.style.setProperty('--sa', clamp((1 + h) / 2 - fa, 0, h));
    $('span', B).style.opacity = h < .3 ? 0 : 1; label.style.opacity = h > .7 ? 0 : 1;
    range.value = Math.round(h * 100); range.setAttribute('aria-valuetext', h > .9 ? 'Showing before' : h < .1 ? 'Showing after' : `${Math.round((1 - h) * 100)}% after`); };
  range.addEventListener('input', () => set(range.value / 100, true));
  box.append(foam, label, range); c.classList.add('on'); set(.5);
  let drag = null, moved = false;
  box.addEventListener('pointerdown', e => { moved = false; if (e.button || (e.pointerType !== 'mouse' && !e.target.closest('.ba-knob'))) return; drag = { x: e.clientX, h }; box.setPointerCapture(e.pointerId); });
  box.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 4) moved = true; if (moved) set(drag.h + dx / box.clientWidth); });
  const end = () => drag = null; box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  box.addEventListener('click', e => { if (moved) return; const x = (e.clientX - box.getBoundingClientRect().left) / box.clientWidth; const before = h < .2 || h > .8 ? x < .5 : x < h; set(before ? .96 : .04, true); });
  if (!calm && 'IntersectionObserver' in window && c.getBoundingClientRect().top > innerHeight) new IntersectionObserver((e, o) => { if (!e[0].isIntersecting) return; o.disconnect(); if (h !== .5) return; set(.94); setTimeout(() => { if (h === .94) set(.5, true); }, 420); }, { threshold: .55 }).observe(c);
});

/* ---------- gallery ---------- */
{
  const g = $('#gal'); let down = false, sx, sl, v = 0, lx, raf;
  $$('[data-rail]').forEach(b => b.addEventListener('click', () => g.scrollBy({ left: b.dataset.rail * Math.min(innerWidth * .7, 760), behavior: calm ? 'auto' : 'smooth' })));
  g.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; down = true; sx = lx = e.clientX; sl = g.scrollLeft; v = 0; cancelAnimationFrame(raf); });
  addEventListener('pointermove', e => { if (!down) return; if (Math.abs(e.clientX - sx) > 4) g.classList.add('drag'); v = lx - e.clientX; lx = e.clientX; g.scrollLeft = sl + sx - e.clientX; });
  // photos swing from their pins and settle, once, as the board comes in
  if (!calm && 'IntersectionObserver' in window && g.getBoundingClientRect().top > innerHeight) new IntersectionObserver((e, o) => { if (!e[0].isIntersecting) return; o.disconnect();
    $$('figure', g).forEach((f, i) => f.animate([{ rotate: `${i % 2 ? -2 : 2}deg` }, { rotate: `${i % 2 ? 1 : -1}deg`, offset: .45 }, { rotate: '0deg' }], { duration: 620, delay: i * 60, easing: 'ease-in-out', fill: 'backwards' })); }, { threshold: .25 }).observe(g);
  addEventListener('pointerup', () => { if (!down) return; down = false; g.classList.remove('drag'); if (calm) return; (function glide() { v *= .94; if (Math.abs(v) < .4) return; g.scrollLeft += v; raf = requestAnimationFrame(glide); })(); });
}
/* ---------- paw press: one print fades out beside the finger ---------- */
if (!calm) document.addEventListener('pointerdown', e => {
  if (e.button || !e.target.closest('.btn-dark,.btn-gold,.btn-cream')) return;
  const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('class', 'press'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = '<use href="#i-paw"/>';
  s.style.left = `${clamp(e.clientX + 14, 4, innerWidth - 44)}px`; s.style.top = `${Math.max(4, e.clientY - 48)}px`; document.body.append(s);
  s.animate([{ opacity: .9, transform: 'rotate(14deg) scale(.7)' }, { opacity: .9, transform: 'rotate(14deg)', offset: .3 }, { opacity: 0, transform: 'rotate(14deg)' }], { duration: 620, easing: 'ease-out' }).onfinish = () => s.remove();
});
/* ---------- card tilt ---------- */
if (fine && !calm) $$('[data-tilt]').forEach(c => {
  c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; c.style.transform = `perspective(1100px) rotateX(${(-y * 4).toFixed(2)}deg) rotateY(${(x * 5).toFixed(2)}deg)`; });
  c.addEventListener('pointerleave', () => c.style.transform = '');
});
/* ---------- map, only when somebody is nearly there ---------- */
{
  const m = $('#map'); let done = false;
  const load = () => { if (done) return; done = true; const f = document.createElement('iframe'); f.title = "Map to Oly\u2019s Dog Spa"; f.loading = 'lazy'; f.referrerPolicy = 'no-referrer-when-downgrade'; f.src = 'https://www.google.com/maps?q=Oly%27s+Doggie+Spa+%26+Grooming,+34150+South+Fraser+Way+Unit+3C,+Abbotsford,+BC&output=embed'; m.replaceChildren(f); };
  'IntersectionObserver' in window ? new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { load(); o.disconnect(); } }, { rootMargin: '500px' }).observe(m) : load();
}

/* ---------- the spa day request ---------- */
const form = $('#flow'), desk = $('#desk'), side = $('#side'), ticket = $('#ticket'), list = $('#tk-list'), done = $('#done'), next = $('#next'), back = $('#back'), steps = $$('.step', form);
let step = 1, returnTo = 0, autoNail = false; const prev = {};
const AV = { Dog: ['cut-hero-dog-sm', 564, 650], Small: ['cut-pom-tie-sm', 470, 550], Medium: ['cut-bowtie-dog-sm', 307, 550], Extra: ['cut-black-doodle-sm', 388, 550], Cat: ['cut-cat-tabby-sm', 421, 650] };
const digits = v => v.replace(/\D/g, '').replace(/^1(?=\d)/, '');
function avatar(d) {
  const pic = d.kind === 'Dog' ? AV[d.size.split(/[ ,]/)[0]] || AV.Dog : AV[d.kind], im = $('#tk-img'), sv = $('#tk-svg'), mi = $('.mini-av');
  im.toggleAttribute('hidden', !pic); sv.toggleAttribute('hidden', !!pic); const key = pic ? pic[0] : 'rabbit'; if (im.dataset.k === key) return; const first = !im.dataset.k; im.dataset.k = key;
  if (pic) for (const i of [im, $('img', mi)]) { i.width = pic[1]; i.height = pic[2]; if (!i.src.endsWith(`${pic[0]}.webp`)) i.src = `assets/img/${pic[0]}.webp`; }
  $('img', mi).hidden = !pic; $('.i', mi)?.remove(); if (!pic) mi.append(sv.cloneNode(true)), $('.i', mi).removeAttribute('id'), $('.i', mi).classList.remove('in');
  if (!first) { const n = pic ? im : sv; n.classList.remove('in'); void n.getBoundingClientRect(); n.classList.add('in'); }
}
const val = n => form.elements[n] instanceof RadioNodeList ? form.elements[n].value : form.elements[n]?.value.trim() || '';
const many = n => $$(`input[name=${n}]:checked`, form).map(i => i.value);
function data() { return { kind: val('kind'), pet: val('pet'), breed: val('breed'), size: val('size'), service: val('service'), extra: many('extra'), coat: val('coat'), mood: val('mood'), notes: val('notes'), day: many('day'), drop: val('drop'), owner: val('owner'), phone: val('phone') }; }
function rows(d) {
  const r = [['Service', d.service, 2]];
  if (d.kind !== 'Small pet') r.push(['Extras', d.extra.join(', '), 2]);
  r.push(['Coat', d.coat, 3], ['Feels', d.mood, 3]);
  if (d.notes) r.push(['Notes', d.notes, 3]);
  const drop = d.drop === 'Either' ? 'morning or afternoon' : d.drop.toLowerCase();
  r.push(['Days', d.day.length || step > 4 || drop ? (d.day.join(', ') || 'Any day') + (drop ? `, ${drop}` : '') : '', 4]);
  r.push(['Contact', [d.owner, d.phone].filter(Boolean).join(', '), 4]);
  return r;
}
function paint() {
  const d = data(); avatar(d); $('#mini-n').textContent = d.pet || 'Your pet'; $('#mini-l').hidden = d.pet.length > 10; let news = '';
  $('#tk-name').textContent = d.pet || 'Your pet';
  $('#tk-kind').textContent = [d.breed || d.kind, d.kind === 'Dog' && d.size].filter(Boolean).join(' \u00b7 ');
  $$('[data-pet]').forEach(e => e.textContent = d.pet || 'them');
  list.replaceChildren(...rows(d).map(([k, v, s]) => {
    const w = document.createElement('div'); if (!v) w.className = 'emp'; const dt = document.createElement('dt'), dd = document.createElement('dd'), b = document.createElement('button');
    dt.textContent = k; dd.textContent = (k === 'Contact' ? v.replace(/-/g, '\u2011').replace(') ', ')\u00a0') : v) || (step > 4 ? 'Not set' : '\u00b7 \u00b7 \u00b7'); if (!v) dd.className = 'no'; else if (prev[k] !== v && prev[k] !== undefined) { dd.className = 'hit'; news = v; }
    prev[k] = v; b.type = 'button'; b.textContent = 'Edit'; b.setAttribute('aria-label', `Edit ${k.toLowerCase()}`); b.addEventListener('click', () => edit(s)); w.append(dt, dd, b); return w;
  }));
  const kind = $('#tk-kind').textContent; if (!news && prev.kind !== undefined && prev.kind !== kind) news = kind; prev.kind = kind;
  if (news) { const l = $('#mini-l'); l.textContent = news; l.classList.remove('hit'); void l.offsetWidth; l.classList.add('hit'); }
}
function byKind() {
  const k = val('kind'), nail = $('[data-key=nail]', form);
  if (autoNail && k !== 'Small pet') { nail.checked = false; autoNail = false; }
  $$('[data-for]', form).forEach(el => { const ok = k === 'Dog' ? el.dataset.for.includes('Dog') : k === 'Cat' ? el.dataset.for.includes('Cat') : el.dataset.for.includes('Small'); el.hidden = !ok; if (!ok) $$('input', el).forEach(i => i.checked = false); });
  if (k === 'Small pet' && !val('service')) { nail.checked = true; autoNail = true; }
}
const say = { 'Loves it': 'Lucky us.', 'A bit nervous': 'Thanks for telling us. We will take it gently.', 'Very anxious': 'Good to know. Patient, gentle handling is how we work.', 'First time': 'Then we will keep it low-stress.' };
function err(id, msg, ...bad) { $(id).textContent = msg; bad.forEach(n => form.elements[n].setAttribute('aria-invalid', 'true')); if (bad[0]) form.elements[bad[0]].focus(); return !msg; }
function valid(n) {
  $$('.err', form).forEach(e => e.textContent = ''); $$('[aria-invalid]', form).forEach(e => e.removeAttribute('aria-invalid')); const d = data();
  if (n === 1 && !d.pet) return err('#e-pet', 'Please add your pet\u2019s name.', 'pet');
  if (n === 2 && !d.service) { $('#e-svc').textContent = 'Please pick the closest one. You can add notes in the next step.'; $('#svc').setAttribute('aria-invalid', 'true'); $('.svc label:not([hidden]) input', form).focus(); return false; }
  if (n === 4) { const ph = digits(d.phone).length !== 10; if (!d.owner && ph) return err('#e-who', 'Please add your name and phone number.', 'owner', 'phone'); if (!d.owner) return err('#e-who', 'Please add your name.', 'owner'); if (ph) return err('#e-who', 'Please check the phone number. It should have ten digits.', 'phone'); }
  return true;
}
const label = () => next.firstChild.textContent = returnTo ? 'Back to review ' : step === 5 ? 'Looks good ' : 'Next ';
function goTo(n, focus = true) {
  returnTo = 0; $('.party')?.remove(); const dir = n >= step ? 'fwd' : 'rev'; step = n; desk.dataset.step = n; done.hidden = true; form.hidden = false;
  steps.forEach((s, i) => { s.classList.remove('on', 'fwd', 'rev'); if (i === n - 1) s.classList.add('on', ...(focus ? [dir] : [])); });
  $$('.prog i', form).forEach((b, i) => b.classList.toggle('on', i < n)); $('#prog-t').textContent = `Step ${n} of 5`;
  back.style.visibility = n === 1 ? 'hidden' : ''; label(); if (n > 1) $('#pick').textContent = '';
  (n === 5 ? $('#slot') : side).append(ticket); paint();
  if (focus) { $('legend', steps[n - 1]).focus({ preventScroll: true }); if (form.getBoundingClientRect().top < 80 || form.getBoundingClientRect().top > innerHeight * .5) scrollTo({ top: scrollY + form.getBoundingClientRect().top - 86, behavior: calm ? 'auto' : 'smooth' }); }
}
// jump out of the review to change one thing, then straight back, unless the change left a gap
function edit(n) { goTo(n); returnTo = 5; label(); }
function review() { const d = data(), gap = !d.pet ? 1 : !d.service ? 2 : !d.owner || digits(d.phone).length !== 10 ? 4 : 0; if (!gap) return goTo(5); edit(gap); valid(gap); }
$('#tk-edit').addEventListener('click', () => edit(1));
function finish() {
  const d = data(); desk.dataset.step = 'done'; form.hidden = true; side.append(ticket); done.hidden = false;
  done.innerHTML = '<h3><span>Preview only.</span> <span>Nothing was sent.</span></h3><p>On the live site, this card would go straight to the spa. To book today, call <a class="tl" href="tel:+16047461408">(604)\u00a0746-1408</a>.</p><div class="hero-cta"><a class="btn btn-dark" href="tel:+16047461408"><svg class="i" aria-hidden="true"><use href="#i-phone"/></svg>Call the spa</a><button class="btn btn-line" type="button" id="copy">Copy my notes for the call</button><button class="btn btn-line" type="button" id="again">Start over</button></div>';
  $('#again').addEventListener('click', () => { form.reset(); autoNail = false; $('#mood-note').textContent = ''; for (const k in prev) delete prev[k]; $('#mini-l').textContent = 'Spa day card'; byKind(); goTo(1); });
  $('#copy').addEventListener('click', async e => {
    const t = [`Spa day for ${d.pet} (${$('#tk-kind').textContent})`, ...rows(d).filter(r => r[1]).map(r => `${r[0]}: ${r[1]}`)].join('\n'); const b = e.currentTarget;
    try { await navigator.clipboard.writeText(t); b.textContent = 'Copied'; } catch { b.textContent = 'Copying is blocked here'; }
  });
  done.focus({ preventScroll: true }); scrollTo({ top: scrollY + desk.getBoundingClientRect().top - 110, behavior: calm ? 'auto' : 'smooth' }); drift();
}
form.addEventListener('submit', e => { e.preventDefault(); if (!valid(step)) return; returnTo ? review() : step < 5 ? goTo(step + 1) : finish(); });
back.addEventListener('click', () => returnTo ? review() : goTo(Math.max(1, step - 1)));
form.addEventListener('input', e => {
  if (e.target.value && e.target.hasAttribute('aria-invalid')) { e.target.removeAttribute('aria-invalid'); const s = e.target.closest('.step'); if (!$('[aria-invalid]', s)) $$('.err', s).forEach(x => x.textContent = ''); }
  if (e.target.name === 'kind') byKind();
  if (e.target.name === 'mood') $('#mood-note').textContent = say[e.target.value];
  if (e.target.name === 'service') { autoNail = false; $('#e-svc').textContent = ''; $('#svc').removeAttribute('aria-invalid'); }
  if (e.target.name === 'phone') { const n = digits(e.target.value); if (n.length === 10) e.target.value = `(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}`; }
  paint();
});
$$('[data-pick]').forEach(a => a.addEventListener('click', () => {
  const k = a.dataset.pick; form.elements.kind.value = k === 'cat' ? 'Cat' : 'Dog'; byKind(); autoNail = false; const s = $(`[data-key=${k}]`, form); s.checked = true; goTo(1, false); $('#pick').textContent = `${s.value} is picked. Now tell us who is coming in.`;
}));
byKind(); goTo(1, false);
})();
