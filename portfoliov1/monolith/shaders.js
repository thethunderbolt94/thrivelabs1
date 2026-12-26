// shaders.js — everything that is lit in the Night Gallery. No three.js lights: the only light source is the work.
//
// How the light works
//   1. Each slab's screen is drawn once more, tiny (16 x 16 px per slab), into a "light atlas".
//   2. Floor, wall and haze read that atlas as an area light, so the room is lit by what is actually on
//      the screen at that moment. When the site scrolls from a dark hero to a cream page, the room follows.
//   3. The atlas is blended in slowly, so light floods and fades instead of switching.

const COMMON = /* glsl */`
  #define SLOTS 4
  uniform sampler2D uAtlas, uNoise;
  uniform vec4 uSlab[SLOTS];      // x, z, yaw, index (index < 0 = empty)
  uniform vec2 uSize;             // slab width, height
  uniform float uTime, uCount, uGrain;
  vec3 lampAt(float idx, vec2 uv) {
    uv = clamp(uv, vec2(0.04), vec2(0.96));
    return texture2D(uAtlas, vec2((idx + uv.x) / uCount, uv.y)).rgb;
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
`;
// colour-space conversion, then a grain of noise so near-black gradients never band
const FINISH = /* glsl */`
  #include <colorspace_fragment>
  gl_FragColor.rgb += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * uGrain;
`;

const WORLD_VERT = /* glsl */`
  varying vec3 vWorld; varying vec2 vUv;
  void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
`;

// ── the site on the screen: the top capture (hero or phone), then the tall strip carrying on below it ──
const PAGE = /* glsl */`
  uniform sampler2D uTop, uTall;
  uniform float uTopH, uScroll, uAspect;      // all in screen-widths
  uniform float uTallFrom;                    // where the strip carries on: 0.25 for the full file, 0 for our cropped copy
  vec3 page(vec2 uv, float bias) {
    float y = uScroll + (1.0 - uv.y) * uAspect;
    vec3 a = texture2D(uTop, vec2(uv.x, 1.0 - y / uTopH), bias).rgb;
    vec3 b = texture2D(uTall, vec2(uv.x, 1.0 - (uTallFrom + (y - uTopH) / 1.875 * (1.0 - uTallFrom))), bias).rgb;
    return mix(a, b, step(uTopH, y));
  }
  uniform float uPower, uWake;                // brightness, and how far the picture has opened from its centre
  vec3 lit(vec3 c, vec2 uv) {
    float g = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(g) * vec3(0.72, 0.86, 1.1), c, 0.30 + 0.70 * uWake);        // a sleeping display loses its colour first
    c *= mix(clamp(g * 1.3 + 0.35, 0.0, 0.72), 1.0, smoothstep(0.0, 0.7, uWake));            // and its whites sink before its shape does
    float d = length((uv - 0.5) * vec2(1.0, 1.25));
    float open = smoothstep(0.0, 0.55, uWake * 1.45 - d);
    return c * (uPower * mix(0.32, 1.0, open));
  }
`;

