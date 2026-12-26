// shaders.js — everything the GPU draws for "Through".
// Space is measured in CSS pixels: something at depth F (the focal length) is drawn 1:1, nearer is bigger.
// All colours are written straight in sRGB, and blending is premultiplied (rgb is light, a is how much it hides).

const PROJECT = /* glsl */`
  uniform vec2 uRes, uVP;          // screen size; the vanishing point (px, y up)
  uniform float uF, uRoll;
  vec4 toClip(vec3 w){             // w.z = depth in front of the camera
    vec2 s = uF * w.xy; float c = cos(uRoll), n = sin(uRoll);
    s = vec2(c*s.x - n*s.y, n*s.x + c*s.y);
    return vec4(((uVP * w.z + s) / uRes * 2. - w.z), 0., w.z);
  }`;

export const FULL_VERT = /* glsl */`
  out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }`;

// ── deep space: one breath of coloured light around the vanishing point ──
export const SPACE_FRAG = /* glsl */`
  precision highp float;
  in vec2 vUv; out vec4 o;
  uniform vec2 uRes, uVP; uniform sampler2D uNoise; uniform vec3 uA, uB; uniform float uMix, uSpeed, uTravel, uTime;
  void main(){
    vec2 q = vUv*uRes - uVP; float R = .5*max(uRes.x,uRes.y); vec2 p = q/R; float r = length(p); vec2 d = p/(r+1e-4);
    vec3 light = mix(uA,uB,uMix);
    float cloud = texture(uNoise, p*.045 + vec2(uTravel*.11, uTime*.0012)).r; cloud = smoothstep(.25,.95,cloud*.7 + texture(uNoise, p*.10 + .3).r*.3);
    vec3 c = vec3(.0196,.0235,.043);
    c += light * (.20*exp(-r*2.1) + .15*cloud*exp(-r*.7));
    c += vec3(.05,.09,.22) * cloud * .30;
    float ray = texture(uNoise, d*.33 + .004/(r+.08)).b; ray *= texture(uNoise, d*.71 + uTravel*.02).r;
    c += light * pow(ray,1.6) * 2.2 * uSpeed * smoothstep(0.,.9,r);
    c += (texture(uNoise, gl_FragCoord.xy/256.).a-.5)*.012;
    o = vec4(c,1.);
  }`;

// ── a window. The front one is drawn full screen (uFull) so that it can turn into the tunnel. ──
export const WIN_VERT = /* glsl */`
  ${PROJECT}
  uniform vec3 uPos; uniform mat3 uTilt; uniform vec2 uHalf; uniform float uMargin, uFull;
  out vec2 vP;
  void main(){
    if (uFull > .5) { vP = vec2(0.); gl_Position = vec4(position.xy,0.,1.); return; }
    vP = position.xy * (uHalf + uMargin);
    vec3 w = uTilt * vec3(vP,0.);
    gl_Position = toClip(vec3(uPos.xy + w.xy, uPos.z - w.z));
  }`;

