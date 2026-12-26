// gallery.js — the room: seven slabs, one floor, one wall, and a camera on a dolly.
import * as THREE from 'three';
import { PROJECTS } from '../shared/projects.js';
import * as S from './shaders.js';

// where each phone capture has its headline (bottom edge, in screen-widths): the slab rests with it in view
const HEADLINE = { hunter: 1.46, nats: 1.42, thompson: 1.13, younme: 1.36 };
const N = PROJECTS.length, H = 2, WALL_Z = -3.6, CAM_Y = 1.12, LAMP = 16;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const damp = (cur, to, tau, dt) => cur + (to - cur) * (1 - Math.exp(-dt / tau));
const blackTex = () => { const t = new THREE.DataTexture(new Uint8Array([4, 4, 5, 255]), 1, 1); t.needsUpdate = true; return t; };

// one tiling texture with four independent soft noises: cheaper on a phone than computing noise per pixel
function noiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let ch = 0; ch < 4; ch++) {
    const acc = new Float32Array(size * size); let amp = 1, sum = 0;
    for (let cells = 5; cells <= 80; cells *= 2) {
      const g = Float32Array.from({ length: cells * cells }, rnd), k = cells / size;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const fx = x * k, fy = y * k, ix = fx | 0, iy = fy | 0; let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        const jx = (ix + 1) % cells, jy = (iy + 1) % cells;
        acc[y * size + x] += amp * ((g[iy * cells + ix] * (1 - u) + g[iy * cells + jx] * u) * (1 - v) + (g[jy * cells + ix] * (1 - u) + g[jy * cells + jx] * u) * v);
      }
      sum += amp; amp *= 0.55;
    }
    for (let i = 0; i < acc.length; i++) data[i * 4 + ch] = clamp(((acc[i] / sum) - 0.5) * 1.9 + 0.5, 0, 1) * 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// the floor as a grid with its rows packed around z = 0, where a slab meets the stone and the light changes fastest
function floorGrid() {
  const g = new THREE.PlaneGeometry(40, 1, 100, 48).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const row = Math.floor(i / 101) / 48 * 2 - 1, k = Math.sign(row) * Math.pow(Math.abs(row), 2.2); p.setZ(i, k < 0 ? k * -WALL_Z : k * 9); }
  g.computeBoundingSphere(); return g;
}