export const lampFrag = /* glsl */`
  varying vec2 vUv; ${PAGE}
  uniform float uMix; uniform vec3 uAccent;
  void main() {                               // what the room receives: the real picture, a little richer, leaning to the project's accent
    vec3 c = page(vUv, 0.0); float g = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(g), c, 1.7), 0.0);
    float a = dot(uAccent, vec3(0.2126, 0.7152, 0.0722));
    c = mix(c, uAccent / max(a, 0.12) * (g * 0.60 + 0.04), 0.54);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, 1.4), 0.0);            // deep reds, not pinks
    gl_FragColor = vec4(lit(c, vUv), uMix);
  }
`;
export const flatVert = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export const screen = {
  vert: WORLD_VERT,
  frag: /* glsl */`
  varying vec3 vWorld; varying vec2 vUv;
  ${COMMON} ${PAGE}
  uniform float uIndex, uBlur, uHover, uOutline, uCaret, uSheen;
  uniform vec4 uCaretBox; uniform vec3 uAccent, uEye; uniform float uMargin, uThick;
  // The screen is laminated inside a block of clear glass. Around it, a polished margin: look through that margin and you
  // see the real far edge of the block, worked out by following the view ray (bent a little by the glass) to its back.
  vec3 glassEdge(vec2 m, float edge) {
    vec2 q = m - vec2(uSize.x * 0.5, 0.0);
    vec2 slope = (q - uEye.xy) / max(uEye.z, 0.1) * 0.72;                       // how far the ray drifts per unit of depth
    vec2 far = m + slope * uThick;
    vec2 over = max(max(-far, far - uSize), 0.0);                              // past the back face: the ray left through a side
    vec2 t = over / max(abs(slope * uThick), 1e-4); float depth = 1.0 - clamp(max(t.x, t.y), 0.0, 1.0);
    float side = step(0.0001, over.x + over.y);
    float back = min(min(far.x, uSize.x - far.x), min(far.y, uSize.y - far.y));
    vec2 uv = m / uSize;
    vec3 near_ = lampAt(uIndex, uv), room = lampAt(uIndex, mix(uv, vec2(0.5), 0.5));
    float streak = 0.75 + 0.5 * texture2D(uNoise, vec2(uv.x * 0.9 + uv.y * 1.3, 0.21)).r;
    vec3 c = room * 0.13 * streak;                                            // clear glass: a dim look at the room behind
    c = mix(c, near_ * (0.045 + 0.26 * depth * depth * depth) * streak, side);           // the cut side carries the screen's light like fibre
    c += near_ * 0.62 * smoothstep(0.0075, 0.0, abs(back));                     // the far edge
    float upper = 0.55 + 0.9 * smoothstep(0.55, 1.0, uv.y);
    c += (near_ * 0.95 + 0.020) * upper * smoothstep(0.0095, 0.002, edge);        // the near bevel, brightest along the top
    c += room * 0.20 * smoothstep(0.0045, 0.0, abs(edge - 0.014));              // and the fine return of its inner facet
    return c;
  }
  void main() {
    vec2 m = vUv * uSize;                                   // position on the glass in world units
    float edge = min(min(m.x, uSize.x - m.x), min(m.y, uSize.y - m.y));
    float bez = uMargin;
    vec2 uv = clamp((m - bez) / (uSize - 2.0 * bez), 0.0, 1.0);
    vec3 c;
    if (uBlur > 0.02) {                                     // out of focus: a small disc of taps over a softer mip
      c = vec3(0.0); float r = uBlur * 0.017;
      for (int i = 0; i < 7; i++) { float a = float(i) * 2.39996; float q = sqrt((float(i) + 0.5) / 7.0);
        c += page(clamp(uv + vec2(cos(a), sin(a) * uSize.x / uSize.y) * q * r, 0.0, 1.0), uBlur * 2.0); }
      c /= 7.0;
    } else c = page(uv, -0.35);
    c = lit(c, uv);
    if (uCaret > 0.0) { vec2 k = step(uCaretBox.xy, uv) * step(uv, uCaretBox.xy + uCaretBox.zw); c = mix(c, vec3(0.045, 0.012, 0.0), k.x * k.y * uCaret); }
    float on = smoothstep(bez - 0.004, bez + 0.004 + uBlur * 0.02, edge);
    vec3 col = on > 0.999 ? c : mix(glassEdge(m, edge) * (1.0 - uBlur * 0.35) + 0.003, c, on);
    col *= 1.0 - 0.8 * smoothstep(0.006, 0.0, abs(edge - bez + 0.003)) * (1.0 - uBlur);       // a hair of shadow where screen meets glass
    // polished glass: a long soft reflection sliding over the face, strongest where the picture is dark
    float s = vUv.x * 0.8 + vUv.y * 0.55 - uSheen;
    float band = smoothstep(0.0, 0.16, s) * smoothstep(0.50, 0.16, s);
    col += band * 0.010 * vec3(0.8, 0.9, 1.0) * (1.0 - uBlur * 0.6);
    col += smoothstep(0.011, 0.0, edge) * uHover * lampAt(uIndex, uv) * 0.6;
    // the open slot is found by its outline before it is lit
    float line = smoothstep(0.010, 0.0, abs(edge - bez - 0.028)) + 0.16 * exp(-abs(edge - bez - 0.028) * 26.0);
    col += uOutline * line * uAccent;
    gl_FragColor = vec4(col, 1.0);
    ${FINISH}
  }`,
};

