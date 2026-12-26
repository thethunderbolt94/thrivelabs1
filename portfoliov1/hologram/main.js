import { PROJECTS, STUDIO } from '../shared/projects.js';
import { createPager } from '../shared/pager.js';

const $ = (id) => document.getElementById(id);
const N = PROJECTS.length;
const two = (n) => String(n).padStart(2, '0');

$('line').textContent = STUDIO.line;
$('pfList').innerHTML = PROJECTS.map((p) => `<a href="${p.url}">${p.img ? `<img alt="" loading="lazy" width="1280" height="800" data-src="${p.img.heroSmall}">` : ''}
  <span class="k">${p.kindLabel}</span><span class="n">${p.name}</span><span>${p.blurb}</span></a>`).join('');

start().catch((err) => {                       // no WebGL (or it failed): the list becomes the page
  console.warn('Showing the plain list:', err && err.message);
  document.documentElement.classList.add('nogl');
  document.querySelectorAll('#pfList img').forEach((im) => { im.src = im.dataset.src; });
});

async function start() {
  const canvas = $('gl');
  // multisampling was three quarters of the frame cost at phone pixel densities, and the shaders soften their own edges: desktop only
  const smooth = !matchMedia('(hover: none) and (pointer: coarse)').matches;
  const gl = canvas.getContext('webgl2', { antialias: smooth, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL is not available');
  const THREE = await import('three');
  const S = await import('./shaders.js');
  THREE.ColorManagement.enabled = false;
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: smooth });
  renderer.setClearColor(0x0a0500, 1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;      // shaders already write display colour

  const W = 2, H = W / 1.6, DIST = 5.6;                         // the hologram, in world units, and how far away we stand
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 40);
  const pager = createPager({ count: N, stiffness: 6.2, onChange, onWake: wake, onTap });
  const calm = pager.reduced, phone = pager.touch;

  // ── pictures ──
  const blank = new THREE.DataTexture(new Uint8Array([46, 24, 6, 255]), 1, 1); blank.needsUpdate = true;
  const tex = PROJECTS.map(() => blank), load = PROJECTS.map(() => 0);
  function finish(t) { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; }
  const fetchPic = (i) => new THREE.TextureLoader().loadAsync(phone ? PROJECTS[i].img.heroSmall : PROJECTS[i].img.hero)
    .then((t) => { tex[i] = finish(t); renderer.initTexture(t); wake(); });

  // ── the words of the last stop, drawn once and then sampled for grain positions ──
  const words = document.createElement('canvas'); words.width = 1024; words.height = 640;
  function drawWords() {
    const c = words.getContext('2d', { willReadFrequently: true }); c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 640);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const fit = (s, y) => { let px = 220; do { px -= 2; c.font = `800 ${px}px Orbitron, Eurostile, sans-serif`; } while (c.measureText(s).width > 860); c.fillText(s, 512, y); };
    fit('YOUR', 228); fit('PROJECT', 448);
  }

  // ── grains ──
  const GX = phone ? 232 : 384, GY = Math.round(GX / 1.6), COUNT = GX * GY;
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const perm = new Uint32Array(COUNT), perm2 = new Uint32Array(COUNT);
  for (let i = 0; i < COUNT; i++) perm[i] = perm2[i] = i;
  for (const p of [perm, perm2]) for (let i = COUNT - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
  const c0 = new Float32Array(COUNT * 3), c1 = new Float32Array(COUNT * 2), cT = new Float32Array(COUNT * 2), sd = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) {
    const a = perm[i], b = perm2[i];
    c0[i * 3] = (a % GX + 0.5) / GX; c0[i * 3 + 1] = (Math.floor(a / GX) + 0.5) / GY;
    c1[i * 2] = (b % GX + 0.5) / GX; c1[i * 2 + 1] = (Math.floor(b / GX) + 0.5) / GY;
    for (let k = 0; k < 4; k++) sd[i * 4 + k] = rnd();
  }
  function sampleWords() {
    drawWords();
    const d = words.getContext('2d').getImageData(0, 0, 1024, 640).data, on = [];
    for (let y = 0; y < 640; y += 2) for (let x = 0; x < 1024; x += 2) if (d[(y * 1024 + x) * 4] > 128) on.push(x, y);
    const n = on.length / 2;
    for (let i = 0; i < COUNT; i++) {
      if (sd[i * 4] < 0.025) { cT[i * 2] = rnd(); cT[i * 2 + 1] = rnd(); continue; }     // a little loose dust in the frame
      const k = Math.floor(rnd() * n); cT[i * 2] = (on[k * 2] + rnd() * 2) / 1024; cT[i * 2 + 1] = 1 - (on[k * 2 + 1] + rnd() * 2) / 640;
    }
    if (tex[N - 1] === blank) tex[N - 1] = new THREE.CanvasTexture(words);
    finish(tex[N - 1]); load[N - 1] = 1;
    if (gGeo.attributes.aText) gGeo.attributes.aText.needsUpdate = true;
  }
  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute('position', new THREE.BufferAttribute(c0, 3));
  gGeo.setAttribute('aCell1', new THREE.BufferAttribute(c1, 2));
  sampleWords();
  gGeo.setAttribute('aText', new THREE.BufferAttribute(cT, 2));
  gGeo.setAttribute('aSeed', new THREE.BufferAttribute(sd, 4));
  if (document.fonts) document.fonts.load('800 100px Orbitron', 'YOURPROJECT').then(sampleWords).catch(() => {});

  // ── shared uniforms ──
  const V2 = THREE.Vector2, u = {
    uTexA: { value: blank }, uTexB: { value: blank }, uLoadA: { value: 0 }, uLoadB: { value: 0 },
    uMode: { value: new V2(2, 0) }, uHome: { value: new V2(1, 0) }, uF: { value: 0 }, uVel: { value: 0 }, uTime: { value: 0 },
    uFloor: { value: 1 }, uSize: { value: new V2(W, H) }, uBend: { value: phone ? 0.02 : 0.07 }, uCell: { value: W / GX }, uPx: { value: 1 }, uDist: { value: DIST },
    uLod: { value: Math.max(0, Math.log2((phone ? 1280 : 2048) / GX) - 0.6) }, uHover: { value: 0 }, uPtr: { value: new V2(0.5, 0.5) }, uTile: { value: new THREE.Matrix4() },
    uGrid: { value: new V2(GX, GY) }, uPxW: { value: 0.002 }, uSoft: { value: calm ? 1 : 0 }, uKick: { value: 0 }, uPad: { value: new V2((W + 0.44) / W, (H + 0.44) / H) },
    uFly: { value: 1 }, uPower: { value: 1 }, uPulse: { value: 1 }, uRip: { value: new THREE.Vector4(99, 99, 99, 99) }, uTouch: { value: new THREE.Vector3(0, 9, 0) }, uFlat: { value: 0 },
    uWide: { value: phone ? 0.98 : 0.86 }, uGrain: { value: phone ? 1 : 1.35 }, uLodG: { value: phone ? 3.4 : 4.1 }, uBase: { value: 0.125 }, uLens: { value: 0.16 }, uStep: { value: 0.1 }, uEnv: { value: 0 },
  };
  const mat = (sh, extra) => new THREE.ShaderMaterial(Object.assign({
    vertexShader: sh.vertexShader, fragmentShader: sh.fragmentShader, uniforms: Object.assign({}, u, extra && extra.uniforms),
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor }, extra && extra.opts));
  const add = (obj, order, parent) => { obj.renderOrder = order; obj.frustumCulled = false; (parent || scene).add(obj); return obj; };

  // haze behind everything
  const haze = add(new THREE.Mesh(new THREE.PlaneGeometry(9, 6.4), mat(S.GLOW, { uniforms: { uPower: { value: 0.3 }, uTint: { value: new THREE.Vector3(1, 0.42, 0.06) } } })), 0);
  haze.position.set(0, -0.15, -2.4);

  // deck
  const step = phone ? 0.064 : 0.062, xr = phone ? 2.4 : 6.2, dots = [];
  u.uStep.value = step;
  for (let r = 0, z = -6.6; z < 2.7; z += step * 0.866, r++) for (let x = -xr; x <= xr; x += step) dots.push(x + (r % 2) * step / 2, 0, z);
  const dGeo = new THREE.BufferGeometry(); dGeo.setAttribute('position', new THREE.Float32BufferAttribute(dots, 3));
  add(new THREE.Points(dGeo, mat(S.DECK, { opts: { depthTest: true } })), 1);

  // projector: a stack of hexagonal plates
  const rig = new THREE.Group(); scene.add(rig);
  const plate = (r0, r1, h, y, stripe) => {
    const g = new THREE.CylinderGeometry(r0, r1, h, 6).toNonIndexed(); g.translate(0, y + h / 2, 0); g.computeVertexNormals();
    return add(new THREE.Mesh(g, mat(S.BODY, { uniforms: { uStripe: { value: stripe } }, opts: { transparent: false, depthWrite: true, depthTest: true, blending: THREE.NoBlending } })), 0.5, rig);
  };
  plate(0.315, 0.345, 0.035, 0, 0.02); plate(0.20, 0.225, 0.05, 0.035, 0.062); plate(0.10, 0.125, 0.04, 0.085, 0.108);
  const lens = add(new THREE.Mesh(new THREE.CircleGeometry(0.085, 6).rotateX(-Math.PI / 2).translate(0, 0.127, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 0.82) })), 3, rig);
  const flare = add(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.62), mat(S.GLOW, { uniforms: { uPower: { value: 0.8 }, uTint: { value: new THREE.Vector3(1, 0.62, 0.16) } } })), 3.5, rig);
  flare.position.set(0, 0.13, 0.05);

  // beam
  const layers = phone ? [-0.6, 0.6] : [-1, -0.33, 0.33, 1], bGeo = new THREE.BufferGeometry(), bUv = [], bL = [], bPos = [];
  for (const L of layers) for (let i = 0; i < 40; i++) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { bUv.push((i + x) / 40, y); bL.push(L); bPos.push(0, 0, 0); }
  bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3)); bGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bUv, 2)); bGeo.setAttribute('aLayer', new THREE.Float32BufferAttribute(bL, 1));
  add(new THREE.Mesh(bGeo, mat(S.BEAM, { opts: { side: THREE.DoubleSide } })), 4);

  // waiting projects: standing back on the deck, drawn in amber dots until it is their turn
  const ghosts = PROJECTS.map((p, i) => {
    const m = mat(S.GHOST, { opts: { side: THREE.DoubleSide }, uniforms: { uTex: { value: blank }, uAlpha: { value: 0 }, uLoad: { value: 0 }, uHot: { value: 0 }, uInv: { value: p.id === 'younme' ? 1 : 0 }, uGrid: { value: new V2(96, 60) } } });
    const mesh = add(new THREE.Mesh(new THREE.PlaneGeometry(W * 0.8, H * 0.8), m), 2); mesh.userData.index = i; mesh.visible = false; return mesh;
  });

  // hologram, grains, loose motes
  const tile = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 40, 1), mat({ vertexShader: S.TILE.vertexShader, fragmentShader: '#define SCANPX ' + (phone ? '5.' : '3.') + '\n#define SCANA ' + (phone ? '.034' : '.05') + '\n' + S.TILE.fragmentShader })), 5);
  const grains = add(new THREE.Points(gGeo, mat(S.GRAINS)), 6);
  const mN = phone ? 140 : 340, mS = new Float32Array(mN * 4); for (let i = 0; i < mS.length; i++) mS[i] = rnd();
  const mGeo = new THREE.BufferGeometry(); mGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mN * 3), 3)); mGeo.setAttribute('aSeed', new THREE.BufferAttribute(mS, 4));
  const motes = add(new THREE.Points(mGeo, mat(S.MOTES)), 4.5); motes.visible = !calm;

  // ── layout: pin the hologram to a box on screen, then hang the world around it ──
  let vw = 1, vh = 1, k = 1, box = { x: 0, y: 0, w: 1, h: 1 }, ratio = Math.min(devicePixelRatio, 2);
  function layout() {
    vw = innerWidth; vh = innerHeight;
    renderer.setPixelRatio(ratio); renderer.setSize(vw, vh, false);
    const card = $('pfCard').getBoundingClientRect(), side = card.left > vw * 0.4;
    let cx, cy, w, foot;
    if (side) {                                                 // phone held sideways
      const room = card.left - 28; w = Math.min(room * 0.86, (vh - 150) * 1.6); cx = 14 + room / 2; cy = 76 + w / 3.2; foot = vh - 34;
    } else if (vw >= 900) {
      const top = 138; w = Math.min(vw * 0.54, (card.top - top - Math.min(170, vh * 0.175)) * 1.6); cx = vw / 2; cy = top + w / 3.2; foot = card.top - 48;
    } else {
      const top = vh < 610 ? 72 : 78; const free = card.top - top;
      w = Math.min(vw * 0.89, (free - 58) * 1.6, 620); cx = vw / 2; foot = card.top - (vh < 610 ? 20 : 34);
      cy = top + w / 3.2 + Math.max(0, (free - w / 1.6 - 150) * 0.3);
    }
    box = { x: cx - w / 2, y: cy - w / 3.2, w, h: w / 1.6 };
    k = w / W;                                                  // css px per world unit on the hologram's plane
    u.uFloor.value = (foot - cy) / k; rig.position.y = -u.uFloor.value;
    u.uPx.value = k * ratio; u.uPxW.value = 1 / (k * ratio);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(vh / (2 * k * DIST))); camera.aspect = vw / vh;
    aim(0, 0);
    const tag = $('tag'); tag.style.width = w + 'px'; tag.style.transform = `translate(${box.x}px, ${box.y - (vw >= 900 ? 34 : 25)}px)`;
    wake();
  }
  let camX = 0, camY = 0;
  function aim(x, y) {                                          // off-axis: the hologram's plane stays put, depth does the moving
    camX = x; camY = y;
    camera.position.set(x, y, DIST);
    camera.setViewOffset(vw, vh, vw / 2 - (box.x + box.w / 2) - x * k, vh / 2 - (box.y + box.h / 2) + y * k, vw, vh);
    camera.updateMatrixWorld();
  }

  // ── what is under the pointer ──
  const ray = new THREE.Raycaster(), ndc = new V2(), v3 = new THREE.Vector3();
  function pick(x, y) {
    if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) return pager.active;
    ndc.set(x / vw * 2 - 1, 1 - y / vh * 2); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(ghosts.filter((g) => g.visible && g.userData.index !== pager.active), false)[0];
    return hit ? hit.object.userData.index : -1;
  }
  function rectOf(i) {
    if (i === pager.active) return { ...box };
    const m = ghosts[i]; if (!m || !m.visible) return null;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v3.set(sx * W * 0.4, sy * H * 0.4, 0).applyMatrix4(m.matrixWorld).project(camera);
      const px = (v3.x + 1) / 2 * vw, py = (1 - v3.y) / 2 * vh;
      x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py);
    }
    return x1 < 4 || y1 < 0 || x0 > vw - 4 || y0 > vh ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function onTap({ x, y }) { const i = pick(x, y); if (i === pager.active) $('pfOpen').click(); else if (i >= 0) pager.goTo(i); }

  let hover = -1; const mouse = { x: 0.5, y: 0.5, on: false }, soft = { x: 0, y: 0 };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true;
    setHover(e.target === canvas ? pick(e.clientX, e.clientY) : -1); wake();
  });
  document.documentElement.addEventListener('pointerleave', () => { mouse.on = false; setHover(-1); });
  function setHover(i) {
    if (i === hover) return; hover = i; canvas.style.cursor = i >= 0 ? 'pointer' : '';
    if (i >= 0) { const p = PROJECTS[i]; $('tipName').textContent = p.name; $('tipKind').textContent = p.kindLabel; $('tipLine').textContent = p.blurb; }
    $('tip').classList.toggle('on', i >= 0); $('tag').style.opacity = i === pager.active ? 0 : 1; wake();
  }
  function placeTip() {
    if (hover < 0) return;
    const r = rectOf(hover); if (!r) return;
    const front = hover === pager.active, right = hover > pager.active, tip = $('tip');
    const room = right ? vw - 24 - (box.x + box.w + 30) : box.x - 30 - 24;   // a waiting tile's note stays beside the hologram, never over it
    tip.style.maxWidth = (front ? box.w : Math.max(200, Math.min(330, room))) + 'px'; tip.classList.toggle('side', !front);
    const tw = tip.offsetWidth, th = tip.offsetHeight, mid = r.x + r.w / 2 - tw / 2;
    const x = front ? r.x - 12 : right ? Math.max(box.x + box.w + 30, Math.min(vw - tw - 24, mid)) : Math.max(24, Math.min(box.x - 30 - tw, mid));
    tip.style.transform = `translate(${x}px, ${r.y - th - (front ? 34 : 14)}px)`;
  }

  // ── the card ──
  $('track').innerHTML = PROJECTS.map(() => '<i></i>').join('');
  const ticks = [...$('track').children];
  const running = new Map(), GL = 'ABCDEFGHIKLNOPRSTUVXYZ0123456789/·-';
  function resolve(el, text, ms) {                              // readouts scramble, then settle left to right
    cancelAnimationFrame(running.get(el)); if (calm) { el.textContent = text; return; }
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / ms), done = Math.floor(p * text.length);
      el.textContent = p >= 1 ? text : text.slice(0, done) + [...text.slice(done, done + 7)].map((c) => c === ' ' ? ' ' : GL[Math.floor(Math.random() * GL.length)]).join('');
      if (p < 1) running.set(el, requestAnimationFrame(tick));
    };
    tick(t0);
  }
  function fill(i, quick) {
    const p = PROJECTS[i], ms = quick ? 1 : 480;
    resolve($('pfName'), p.name, ms); resolve($('tagHost'), p.host, ms); $('tagStop').textContent = `${two(i + 1)} / ${two(N)}`;
    $('pfKind').textContent = p.kindLabel; $('pfSector').replaceChildren(...p.sector.split(' · ').map((s, n) => Object.assign(document.createElement('span'), { textContent: (n ? '· ' : '') + s }))); $('pfBlurb').textContent = p.blurb; $('pfMeta').textContent = p.meta;
    $('stop').firstElementChild.textContent = two(i + 1); $('stop').lastElementChild.textContent = '/ ' + two(N);
    $('pfOpen').href = p.url; $('openText').textContent = p.cta || 'Open site';
    $('pfPrev').disabled = i === 0; $('pfNext').disabled = i === N - 1;
    if (!quick) $('say').textContent = `${p.name}. ${p.kindLabel}. ${p.blurb}`;
  }
  let jump = null;                                              // a leap over several stops is one single morph, not a stutter of six
  function onChange(i, prev) { fill(i); jump = Math.abs(i - prev) > 1 ? { from: prev, to: i } : null; landed = false; if (hover >= 0) setHover(-1); }
  $('pfPrev').addEventListener('click', () => pager.prev());
  $('pfNext').addEventListener('click', () => pager.next());

  // ── frames ──
  let raf = 0, last = 0, T = 0, intro = calm ? 1 : 0, landed = true, kick = 0, rip = 0, swing = 0, slow = 16, seen = 0, share = 1;
  const rips = [99, 99, 99], q = new THREE.Quaternion(), eu = new THREE.Euler(), sc = new THREE.Vector3(), po = new THREE.Vector3();
  const ripple = () => { rips[rip] = 0; rip = (rip + 1) % 3; kick = 1; };
  const ease = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-dt * r));
  function wake() { if (!raf && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
  document.addEventListener('visibilitychange', wake);

  function frame(now) {
    raf = 0; if (document.hidden) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016, rawDt = last ? now - last : 16; last = now;
    const moving = pager.update(dt), pos = pager.pos; if (!calm) T += dt;
    // which two stops are we between, and how far
    let a, b, f;
    if (!moving) jump = null;
    if (jump) { a = jump.from; b = jump.to; f = Math.min(1, Math.max(0, (pos - a) / (b - a))); }
    else { const c = Math.min(N - 1, Math.max(0, pos)); a = Math.min(N - 2, Math.floor(c)); b = a + 1; f = c - a; }
    for (const i of [a, b]) if (tex[i] !== blank && load[i] < 1) load[i] = calm ? 1 : Math.min(1, load[i] + dt * 3);
    let mA = PROJECTS[a].img ? 0 : 1, mB = PROJECTS[b].img ? 0 : 1, hA = a % 2, hB = b % 2;
    if (intro < 1) {                                            // first second: dust rises off the deck, turns in the beam until the picture is here, then lands
      const have = tex[0] !== blank; intro = have || intro < 0.44 ? Math.min(1, intro + dt * (intro < 0.44 ? 0.62 : 0.5)) : Math.min(0.5, intro + dt * 0.02);
      if (pos > 0.02) intro = 1; else { b = 0; mA = 2; mB = 0; hB = 0; f = intro; }
      if (intro >= 1) { ripple(); if (tex[0] !== blank) window.__pf.ready = true; }
    } else if (!window.__pf.ready && tex[0] !== blank) window.__pf.ready = true;
    u.uTexA.value = mA === 2 ? tex[b] : tex[a]; u.uTexB.value = tex[b]; u.uLoadA.value = load[a]; u.uLoadB.value = load[b];
    u.uMode.value.set(mA, mB); u.uHome.value.set(hA, hB); u.uF.value = f; u.uVel.value = calm ? 0 : pager.velocity; u.uTime.value = T;
    const env = Math.sin(Math.PI * f), words = (mA === 1 ? 1 - f : 0) + (mB === 1 ? f : 0); u.uEnv.value = env; u.uFlat.value = words;
    if (!landed && Math.abs(pos - pager.active) < 0.07) { landed = true; if (!calm) ripple(); }
    kick = ease(kick, 0, 3.2, dt); u.uKick.value = kick * (1 - words * .5);
    for (let i = 0; i < 3; i++) rips[i] += dt; u.uRip.value.set(rips[0], rips[1], rips[2], 0);
    u.uPower.value = calm ? 1 : 0.92 + 0.06 * Math.sin(T * 9.1) * Math.sin(T * 3.7) + env * 0.75 + kick * 0.5;
    u.uPulse.value = 0.95 + env * 0.55 + kick * 0.5; flare.material.uniforms.uPower.value = 0.55 + env * 0.35 + kick * 0.25; haze.material.uniforms.uPower.value = 0.24 + env * 0.1 + kick * 0.05;

    // camera: pointer on desktop, a slow drift on phones, and a swing on every move
    const mx = mouse.on ? mouse.x / vw * 2 - 1 : 0, my = mouse.on ? mouse.y / vh * 2 - 1 : 0;
    soft.x = ease(soft.x, mx, 4, dt); soft.y = ease(soft.y, my, 4, dt); swing = ease(swing, calm ? 0 : Math.max(-1, Math.min(1, pager.velocity * 0.55)), 6, dt);
    if (calm) aim(0, 0.3); else aim(soft.x * 0.42 + Math.sin(T * 0.31) * 0.1 + swing * 0.75, 0.3 - soft.y * 0.16 + Math.sin(T * 0.23) * 0.04 + env * 0.12);

    // the hologram: pops and leans under the pointer
    const over = hover === pager.active && intro >= 1; u.uHover.value = ease(u.uHover.value, over ? 1 : 0, 9, dt); const h = u.uHover.value;
    const tx = (mouse.x - box.x) / box.w, ty = 1 - (mouse.y - box.y) / box.h;
    if (over) u.uPtr.value.set(ease(u.uPtr.value.x, tx, 16, dt), ease(u.uPtr.value.y, ty, 16, dt));
    eu.set(-(u.uPtr.value.y - 0.5) * 0.13 * h, (u.uPtr.value.x - 0.5) * 0.2 * h + (calm ? 0 : Math.sin(T * 0.5) * 0.012), 0); q.setFromEuler(eu);
    po.set(0, 0.012 * h + (calm ? 0 : Math.sin(T * 0.8) * 0.004), 0.3 * h); sc.setScalar(1);
    tile.matrix.compose(po, q, sc); tile.matrixAutoUpdate = false; tile.matrixWorldNeedsUpdate = true; u.uTile.value.copy(tile.matrix);
    // deck swell under the pointer
    let zT = 0; if (mouse.on && !calm && hover < 0) { ndc.set(mouse.x / vw * 2 - 1, 1 - mouse.y / vh * 2); ray.setFromCamera(ndc, camera); const o = ray.ray.origin, d = ray.ray.direction;
      if (d.y < -0.02) { const t = (-u.uFloor.value - o.y) / d.y, X = o.x + d.x * t, Z = o.z + d.z * t; if (Z > -5) { zT = 1; const e = u.uTouch.value; e.x = ease(e.x, X, 10, dt); e.y = ease(e.y > 8 ? Z : e.y, Z, 10, dt); } } }
    u.uTouch.value.z = ease(u.uTouch.value.z, zT, 5, dt);

    // the ones waiting
    ghosts.forEach((g, i) => {
      let o = i - pos; if (jump) o = i === jump.to ? (1 - f) * Math.sign(jump.to - jump.from) : i === jump.from ? -f * Math.sign(jump.to - jump.from) : i - pos;
      const s = Math.sign(o), d = Math.abs(o), m = g.material.uniforms;
      let al = Math.min(1, Math.max(0, (d - 0.6) / 0.38)) * (d > 1 ? Math.max(0, 1 - (d - 1) * 0.62) : 1) * Math.min(1, intro * 1.6 - 0.6);
      g.visible = al > 0.02 && d < 2.6; if (!g.visible) return;
      const near = phone ? 1.8 : 1.98;
      g.position.set(s * (d < 1 ? near * d : near + (d - 1) * 1.55), -0.06 + (calm ? 0 : Math.sin(T * 0.7 + i * 2) * 0.02), -1.5 * Math.min(1, d) - Math.max(0, d - 1) * 1.5);
      g.rotation.y = -s * 0.5 * Math.min(1, d); m.uHot.value = ease(m.uHot.value, i === hover ? 1 : 0, 9, dt); g.scale.setScalar(1 + m.uHot.value * 0.05); g.position.z += m.uHot.value * 0.2;
      m.uTex.value = tex[i]; if (tex[i] !== blank && load[i] < 1) load[i] = Math.min(1, load[i] + dt * 2); m.uLoad.value = load[i]; m.uAlpha.value = al;
    });

    grains.visible = calm ? words > 0.5 : (f > 0.0005 && f < 0.9995) || words > 0 || h > 0.01; u.uFly.value = (f > 0.0005 && f < 0.9995) || words > 0 ? 1 : 0;
    ticks.forEach((t, i) => t.style.setProperty('--f', Math.min(1, Math.max(0, pos + 1 - i)).toFixed(3)));
    placeTip();
    renderer.render(scene, camera);
    if (!seen) document.documentElement.classList.add('lit');

    // if this device cannot keep up: fewer grains (each a little larger, so the cloud keeps its body) and fewer pixels
    if (++seen > 60 && rawDt < 100) {
      slow += (rawDt - slow) * 0.06;
      if (slow > 21 && (share > 0.5 || ratio > 1.25)) {
        share = Math.max(0.45, share - 0.2); gGeo.setDrawRange(0, Math.floor(COUNT * share)); u.uCell.value = W / GX / Math.sqrt(share);
        ratio = Math.max(1.25, ratio - 0.25); seen = 0; slow = 16; layout();
      }
    }
    if (!calm || moving || h > 0.01 && h < 0.99) { if (!raf) raf = requestAnimationFrame(frame); }
  }

  window.__pf = { ready: false, pager, rectOf, pick, get hover() { return hover; } };
  fill(0, true); layout(); addEventListener('resize', layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', wake);   // under reduced motion the loop sleeps at rest: draw again once the context is back
  await fetchPic(0);
  for (const i of [1, 2, 3, 4, 5]) await fetchPic(i).catch(() => {});
}