export const WIN_FRAG = /* glsl */`
  precision highp float;
  in vec2 vP; out vec4 o;
  uniform vec2 uRes, uVP, uHalf, uDpr; uniform float uF, uRoll, uMargin, uFull, uRadius;
  uniform vec3 uPos; uniform mat3 uTilt;
  uniform sampler2D uMap, uNoise; uniform float uHas, uDoor, uFly, uTravel, uTime, uPop, uDim;
  uniform vec3 uAcc, uNext;

  float box(vec2 p, vec2 b, float r){ vec2 q = abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
  vec2 toUv(vec2 p){ return clamp(p/uHalf*.5+.5, .002, .998); }
  vec3 site(vec2 p, float lod){ return mix(uAcc*.12+.02, textureLod(uMap, toUv(p), lod).rgb, uHas); }

  // the open doorway at the last stop: frames inside frames, light at the far end
  vec3 door(vec2 p){
    vec2 v = p/uHalf; v.y += .10; float m = max(abs(v.x), abs(v.y)); float z = log2(1./max(m,.012));
    float k = z*1.45 - uTime*.10; float e = abs(fract(k)-.5)*2.; float fw = fwidth(z*1.45)*2.;
    float line = smoothstep(1.-fw*1.6-.03, 1., e);
    float glow = pow(clamp(1.-length(v*vec2(1.,.8)),0.,1.),2.2);
    float side = abs(v.x) > abs(v.y) ? .55 : (v.y < 0. ? 1. : .28);
    vec3 am = vec3(1.,.69,.125);
    vec3 c = mix(vec3(.17,.075,.012), vec3(.86,.42,.05), side*.8) * (.42 + 1.05*glow);
    c += am * .16 * pow(1.-e,2.);
    c += am * line * (.35+.8*side) * (1.-smoothstep(2.6,5.,z));
    c += vec3(1.,.76,.36)*glow*.95 + vec3(1.,.95,.82)*smoothstep(2.2,5.2,z)*1.1;
    float m1 = max(c.r,max(c.g,c.b));                       // too bright turns white, never lime
    if (m1 > 1.) c = mix(c/m1, vec3(1.,.97,.88), clamp((m1-1.)*.62,0.,1.));
    return c;
  }

  void main(){
    vec2 q = vec2(0.), p = vP; float f = uFly;
    if (uFull > .5) {                                   // cast a ray through this pixel onto the window's plane
      q = gl_FragCoord.xy/uDpr - uVP; float c = cos(uRoll), n = sin(uRoll); q = vec2(c*q.x+n*q.y, -n*q.x+c*q.y);
      vec3 d = vec3(q,-uF), pc = vec3(uPos.xy,-uPos.z);
      vec3 hit = d * (dot(pc,uTilt[2])/dot(d,uTilt[2])) - pc;
      p = vec2(dot(hit,uTilt[0]), dot(hit,uTilt[1]));
    }
    float sd = box(p, uHalf, uRadius), aa = max(fwidth(sd), 1e-4);
    float soft = uFull*smoothstep(.02,.2,f)*uHalf.y*.5;
    float mask = 1.-smoothstep(-aa-soft, aa*.25, sd);
    vec3 col; float a = mask;

    // light spilling off the window: its own edge pixels, blurred by the mip chain (a bloom that costs one sample)
    vec2 edge = p * min(1., min(uHalf.x/max(abs(p.x),1e-3), uHalf.y/max(abs(p.y),1e-3)));
    float warp = smoothstep(.015,.30,f), tun = smoothstep(.13,.43,f);
    float out01 = clamp(sd/uMargin,0.,1.);
    vec3 spill = vec3(0.);
    if (sd > -aa*2.-soft) {
      float reach = mix(5.2, 1.5, warp);
      float fall = exp(-out01*reach) * (1.-smoothstep(mix(.5,.9,warp),1.,out01));
      vec3 e = uDoor > .5 ? vec3(1.,.62,.12)*.8 : mix(site(edge*.93, 6.2), site(edge*.97, 1.6), warp);
      e = mix(e, uAcc, .38);
      e *= mix(1., .62/(.34+dot(e,vec3(.3,.5,.2))), warp);
      spill = e * fall * mix(.50, 1.0, warp) * (1.+.7*uPop);
      spill += uAcc * exp(-max(sd,0.)/ (uHalf.y*.028)) * .42;         // the thin hot line at the frame
      if (uDoor > .5) {
        float below = -uHalf.y - p.y;                                  // light falling out of the door towards you
        float cone = smoothstep(uHalf.x*.95 + below*.95 + 6., uHalf.x*.55 + below*.35, abs(p.x));
        if (below > 0.) spill += vec3(1.,.62,.12) * cone * exp(-below/(uHalf.y*.85)) * .8 * smoothstep(0.,4.,below);
        float up = p.y - uHalf.y;                                      // the beacon
        if (up > 0.) spill += vec3(1.,.72,.24) * (exp(-abs(p.x)/1.6) + .25*exp(-abs(p.x)/(uHalf.x*.10))) * exp(-up/(uHalf.y*1.1)) * .9;
        spill *= 1.-smoothstep(.75,1.,out01); spill /= 1.+.55*max(spill.r,0.); spill *= 1.25;
      }
    }

    if (uFull < .5 || f < .0005) {
      col = uDoor > .5 ? door(p) : mix(uAcc*.12+.02, texture(uMap, toUv(p)).rgb, uHas);
    } else {
      float R = .5*max(uRes.x,uRes.y), r = length(q)/R; vec2 dir = q/(length(q)+1e-3);
      float jit = texture(uNoise, gl_FragCoord.xy/256.).a, z = 1./(r+.13);
      vec3 sum = vec3(0.), wsum = vec3(0.);
      for (int j=0;j<TAPS;j++) {
        float t = (float(j)+jit)/float(TAPS);
        vec2 flat_ = p*(1.-.5*warp*t);                                                   // zoom blur
        float rho = .20 + .74*abs(fract(z*.085 + uTravel*.62 - t*.07)*2.-1.);           // the walls: rings of the picture, pulled out along the flight
        vec2 s = mix(flat_, dir*uHalf*rho, tun);
        vec3 w = mix(vec3(1.), clamp(1.5-abs(vec3(t*3.)-vec3(.4,1.5,2.6)), .02, 1.), warp); // each colour is taken from a slightly different depth
        sum += (uDoor > .5 ? door(s) : site(s, warp*1.2+tun*.9)) * w; wsum += w;
      }
      col = sum/wsum;
      float lum = dot(col, vec3(.3,.5,.2));                                              // a white site must not blind anyone, a dark one still glows
      col *= mix(1., .54/(.36+lum), tun) * mix(vec3(1.), .50+uAcc*.85, tun*.55);
      float s1 = texture(uNoise, dir*.36 + z*.006 + .1).r, s2 = texture(uNoise, dir*.83 - z*.004 + uTravel*.03).g;
      float st = s1*s2*2.6;
      col *= mix(1., .30 + 1.35*st, tun*.92);
      col += mix(uAcc,uNext,smoothstep(.3,.75,f)) * pow(st,2.6)*.52*tun*smoothstep(.05,.7,r);
      col += vec3(1.)*pow(s2*s1*1.9,7.)*.5*tun;
      col = mix(col, uNext*.55, exp(-r*4.2)*tun*.85);                                     // the far end takes the colour of where you are going
      // the picture gives way from the middle, torn along the streaks
      float hr = pow(smoothstep(.33,.90,f),1.35)*2.7;
      float tear = (texture(uNoise, dir*.27+.4).r-.5)*.75 + (s2-.5)*.62;
      float g = r*(1.+tear) - hr;
      float keep = smoothstep(-.035,.05+.12*hr, g);
      col += uNext * exp(-abs(g)*mix(16.,5.,clamp(hr,0.,1.))) * 1.15 * smoothstep(.34,.42,f);
      a = max(mask, tun*.0) * keep; spill *= keep;
      col *= 1.-.25*tun;
    }
    if (f < .3) {                                          // the frame: a hairline of light, brighter along the top
      float rim = (1.-smoothstep(0., 1.4*aa+.6, abs(sd+.7*aa+.3))) * (1.-warp);
      col += (mix(uAcc,vec3(1.),.45)) * rim * (.42+.35*smoothstep(-1.,1.,p.y/uHalf.y)+.3*uPop);
    }
    o = vec4((col*a + spill*(1.-mask)) , a) * uDim;
  }`;