export const side = {
  vert: WORLD_VERT,
  frag: /* glsl */`
  varying vec3 vWorld; varying vec2 vUv; ${COMMON}
  uniform float uIndex;
  void main() {
    vec3 c = lampAt(uIndex, vec2(0.5, vWorld.y / uSize.y)) * (0.10 + 0.55 * pow(vUv.x, 6.0) + 0.55 * pow(1.0 - vUv.x, 6.0)) + 0.004;
    gl_FragColor = vec4(c, 1.0); ${FINISH}
  }`,
};

// the shoe: a low blackened-metal channel each slab stands in, with a line of light where glass meets metal
export const shoe = {
  vert: /* glsl */`varying vec3 vP, vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  frag: /* glsl */`
  varying vec3 vP, vN; ${COMMON}
  uniform float uIndex;
  void main() {
    vec3 l = lampAt(uIndex, vec2(vP.x + 0.5, 0.12)); float ends = smoothstep(0.5, 0.47, abs(vP.x));
    vec3 c = vec3(0.004) + l * (0.018 + 0.05 * vP.y);
    c += l * (0.9 * smoothstep(0.80, 0.97, vP.y) * ends) * step(0.5, vN.z);                // the lit lip
    c += l * 0.55 * step(0.5, vN.y) * ends;
    c += (l * 0.10 + 0.004) * smoothstep(0.16, 0.0, vP.y) * step(0.5, vN.z);               // floor light returning underneath
    gl_FragColor = vec4(c, 1.0); ${FINISH}
  }`,
};

// ── haze around each screen: glow taken from the nearest edge of the picture, broken into slow shafts ──
export const haze = {
  vert: /* glsl */`varying vec2 vP; uniform vec2 uSize; uniform float uReach;
    void main() { vP = position.xy * (uSize + 2.0 * uReach) + vec2(0.0, uSize.y * 0.5); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 0.0, 1.0); }`,
  frag: /* glsl */`
  varying vec2 vP; ${COMMON}
  uniform float uIndex, uReach, uGain;
  void main() {
    vec2 half_ = uSize * 0.5, q = vP - vec2(0.0, half_.y);
    vec2 o = max(abs(q) - half_, 0.0); float d = length(o);
    vec2 uv = q / uSize + 0.5;
    vec3 c = (lampAt(uIndex, uv) * 2.0 + lampAt(uIndex, mix(uv, vec2(0.5), 0.55))) / 3.0;
    float ang = atan(q.y, q.x);
    float ray = texture2D(uNoise, vec2(ang * 0.55, uTime * 0.006 + uIndex * 0.31)).r * 0.6 + texture2D(uNoise, vec2(ang * 1.7, 0.4 - uTime * 0.009)).g * 0.4;
    float mist = texture2D(uNoise, q * 0.11 + vec2(uTime * 0.008, -uTime * 0.004)).b;
    float shaft = mix(1.0, 0.45 + 1.1 * smoothstep(0.3, 0.72, ray), smoothstep(0.05, 0.9, d));
    float f = 0.34 * exp(-d * 8.0) + 0.125 * exp(-d * 1.9) * shaft * (0.35 + 1.3 * mist);
    f *= smoothstep(uReach, uReach * 0.35, d) * smoothstep(0.28, 1.4, vP.y);      // thins out before it meets the floor
    gl_FragColor = vec4(c * f * uGain, 1.0); ${FINISH}
  }`,
};

// The light on the wall and the floor is smooth, so it is worked out at the corners of a fine grid instead of at every
// pixel. That is most of the difference between a phone that glides and a phone that stutters.
export const wall = {
  vert: /* glsl */`
  varying vec3 vWorld, vLight; ${COMMON}
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; vec2 p = vec2(w.x, abs(w.y)); vec3 L = vec3(0.0);
    for (int i = 0; i < SLOTS; i++) {
      vec4 s = uSlab[i]; if (s.w < 0.0) continue;
      vec2 q = p - vec2(s.x, uSize.y * 0.5), h = uSize * 0.5;
      vec2 o = max(abs(q) - h * 0.55, 0.0); float dz = s.y - w.z;
      float r2 = dot(o, o) + dz * dz * 0.42;
      vec3 c = lampAt(s.w, vec2(0.5) + q / uSize * 0.22) * 0.6 + lampAt(s.w, vec2(0.5, 0.75)) * 0.4;
      L += c * (0.98 / (r2 * r2 + 0.62));
    }
    vLight = L; gl_Position = projectionMatrix * viewMatrix * w;
  }`,
  frag: /* glsl */`
  varying vec3 vWorld, vLight; ${COMMON}
  uniform sampler2D uNums; uniform vec4 uNum[2];       // x, index, opacity, unused
  uniform vec3 uNumBox;                               // width, height, bottom
  uniform float uPanel;
  void main() {
    vec2 p = vec2(vWorld.x, abs(vWorld.y)); vec3 L = vLight;
    float grain = texture2D(uNoise, p * 0.23).r, fine = texture2D(uNoise, p * 1.9).g, flow = texture2D(uNoise, vec2(p.x * 0.5, p.y * 0.05)).b;
    float alb = 0.13 + 0.10 * grain + 0.05 * fine + 0.05 * flow;
    float px = abs(fract(p.x / uPanel) - 0.5) * uPanel, py = abs(fract((p.y - 0.55) / 2.35) - 0.5) * 2.35;
    float joint = max(smoothstep(0.022, 0.006, uPanel * 0.5 - px), smoothstep(0.018, 0.005, 1.175 - py));
    float lip = smoothstep(0.05, 0.02, uPanel * 0.5 - px) * (1.0 - joint);
    alb *= 1.0 - 0.8 * joint; alb += lip * 0.05;
    float n = 0.0, nr = 0.0;
    for (int k = 0; k < 2; k++) {
      vec2 t = (p - vec2(uNum[k].x - uNumBox.x * 0.5, uNumBox.z)) / uNumBox.xy;
      vec2 in_ = step(vec2(0.02), t) * step(t, vec2(0.98)); float m = in_.x * in_.y * step(0.0, uNum[k].y) * uNum[k].z;
      vec2 c = vec2((uNum[k].y + t.x) / uCount, t.y);                          // sampled outside any branch: no seams at the box edge
      n += texture2D(uNums, c).r * m;
      nr += texture2D(uNums, c + vec2(0.0009, -0.006)).r * m;                  // the letters stand off the wall: a cast shadow
    }
    alb *= 1.0 - 0.45 * clamp(nr - n, 0.0, 1.0);
    vec3 col = L * alb + L * n * 1.5 + vec3(0.9, 0.88, 0.82) * n * 0.012;
    col *= smoothstep(-0.2, 0.5, p.y) * 0.75 + 0.25;
    gl_FragColor = vec4(col + vec3(0.0012, 0.0013, 0.0016), 1.0); ${FINISH}
  }`,
};

export const floor = {
  vert: /* glsl */`
  varying vec3 vWorld, vSpill; ${COMMON}
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz;
    vec3 E = vec3(0.0);                                      // spill: each screen as an area light standing on the stone
    for (int i = 0; i < SLOTS; i++) {
      vec4 s = uSlab[i]; if (s.w < 0.0) continue;
      vec2 r = w.xz - s.xy; float cs = cos(s.z), sn = sin(s.z);
      float lx = dot(r, vec2(cs, -sn)), lz = dot(r, vec2(sn, cs));
      float face = lz > 0.0 ? lz : -lz * 0.22;
      for (int j = 0; j < 4; j++) {
        float u = (float(j) + 0.5) * 0.25, dx = lx - (u - 0.5) * uSize.x, d2 = dx * dx + lz * lz + 0.012;
        E += lampAt(s.w, vec2(u, 0.42)) * (face * 0.5 * (1.0 / d2 - 1.0 / (d2 + uSize.y * uSize.y)) * uSize.x * 0.25);
      }
    }
    vSpill = E; gl_Position = projectionMatrix * viewMatrix * w;
  }`,
  frag: /* glsl */`
  varying vec3 vWorld, vSpill; ${COMMON}
  uniform sampler2D uMirror; uniform vec2 uRes; uniform float uVel, uTile; uniform vec3 uRing[4]; uniform vec2 uRingAt[4];
  void main() {
    vec2 p = vWorld.xz; vec3 V = cameraPosition - vWorld; float dist = length(V); float ct = V.y / dist;
    // the stone: large polished flags, some of them holding a film of water
    vec2 cell = floor(p / uTile), f = abs(fract(p / uTile) - 0.5) * uTile;
    float aa = fwidth(p.y) * 0.8 + 0.004;
    float joint = max(smoothstep(0.006 + aa, 0.0, uTile * 0.5 - f.x), smoothstep(0.006 + aa, 0.0, uTile * 0.5 - f.y));
    vec4 big = texture2D(uNoise, p * 0.085 + 0.37), mid = texture2D(uNoise, p * 0.42);
    float wet = smoothstep(0.40, 0.60, big.b * 0.75 + mid.r * 0.25);
    float rough = mix(0.75 + 0.35 * hash(cell), 0.15, wet);
    // ripples: a standing shimmer, plus rings from arrivals and the odd drip
    vec2 n = (texture2D(uNoise, p * 0.9 + uTime * vec2(0.010, 0.006)).rg - 0.5) * mix(0.35, 0.8, wet);
    n += (texture2D(uNoise, p * 3.1 - uTime * vec2(0.012, 0.004)).gb - 0.5) * 0.16;
    for (int i = 0; i < 4; i++) {
      float age = uRing[i].x; if (age < 0.0) continue;
      vec2 r = p - uRingAt[i]; float l = length(r), w = l - age * uRing[i].z, e = exp(-w * w * 16.0) * exp(-age * 1.5) * uRing[i].y;
      n += r / (l + 0.05) * sin(w * 26.0) * e * (0.45 + 0.55 * wet);
    }
    n *= smoothstep(0.02, 0.16, ct) / (1.0 + fwidth(p.y) * 9.0);              // far away the stone is seen edge-on: ripples average out
    vec2 uv = gl_FragCoord.xy / uRes;
    // how high up the slab this point is looking: contact stays crisp, height gets softer
    float hgt = clamp(cameraPosition.y * max(p.y, 0.0) / max(cameraPosition.z - p.y, 0.2), 0.0, 3.0);
    float rad = rough * (0.004 + 0.052 * hgt);
    float lod = clamp(log2(rad * uRes.y * 0.30 + 1.0), 0.0, 4.5);
    vec2 bump = n * vec2(0.012, 0.030) * (0.25 + 0.75 * min(hgt, 1.0));
    float j = (hash(gl_FragCoord.xy) - 0.5) * 0.6;
    vec3 R = vec3(0.0); float W = 0.0;
    for (int i = -3; i <= 3; i++) {
      float k = float(i) + j, w = exp(-k * k * 0.18);
      R += texture2D(uMirror, clamp(uv + bump + vec2(uVel * k * 0.0055, rad * k * 0.55), 0.002, 0.998), lod).rgb * w; W += w;
    }
    R /= W; R = R / (1.0 + 0.85 * max(max(R.r, R.g), R.b));                    // wet stone never outshines the screen itself
    float fres = 0.16 + 0.84 * pow(1.0 - ct, 3.2);
    vec3 E = vSpill;
    float stone = (0.24 + 0.22 * mid.g + 0.05 * hash(cell + 7.0)) * mix(1.0, 0.45, wet);
    vec3 col = E * stone * 1.25 + R * fres * mix(1.0, 1.75, wet);
    col *= 1.0 - 0.72 * joint;
    gl_FragColor = vec4(col + 0.0010, 1.0); ${FINISH}
  }`,
};
