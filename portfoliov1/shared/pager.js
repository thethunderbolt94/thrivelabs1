// pager.js — one tested input layer for every portfolio style.
// Wheel, touch swipes, keys and buttons all end up as "which project is in front".
// The scene only has to draw itself from pager.pos (a smooth number, 0 = first project).
//
//   const pager = createPager({ count: PROJECTS.length, onChange, onTap, onWake });
//   each frame:  const moving = pager.update(dtSeconds);  draw(pager.pos, pager.velocity)
//
// Behaviour that was hard-won on real phones, do not undo it:
//   - one swipe (any direction) moves exactly one project and always comes to rest ON a project
//   - the page itself never scrolls, so the browser's address bar never shifts the view
//   - a short nudge springs back; swiping past either end resists and stays
//   - one wheel push or trackpad flick moves exactly one project, however long its tail
export function createPager(options) {
  const o = Object.assign({
    count: 1,
    start: 0,
    surface: document.documentElement, // element that receives swipes, wheel and taps
    unitX: 0.8,                        // a sideways drag of 80% of the screen width = one project
    unitY: 0.36,                       // a vertical drag of 36% of the screen height = one project
    stiffness: 11,                     // spring speed after release; higher = snappier
    wheel: true,
    keys: true,
    mouseDrag: false,                  // let a mouse drag like a finger (desktop)
    ignore: 'a, button, input, select, textarea, [data-pager-ignore]', // drags and taps that start here are left alone
    onChange: null,                    // (active, previous) when the committed project changes
    onTap: null,                       // ({x, y, target, touch}) a tap or click that was not a drag and not on an ignored element
    onWake: null,                      // () input arrived; restart your frame loop if it sleeps
  }, options);

  const N = o.count, LAST = N - 1;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const touch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.toggle('touch', touch);

  let pos = clamp(o.start, 0, LAST), target = pos, active = pos, vel = 0;
  let drag = null, swallowUntil = 0;
  const wake = () => { if (o.onWake) o.onWake(); };

  function commit(i) {
    i = clamp(Math.round(i), 0, LAST);
    target = i;
    if (i !== active) { const prev = active; active = i; if (o.onChange) o.onChange(active, prev); }
    wake();
  }

  // ── frame update: returns true while anything is still moving ──
  // How long this device is really taking per frame (wall clock, not the clamped dt callers pass in). The wheel
  // handler needs it: on a struggling computer wheel events arrive at most once per frame, so the spacing that
  // means "the gesture paused" has to stretch with the frame time.
  let fLast = 0, frameMs = 0;
  function update(dt) {
    const fNow = performance.now(), fGap = fLast ? fNow - fLast : 1e9;
    if (fGap >= 4) {                                               // a page may call update() several times in one frame: count the frame once
      fLast = fNow;
      frameMs = fGap < 1500 ? Math.max(fGap, frameMs * 0.9) : frameMs * 0.5;   // a longer gap means the loop was asleep, not slow
    }
    dt = Math.min(Math.max(dt, 0), 0.05);
    if (dt === 0) return drag !== null || pos !== target;
    const before = pos;
    if (drag && drag.moving) {
      pos += (target - pos) * (1 - Math.exp(-dt / 0.045));       // follow the finger closely
      vel = (pos - before) / dt;
    } else {
      const w = reduced ? 40 : o.stiffness;                       // critically damped spring, no overshoot
      const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
      for (let s = 0; s < steps; s++) { vel += (-w * w * (pos - target) - 2 * w * vel) * h; pos += vel * h; }
    }
    const moving = (drag && drag.moving) || Math.abs(target - pos) > 0.0004 || Math.abs(vel) > 0.003;
    if (!moving) { pos = target; vel = 0; }
    return !!moving;
  }

  // ── touch (and optionally mouse) drag ──
  const ignored = (el) => !!(el && el.closest && el.closest(o.ignore));
  function onDown(e) {
    if (drag || (e.pointerType === 'mouse' && (!o.mouseDrag || e.button !== 0))) return;
    if (ignored(e.target)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), base: active, axis: null, moving: false, samples: [] };
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.axis) {
      if (Math.hypot(dx, dy) < 8) return;
      drag.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      drag.moving = true;
    }
    const along = drag.axis === 'x' ? dx : dy;
    const unit = drag.axis === 'x' ? o.unitX * window.innerWidth : o.unitY * window.innerHeight;
    let t = drag.base + clamp(-along / unit, -1, 1);              // left or up = next project
    if (t < 0) t *= 0.28; else if (t > LAST) t = LAST + (t - LAST) * 0.28;   // resistance past the ends
    target = t;
    const now = performance.now();
    drag.samples.push([now, along]);
    while (drag.samples.length > 2 && now - drag.samples[0][0] > 110) drag.samples.shift();
    wake();
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.moving) return;                                         // it was a tap: the click event reports it
    swallowUntil = performance.now() + 420;
    const s = d.samples, first = s[0], lastS = s[s.length - 1];
    const v = s.length > 1 && lastS[0] > first[0] ? -(lastS[1] - first[1]) / (lastS[0] - first[0]) : 0;  // px per ms, positive = next
    const moved = target - d.base;
    let dest = d.base;
    if (v > 0.3 || (moved > 0.3 && v > -0.15)) dest = d.base + 1;
    else if (v < -0.3 || (moved < -0.3 && v < 0.15)) dest = d.base - 1;
    commit(dest);
  }
  function onClick(e) {
    if (performance.now() < swallowUntil) { e.preventDefault(); e.stopPropagation(); return; }   // the tail of a drag
    if (ignored(e.target)) return;
    if (o.onTap) o.onTap({ x: e.clientX, y: e.clientY, target: e.target, touch: e.pointerType ? e.pointerType !== 'mouse' : touch });
  }

  // ── wheel: one push = one project ──
  let wAcc = 0, wLock = false, wLast = 0, wLow = 0, wStepAt = 0;
  function onWheel(e) {
    if (e.ctrlKey) return;                                         // pinch-zoom gesture
    if (ignored(e.target) && e.target.closest('[data-pager-ignore]')) return;
    e.preventDefault();
    let d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (e.deltaMode === 1) d *= 32; else if (e.deltaMode === 2) d *= window.innerHeight;
    // Use the time the input happened, not the time this handler got to run: on a busy device the page can stall for
    // longer than the pause limit, and the tail of one flick would then look like a fresh push.
    const now = e.timeStamp || performance.now(), a = Math.abs(d);
    const pause = Math.min(900, Math.max(170, frameMs * 4));       // 170 ms normally; longer when frames themselves are slow
    if (now - wLast > pause) { wLock = false; wAcc = 0; }          // a pause ends the gesture
    wLast = now;
    if (wLock) {                                                   // riding the tail of a flick that already moved one
      wLow = Math.min(wLow, a);
      if (a > wLow * 3 + 14 && now - wStepAt > 240) { wLock = false; wAcc = 0; } else return;   // a clearly new push
    }
    wAcc += d;
    if (Math.abs(wAcc) >= 40) { commit(active + (wAcc > 0 ? 1 : -1)); wLock = true; wLow = a; wStepAt = now; wAcc = 0; }
  }

  function onKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
    const onControl = tag === 'BUTTON' || tag === 'A';
    let dest = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !onControl)) dest = active + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') dest = active - 1;
    else if (e.key === 'Home') dest = 0;
    else if (e.key === 'End') dest = LAST;
    if (dest === null) return;
    e.preventDefault();
    commit(dest);
  }

  const s = o.surface;
  s.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  s.addEventListener('click', onClick);
  if (o.wheel) s.addEventListener('wheel', onWheel, { passive: false });
  if (o.keys) window.addEventListener('keydown', onKey);

  return {
    count: N, touch, reduced,
    get pos() { return pos; },            // smooth position, draw from this
    get target() { return target; },
    get active() { return active; },      // the committed project (whole number)
    get velocity() { return vel; },       // projects per second, signed: use for motion blur, bend, shear
    get dragging() { return !!(drag && drag.moving); },
    goTo: commit,
    next() { commit(active + 1); },
    prev() { commit(active - 1); },
    update,
    destroy() {
      s.removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
      s.removeEventListener('click', onClick); s.removeEventListener('wheel', onWheel); window.removeEventListener('keydown', onKey);
    },
  };
}
