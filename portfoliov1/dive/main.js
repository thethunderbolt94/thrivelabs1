// main.js — "Through": the scene is a pure function of pager.pos (where) and pager.velocity (how fast).
import * as THREE from 'three';
import { PROJECTS } from '../shared/projects.js';
import { createPager } from '../shared/pager.js';
import * as GLSL from './shaders.js';

const $ = (id) => document.getElementById(id), root = document.documentElement;
const N = PROJECTS.length, LAST = N - 1;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const ARROW = '<svg viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 11 11 2M4 2h7v7"/></svg>';

// ── no WebGL: the list becomes the page ──
function flat() {
  root.classList.add('flat');
  for (const a of $('pfList').children) {
    const p = PROJECTS.find((q) => q.id === a.dataset.id);
    if (p.img && !a.querySelector('img')) { const im = new Image(); im.src = p.img.heroSmall; im.alt = ''; im.loading = 'lazy'; a.prepend(im); }
  }
}
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' }); } catch (e) { /* handled below */ }
if (renderer) start(); else flat();

function start() {
  const G = 2.45;                                  // distance between two windows, in units of the resting distance
  const pager = createPager({ count: N, stiffness: 4.9, onChange: fillCard, onWake: wake,
    onTap: ({ x, y }) => { const i = pick(x, y); if (i === pager.active) $('pfOpen').click(); else if (i >= 0) pager.goTo(i); } });
  const still = pager.reduced;
  const colours = PROJECTS.map((p) => new THREE.Color().setStyle(p.accent, THREE.LinearSRGBColorSpace));   // kept in sRGB on purpose
  const colour = (i) => colours[clamp(i, 0, LAST)];

  // ── shared resources ──
  const noise = makeNoise(), blank = new THREE.DataTexture(new Uint8Array([20, 22, 30, 255]), 1, 1); blank.needsUpdate = true;
  const scene = new THREE.Scene(), camera = new THREE.Camera(), quad = new THREE.PlaneGeometry(2, 2);
  const g = { uRes: { value: new THREE.Vector2() }, uVP: { value: new THREE.Vector2() }, uF: { value: 800 }, uRoll: { value: 0 }, uDpr: { value: new THREE.Vector2(1, 1) },
    uNoise: { value: noise }, uTravel: { value: 0 }, uTime: { value: 0 }, uSpeed: { value: 0 }, uMix: { value: 0 }, uA: { value: colours[0] }, uB: { value: colours[0] } };
  const material = (vertexShader, fragmentShader, uniforms = {}, defines = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, defines, uniforms: { ...g, ...uniforms }, glslVersion: THREE.GLSL3,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true });
  const add = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };

  add(quad, material(GLSL.FULL_VERT, GLSL.SPACE_FRAG), 0);

  // threads of light
  const COUNT = pager.touch ? 1500 : 3200;
  const threadGeo = new THREE.InstancedBufferGeometry(); threadGeo.index = quad.index; threadGeo.setAttribute('position', quad.attributes.position);
  { const s = new Float32Array(COUNT * 4); let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < COUNT; i++) { const a = rnd() * 6.2832, d = .10 + 2.6 * Math.pow(rnd(), .8); s.set([Math.cos(a) * d, Math.sin(a) * d, rnd(), rnd()], i * 4); }
    threadGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4)); }
  const threads = add(threadGeo, material(GLSL.STREAK_VERT, GLSL.STREAK_FRAG, { uLen: { value: 0 }, uLong: { value: 3000 }, uQuiet: { value: new THREE.Vector4() }, uAlpha: { value: 1 }, uTravel: { value: 0 } }), 1);

  // rails between one window and the next (three gaps, four corners)
  const RAILS = 12, railGeo = new THREE.InstancedBufferGeometry(); railGeo.index = quad.index; railGeo.setAttribute('position', quad.attributes.position);
  const rail = {}; for (const [k, n] of [['aFrom', 3], ['aTo', 3], ['aColA', 3], ['aColB', 3], ['aK', 1]]) { rail[k] = new THREE.InstancedBufferAttribute(new Float32Array(RAILS * n), n); railGeo.setAttribute(k, rail[k]); }
  add(railGeo, material(GLSL.RAIL_VERT, GLSL.RAIL_FRAG), 2);

  // windows
  const TAPS = pager.touch ? 7 : 14;
  const wins = PROJECTS.map((p, i) => {
    const u = { uPos: { value: new THREE.Vector3() }, uTilt: { value: new THREE.Matrix3() }, uHalf: { value: new THREE.Vector2(1, 1) }, uMargin: { value: 1 }, uRadius: { value: 8 }, uFull: { value: 0 },
      uMap: { value: blank }, uHas: { value: 0 }, uDoor: { value: p.img ? 0 : 1 }, uFly: { value: 0 }, uPop: { value: 0 }, uDim: { value: 1 }, uAcc: { value: colours[i] }, uNext: { value: colour(i + 1) } };
    const mesh = add(quad, material(GLSL.WIN_VERT, GLSL.WIN_FRAG, u, { TAPS }), 3); mesh.visible = false;
    return { p, i, u, mesh, pop: 0, box: null, has: 0, wantHas: 0 };
  });

  // the name you fly between
  const LETTERS = 80, typeGeo = new THREE.InstancedBufferGeometry(); typeGeo.index = quad.index; typeGeo.setAttribute('position', quad.attributes.position); typeGeo.instanceCount = 0;
  const tb = {}; for (const [k, n] of [['aBox', 4], ['aGlyph', 4], ['aLag', 2]]) { tb[k] = new THREE.InstancedBufferAttribute(new Float32Array(LETTERS * n), n); typeGeo.setAttribute(k, tb[k]); }
  const typeU = { uAtlas: { value: blank }, uDist: { value: 2 }, uSpread: { value: .1 }, uTint: { value: colours[0] }, uAlpha: { value: 0 } };
  const type = add(typeGeo, material(GLSL.TYPE_VERT, GLSL.TYPE_FRAG, typeU), 12); type.visible = false;

  const lensU = { uCalm: { value: 1 }, uKeep: { value: new THREE.Vector4() }, uSeed: { value: new THREE.Vector2() }, uFade: { value: 0 } };
  const lens = add(quad, material(GLSL.FULL_VERT, GLSL.LENS_FRAG, lensU), 20);

  // the flight is streaks and blur, so it is drawn small and lifted to the screen; the resting picture is always drawn directly, at full size
  const frameT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, generateMipmaps: false });
  Object.assign(lensU, { uFrame: { value: frameT.texture }, uUsed: { value: new THREE.Vector2(1, 1) }, uEdge: { value: new THREE.Vector2(1, 1) } });
  const liftScene = new THREE.Scene(); { const m = new THREE.Mesh(quad, material(GLSL.FULL_VERT, GLSL.LENS_FRAG, lensU, { LIFT: 1 })); m.material.blending = THREE.NoBlending; m.frustumCulled = false; liftScene.add(m); }
  const res = { scale: 1, gov: 1, bad: 0, clean: true, w: 4, h: 4 };
  function paint(dt, speed) {
    const low = (dpr >= 1.5 ? .5 : .7) * res.gov, want = still ? 1 : mix(1, low, smooth(.05, .46, speed));
    res.scale = want < res.scale ? want : res.scale + (want - res.scale) * (1 - Math.exp(-dt / .07)); if (res.scale > .985 && want > .98) res.scale = 1;
    if (res.scale === 1) { lens.visible = true; g.uDpr.value.set(res.w / L.w, res.h / L.h); renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
    const vw = Math.max(2, Math.round(res.w * res.scale)), vh = Math.max(2, Math.round(res.h * res.scale));
    lens.visible = false; g.uDpr.value.set(vw / L.w, vh / L.h); frameT.viewport.set(0, 0, vw, vh); frameT.scissor.set(0, 0, vw, vh); frameT.scissorTest = true;
    renderer.setRenderTarget(frameT); renderer.render(scene, camera);
    lensU.uUsed.value.set(vw / res.w, vh / res.h); lensU.uEdge.value.set((vw - .5) / res.w, (vh - .5) / res.h);
    renderer.setRenderTarget(null); renderer.render(liftScene, camera);
  }
  // two slow frames close together and the flight gets smaller at once; clean flights win the pixels back
  function govern(dt) {
    if (T.speed > .02 && dt < .25) { if (dt > .021) { res.clean = false; if (++res.bad >= 2) { res.gov = Math.max(.44, res.gov * .74); res.bad = 0; } } else res.bad = Math.max(0, res.bad - .2); }
    else if (T.speed === 0) { if (res.flew && res.clean) res.gov = Math.min(1, res.gov * 1.1); res.clean = true; res.flew = false; res.bad = 0; }
    if (T.speed > .5) res.flew = true;
  }

  // ── layout: where the front window rests and where the next ones wait ──
  const L = { w: 1, h: 1, F: 800, half: [100, 62], door: [60, 90], doorY: 0, vp: [0, 0], slots: [] };
  const dpr = Math.min(devicePixelRatio || 1, 2);
  function layout() {
    const w = innerWidth, h = innerHeight, side = w / h > 1.2; root.classList.toggle('side', side);
    const big = side && h > 460, top = $('top').getBoundingClientRect().bottom;
    if (side) {
      const pad = big ? 56 : 16 + safe('left'), col = Math.round(big ? clamp(w * .285, 300, 440) : clamp(w * .37, 270, 330));
      root.style.setProperty('--colx', pad + 'px'); root.style.setProperty('--col', col + 'px'); root.style.setProperty('--colb', (big ? Math.round(h * .11) : 16) + 'px');
    }
    // hold the words to the height of the longest project so nothing jumps between stops
    const blurb = $('pfBlurb'), name = $('pfName'), keep = [blurb.textContent, name.textContent]; blurb.style.minHeight = name.style.minHeight = ''; let mb = 0, mn = 0;
    for (const p of PROJECTS) { blurb.textContent = p.blurb; name.textContent = nameFor(p); mb = Math.max(mb, blurb.offsetHeight); mn = Math.max(mn, name.offsetHeight); }
    blurb.textContent = keep[0]; name.textContent = nameFor(PROJECTS[pager.active]); blurb.style.minHeight = mb + 'px'; if (!side) name.style.minHeight = mn + 'px';

    const card = $('pfCard').getBoundingClientRect(); let tw, cx, bottom;
    if (side) {
      const x0 = card.right + (big ? clamp(w * .045, 36, 80) : 26), x1 = w - (big ? 56 : 16 + safe('right')), head = big ? h * .27 : 82;
      bottom = h - (big ? h * .11 : 18); tw = Math.min(x1 - x0, (bottom - head) * 1.6); cx = x1 - tw / 2;
      if (big) bottom = Math.min(bottom, head + (bottom - head) / 2 + tw / 3.2 + h * .02);
    } else {
      const avail = card.top - 12 - top; tw = Math.min(w - 24, 680, (avail - 64) * 1.6); cx = w / 2;
      const slack = avail - tw / 1.6; bottom = card.top - 12 - Math.max(0, slack - 150) * .45;
    }
    const th = tw / 1.6, tt = bottom - th;
    Object.assign(L, { w, h, side, big, tt, tw, th, F: Math.max(w, h) * .95, half: [tw / 2, th / 2], vp: [cx, bottom - th / 2] });
    // the doorway stands on the same floor line, taller and narrower
    const dh = Math.min(bottom - top - (side ? 10 : 8), side ? th * 1.12 : tw), dw = side ? dh * .66 : w * .515;
    L.door = [dw / 2, dh / 2]; L.doorY = dh / 2 - th / 2; L.doorX = side ? 0 : w * .055;
    // the queue: offsets from the resting centre, on screen
    const zone = tt - top, s1 = tw / (1 + G), h1 = s1 / 1.6;
    L.slots = side
      ? [[0, 0], [tw * .5 - s1 * .5, th / 2 + (big ? h1 * .5 + 26 : h1 * .32)], [tw * .5 - s1 * 1.29 - 112, th / 2 + (big ? 0 : h1 * .36)], [-tw * .09, th / 2 + (big ? h1 * .74 + 26 : h1 * .62)], [-tw * .16, th / 2 + h1 * .9]]
      : [];
    // upright phone: a tidy two-row list. Windows share a left edge, their names share a right edge, and the numeral is exactly as tall as the stack
    const s2 = tw / (1 + 2 * G), h2 = s2 / 1.6, GAP = 12, roomy = zone > 14 + h1 + GAP + h2, left = tw * .5 - s1, row1 = th / 2 + 14 + h1 / 2, row2 = row1 + h1 / 2 + GAP + h2 / 2;
    if (!side) L.slots = [[0, 0], [left + s1 / 2, row1], [left + s2 / 2, row2], [left + s2 * .4, row2 + h2], [left + s2 * .4, row2 + h2 * 1.4]];
    // counter
    L.queue = big ? 3 : side || roomy ? 2 : 1;
    const lab = 8 + 38;
    if (big) L.slots = [[0, 0], [tw * .5 - s1 * .5, th / 2 + 18 + lab + h1 / 2], [tw * .5 - s1 - s1 * .29 - 26, th / 2 + 30 + lab + h1 * .4], [tw * .5 - s1 * 1.9 - 74, th / 2 + 56 + lab + h1 * .3], [tw * .5 - s1 * 2.4 - 90, th / 2 + 90 + lab]];
    const cs = side ? (big ? h * .27 : 0) : (roomy ? h1 + GAP + h2 : h1) / .715; root.style.setProperty('--count', cs + 'px');
    L.count = side ? [card.left - cs * .02, card.top - cs * .80 - 34] : [16, tt - 14 - cs * .745];
    $('count').style.display = cs ? '' : 'none';
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); res.w = $('gl').width; res.h = $('gl').height; frameT.setSize(res.w, res.h);
    g.uRes.value.set(w, h); g.uVP.value.set(L.vp[0], h - L.vp[1]);
    threads.material.uniforms.uLong.value = L.F * 4.2;
    const mark = $('top').firstElementChild.getBoundingClientRect(), line = $('top').lastElementChild.getBoundingClientRect();
    threads.material.uniforms.uQuiet.value.set(card.right + 8, h - card.top + 6, Math.max(mark.right, line.right) + 8, h - mark.bottom);
    typeFor = -1; wake();
  }
  function safe(edge) { const d = document.createElement('div'); d.style.cssText = `position:fixed;padding-${edge}:env(safe-area-inset-${edge})`; document.body.append(d); const v = parseFloat(getComputedStyle(d)['padding-' + edge]) || 0; d.remove(); return v; }
  const slot = (rel) => {                                     // on-screen offset of a window that is rel stops ahead
    if (rel <= 0) return [0, 0];
    const k = Math.min(Math.floor(rel), 3), t = clamp(rel - k), e = k === 0 ? smooth(0, 1, t) : t, a = L.slots[k], b = L.slots[k + 1];
    return [mix(a[0], b[0], e), mix(a[1], b[1], e)];
  };

  // ── screen boxes: for taps, hover and the tools ──
  const inBox = (b, x, y, m) => b && x >= b.x - m && x <= b.x + b.w + m && y >= b.y - m && y <= b.y + b.h + m;
  function pick(x, y) {
    const a = pager.active; if (inBox(wins[a].box, x, y, 0)) return a;
    for (let i = 0; i < N; i++) { const b = wins[i].box; if (i !== a && b && inBox(b, x, y, Math.max(3, (46 - b.h) / 2))) return i; }
    return -1;
  }
  const rectOf = (i) => { const b = wins[i] && wins[i].box; return b && b.x < L.w && b.y < L.h && b.x + b.w > 0 && b.y + b.h > 0 ? { ...b } : null; };

  // ── mouse ──
  let hover = -1; const mouse = { x: 0, y: 0, tx: 0, ty: 0, px: -1, py: -1 };
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return;
    mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = e.clientY / innerHeight * 2 - 1; mouse.px = e.target === $('gl') ? e.clientX : -1; mouse.py = e.clientY; wake(); });
  root.addEventListener('pointerleave', () => { mouse.px = -1; mouse.tx = mouse.ty = 0; wake(); });

  // ── words ──
  $('gauge').innerHTML = PROJECTS.map(() => '<i></i>').join(''); const gauge = [...$('gauge').children];
  $('ahead').innerHTML = PROJECTS.map((p) => `<div>${p.name}<span>${p.kindLabel}</span></div>`).join(''); const labels = [...$('ahead').children];
  function nameFor(p) { const at = p.name.lastIndexOf(' '); return root.classList.contains('side') ? p.name.slice(0, at) + '\n' + p.name.slice(at + 1) : p.name; }
  function fillCard(i) {
    const p = PROJECTS[i];
    $('kindLabel').textContent = p.kindLabel; $('sector').textContent = p.sector;
    $('pfName').textContent = nameFor(p); $('pfBlurb').textContent = p.blurb;
    $('pfOpen').href = p.url; $('pfOpen').innerHTML = (p.cta || 'Open site') + ARROW;
    $('pfPrev').disabled = i === 0; $('pfNext').disabled = i === LAST;
    $('tagName').textContent = p.name; $('tagKind').textContent = p.kindLabel; $('tagLine').textContent = p.blurb;
    root.style.setProperty('--acc', p.accent); root.classList.toggle('end', i === LAST);
    const w = $('words'); w.classList.remove('new'); void w.offsetWidth; w.classList.add('new');
  }
  $('pfPrev').addEventListener('click', () => pager.prev());
  $('pfNext').addEventListener('click', () => pager.next());

  // ── the name, laid out as two lines you pass between ──
  let glyphs = null, typeFor = -1;
  function setType(i) {
    if (!glyphs || typeFor === i) return; typeFor = i;
    const words = PROJECTS[i].name.toUpperCase().split(' '), cut = words.length > 2 ? words.length - 1 : 1;
    const lines = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
    const width = (s) => [...s].reduce((a, c) => a + glyphs.get(c).adv, 0), full = L.side ? L.w * .62 : L.w * 1.02;
    let size = lines.map((s) => full / width(s)); const m = Math.min(...size); size = size.map((s) => Math.min(s, m * 1.45, L.h * .42));
    let n = 0;
    for (let echo = pager.touch ? 2 : 4; echo >= 0; echo--) lines.forEach((s, l) => {
      const z = size[l]; let x = -width(s) * z / 2;
      [...s].forEach((c, k) => { const gl = glyphs.get(c); if (c !== ' ' && n < LETTERS) {
        tb.aBox.setXYZW(n, x + gl.adv * z / 2, (l ? -1 : 1) * z * .47, gl.w * z, gl.h * z); tb.aGlyph.setXYZW(n, ...gl.uv);
        tb.aLag.setXY(n, ((k * 7 + l * 3) % 5) / 5, echo); n++; } x += gl.adv * z; });
    });
    typeGeo.instanceCount = n; for (const k in tb) tb[k].needsUpdate = true; typeU.uTint.value = colours[i];
  }

  // ── one frame ──
  const T = { time: 0, intro: still ? 0 : 1, introOn: false, speed: 0, look: 0, cruise: 0 };
  const m4 = new THREE.Matrix4(), eul = new THREE.Euler();
  function draw(dt) {
    let pos = pager.pos, fade = 0;
    if (still) { const near = Math.round(pos), off = Math.abs(pos - near); fade = clamp(off * 2.4); pos = near; }     // reduced motion: a short dip, no flight
    const introShift = 1.25 * Math.pow(T.intro, 3); pos -= introShift;
    if (!T.introOn && T.intro > 0) T.cruise += dt * .16;                    // still loading: drift forward through the stars
    const vel = still ? 0 : pager.velocity + (!T.introOn && T.intro > 0 ? .55 : 0) + (T.introOn ? 3 * T.intro * T.intro * 1.1 : 0);
    const sp = clamp(Math.abs(vel) / 1.8); T.speed += (sp - T.speed) * (1 - Math.exp(-dt / (sp > T.speed ? .05 : .16)));
    if (T.speed < .001) T.speed = 0;
    const speed = T.speed, i = Math.floor(pos), f = pos - i, F = L.F * (1 - .26 * speed);
    const bank = (((i % 2) + 2) % 2 ? 1 : -1) * Math.sin(Math.PI * clamp(f)) * speed * .16;
    mouse.x += (mouse.tx - mouse.x) * (1 - Math.exp(-dt / .12)); mouse.y += (mouse.ty - mouse.y) * (1 - Math.exp(-dt / .12));

    g.uF.value = F; g.uRoll.value = bank; g.uTravel.value = pos; g.uTime.value = T.time; g.uSpeed.value = speed;
    g.uA.value = colour(i); g.uB.value = colour(i + 1); g.uMix.value = smooth(.2, .75, f);

    // hover
    const calm = speed < .12 && !T.introOn; const was = hover;
    hover = calm && mouse.px >= 0 ? pick(mouse.px, mouse.py) : -1;
    if (hover !== was) $('gl').style.cursor = hover >= 0 ? 'pointer' : '';

    T.look += ((hover >= 0 && hover === pager.active ? 1 : 0) - T.look) * (1 - Math.exp(-dt / .1));
    // windows
    for (const w of wins) {
      const rel = w.i - pos, u = w.u, isFront = w.i === i; w.pop += ((hover === w.i ? 1 : 0) - w.pop) * (1 - Math.exp(-dt / .085)); if (w.pop < .001) w.pop = 0;
      w.has += (w.wantHas - w.has) * (1 - Math.exp(-dt / .18)); u.uHas.value = w.has;
      const show = rel > -1 && rel < 4 && !(rel < 0 && f > .90); w.mesh.visible = show; w.box = null; if (!show) continue;
      const front = clamp(1 - Math.abs(rel)), z = Math.max(1 + G * rel, .03) * L.F, popZ = z / (1 + w.pop * mix(.16, .055, front));
      const [sx, sy] = slot(rel), door = !w.p.img, half = door ? L.door : L.half, oy = door ? L.doorY : 0;
      const X = sx * z / L.F + (door ? L.doorX : 0), Y = sy * z / L.F + oy;
      u.uPos.value.set(X, Y, popZ); u.uHalf.value.set(half[0], half[1]); u.uMargin.value = half[1] * (door ? 1.5 : 1.15); u.uRadius.value = L.tw * .012;
      const yaw = (rel > 0 ? -.34 * smooth(0, 1, rel) : 0) + mouse.x * .085 * front, pitch = mouse.y * .06 * front;
      eul.set(pitch, yaw, 0); m4.makeRotationFromEuler(eul); u.uTilt.value.setFromMatrix4(m4);
      u.uFull.value = isFront ? 1 : 0; u.uFly.value = isFront ? (door ? Math.min(f, .12) : f) : 0; u.uPop.value = w.pop;
      const dim = 1 - smooth(L.queue + .05, L.queue + .75, rel); const back = L.big && rel > 1.5 ? 1 - .7 * T.look : 1; u.uDim.value = dim * back * mix(1, .84 + .16 * w.pop, clamp(rel));
      w.mesh.renderOrder = isFront ? 10 : 9 - Math.ceil(rel);
      const s = F / popZ, c = Math.cos(yaw), hw = half[0] * s * (rel > 0 ? mix(1, c, clamp(rel)) : 1), hh = half[1] * s, px = L.vp[0] + X * s, py = L.vp[1] - Y * s;
      if (rel > -.38 && dim > .2) w.box = { x: px - hw, y: py - hh, w: hw * 2, h: hh * 2 };
      w.scr = { X, Y, z: popZ, half, rel, dim: dim * back, c };
    }

    // rails: corner to corner, from each window to the one behind it
    for (let k = 0; k < 3; k++) for (let c = 0; c < 4; c++) {
      const n = k * 4 + c, a = wins[i + k] && wins[i + k].mesh.visible && wins[i + k].scr, b = wins[i + k + 1] && wins[i + k + 1].mesh.visible && wins[i + k + 1].scr;
      let on = a && b && a.z > L.F * .12 ? .85 : 0; if (on && k === 0) on *= 1 - smooth(.1, .3, f); if (b) on *= b.dim; if (L.big) on *= 1 - .85 * T.look; else if (!L.side) on *= k === 0 && !(c & 1) ? 0 : .6;
      rail.aK.setX(n, on); if (!on) continue; const sx = c & 1 ? 1 : -1, sy = c & 2 ? 1 : -1;
      rail.aFrom.setXYZ(n, a.X + sx * a.half[0] * (a.rel > 0 ? a.c : 1), a.Y + sy * a.half[1], a.z); rail.aTo.setXYZ(n, b.X + sx * b.half[0] * b.c, b.Y + sy * b.half[1], b.z);
      const A = colour(i + k), B = colour(i + k + 1); rail.aColA.setXYZ(n, A.r, A.g, A.b); rail.aColB.setXYZ(n, B.r, B.g, B.b);
    }
    for (const k in rail) rail[k].needsUpdate = true;

    // threads
    const tu = threads.material.uniforms; tu.uTravel.value = (pos + T.cruise) * G / 4.2 + T.time * .0022; tu.uLen.value = speed * speed * 1.15; tu.uAlpha.value = mix(.62, 1, speed);
    threads.renderOrder = f > .22 && f < .93 && speed > .2 ? 11 : 1;

    // type
    const forward = pager.target >= pager.pos, flying = !still && i >= 0 && i < LAST && !T.introOn; type.visible = false;
    if (flying && f > .16 && f < .92 && speed > .05) {
      setType(forward ? i + 1 : i); const t = clamp((f - .16) / .60);
      typeU.uDist.value = mix(2.5, .05, Math.pow(t, .82)); typeU.uSpread.value = .03 + .16 * speed; typeU.uAlpha.value = smooth(.16, .29, f) * smooth(.04, .3, speed); type.visible = !!glyphs;
    }

    const near = clamp(Math.round(pos), 0, LAST), fb = wins[near].box; lensU.uCalm.value = 1 - smooth(.01, .12, Math.abs(pos - near)); if (fb) lensU.uKeep.value.set(fb.x + fb.w / 2, L.h - fb.y - fb.h / 2, fb.w / 2, fb.h / 2); else lensU.uKeep.value.set(0, 0, -1, -1);
    lensU.uFade.value = fade; if (!still) lensU.uSeed.value.set(Math.random(), Math.random());
    dom(pos, f, speed, fade);
    paint(dt, speed);
  }

  // HTML that rides along with the flight
  let countShown = -1;
  function dom(pos, f, speed, fade) {
    const n = clamp(Math.round(pos), 0, LAST), off = Math.abs(pos - Math.round(pos)), d = pos - Math.round(pos);
    if (n !== countShown) { countShown = n; $('countNow').textContent = n + 1; }
    const s = d > 0 ? 1 + d * 2.6 : 1 / (1 - d * 2.6);                                        // it grows as you leave it and arrives from the distance
    $('count').style.transform = `translate3d(${(L.vp[0] + (L.count[0] - L.vp[0]) * s).toFixed(2)}px,${(L.vp[1] + (L.count[1] - L.vp[1]) * s).toFixed(2)}px,0) scale(${s.toFixed(4)})`; $('count').style.opacity = (1 - smooth(.03, d > 0 ? .13 : .3, off)) * (1 - fade);
    gauge.forEach((e, i) => { const v = (i === 0 ? 1 : clamp(pos - i + 1)).toFixed(3); if (e._v !== v) { e._v = v; e.style.setProperty('--v', v); } });
    labels.forEach((e, i) => {
      const w = wins[i], rel = i - pos, b = w.box; let o = b && rel > .5 && rel < 3.4 ? smooth(.72, 1, rel) * (1 - smooth(L.queue, L.queue + .4, rel)) * (1 - smooth(.1, .5, speed)) * (1 - fade) : 0;
      if (rel > 1.5 && L.big) o *= 1 - T.look; if (e._o !== o) { e._o = o; e.style.opacity = o.toFixed(3); } if (!o) return;
      const wd = e._w || (e._w = e.offsetWidth), under = L.big; e.style.textAlign = under ? 'left' : 'right';
      const x = under ? b.x + 2 : b.x - wd - 9, y = under ? b.y + b.h + 10 : b.y + b.h / 2 - 15;
      e.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    });
    const t = $('tag'), on = hover >= 0 && hover === pager.active && L.big; t.classList.toggle('on', on);
    if (on) { const b = wins[hover].box; t.style.transform = `translate3d(${b.x.toFixed(1)}px,${(b.y - t.offsetHeight - 14).toFixed(1)}px,0)`; }
  }

  // ── loop: full rate in motion, half rate at rest on phones, asleep for reduced motion ──
  let raf = 0, last = 0;
  function wake() { if (!raf && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0; if (document.hidden) return;
    const dt = last ? (now - last) / 1000 : .016;
    const resting = pager.pos === pager.target && !pager.dragging && !T.introOn && T.speed === 0 && res.scale === 1;
    if (last && resting && pager.touch && !still && dt < .030) { raf = requestAnimationFrame(tick); return; }
    last = now; const step = Math.min(dt, .05); T.time += step;
    if (T.introOn) { T.intro = Math.max(0, T.intro - step / 1.15); if (!T.intro) T.introOn = false; }
    const moving = pager.update(step); draw(step);
    govern(dt);
    const settling = wins.some((w) => (w.pop > 0 && w.pop < .999) || Math.abs(w.has - w.wantHas) > .004) || Math.abs(mouse.x - mouse.tx) > .001 || T.speed > 0 || res.scale < 1;
    if (!still || moving || settling) raf = requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  renderer.domElement.addEventListener('webglcontextrestored', wake);   // under reduced motion the loop sleeps at rest: draw again once the context is back

  // ── pictures: the first one first, the others one at a time, ready on the GPU before you get there ──
  const aniso = renderer.capabilities.getMaxAnisotropy();
  async function load(i) {
    const p = PROJECTS[i]; if (!p.img) return; const im = new Image(); im.src = pager.touch ? p.img.heroSmall : p.img.hero;
    try { await im.decode(); } catch (e) { return; }
    const t = new THREE.Texture(im); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; t.needsUpdate = true;
    renderer.initTexture(t); wins[i].u.uMap.value = t; wins[i].wantHas = 1; if (i === 0 || still) wins[i].has = 1; wake();
  }

  const pf = window.__pf = { ready: false, pager, rectOf, pick, get hover() { return hover; }, get quality() { return { scale: res.scale, gov: res.gov }; } };
  fillCard(0); layout(); let rw = innerWidth, rh = innerHeight;
  addEventListener('resize', () => { if (innerWidth !== rw || innerHeight !== rh) { rw = innerWidth; rh = innerHeight; labels.forEach((e) => { e._w = 0; }); layout(); } });
  (async () => {
    root.style.setProperty('--load', '45%');
    await load(0);
    root.style.setProperty('--load', '100%');
    if (!still) T.introOn = true; root.classList.add('ready'); wake();
    requestAnimationFrame(() => requestAnimationFrame(() => { pf.ready = true; }));
    for (let i = 1; i < N; i++) await load(i);
  })();
  Promise.all(['400 160px "League Gothic"', '600 15px "Sofia Sans Semi Condensed"', '500 12px "Martian Mono"'].map((f) => document.fonts.load(f, 'AÉ’'))).catch(() => {}).then(() => {
    labels.forEach((e) => { e._w = 0; }); makeGlyphs(); layout(); });

  function makeGlyphs() {
    const set = [...new Set(PROJECTS.map((p) => p.name.toUpperCase()).join(''))], cols = 7, cw = 146, ch = 220, size = 190;
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.ceil(set.length / cols) * ch; const x = c.getContext('2d');
    x.font = `400 ${size}px "League Gothic", "Arial Narrow", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; glyphs = new Map();
    set.forEach((s, i) => { const gx = (i % cols) * cw, gy = Math.floor(i / cols) * ch; x.fillText(s, gx + cw / 2, gy + ch - 28);
      glyphs.set(s, { adv: x.measureText(s).width / size + .012, w: (cw - 4) / size, h: (ch - 4) / size, uv: [(gx + 2) / c.width, 1 - (gy + ch - 2) / c.height, (gx + cw - 2) / c.width, 1 - (gy + 2) / c.height] }); });
    const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; renderer.initTexture(t); typeU.uAtlas.value = t;
  }
}

// four channels of tiling noise: two soft clouds, one fine, one white (for grain and dither)
function makeNoise() {
  const S = 256, d = new Uint8Array(S * S * 4); let r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const layer = (cells) => { const n = Float32Array.from({ length: cells * cells }, rnd), e = (t) => t * t * (3 - 2 * t);
    return (x, y) => { const u = x / S * cells, v = y / S * cells, i = Math.floor(u), j = Math.floor(v), a = e(u - i), b = e(v - j), at = (p, q) => n[(q % cells) * cells + p % cells];
      return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b); }; };
  const sum = (list) => { const ls = list.map(([c, w]) => [layer(c), w]), tot = list.reduce((a, l) => a + l[1], 0); return (x, y) => ls.reduce((a, [f, w]) => a + f(x, y) * w, 0) / tot; };
  const fs = [sum([[8, 1], [16, .6], [32, .4], [64, .35], [128, .3]]), sum([[32, .6], [64, 1], [128, 1]]), sum([[16, .5], [64, 1]]), rnd];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 4; c++) d[(y * S + x) * 4 + c] = clamp(c < 3 ? (fs[c](x, y) - .5) * 1.7 + .5 : rnd()) * 255;
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