// ── light threads: points at rest, streaks in flight. Also used for the rails between windows. ──
export const STREAK_VERT = /* glsl */`
  ${PROJECT}
  in vec4 aSeed;                     // x, y, depth, random
  uniform float uTravel, uLen, uLong, uAlpha, uSpeed; uniform vec3 uA, uB; uniform float uMix; uniform vec4 uQuiet;
  out vec2 vT; out vec4 vC;
  void main(){
    float d = mod(aSeed.z - uTravel, 1.)*uLong + .06*uF;
    float len = uLen*uF*(.35+.9*aSeed.w);
    vec4 a = toClip(vec3(aSeed.xy*uF, d)), b = toClip(vec3(aSeed.xy*uF, d+len));
    vec2 sa = a.xy/a.w*uRes*.5, sb = b.xy/b.w*uRes*.5, dl = sa-sb; float L = length(dl);
    vec2 dir = L > .5 ? dl/L : vec2(1.,0.), nrm = vec2(-dir.y,dir.x);
    float size = clamp((.55+1.5*aSeed.w*aSeed.w)*uF/d, .9, mix(3.2,2.6,uSpeed));
    float e = position.x*.5+.5; vec2 s = mix(sb,sa,e) + dir*position.x*size + nrm*position.y*size;
    gl_Position = vec4(s/uRes*2., 0., 1.);
    vT = position.xy;
    float fade = smoothstep(uLong, uLong*.55, d) * smoothstep(.06*uF,.22*uF,d);
    vec2 px = s + uRes*.5;                                       // no stars behind the words or the wordmark while they are being read
    float quiet = max(step(px.x,uQuiet.x)*step(px.y,uQuiet.y), step(px.x,uQuiet.z)*step(uQuiet.w,px.y));
    fade *= 1.-quiet*(1.-smoothstep(.05,.3,uSpeed));
    float hot = step(.72, fract(aSeed.w*7.31));
    vec3 c = mix(mix(uA,uB,clamp(uMix+(fract(aSeed.w*3.7)-.5)*.6,0.,1.)), vec3(.86,.91,1.), mix(.62,1.,hot));
    vC = vec4(c, fade*uAlpha*(.22+.78*aSeed.w)*mix(1.,.62,uSpeed));
  }`;