export function createGallery({ canvas, pager, serif, onFirstImage }) {
  const calm = pager.reduced;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !pager.touch, powerPreference: 'high-performance' });
  renderer.setClearColor(0x020203, 1);                        // (no browser antialiasing on touch: at 2x it costs up to a third of the frame and cannot be seen)
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const black = blackTex();

  // ── shared uniforms ──
  const lamps = new THREE.WebGLRenderTarget(N * LAMP, LAMP, { type: THREE.HalfFloatType, depthBuffer: false });
  const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const U = {
    uAtlas: { value: lamps.texture }, uNoise: { value: noiseTexture() }, uTime: { value: 0 }, uCount: { value: N }, uGrain: { value: 0 },
    uSlab: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, -1)) }, uSize: { value: new THREE.Vector2(2, H) },
  };
  const mat = (def, uniforms, extra) => new THREE.ShaderMaterial(Object.assign({ vertexShader: def.vert, fragmentShader: def.frag, uniforms: Object.assign({}, U, uniforms) }, extra));

  // ── the stage: everything the floor mirrors ──
  const stage = new THREE.Group(); scene.add(stage);
  const wallU = { uNums: { value: black }, uNum: { value: [new THREE.Vector4(0, -1, 0, 0), new THREE.Vector4(0, -1, 0, 0)] }, uNumBox: { value: new THREE.Vector3(3, 2.4, 1) }, uPanel: { value: 2.9 } };
  const wallMesh = new THREE.Mesh(new THREE.PlaneGeometry(40, 14, 80, 28), mat(S.wall, wallU));
  wallMesh.position.set(0, 7, WALL_Z); stage.add(wallMesh);

  const plane = new THREE.PlaneGeometry(1, 1), standing = plane.clone().translate(0, 0.5, 0), box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, -0.5), shoeBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const lampScene = new THREE.Scene(), lampCam = new THREE.OrthographicCamera(0, N, 1, 0, -1, 1);
  const slabs = PROJECTS.map((p, i) => {
    const page = { uTop: { value: black }, uTall: { value: black }, uTopH: { value: 1 }, uTallFrom: { value: 0.25 }, uScroll: { value: 0 }, uAspect: { value: 1 }, uPower: { value: 0 }, uWake: { value: 0 } };
    const own = Object.assign({ uIndex: { value: i }, uBlur: { value: 0 }, uHover: { value: 0 }, uOutline: { value: 0 }, uCaret: { value: 0 }, uSheen: { value: 0 }, uEye: { value: new THREE.Vector3(0, 1, 5) }, uMargin: { value: 0.03 }, uThick: { value: 0.2 },
      uCaretBox: { value: new THREE.Vector4() }, uAccent: { value: new THREE.Color(p.accent) } }, page);
    const group = new THREE.Group();
    const front = new THREE.Mesh(standing, mat(S.screen, own)); front.userData.index = i;
    const body = new THREE.Mesh(box, mat(S.side, { uIndex: own.uIndex })); body.position.z = -0.002;
    const glow = new THREE.Mesh(plane, mat(S.haze, { uIndex: own.uIndex, uReach: { value: 2.6 }, uGain: { value: 1 } }, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const shoe = new THREE.Mesh(shoeBox, mat(S.shoe, { uIndex: own.uIndex }));   // stays on the floor when the slab lifts
    glow.frustumCulled = false;
    group.add(front, body); stage.add(group, glow, shoe);
    const lamp = new THREE.Mesh(plane.clone().translate(0.5, 0.5, 0), new THREE.ShaderMaterial({ vertexShader: S.flatVert, fragmentShader: S.lampFrag, uniforms: Object.assign({ uMix: { value: 1 }, uAccent: own.uAccent }, page), transparent: true, depthTest: false }));
    lamp.position.x = i; lampScene.add(lamp);
    return { i, p, group, front, body, glow, shoe, lamp, u: own, hover: 0, boot: 0, on: 0, loaded: {}, scroll: { at: 0, t: 0, from: 0, to: 0, hold: true }, tiltX: 0 };
  });

  // ── the floor ──
  const floorU = { uMirror: { value: mirror.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uVel: { value: 0 }, uTile: { value: 2.2 },
    uRing: { value: Array.from({ length: 4 }, () => new THREE.Vector3(-1, 0, 1)) }, uRingAt: { value: Array.from({ length: 4 }, () => new THREE.Vector2()) } };
  const floorMesh = new THREE.Mesh(floorGrid(), mat(S.floor, floorU));
  scene.add(floorMesh);
  let ringNext = 0, dripAt = 4;
  function ring(x, z, strength, speed) { const k = ringNext++ % 4; floorU.uRing.value[k].set(0, strength, speed); floorU.uRingAt.value[k].set(x, z); }

  // ── lettering: numerals on the wall, and the face of the open slot ──
  function drawNumerals() {
    const cw = 512, ch = 400, c = document.createElement('canvas'); c.width = cw * N; c.height = ch;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, ch); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = '500 440px ' + serif;
    for (let i = 0; i < N; i++) {
      const s = '0' + (i + 1), m = g.measureText(s), k = Math.min(1, 480 / m.width);
      g.save(); g.translate(cw * (i + 0.5), ch - 40); g.scale(k, 1); g.fillText(s, 0, 0); g.restore();
    }
    const t = new THREE.CanvasTexture(c); t.anisotropy = aniso; if (wallU.uNums.value !== black) wallU.uNums.value.dispose(); wallU.uNums.value = t;
  }
  function drawOpenSlot() {
    const s = slabs[N - 1], asp = s.u.uAspect.value, w = 1024, h = Math.round(w * asp), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#d98a1c'); bg.addColorStop(0.45, '#ffb020'); bg.addColorStop(1, '#ffd98c'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const hot = g.createRadialGradient(w * 0.5, h * 1.02, 0, w * 0.5, h * 1.02, w * 0.85); hot.addColorStop(0, 'rgba(255,246,222,.95)'); hot.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = hot; g.fillRect(0, 0, w, h);
    g.fillStyle = '#231000'; g.textBaseline = 'alphabetic';
    let size = 250; g.font = '500 ' + size + 'px ' + serif; const m = Math.max(g.measureText('project').width, 1); size = Math.min(size * (w * 0.80) / m, h * 0.33); g.font = '500 ' + size + 'px ' + serif;
    const x = w * 0.075, y2 = h * 0.5 + size * (asp < 0.8 ? 0.72 : 0.50); g.fillText('Your', x, y2 - size * 0.90); g.fillText('project', x, y2);
    const tw = g.measureText('project').width;
    s.u.uCaretBox.value.set((x + tw + size * 0.10) / w, 1 - (y2 + size * 0.04) / h, size * 0.045 / w, size * 0.80 / h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
    if (s.u.uTop.value !== black) s.u.uTop.value.dispose();
    s.u.uTop.value = t; s.u.uTopH.value = asp; s.loaded.top = true;
  }

  // ── loading. First the slab in front, then the two beside it, then nothing until you walk. A slab whose picture has not
  //    arrived is simply still asleep, and wakes when it does, so nothing ever pops. On touch the rest of the page comes
  //    from img/*-rest.jpg: the shared tall strip without its first screen (already on show), at the size a phone can use. ──
  function fetchTex(url) {
    // decoded off the main thread, so a picture arriving never makes a move stutter
    const wrap = (im, flip) => { const t = new THREE.Texture(im); t.flipY = flip; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.needsUpdate = true; renderer.initTexture(t); return t; };
    const viaImage = () => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(wrap(im, true)); im.onerror = rej; im.src = url; });
    if (!window.createImageBitmap) return viaImage();
    return fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.blob(); }).then((b) => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none' })).then((im) => wrap(im, false)).catch(viaImage);
  }
  let setKey = '';
  const cache = new Map(), get = (url) => { if (!cache.has(url)) cache.set(url, fetchTex(url).catch((e) => { cache.delete(url); throw e; })); return cache.get(url); };
  const topUrl = (p) => setKey === 'phone' ? p.img.phone : pager.touch ? p.img.heroSmall : p.img.hero;
  async function loadTop(i) {
    const s = slabs[i], key = setKey; if (!s || !s.p.img || s.loaded.top || s.loaded.asked === key) return;
    s.loaded.asked = key;
    try { const t = await get(topUrl(s.p)); if (key !== setKey) return;
    s.u.uTop.value = t; s.u.uTopH.value = t.image.height / t.image.width; s.loaded.top = true; wake(); } catch (e) { s.loaded.asked = ''; throw e; }
  }
  async function loadTall(i) { const s = slabs[i]; if (!s || !s.p.img || s.loaded.tall) return; try { const small = pager.touch, t = await get(small ? new URL('./img/' + s.p.id + '-rest.jpg', import.meta.url).href : s.p.img.tall); s.u.uTall.value = t; s.u.uTallFrom.value = small ? 0 : 0.25; s.loaded.tall = true; } catch (e) { /* the hero alone still scrolls */ } }
  async function loadAll() {
    await loadTop(pager.active).catch(() => {}); if (onFirstImage) onFirstImage();
    opened = true; approach(pager.active, 0);
  }
  let opened = false;
  function approach(i, step) {                                    // called whenever you set off: the next one along is asked for early
    if (!opened) return;
    for (const k of [i, i + (step || 1), i - (step || 1), step ? i + 2 * step : i]) loadTop(k).catch(() => {});
  }

  // ── layout: a view camera. It stays level (uprights stay upright) and shifts the lens to place the slab. ──
  const layout = { asp: 1, W: 2, ppu: 100, D: 6, gap: 3, ox: 0, oy: 0, ratio: Math.min(devicePixelRatio || 1, 2) };
  function place(box, set) {                                      // box = where the front slab should stand, in CSS px
    const w = innerWidth, h = innerHeight;
    layout.asp = box.h / box.w; layout.W = H / layout.asp; layout.ppu = box.h / H;
    layout.D = set === 'phone' ? 5.0 : 6.2;
    const focal = layout.ppu * layout.D;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(h / 2 / focal)); camera.aspect = w / h; camera.near = 0.2;
    layout.ox = w / 2 - (box.x + box.w / 2); layout.oy = h / 2 - (box.y + box.h - CAM_Y * layout.ppu);
    camera.setViewOffset(w, h, layout.ox, layout.oy, w, h);
    layout.back = set === 'phone' ? 0.95 : 1.25; layout.turn = set === 'phone' ? 0.30 : 0.46;
    // neighbours: far enough apart that a slice (phone) or most (desktop) of each one shows
    const want = set === 'phone' ? w / 2 - 30 : box.w / 2 + Math.min(90, w * 0.05), k = layout.ppu * layout.D / (layout.D + layout.back);
    layout.gap = want / k + layout.W / 2 * Math.cos(layout.turn);
    U.uSize.value.set(layout.W, H);
    const wk = layout.ppu * layout.D / (layout.D - WALL_Z);        // px per unit on the back wall
    const nh = box.num.h / wk / 0.80, horizon = box.y + box.h - CAM_Y * layout.ppu;
    wallU.uNumBox.value.set(nh * 1.28, nh, CAM_Y - (box.num.y + box.num.h - horizon) / wk - nh * 0.10);
    layout.numX = box.num.dx / wk;
    const thick = set === 'phone' ? 0.22 : 0.36, margin = set === 'phone' ? 0.038 : 0.064;
    for (const s of slabs) { s.front.scale.set(layout.W, H, 1); s.body.scale.set(layout.W, H, thick); s.u.uThick.value = thick;
      s.u.uMargin.value = margin; s.u.uAspect.value = (H - 2 * margin) / (layout.W - 2 * margin); s.shoe.scale.set(layout.W + 0.05, set === 'phone' ? 0.034 : 0.042, thick + 0.10); }
    resizeBuffers(); drawOpenSlot();
    if (set !== setKey) { setKey = set; for (const s of slabs) if (s.p.img) { s.loaded.top = false; s.loaded.asked = ''; } loadAll(); }
    wake();
  }
  function resizeBuffers() {
    renderer.setPixelRatio(layout.ratio); renderer.setSize(innerWidth, innerHeight, false);
    renderer.getDrawingBufferSize(floorU.uRes.value);
    const k = 0.5; mirror.setSize(Math.round(innerWidth * k), Math.round(innerHeight * k));
  }

  // ── someone is browsing: pause, glide a little, pause, and back to the top ──
  function browse(s, dt, front) {
    const max = Math.max(0, s.u.uTopH.value + (s.loaded.tall ? 1.875 : 0) - s.u.uAspect.value), c = s.scroll;
    const rest = setKey === 'phone' && HEADLINE[s.p.id] ? Math.max(0, HEADLINE[s.p.id] - s.u.uAspect.value) : 0;
    if (!s.p.img || calm || c.key !== setKey) { c.at = s.p.img ? rest : 0; c.key = setKey; c.t = 0; c.hold = true; } else if (!front) { c.at = damp(c.at, rest, 0.16, dt); c.t = 0; c.hold = true; }
    else {
      if (s.boot < 1) return;                                     // wait for the light before starting to read
      c.t += dt; if (c.t > 0.9) loadTall(s.i);
      if (c.hold && c.t > (c.at <= rest + 0.01 ? 2.8 : 1.5)) { c.hold = false; c.t = 0; c.from = c.at; c.to = c.at > max - 0.02 ? rest : Math.min(max, c.at + layout.asp * 0.62); c.dur = 2.5; }
      else if (!c.hold) { const k = clamp(c.t / c.dur, 0, 1), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; c.at = c.from + (c.to - c.from) * e; if (k === 1) { c.hold = true; c.t = 0; } }
    }
    s.u.uScroll.value = c.at;
  }

  // ── pointer ──
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), v = new THREE.Vector3(), ptr = { x: 0, y: 0, cx: 0, cy: 0 };
  let hover = -1;
  function pick(x, y) {
    ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(slabs.map((s) => s.front), false)[0]; return hit ? hit.object.userData.index : -1;
  }
  function rectOf(i) {
    const m = slabs[i] && slabs[i].front; if (!m) return null; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [sx, sy] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      v.set(sx, sy, 0).applyMatrix4(m.matrixWorld).project(camera); if (v.z > 1) return null;
      const px = (v.x + 1) / 2 * innerWidth, py = (1 - v.y) / 2 * innerHeight; x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py);
    }
    return x1 < 0 || y1 < 0 || x0 > innerWidth || y0 > innerHeight ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  // ── one frame ──
  let slow = 0, dir = 0, time = 0, raf = 0, last = 0, skip = false, frames = 0, spent = 0, wasNear = -1, onFrame = null, still = 0;
  function pose(dt, moving) {
    const pos = pager.pos, vel = pager.velocity, near = Math.round(pos), off = Math.abs(pos - near);
    if (off < 0.16 && near !== wasNear) { if (wasNear >= 0 && !calm) ring(near * layout.gap, 0.25, 1.0, 1.35); wasNear = near; }
    if (Math.abs(vel) > 0.15) dir = damp(dir, Math.sign(vel), 0.05, dt);
    for (const s of slabs) {
      const d = s.i - pos, a = Math.abs(d), far = a < 1 ? smooth(0, 1, a) : 1 + (a - 1) * 0.55, isFront = a < 0.5, cta = !s.p.img;
      s.hover = damp(s.hover, s.i === hover ? 1 : 0, 0.11, dt);
      s.boot = s.loaded.top ? (calm ? 1 : Math.min(1, s.boot + dt / 0.9)) : 0;
      if (cta) s.on = calm ? (a < 0.4 ? 1 : 0) : a < 0.3 && !(moving && Math.abs(vel) > 1.6) ? Math.min(1, s.on + dt / 1.5) : Math.max(0, s.on - dt / 0.35);
      const g = s.group;
      g.position.set(s.i * layout.gap, 0.075 * s.hover, -layout.back * far + 0.22 * s.hover);
      g.rotation.y = -Math.sign(d) * layout.turn * Math.min(far, 1.2) + (isFront ? ptr.cx * 0.10 * s.hover : 0);
      g.scale.setScalar(1 + 0.035 * s.hover);
      g.visible = a < 2.6;
      const wakeUp = cta ? smooth(0.12, 1, s.on) : 1 - smooth(0.10 + 0.10 * Math.max(0, d * dir > 0 ? Math.abs(dir) : 0), 0.52 + 0.36 * (d * dir > 0 ? Math.abs(dir) : 0), a);   // the one you are walking towards wakes early
      const standby = cta ? 0 : 0.42 * (1 - smooth(1.25, 2.4, a));
      const surge = 1 + 0.35 * Math.sin(Math.PI * clamp(wakeUp, 0, 1)) * (moving || cta ? 1 : 0);
      const flick = cta && !calm && s.on > 0.02 && s.on < 0.34 ? (Math.sin(s.on * 95) > 0.1 ? 0.5 : 0.04) : 0;
      const b = smooth(0, 1, s.boot);
      s.u.uWake.value = Math.max(wakeUp * b, s.hover * 0.75 * (cta ? 0 : 1), flick);
      s.u.uPower.value = b * Math.max(standby + (1 - standby) * wakeUp * surge, flick, cta ? 0 : 0.34 * s.hover);
      s.u.uBlur.value = smooth(0.06, 0.9, a) * (1 - 0.75 * s.hover);
      s.u.uHover.value = s.hover;
      s.u.uOutline.value = cta ? (1 - wakeUp) * (0.30 + 0.7 * s.hover) * (1 - smooth(1.4, 2.4, a)) : 0;
      s.u.uCaret.value = cta ? (calm || (time * 1.1) % 1 < 0.55 ? smooth(0.7, 1, s.on) : 0) : 0;
      s.u.uSheen.value = 0.42 + d * 0.55 + ptr.cx * 0.12;
      s.lamp.material.uniforms.uMix.value = dt === 0 ? 1 : 1 - Math.exp(-2 * dt / 0.13);
      browse(s, dt, isFront && !moving);
    }
    // the four slabs around the camera light the room
    const base = Math.floor(pos) - 1;
    U.uSlab.value.forEach((q, k) => { const s = slabs[base + k]; if (s) q.set(s.group.position.x, s.group.position.z, s.group.rotation.y, s.i); else q.w = -1; });
    [Math.floor(pos), Math.floor(pos) + 1].forEach((i, k) => { const s = slabs[i], q = wallU.uNum.value[k]; if (s) q.set(i * layout.gap + layout.numX, i, 1 - smooth(0.05, 0.62, Math.abs(i - pos)), 0); else q.y = -1; });
    // the dolly: pulls back and swings a little through every move, and settles dead straight
    const swing = calm ? 0 : Math.sin(Math.PI * (pos - Math.floor(pos)));
    ptr.cx = damp(ptr.cx, calm ? 0 : ptr.x, 0.35, dt); ptr.cy = damp(ptr.cy, calm ? 0 : ptr.y, 0.35, dt);
    const lean = calm ? 0 : clamp(vel, -4, 4) * 0.012;
    camera.position.set(pos * layout.gap + ptr.cx * 0.22, CAM_Y + swing * 0.10 - ptr.cy * 0.05, layout.D + swing * 0.75);
    camera.rotation.set(0, -lean + ptr.cx * 0.022, -lean * 0.35);
    wallMesh.position.x = floorMesh.position.x = camera.position.x;
    floorU.uVel.value = clamp(vel, -5, 5) * (calm ? 0 : 1);
    let rippling = false;
    for (const r of floorU.uRing.value) if (r.x >= 0) { r.x += dt; rippling = true; if (r.x > 3.2) r.x = -1; }
    if (!calm) { dripAt -= dt; if (dripAt < 0) { dripAt = 3.5 + Math.random() * 3; ring(pos * layout.gap + (Math.random() - 0.5) * layout.W * 1.6, 0.6 + Math.random() * 1.4, 0.8, 0.75); } }
    return rippling;
  }
  // haze hangs behind every slab, on the line from the camera through its own screen, so it never fogs a neighbour
  const HAZE_Z = -2.45;
  function hang(flip) {
    const c = camera.position;
    for (const s of slabs) {
      const p = s.group.position, k = (c.z - HAZE_Z) / (c.z - p.z), g = s.glow; g.visible = s.group.visible && s.u.uPower.value > 0.002 && Math.abs(p.x - c.x) < layout.gap * 1.6;
      g.position.set(c.x + (p.x - c.x) * k, (c.y + (p.y - c.y) * k) * flip, HAZE_Z - s.i * 0.004); g.scale.setScalar(k * s.group.scale.x);
      const cs = Math.cos(s.group.rotation.y), sn = Math.sin(s.group.rotation.y), ex = c.x - p.x, ez = c.z - p.z;
      s.u.uEye.value.set(ex * cs - ez * sn, c.y * flip - p.y, ex * sn + ez * cs);
      const q = s.shoe; q.visible = s.group.visible; q.rotation.y = s.group.rotation.y; const back = 0.05 - q.scale.z / 2; q.position.set(p.x + sn * back, 0, p.z + cs * back);
    }
  }
  let lampTick = false;
  function draw() {
    scene.updateMatrixWorld(); camera.updateMatrixWorld();
    renderer.autoClear = false;
    if ((lampTick = !lampTick) || calm) { renderer.setRenderTarget(lamps); renderer.render(lampScene, lampCam); }      // light floods slowly: every other frame is enough
    renderer.autoClear = true;
    U.uGrain.value = 0; hang(-1); stage.scale.y = -1; floorMesh.visible = false; renderer.setRenderTarget(mirror); renderer.render(scene, camera);
    U.uGrain.value = 0.007; hang(1); stage.scale.y = 1; floorMesh.visible = true; renderer.setRenderTarget(null); renderer.render(scene, camera);
  }
  function wake() { still = 0; if (!raf && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = 0;
    const raw = last ? (now - last) / 1000 : 0.016, dt = Math.min(raw, 0.05); last = now;
    const moving = pager.update(dt);
    const gap = still > 1.2 && pager.touch;                       // at rest on a phone, half the frames are plenty
    still = moving ? 0 : still + dt;
    skip = gap ? !skip : false;
    const step = dt + (pose.owed || 0);
    if (skip) pose.owed = dt; else { pose.owed = 0; time += step; U.uTime.value = calm ? 0 : time; pose(step, moving); draw(); }
    if (onFrame) onFrame(moving);
    // a slow phone gets fewer pixels rather than fewer frames
    if (raw < 0.2 && time > 2.5) { frames++; spent += raw; if (frames >= 30) { const least = Math.min(1.25, devicePixelRatio || 1); slow = spent / frames > 0.022 ? slow + 1 : 0; if (slow > 1 && layout.ratio > least) { slow = 0; layout.ratio = Math.max(least, layout.ratio * 0.82); resizeBuffers(); } frames = 0; spent = 0; } }
    if (!document.hidden && !(calm && still > 1.5)) raf = requestAnimationFrame(frame);
  }
  // a phone short of memory can take the graphics context away. three.js rebuilds its buffers when it comes back; we put the
  // site back to its top, let the lights come up again, and restart the loop (it may have been asleep: reduced motion).
  canvas.addEventListener('webglcontextrestored', () => { for (const s of slabs) { s.boot = 0; s.scroll.key = ''; s.on = 0; } wake(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

  return {
    place, pick, rectOf, wake, renderer, approach,
    letter() { drawNumerals(); drawOpenSlot(); wake(); },
    set onFrame(f) { onFrame = f; },
    get hover() { return hover; }, set hover(i) { if (i !== hover) { hover = i; wake(); } },
    point(x, y) { ptr.x = x; ptr.y = y; wake(); },
  };
}
