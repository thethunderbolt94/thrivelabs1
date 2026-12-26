// scene.js — poses, springs, camera and the page around them. Input comes only from shared/pager.js.
import * as THREE from 'three';
import { PROJECTS } from '../shared/projects.js';
import { createPager } from '../shared/pager.js';
import { SLOTS, fullVert, roomFrag, blitFrag, paneVert, paneFrag } from './shaders.js';

const $ = (id) => document.getElementById(id);
const N = PROJECTS.length, LAST = N - 1, root = document.documentElement;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// the slab: a 1.6 x 1.0 picture inside a clear border, with a deeper strip below for the lettering
const W = 1.72, H = 1.21, T = 0.13, IMG_C = [0, 0.045], IMG_H = [0.8, 0.5];

$('pfList').innerHTML = '<h2>All our work</h2>' + PROJECTS.map((p) =>
  `<a href="${p.url}"><b>${p.name}</b><span>${p.kindLabel} · ${p.sector}</span><i>${p.blurb}</i></a>`).join('');

let renderer;
try {
  if (new URLSearchParams(location.search).has('nogl')) throw new Error('list requested');
  renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
} catch (e) { root.classList.add('nogl'); }
if (renderer) start();

function start() {
  const canvas = $('gl');
  renderer.autoClear = false;
  const pager = createPager({
    count: N, stiffness: 8.5, onChange: fillCard, onWake: wake,
    onTap: ({ x, y }) => {
      const i = pick(x, y);
      if (i === pager.active) $('pfOpen').click(); else if (i >= 0) pager.goTo(i);
    },
  });
  const calm = pager.reduced;

  // ───────── textures ─────────
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const dot = new THREE.DataTexture(new Uint8Array([236, 232, 226, 255]), 1, 1); dot.needsUpdate = true;
  const CW = 96, CH = 68, atlasCv = document.createElement('canvas'); atlasCv.width = CW * N; atlasCv.height = CH * 4;
  const ax = atlasCv.getContext('2d', { willReadFrequently: true });
  ax.fillStyle = '#eef0ee'; ax.fillRect(0, 0, atlasCv.width, CH * 4);
  const atlas = new THREE.CanvasTexture(atlasCv); atlas.generateMipmaps = false; atlas.minFilter = THREE.LinearFilter;
  function toAtlas(i, src) {                                   // a thumbnail of each pane: the floor uses it as coloured light
    const u = CW / W, iw = IMG_H[0] * 2 * u, ih = IMG_H[1] * 2 * (CH / H), ix = (CW - iw) / 2, iy = 0.06 * (CH / H);
    if (PROJECTS[i].img) ax.drawImage(src, i * CW + ix, iy, iw, ih); else ax.drawImage(src, i * CW, 0, CW, CH);
    let im = ax.getImageData(i * CW, 0, CW, CH);
    for (let row = 1; row < 4; row++) { im = soften(im, [2, 3, 7][row - 1]); ax.putImageData(im, i * CW, CH * row); }
    atlas.needsUpdate = true;
  }
  function soften(src, r) {                                    // three box blurs each way: close enough to a gaussian
    let a = Float32Array.from(src.data); const b = new Float32Array(a.length), out = new ImageData(CW, CH);
    for (let n = 0; n < 3; n++) for (const [st, len, os, lines] of [[4, CW, CW * 4, CH], [CW * 4, CH, 4, CW]]) {
      for (let l = 0; l < lines; l++) for (let c = 0; c < 3; c++) {
        const o = l * os + c, at = (k) => a[o + clamp(k, 0, len - 1) * st]; let sum = 0;
        for (let k = -r; k <= r; k++) sum += at(k);
        for (let k = 0; k < len; k++) { b[o + k * st] = sum / (2 * r + 1); sum += at(k + r + 1) - at(k - r); }
      }
      a = Float32Array.from(b);
    }
    for (let k = 0; k < a.length; k++) out.data[k] = k % 4 === 3 ? 255 : a[k];
    return out;
  }
  const SANS = '"Familjen Grotesk", sans-serif', SERIF = '"Newsreader", serif', INK = '#14120f';
  function lettering(p) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    if (p.img) {
      c.width = 1376; c.height = 116; g.fillStyle = INK; g.textBaseline = 'middle';
      g.font = `600 44px ${SANS}`; g.letterSpacing = '-0.5px'; g.fillText(p.host, 14, 58);
      g.font = `italic 500 47px ${SERIF}`; g.textAlign = 'right'; g.letterSpacing = '0px'; g.fillText(p.kindLabel, 1362, 58);
    } else {
      c.width = 1376; c.height = 968; g.fillStyle = INK; g.textBaseline = 'alphabetic';
      g.font = `600 330px ${SANS}`; g.letterSpacing = '-16px'; g.fillText('Your', 104, 400);
      g.font = `italic 400 350px ${SERIF}`; g.letterSpacing = '-12px'; g.fillText('project', 122, 700);
      g.font = `600 47px ${SANS}`; g.letterSpacing = '-0.5px'; g.fillText(p.host, 108, 880);
      g.font = `italic 500 49px ${SERIF}`; g.textAlign = 'right'; g.letterSpacing = '0px'; g.fillText(p.kindLabel, 1288, 880);
    }
    return c;
  }

  // ───────── the room, drawn small ─────────
  const quad = new THREE.PlaneGeometry(2, 2), flatCam = new THREE.Camera();
  const rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const vecs = () => Array.from({ length: SLOTS }, () => new THREE.Vector3());
  const room = new THREE.ShaderMaterial({ vertexShader: fullVert, fragmentShader: roomFrag, depthTest: false, depthWrite: false, uniforms: {
    uView: { value: new THREE.Vector2() }, uLens: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uDawn: { value: calm ? 1 : 0 },
    uWall: { value: 8.5 }, uArchTop: { value: 2.62 }, uPeriod: { value: 2.45 }, uPC: { value: vecs() }, uPR: { value: vecs() }, uPU: { value: vecs() }, uPN: { value: vecs() },
    uPS: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4()) }, uHalf: { value: new THREE.Vector2(W / 2, H / 2) }, uAtlas: { value: atlas }, uCells: { value: N } } });
  const blit = new THREE.ShaderMaterial({ vertexShader: fullVert, fragmentShader: blitFrag, depthTest: false, depthWrite: false, uniforms: { uBg: { value: rt.texture } } });
  const mk = (m) => { const s = new THREE.Scene(), q = new THREE.Mesh(quad, m); q.frustumCulled = false; s.add(q); return s; };
  const roomScene = mk(room), blitScene = mk(blit);

  // ───────── the panes ─────────
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60); camera.matrixAutoUpdate = true;
  const scene = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
  const panes = PROJECTS.map((p, i) => {
    const mat = new THREE.ShaderMaterial({ vertexShader: paneVert, fragmentShader: paneFrag, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: {
        uB: { value: new THREE.Vector3(W / 2, H / 2, T / 2) }, uRo: { value: new THREE.Vector3() }, uRot: { value: new THREE.Matrix3() }, uPad: { value: 0.01 }, uBlur: { value: 0 }, uPix: { value: 0.001 },
        uHaze: { value: 0 }, uImgOn: { value: 0 }, uClear: { value: p.img ? 0 : 1 }, uFade: { value: 1 }, uFocal: { value: 1 }, uRes: { value: new THREE.Vector2() },
        uImgC: { value: new THREE.Vector2(...IMG_C) }, uImgH: { value: new THREE.Vector2(...IMG_H) }, uLabC: { value: new THREE.Vector2(0, p.img ? -0.511 : 0) },
        uLabH: { value: new THREE.Vector2(p.img ? 0.785 : W / 2, p.img ? 0.0662 : H / 2) }, uImg: { value: dot }, uBg: { value: rt.texture }, uLab: { value: dot0() }, uTall: { value: dot },
        uTallMix: { value: 0 }, uScroll: { value: 0 }, uTexW: { value: 1280 }, uHover: { value: 0 } } });
    const mesh = new THREE.Mesh(box, mat); mesh.frustumCulled = false; scene.add(mesh);
    return { p, i, mesh, u: mat.uniforms, d: i, dv: 0, hov: 0, hv: 0, tx: 0, tvx: 0, ty: 0, tvy: 0, on: 0, loaded: false, rest: 0, tall: 0, scroll: 0, pose: {}, seed: i * 1.7 };
  });
  function dot0() { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; }

  // where a pane sits when it is d places away from the front: [x, y, z, yaw, pitch, roll, blur, haze]
  const KEYS = {
    side: { '-1': [0.55, 2.25, 1.5, -0.10, -0.75, 0.10, 0.09, 0], 0: [0, 0, 0, -0.17, 0.02, 0, 0, 0], 1: [1.72, 0.52, -2.3, -0.62, 0.05, 0.05, 0.050, 0.10],
      2: [0.15, 1.46, -4.3, 0.42, 0.06, -0.06, 0.085, 0.26], 3: [3.9, 1.75, -5.6, -0.5, 0.05, 0.05, 0.11, 0.42], 4: [-2.2, 2.4, -6.6, 0.4, 0, 0, 0.13, 0.62], 5: [1, 3.4, -7.4, 0, 0, 0, 0.14, 1] },
    stack: { '-1': [-2.1, -0.1, 1.5, 1.05, 0.05, 0.12, 0.10, 0], 0: [0, 0, 0, -0.10, 0.02, 0, 0, 0], 1: [0.98, 0.98, -2.3, -0.55, 0.06, 0.05, 0.050, 0.10],
      2: [-0.12, 1.72, -5.0, 0.42, 0.06, -0.06, 0.085, 0.34], 3: [1.5, 2.2, -5.8, -0.4, 0.05, 0.05, 0.11, 0.5], 4: [-0.6, 3.2, -6.8, 0.3, 0, 0, 0.13, 0.8], 5: [0, 3.8, -7.4, 0, 0, 0, 0.14, 1] },
  };
  const view = { side: true, D: 4.2, f: 900, yc: 0.765, camH: 1.3, camX: 0, px: 0, py: 0, w: 1, h: 1, cx: 0, cy: 0, sx: 0, sy: 0 };
  function poseAt(d, out) {
    const K = view.side ? KEYS.side : KEYS.stack; d = clamp(d, -1, 5);
    const a = Math.min(4, Math.floor(d)), t = d - a, A = K[a], B = K[a + 1], e = t * t * (3 - 2 * t), m = lerp(t, e, 0.55);
    const v = A.map((q, k) => lerp(q, B[k], m)), arc = Math.sin(Math.PI * t);
    if (a === 0 && !calm) { v[3] -= arc * 1.28; v[2] += arc * 0.75; v[0] += arc * (view.side ? -0.75 : 0.10); v[5] -= arc * 0.16; v[1] += arc * 0.05; }      // handed to you: swings edge-on, then opens
    if (a === -1 && !calm) { if (view.side) { v[5] -= arc * 0.05; v[2] += arc * 0.2; } else { v[3] += arc * 0.45; v[1] += arc * 0.18; v[5] += arc * 0.05; } }
    out.x = v[0]; out.y = view.yc + v[1]; out.z = v[2]; out.yaw = v[3]; out.pitch = v[4]; out.roll = v[5]; out.haze = v[7];
    out.blur = a <= 0 ? v[6] * smooth(0, 1, Math.abs(d)) * 1.0 : v[6];
    out.fade = d < -0.75 ? 1 - smooth(-0.75, -1, d) : d > 4 ? 1 - smooth(4, 5, d) : 1;
    return out;
  }

  // ───────── fit the front pane into the space the page leaves for it ─────────
  let dpr = 1, cap = 2, lag = 0, lagN = 0;
  function layout() {
    const w = innerWidth, h = innerHeight, side = w > h * 1.05; view.w = w; view.h = h; view.side = side;
    root.classList.toggle('side', side);
    const card = $('pfCard').getBoundingClientRect(), short = h < 500;
    let pw, cx, cy;
    if (side) {
      const left = card.right + (short ? 14 : 34), right = w - (short ? 20 : w * 0.055), top = short ? 22 : 112, bot = short ? 58 : 212;
      pw = Math.min(right - left, (h - top - bot) * W / H); cx = lerp(left + pw / 2, right - pw / 2, 0.55); cy = top + (h - top - bot) / 2;
      view.yc = 0.72; view.D = 4.2; view.camH = view.yc + 0.70; view.camX = -0.35; room.uniforms.uArchTop.value = 1.72;
    } else {
      const top = h < 620 ? 52 : 92, low = card.top - (h < 620 ? 26 : 62);
      pw = Math.min(w * 0.93, (low - top) * W / H, 760); cx = w / 2; cy = lerp(top + pw * H / W / 2, low - pw * H / W / 2, 0.45);
      view.yc = 0.765; view.D = 3.7; view.camH = view.yc + 0.46; view.camX = 0.10; room.uniforms.uArchTop.value = 2.62;
    }
    view.f = pw / W * (view.D - T / 2); view.sx = cx; view.sy = cy;
    dpr = Math.min(devicePixelRatio || 1, cap);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    const k = dpr > 1.4 ? 0.85 : 0.75; rt.setSize(Math.round(w * k), Math.round(h * k));
    room.uniforms.uView.value.set(w, h);
    wake();
  }
  function aim(cam, ox, oy) {                                    // a shift lens: the pane never keystones, however the camera moves
    const x = view.camX + ox, y = view.camH + oy, n = 0.1, f = view.f, w = view.w, h = view.h;
    const cx = view.sx + f * x / view.D, cy = view.sy - f * (y - view.yc) / view.D;
    cam.position.set(x, y, view.D); cam.updateMatrixWorld();
    cam.projectionMatrix.makePerspective(-cx * n / f, (w - cx) * n / f, cy * n / f, -(h - cy) * n / f, n, 60);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); view.cx = cx; view.cy = cy;
  }

  const restCam = new THREE.PerspectiveCamera(), mtx = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), tmp = {};
  function rectOf(i) {                                           // the resting box, without the idle drift
    const s = poseAt(i - pager.pos, tmp); if (s.fade < 0.3) return null;
    const cx = view.cx, cy = view.cy; aim(restCam, 0, 0); view.cx = cx; view.cy = cy;
    mtx.compose(v3.set(s.x, s.y, s.z), qt.setFromEuler(eu.set(s.pitch, s.yaw, s.roll, 'YXZ')), one);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let c = 0; c < 8; c++) {
      v3.set(c & 1 ? W / 2 : -W / 2, c & 2 ? H / 2 : -H / 2, c & 4 ? T / 2 : -T / 2).applyMatrix4(mtx);
      if (v3.z > view.D - 0.2) return null;
      v3.project(restCam); const px = (v3.x + 1) / 2 * view.w, py = (1 - v3.y) / 2 * view.h;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    if (x1 < 0 || y1 < 0 || x0 > view.w || y0 > view.h) return null;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  const inv = new THREE.Matrix4(), ra = new THREE.Vector3(), rb = new THREE.Vector3();
  function hitPane(o, x, y) {
    inv.copy(o.mesh.matrixWorld).invert();
    ra.copy(camera.position).applyMatrix4(inv);
    rb.set((x - view.cx) / view.f, -(y - view.cy) / view.f, -1).add(camera.position).applyMatrix4(inv).sub(ra);
    if (Math.abs(rb.z) < 1e-5) return null; const t = (T / 2 - ra.z) / rb.z; if (t < 0) return null;
    const lx = ra.x + rb.x * t, ly = ra.y + rb.y * t;
    return Math.abs(lx) < W / 2 && Math.abs(ly) < H / 2 ? { t, lx: lx / (W / 2), ly: ly / (H / 2) } : null;
  }
  function pick(x, y) {
    let best = -1, bt = 1e9;
    for (const o of panes) { if (!o.mesh.visible || o.pose.fade < 0.3) continue; const k = hitPane(o, x, y); if (k && k.t < bt) { bt = k.t; best = o.i; } }
    return best;
  }

  // ───────── mouse ─────────
  let hover = -1, mx = -1, my = -1, mouseIn = false, hoverSince = 0;
  const tip = $('tip');
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mx = e.clientX; my = e.clientY; mouseIn = e.target === canvas; wake();
  });
  root.addEventListener('pointerleave', () => { mouseIn = false; wake(); });
  function hoverCheck(now) {
    const i = mouseIn && Math.abs(pager.velocity) < 0.6 ? pick(mx, my) : -1;
    if (i !== hover) {
      hover = i; hoverSince = now; canvas.style.cursor = i >= 0 ? 'pointer' : '';
      if (i >= 0) {
        const p = PROJECTS[i], r = rectOf(i);
        $('tipKind').textContent = p.kindLabel; $('tipName').textContent = p.name; $('tipLine').textContent = p.blurb;
        $('tipDo').textContent = i === pager.active ? (p.cta || 'Open site') : 'Bring forward'; loadTall(i);
        if (r) {
          const tw = tip.offsetWidth, th = tip.offsetHeight;
          tip.style.left = clamp(r.x + r.w / 2 - tw / 2, 16, view.w - tw - 16) + 'px';
          tip.style.top = Math.max(14, r.y - th - (i === pager.active ? 34 : 14)) + 'px';
        }
      }
      tip.classList.toggle('on', i >= 0);
    }
  }

  // ───────── card ─────────
  function fillCard(i, prev) {
    const p = PROJECTS[i], card = $('pfCard');
    $('pfKind').textContent = p.kindLabel; $('pfKind').dataset.kind = p.kind; $('pfSector').textContent = p.sector;
    $('pfName').textContent = p.name; $('pfBlurb').textContent = p.blurb; $('pfMeta').textContent = p.img ? p.meta : '';
    $('pfOpen').href = p.url; $('pfOpenText').textContent = p.cta || 'Open site';
    $('pfPrev').disabled = i === 0; $('pfNext').disabled = i === LAST;
    card.classList.toggle('cta', !p.img);
    $('track').style.setProperty('--i', i);
    if (prev !== undefined) { card.classList.remove('in-a', 'in-b'); void card.offsetWidth; card.classList.add(i > prev ? 'in-a' : 'in-b'); }
    tip.classList.remove('on'); hover = -1;
  }
  $('pfPrev').addEventListener('click', () => pager.prev());
  $('pfNext').addEventListener('click', () => pager.next());

  // ───────── frame ─────────
  const spring = (o, x, v, target, w, z, dt) => { const a = -w * w * (o[x] - target) - 2 * z * w * o[v]; o[v] += a * dt; o[x] += o[v] * dt; };
  let raf = 0, last = 0, clock = 0, dawn = calm ? 1 : 0, introAt = -1, dawnGoal = 1;
  const order = panes.slice(), near = panes.slice(), m3 = new THREE.Matrix3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  function wake() { if (!raf && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else wake(); });

  function frame(now) {
    const dt = Math.min(last ? (now - last) / 1000 : 0.016, 0.05); last = now;
    if (!calm) clock += dt;
    // a slow phone gets a slightly softer picture instead of a slow one
    lag += (dt - lag) * 0.05; if (++lagN > 90 && dpr > 1.3 && lag > (cap > 1.5 ? 0.026 : 0.040)) { cap = cap > 1.5 ? 1.5 : 1.25; lagN = 0; layout(); }
    let moving = pager.update(dt);
    dawn += (dawnGoal - dawn) * (1 - Math.exp(-dt * 2.6)); room.uniforms.uDawn.value = dawn;
    hoverCheck(now);
    // the camera leans a little with the mouse; the lens shift keeps the front pane where it is
    const ox = mouseIn && !calm ? (mx / view.w - 0.5) * 0.34 : Math.sin(clock * 0.21) * (view.side ? 0.03 : 0.07), oy = mouseIn && !calm ? -(my / view.h - 0.5) * 0.16 : 0;
    const k = calm ? 1 : 1 - Math.exp(-dt * 3.2); view.px += ((calm ? 0 : ox) - view.px) * k; view.py += ((calm ? 0 : oy) - view.py) * k;
    aim(camera, view.px, view.py);
    room.uniforms.uLens.value.set(view.cx, view.cy, view.f); room.uniforms.uCam.value.copy(camera.position); room.uniforms.uTime.value = clock + 8;

    const sub = Math.max(1, Math.ceil(dt * 120)), h = dt / sub;
    for (const o of panes) {
      const goal = o.i - pager.pos + (introAt < 0 && !calm ? 0.8 : 0), isH = o.i === hover;
      const kpt = isH ? hitPane(o, mx, my) : null, gx = kpt && !calm ? -kpt.ly * 0.10 : 0, gy = kpt && !calm ? kpt.lx * 0.13 : 0;
      if (calm) { o.d = goal; o.hov = isH ? 1 : 0; } else for (let s = 0; s < sub; s++) {
        spring(o, 'd', 'dv', goal, pager.dragging ? 22 : 15 - Math.min(3, Math.abs(goal)) * 1.6, 0.68, h);
        spring(o, 'hov', 'hv', isH ? 1 : 0, 13, 0.52, h);
        spring(o, 'tx', 'tvx', gx, 9, 0.55, h); spring(o, 'ty', 'tvy', gy, 9, 0.55, h);
      }
      if (o.loaded && o.on < 1) { o.on = calm ? 1 : Math.min(1, o.on + dt * 1.5); moving = true; }
      const s = poseAt(o.d, o.pose);
      const idle = calm ? 0 : 1, c = clock + o.seed, q = o.hov, front = 1 - smooth(0, 1, Math.abs(o.d));
      o.mesh.position.set(s.x, s.y + Math.sin(c * 0.8) * 0.011 * idle + q * 0.035, s.z + q * lerp(0.42, 0.30, front));
      o.mesh.rotation.set(s.pitch + Math.sin(c * 0.53) * 0.014 * idle + o.tx, s.yaw + Math.sin(c * 0.37) * 0.050 * idle + o.ty + q * 0.10 * front, s.roll + Math.sin(c * 0.44) * 0.006 * idle, 'YXZ');
      o.mesh.updateMatrixWorld();
      o.mesh.visible = s.fade > 0.01;
      const u = o.u, blur = s.blur * (1 - q * 0.75);
      u.uBlur.value = blur < 0.0006 ? 0 : blur; u.uPad.value = blur * 1.05 + 0.012; u.uHaze.value = s.haze * (1 - q * 0.6); u.uFade.value = s.fade; u.uImgOn.value = o.on * o.on * (3 - 2 * o.on); u.uHover.value = q;
      u.uRo.value.copy(camera.position).applyMatrix4(inv.copy(o.mesh.matrixWorld).invert()); u.uRot.value.setFromMatrix4(o.mesh.matrixWorld);
      // hovering the front pane lets you look down the page inside the glass
      // on a phone nobody hovers: once the front pane has settled, the site drifts by itself, waits at the end and returns
      const still = pager.touch && !calm && o.p.img && o.i === pager.active && !pager.dragging && pager.pos === pager.target && Math.abs(o.d) < 0.02 && introAt > 0;
      o.rest = still ? o.rest + dt : 0; if (o.rest > 0.5) loadTall(o.i);
      if (o.scroll >= 1 && o.rest > 0) { o.hold = (o.hold || 0) + dt; if (o.hold > 1.8) { o.rest = -3; o.hold = 0; } }
      const look = !calm && o.tallOk && (pager.touch ? o.rest > 1.5 : isH && o.i === pager.active && now - hoverSince > 700);
      o.tall += ((look || o.scroll > 0.004 ? 1 : 0) - o.tall) * (1 - Math.exp(-dt * 9));
      if (look) { if (o.tall > 0.97) o.scroll = Math.min(1, o.scroll + dt * 0.07 * Math.min(1, (o.ramp = (o.ramp || 0) + dt))); } else { o.scroll += (0 - o.scroll) * (1 - Math.exp(-dt * (still ? 2.4 : 9))); o.ramp = 0; }
      u.uTallMix.value = o.tall < 0.004 ? 0 : o.tall; u.uScroll.value = o.scroll;
      if (calm && o.on < 1) moving = true;
    }
    // hand the nearest panes to the floor
    near.sort((a, b) => Math.abs(a.d) - Math.abs(b.d));
    for (let j = 0; j < SLOTS; j++) {
      const o = near[j], U = room.uniforms; o.mesh.matrixWorld.extractBasis(X, Y, Z);
      U.uPC.value[j].copy(o.mesh.position); U.uPR.value[j].copy(X); U.uPU.value[j].copy(Y); U.uPN.value[j].copy(Z);
      U.uPS.value[j].set(o.i, o.pose.fade * (1 - o.pose.haze), o.pose.blur, o.p.img ? 1 - o.on : 0.8);
    }
    order.sort((a, b) => a.mesh.position.z - b.mesh.position.z);
    order.forEach((o, j) => { o.mesh.renderOrder = j; });

    const vis = panes.map((o) => o.mesh.visible), far = (o) => o.d > 0.6;
    const pass = (test, rw, rh, f) => panes.forEach((o, j) => { o.mesh.visible = vis[j] && test(o); o.u.uRes.value.set(rw, rh); o.u.uPix.value = 1 / f; o.u.uFocal.value = f; });
    // 1. room and distant panes, small    2. that picture, full screen    3. near panes at full sharpness, refracting it
    renderer.setRenderTarget(rt); renderer.render(roomScene, flatCam);
    const small = rt.width / view.w; blitScene.visible = true;
    pass(far, rt.width, rt.height, view.f * small);
    setBg(null); if (panes.some((o) => o.mesh.visible)) renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(blitScene, flatCam);
    pass((o) => !far(o), canvas.width, canvas.height, view.f * dpr); setBg(rt.texture); renderer.render(scene, camera);
    panes.forEach((o, j) => { o.mesh.visible = vis[j]; });

    const busy = moving || dawn < 0.998 || panes.some((o) => Math.abs(o.hv) > 0.002 || o.on > 0 && o.on < 1);
    raf = !calm || busy ? requestAnimationFrame(frame) : 0;
  }
  function setBg(t) { for (const o of panes) o.u.uBg.value = t || dot; }   // a pane being drawn into the small picture cannot read it

  // ───────── loading: glass first, then the sites develop inside it ─────────
  const loader = new THREE.TextureLoader();
  function prep(t) { t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }
  const decoded = (t) => (t.image.decode ? t.image.decode().catch(() => {}) : Promise.resolve());   // decode off the main path, then upload
  // after the phone drops and returns the graphics context, begin again from the top of the site and give it a moment
  canvas.addEventListener('webglcontextrestored', () => { for (const o of panes) { o.rest = -3; o.scroll = o.tall = o.ramp = o.hold = 0; } wake(); });
  function loadPane(o) {
    return new Promise((res) => {
      if (!o.p.img) { o.loaded = true; return res(); }
      loader.load(pager.touch ? o.p.img.heroSmall : o.p.img.hero, async (t) => {
        await decoded(t); prep(t); renderer.initTexture(t); o.u.uImg.value = t; o.u.uTexW.value = t.image.width; toAtlas(o.i, t.image); o.loaded = true; wake(); res();
      }, undefined, () => res());
    });
  }
  function loadTall(i) {
    const o = panes[i]; if (!o.p.img || o.tallAsked || (navigator.connection && navigator.connection.saveData)) return; o.tallAsked = true;
    loader.load(o.p.img.tall, async (t) => { await decoded(t); prep(t); renderer.initTexture(t); o.u.uTall.value = t; o.tallOk = true; });
  }
  const api = window.__pf = { ready: false, pager, rectOf, pick, get hover() { return hover; } };
  fillCard(0); layout(); addEventListener('resize', layout);
  wake();
  const fonts = Promise.race([Promise.all([document.fonts.load(`600 40px ${SANS}`, 'Your'), document.fonts.load(`italic 500 40px ${SERIF}`, 'project')]).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
  fonts.then(() => {
    panes.forEach((o) => { const c = lettering(o.p), t = prep(new THREE.CanvasTexture(c)); o.u.uLab.value = t; if (!o.p.img) { ax.fillStyle = '#f7f3ea'; ax.fillRect(o.i * CW, 0, CW, CH); ax.strokeStyle = '#FFB020'; ax.lineWidth = 3; ax.strokeRect(o.i * CW + 3, 3, CW - 6, CH - 6); toAtlas(o.i, c); } });
    layout();
  });
  loadPane(panes[0]).then(() => {
    introAt = performance.now(); root.classList.add('ready');
    requestAnimationFrame(() => requestAnimationFrame(() => { api.ready = true; }));
    panes.slice(1).reduce((q, o) => q.then(() => loadPane(o)), Promise.resolve());
  });
}