export const STREAK_FRAG = /* glsl */`
  precision highp float; in vec2 vT; in vec4 vC; uniform float uSpeed; out vec4 o;
  void main(){
    float dotA = smoothstep(1.,.25,length(vT)), lineA = (1.-abs(vT.y))*smoothstep(-1.,.95,vT.x);
    float a = mix(dotA, lineA, smoothstep(.0,.12,uSpeed))*vC.a; o = vec4(vC.rgb*a, 0.);
  }`;

export const RAIL_VERT = /* glsl */`
  ${PROJECT}
  in vec3 aFrom, aTo, aColA, aColB; in float aK;
  out vec4 vC; out float vE; out float vS;
  void main(){
    float e = position.x*.5+.5; vec4 a = toClip(aFrom), b = toClip(aTo);
    vec2 sa = a.xy/a.w*uRes*.5, sb = b.xy/b.w*uRes*.5, d = normalize(sb-sa+1e-3);
    vec2 s = mix(sa,sb,e) + vec2(-d.y,d.x)*position.y*1.1;
    gl_Position = vec4(s/uRes*2.,0.,1.); vE = e; vS = position.y; vC = vec4(mix(aColA,aColB,e), aK);
  }`;
export const RAIL_FRAG = /* glsl */`
  precision highp float; in vec4 vC; in float vE, vS; uniform float uTime; out vec4 o;
  void main(){
    float pulse = pow(fract(-vE + uTime*.22), 14.)*1.6;            // a glint that runs from the distance towards you
    float a = (1.-abs(vS)*.6)*vC.a*(.34 + pulse)*smoothstep(0.,.04,vE)*smoothstep(1.,.9,vE);
    o = vec4(mix(vC.rgb,vec3(1.),.25)*a, 0.);
  }`;

// ── the name you fly through: every letter is its own card, at its own depth, with echoes behind it ──
export const TYPE_VERT = /* glsl */`
  ${PROJECT}
  in vec4 aBox, aGlyph; in vec2 aLag;     // centre + size; atlas rect; x = depth stagger, y = echo number
  uniform float uDist, uSpread; out vec2 vG; out float vK; out float vE;
  void main(){
    float d = max(uDist*(1.+aLag.x*.13) + aLag.y*uSpread, .02)*uF;
    vec2 p = aBox.xy + position.xy*.5*aBox.zw;
    gl_Position = toClip(vec3(p, d));
    vG = mix(aGlyph.xy, aGlyph.zw, position.xy*.5+.5);
    vK = smoothstep(.13,.46,d/uF); vE = aLag.y;
  }`;
export const TYPE_FRAG = /* glsl */`
  precision highp float; in vec2 vG; in float vK, vE; uniform sampler2D uAtlas; uniform vec3 uTint; uniform float uAlpha; out vec4 o;
  void main(){
    float a = texture(uAtlas, vG).a * vK * uAlpha; vec3 c = mix(vec3(1.), uTint, min(vE*.45,1.));
    if (vE > .5) { float k = .42/vE; o = vec4(c*a*k, a*k*.25); return; }
    float h = max(textureLod(uAtlas, vG, 3.6).a*1.25, textureLod(uAtlas, vG, 2.2).a) * vK * uAlpha;   // a dark edge, so white holds on a pale tunnel
    h = clamp(h*1.5,0.,1.)*.86*(1.-a); o = vec4(vec3(1.)*a + uTint*.10*h, a+h);
  }`;

// ── the lens: vignette and grain, last. With LIFT it also carries the small flight picture up to the full screen. ──
export const LENS_FRAG = /* glsl */`
  precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uNoise, uFrame; uniform vec2 uSeed, uRes, uVP, uUsed, uEdge; uniform float uSpeed, uFade, uCalm; uniform vec4 uKeep;
  void main(){
    vec2 p = (vUv*uRes-uVP)/max(uRes.x,uRes.y); float v = smoothstep(.38,1.05,length(p*vec2(1.,1.12)))*(.55+.25*uSpeed);
    float g = texture(uNoise, gl_FragCoord.xy/256.+uSeed).a-.5; vec2 k2 = abs(vUv*uRes-uKeep.xy)-uKeep.zw; float inside = uCalm*(1.-step(0.,max(k2.x,k2.y)));
    g *= 1.-inside; v *= 1.-inside;
    float k = clamp(v + uFade, 0., 1.);
    o = vec4(vec3(max(g,0.)*.055), k + max(-g,0.)*.075);
    #ifdef LIFT
    o = vec4(texture(uFrame, min(vUv*uUsed, uEdge)).rgb*(1.-o.a) + o.rgb, 1.);
    #endif
  }`;
