// All shaders write display-ready colour straight out: textures are not colour-converted, so a screenshot shows its true colours.
// Blending everywhere is premultiplied: rgb is added, alpha says how much of what is behind gets covered (0 = pure light).

const COMMON = /* glsl */`
precision highp float;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
// burnt orange, amber, bright amber, cream
vec3 amber(float h){ h = clamp(h, 0., 1.);
  vec3 c = mix(vec3(.62,.20,.0), vec3(1.,.42,.0), smoothstep(0.,.3,h));
  c = mix(c, vec3(1.,.69,.125), smoothstep(.25,.6,h));
  c = mix(c, vec3(1.,.82,.38), smoothstep(.55,.82,h));
  return mix(c, vec3(1.,.96,.87), smoothstep(.82,1.,h)); }
float lum(vec3 c){ return dot(c, vec3(.3,.59,.11)); }
// when does the cell at uv let go (top first), and when is it set down (bottom first)? both 0..1 along the move
float tLeave(vec2 uv, float r){ return .07 + .25 * clamp((1.-uv.y)*.5 + vnoise(uv*vec2(7.,5.))*.42 + r*.12, 0., 1.); }
float tLand(vec2 uv, float r){ return .66 + .27 * clamp(uv.y*.5 + vnoise(uv*vec2(6.,5.)+9.)*.42 + r*.12, 0., 1.); }
`;
const BEND = /* glsl */`
uniform vec2 uSize; uniform float uBend;
vec3 onTile(vec2 uv){ float x = uv.x - .5; return vec3(x * uSize.x, (uv.y - .5) * uSize.y, uBend * (x*x*4. - .5)); }
`;

export const GRAINS = {
  vertexShader: COMMON + BEND + /* glsl */`
  attribute vec2 aCell1; attribute vec2 aText; attribute vec4 aSeed;
  uniform sampler2D uTexA, uTexB; uniform float uLoadA, uLoadB;
  uniform vec2 uMode;            // what A and B are: 0 picture, 1 words, 2 dust lying on the deck
  uniform vec2 uHome;            // which of the two cell sets A and B use
  uniform float uF, uVel, uTime, uFloor, uCell, uPx, uDist, uLod, uHover, uFly;
  uniform vec2 uPtr; uniform mat4 uTile; uniform float uGrain, uWide;
  varying vec4 vCol; varying float vRound;
  vec2 cellOf(float mode, float home){ return mode == 1. ? aText : (home < .5 ? position.xy : aCell1); }
  vec3 place(float mode, vec2 c){
    if (mode == 2.) return vec3((aSeed.x-.5)*5.5, -uFloor+.02, (aSeed.y-.6)*5.);
    vec3 p = onTile(c);
    if (mode == 1.) p.z += pow(aSeed.z, 14.) * .2 + sin(uTime*1.1 + c.x*7. - c.y*4.)*.03;
    return (uTile * vec4(p, 1.)).xyz;
  }
  vec3 flow(vec3 p, float t){
    return vec3(sin(p.y*2.3+t)+sin(p.z*3.7-t*1.3)*.6, sin(p.z*2.1+t*.8)+sin(p.x*3.9+t)*.6, sin(p.x*2.6-t)+sin(p.y*3.1+t*1.1)*.6);
  }
  void main(){
    vec2 ca = cellOf(uMode.x, uHome.x), cb = cellOf(uMode.y, uHome.y);
    float r = aSeed.w;
    float t0 = uMode.x == 2. ? .02 + .3*aSeed.z : tLeave(ca, r), t1 = tLand(cb, r);
    float e = clamp((uF - t0) / (t1 - t0), 0., 1.);
    float gx = abs(2.*e-1.); float s = .5 + .5*sign(e-.5)*gx*gx*gx*(4.-3.*gx);   // quick off the picture, lingers in the funnel, soft landing
    float env = sin(3.14159 * e);
    vec3 A = place(uMode.x, ca), B = place(uMode.y, cb);
    // the middle of the journey: a funnel of light turning above the projector
    float yy = aSeed.y, ang = aSeed.x*6.2832 + uTime*.8 + uF*4.5 + yy*2.6;
    yy = pow(yy, 1.25); float rad = .035 + uWide*pow(yy, 1.5)*(.7+.3*aSeed.z);
    float arm = floor(aSeed.w*3.)*2.0944; float loose = aSeed.z*aSeed.z;
    ang = mix(arm + (aSeed.x-.5)*.95, ang, .06+.5*loose*loose) + uTime*.8 + uF*4.5 + yy*3.4;
    vec3 M = vec3(cos(ang)*rad, mix(-uFloor+.13, uSize.y*.62, yy), sin(ang)*rad*.95);
    vec3 C = 2.*M - .5*(A+B);
    vec3 p = mix(mix(A, C, s), mix(C, B, s), s);
    p += flow(p*1.5 + aSeed.xyz*.7, uTime*.9) * env * (.03 + .05*yy) * (1. + .7*min(abs(uVel),2.));
    float root = 1. - smoothstep(.0, .32, yy);                                   // near the lens every grain is held in the beam
    p.xz = mix(p.xz, M.xz, root*env*env*.85); p.y = mix(p.y, max(p.y, M.y), env);

    // picture under the pointer lifts towards you
    float atRest = 1. - step(.0001, e) + step(.9999, e);
    vec2 cc = e < .5 ? ca : cb; float md = e < .5 ? uMode.x : uMode.y;
    vec2 dp = (cc - uPtr) * uSize; float lens = uHover * exp(-dot(dp,dp)*16.);
    if (md == 1.) p += vec3(normalize(dp+1e-4)*lens*.13, lens*.3*aSeed.x);
    else { float up = fract(aSeed.x*7. + uTime*(.35+.5*aSeed.y)); p.z += lens*up*.55; p.y += lens*up*.10; lens *= sin(up*3.1416); }

    vec3 ia = uMode.x == 0. ? textureLod(uTexA, ca, uLod).rgb : amber(.42+.5*aSeed.z);
    vec3 ib = uMode.y == 0. ? textureLod(uTexB, cb, uLod).rgb : amber(.42+.5*aSeed.z);
    ia = mix(amber(.3+.3*r), ia, uMode.x == 0. ? uLoadA : 1.); ib = mix(amber(.3+.3*r), ib, uMode.y == 0. ? uLoadB : 1.);
    vec3 img = mix(ia, ib, s);
    float light = lum(img);
    float hot = smoothstep(0., .16, e) * (1. - smoothstep(.86, 1., e));
    vec3 dust = amber(.08 + light*.3 + aSeed.z*aSeed.z*.5) * vec3(1., .80, .62);
    vec3 col = mix(img, dust, hot);
    if (md == 1.) { float g = cc.y*1.25 - .1 + (aSeed.z-.5)*.35; vec3 wd = mix(vec3(1.,.44,.03), vec3(1.,.70,.16), clamp(g*1.7,0.,1.)); wd = mix(wd, vec3(1.,.87,.56), smoothstep(.55,1.05,g)); col = mix(wd, dust, hot); }

    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    float big = step(.9925, aSeed.w), size = uCell * uPx * uDist / max(.4, -mv.z);
    float k = mix(1.12, uGrain*(.55 + 1.05*aSeed.z*aSeed.z), hot);
    if (md == 1.) k = mix(.8 + .5*aSeed.x, k, hot);
    k *= 1. + big*hot*5.5;
    gl_PointSize = clamp(size*k, 1., 60.);

    // solid only while the crisp picture is not there
    float a = uFly;
    if (uMode.x == 0.) a *= smoothstep(t0-.075, t0-.045, uF);
    if (uMode.y == 0.) a *= 1. - smoothstep(t1+.02, t1+.065, uF);
    float ember = md == 0. ? smoothstep(.05,.5,lens)*atRest*step(.8,aSeed.z)*smoothstep(.12,.5,light)*(1.-uFly) : 0.;
    if (ember > 0.) { col = mix(img, amber(.55+.3*r), .55); a = ember*.8; hot = 1.; }
    if (uMode.x == 2.) a *= smoothstep(0., .12, uF);
    if (md == 1.) a *= mix(.72+.28*sin(uTime*(1.+aSeed.z*2.)+aSeed.x*40.), 1., hot);
    a *= mix(1., big > .5 ? .16 : .8, hot);
    vRound = max(hot, md == 1. ? 1. : 0.);
    float add = max(hot*mix(.6, .18, root*env), md == 1. ? .12 : 0.);
    vCol = vec4(col*a, a*(1.-add));
    if (a < .004) gl_Position = vec4(2.,2.,2.,1.);
  }`,
  fragmentShader: /* glsl */`
  precision mediump float; varying vec4 vCol; varying float vRound;
  void main(){ float d = length(gl_PointCoord-.5)*2.; gl_FragColor = vCol * mix(1., smoothstep(1.,.35,d), vRound); }`,
};

export const TILE = {
  vertexShader: COMMON + BEND + /* glsl */`
  uniform vec2 uPad; varying vec2 vUv2; varying vec3 vN, vV;
  void main(){
    vUv2 = (uv - .5) * uPad + .5; vec3 p = onTile(vUv2);
    float s = -uBend*8.*(vUv2.x-.5)/uSize.x; vN = normalize(normalMatrix * vec3(s, 0., 1.));
    vec4 mv = modelViewMatrix * vec4(p, 1.); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: COMMON + /* glsl */`
  uniform vec2 uSize; uniform sampler2D uTexA, uTexB; uniform float uLoadA, uLoadB; uniform vec2 uMode; uniform vec2 uGrid;
  uniform float uF, uVel, uTime, uPxW, uHover, uSoft, uKick; varying vec2 vUv2; varying vec3 vN, vV;
  vec3 pic(sampler2D t, vec2 uv, float fr){
    float r = texture2D(t, uv + vec2(fr,0.)).r, b = texture2D(t, uv - vec2(fr,0.)).b; vec4 g = texture2D(t, uv); return vec3(r, g.g, b); }
  void main(){
    vec2 uv = vUv2, q = abs(uv-.5)*uSize, half_ = uSize*.5;
    vec2 dd = q - half_; float sd = max(dd.x, dd.y);
    float inside = 1. - smoothstep(-uPxW, 0., sd);
    vec3 rgb = vec3(0.); float alpha = 0.;
    float v = min(abs(uVel), 2.5);
    vec2 cell = floor(uv*uGrid); float r = hash(cell+.5);
    vec2 cuv = (cell+.5)/uGrid;
    float a = 0., b = 0.;
    if (uSoft > .5) { a = 1.-uF; b = uF; }
    else {
      float tl = tLeave(cuv, r), tn = tLand(cuv, r);
      a = 1. - smoothstep(tl-.07, tl-.005, uF); b = smoothstep(tn, tn+.06, uF);
    }
    float hasA = uMode.x == 0. ? a*uLoadA : 0., hasB = uMode.y == 0. ? b*uLoadB : 0.;
    float slice = (hash(vec2(floor(uv.y*46.), floor(uTime*24.))) - .5) * v * .011;
    float fr = .0004 + v*.003 + uKick*.004;
    vec2 suv = clamp(uv + vec2(slice, 0.), 0., 1.);
    if (inside > 0.) {
      vec3 c = vec3(0.);
      if (hasA > 0.) c += pic(uTexA, suv, fr) * hasA;
      if (hasB > 0.) c += pic(uTexB, suv, fr) * hasB;
      float on = clamp(hasA + hasB, 0., 1.);
      float scan = 1. - SCANA * (.5 + .5*cos(uv.y*uSize.y/uPxW * 6.2832/ SCANPX));
      float bandp = fract(uTime*.11) * 1.5 - .25, bq = (uv.y-1.+bandp)*9., band = exp(-bq*bq);
      float flick = 1. - .012*step(.93, hash(vec2(floor(uTime*20.), 3.)));
      c *= scan * flick; c += c * band * .07;
      // a freshly set cell is still hot
      float fresh = uSoft > .5 ? 0. : (hasA*(1.-hasA) + hasB*(1.-hasB)) * 4.;
      c += amber(.6+.4*r) * fresh * .55;
      float fres = pow(clamp(1. - abs(dot(normalize(vN), normalize(vV))), 0., 1.), 2.5);
      float rim = exp(sd*60.);
      c += vec3(1.,.69,.125) * (rim*.26 + fres*.3) * on * (1.+.6*uHover);
      rgb = c * inside; alpha = on * inside;
      float w0 = uMode.x == 1. ? 1.-smoothstep(.0,.6,uF) : (uMode.y == 1. ? smoothstep(.4,1.,uF) : 0.);
      vec2 cg = fract(uv*vec2(48.,30.))-.5; float dt = 1.-smoothstep(.07,.07+uPxW*48./uSize.x,length(cg));
      alpha = max(alpha, w0*.88*inside); rgb += w0*inside*(vec3(.075,.036,.006) + vec3(1.,.5,.06)*(dt*.13 + .10*pow(1.-uv.y,3.)));
    }
    // the frame of light around it
    float word = uMode.x == 1. ? 1.-smoothstep(.0,.5,uF) : (uMode.y == 1. ? smoothstep(.5,1.,uF) : 0.);
    float held = uMode.x == 2. ? smoothstep(.45,.95,uF) : 1.;
    float mid = uSoft > .5 ? 0. : sin(3.14159*uF);
    float edge = 1. - smoothstep(uPxW*.5, uPxW*1.6, abs(sd));
    vec2 along = uv*uSize; float dash = step(.5, fract((q.x-half_.x > q.y-half_.y ? along.y : along.x)*14. - uTime*.35));
    edge *= mix(1., dash, word);
    float gd = length(max(dd, 0.)); float glow = exp(-gd*17.) * step(0., sd);
    float win = smoothstep(0., .1, .22 - gd);   // fades out before the quad ends
    vec3 am = vec3(1.,.69,.125);
    rgb += am * held * (edge*(.75-.45*mid) + glow*win*(.17+.16*uHover+.22*uKick)*(1.-.6*mid));
    // corner brackets
    vec2 o = q - half_ - .032; float bd = max(o.x, o.y); float line = 1. - smoothstep(uPxW*1.2, uPxW*2.2, abs(bd));
    vec2 fromC = half_ + .032 - q; float corner = step(max(fromC.x, fromC.y), .15 + .03*uHover);
    rgb += vec3(1.,.82,.38) * line * corner * held * (.95-.3*mid);
    gl_FragColor = vec4(rgb, alpha);
  }`,
};

export const GHOST = {
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: COMMON + /* glsl */`
  uniform sampler2D uTex; uniform float uAlpha, uLoad, uHot, uInv, uTime, uLodG; uniform vec2 uGrid; varying vec2 vUv;
  void main(){
    vec2 g = vUv*uGrid, c = (floor(g)+.5)/uGrid; float l = lum(textureLod(uTex, c, uLodG).rgb);
    l = mix(l, 1.-l*.93, uInv); l = smoothstep(.03, .78, l); l = pow(l, .72) * uLoad;
    float sq = (c.y - 1.3 + fract(uTime*.13)*1.6)*8., sweep = exp(-sq*sq);
    float rad = .07 + .43*sqrt(l) + .05*sweep;
    float d = length(fract(g)-.5), w = max(fwidth(g.x), fwidth(g.y))*.75;
    float dot_ = 1. - smoothstep(rad-w, rad+w, d);
    dot_ = mix(dot_, 3.14*rad*rad, smoothstep(.45, .9, w));
    vec2 e = min(vUv, 1.-vUv); vec2 fw = fwidth(vUv);
    float edge = 1. - smoothstep(1.6, 2.6, min(e.x/fw.x, e.y/fw.y));
    vec3 col = amber(.1 + l*.5 + uHot*.18) * vec3(1.,.88,.8) * dot_ * (.28+.72*l) * (.8+.5*uHot+.3*sweep) + vec3(1.,.69,.125)*edge*(.42+.5*uHot);
    vec2 so = clamp(e/fw/1.5, 0., 1.); float cut = so.x*so.y;   // soft outline without multisampling
    gl_FragColor = vec4(col*uAlpha, uAlpha*.86) * cut;
  }`,
};

export const BEAM = {
  vertexShader: COMMON + /* glsl */`
  attribute float aLayer; uniform float uFloor, uBase, uLens; uniform vec2 uSize; varying vec3 vP; varying float vW;
  void main(){
    float t = uv.y; float y = mix(-uFloor+uBase, -uSize.y*.5, t);
    vec3 p = vec3((uv.x-.5)*mix(uLens, uSize.x, t), y, aLayer*mix(.09,.34,t));
    float ww = mix(uLens, uSize.x, t); vP = vec3((uv.x-.5)*ww, t, aLayer); vW = ww; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
  fragmentShader: COMMON + /* glsl */`
  uniform sampler2D uTexA, uTexB; uniform float uF, uTime, uPower, uFlat; varying vec3 vP; varying float vW;
  float col(sampler2D t, float x){ return (lum(textureLod(t, vec2(x,.3), 5.).rgb) + lum(textureLod(t, vec2(x,.7), 5.).rgb))*.5; }
  void main(){
    float x = vP.x/vW + .5, t = vP.y;
    float l = mix(col(uTexA, x), col(uTexB, x), smoothstep(.3,.7,uF)); l = mix(l, .55, uFlat);
    float n = vnoise(vec2(x*46. + vP.z*17., uTime*.35 + vP.z*5.)), n2 = vnoise(vec2(x*13. - vP.z*9., uTime*.22));
    float ray = .3 + .9*n*n + .5*n2*n2;
    float side = smoothstep(0., .14, x) * smoothstep(0., .14, 1.-x);
    float fall = mix(1.5, .34, pow(t, .45)) * (1.-smoothstep(.8,1.,t)*.35);
    float i = (.25+.8*l) * ray * side * fall * uPower;
    i += (hash(gl_FragCoord.xy)-.5)*.014*side;
    gl_FragColor = vec4(mix(vec3(1.,.45,.05), vec3(1.,.76,.3), clamp(fall*.6*n+.15,0.,1.)) * max(i,0.) * .36, 0.);
  }`,
};

export const DECK = {
  vertexShader: COMMON + /* glsl */`
  uniform sampler2D uTexA, uTexB; uniform float uF, uTime, uFloor, uPx, uDist, uStep, uPulse; uniform vec4 uRip; uniform vec2 uSize; uniform vec3 uTouch; uniform float uFlat;
  varying vec4 vCol;
  float hexd(vec2 p){ p = abs(p); return max(p.x, p.x*.5 + p.y*.866); }
  float wave(float d, float t){ float w = d - t*2.3; return exp(-w*w*16.) * exp(-t*.85) * exp(-d*.2) - .45*exp(-(w+.32)*(w+.32)*22.)*exp(-t*1.1); }
  float height(vec2 p){
    float d = hexd(p), h = 0.;
    h += wave(d, uRip.x) + wave(d, uRip.y) + wave(d, uRip.z);
    h = h*.17 + .012*sin(p.x*2.1+uTime*.7)*sin(p.y*1.7-uTime*.5);
    vec2 q = p - uTouch.xy; return h + uTouch.z*.16*exp(-dot(q,q)*5.);
  }
  void main(){
    vec3 p = position; vec2 g = p.xz; float h = height(g), hx = height(g+vec2(.05,0.))-h, hz = height(g+vec2(0.,.05))-h;
    vec3 N = normalize(vec3(-hx*20., 1., -hz*20.));
    p.y = -uFloor + h;
    // the hologram lights the deck: its picture lies there upside down, drawn only in amber
    float z = p.z + .05; float spread = 1. + abs(z)*.24;
    vec2 ruv = vec2(p.x/(uSize.x*spread)+.5, clamp(abs(z)/1.75, 0., 1.));
    float in_ = smoothstep(-.12,.1,ruv.x)*smoothstep(-.12,.1,1.-ruv.x)*(1.-smoothstep(.45,1.,ruv.y));
    float pic = mix(lum(textureLod(uTexA, ruv, 3.6).rgb), lum(textureLod(uTexB, ruv, 3.6).rgb), smoothstep(.3,.7,uF)); pic = mix(pic, .5, uFlat);
    float d2 = dot(g*vec2(.62,.9), g*vec2(.62,.9));
    float pool = exp(-d2*1.05);
    vec3 L = normalize(vec3(-p.x*.6, 1.1, -p.z*.6+.25));
    float lam = pow(clamp(dot(N, L), 0., 1.), 2.2);
    float crest = clamp(h*7., 0., 1.);
    float far = exp(-dot(g*vec2(.21,.18), g*vec2(.21,.18))*1.6) * (1.-smoothstep(.55, 2.3, p.z)*.82);
    float lit = lam*(pool*.34*uPulse + in_*pic*pic*(1.-.42*pic)*.9 + .07)*far + crest*.75*far + uTouch.z*.35*exp(-dot(g-uTouch.xy,g-uTouch.xy)*4.);
    lit = clamp(lit, 0., 1.);
    vCol = vec4(amber(lit*.7) * vec3(1.,.9,.85) * (.13 + .95*lit), smoothstep(.02,.4,far)) ;
    vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(uStep * (.17 + .6*sqrt(lit)) * uPx * uDist / max(.4, -mv.z), 1., 26.);
    if (far < .02 || hexd(g) < .318) gl_Position = vec4(2.,2.,2.,1.);
  }`,
  fragmentShader: /* glsl */`
  precision mediump float; varying vec4 vCol;
  void main(){ vec2 c = gl_PointCoord*2.-1.; float d = dot(c,c); if (d > 1.) discard;
    float sh = .55 + .6*clamp(dot(vec3(c.x,-c.y,sqrt(1.-d)), vec3(-.2,.75,.6)), 0., 1.);
    float a = 1.-smoothstep(.7,1.,d); a *= vCol.a; gl_FragColor = vec4(vCol.rgb*sh*a, a); }`,
};

export const BODY = {
  vertexShader: /* glsl */`varying vec3 vN; varying vec3 vP; void main(){ vN = normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: COMMON + /* glsl */`
  uniform float uPulse, uStripe; varying vec3 vN, vP;
  void main(){
    vec3 n = normalize(vN); float up = max(n.y, 0.), front = max(dot(n, normalize(vec3(-.35,.1,.9))), 0.);
    float ax = abs(fract(atan(vP.z,vP.x)*0.95493*4.)-.5); float vent = step(n.y,.5)*smoothstep(.34,.3,ax);
    float hx = max(abs(vP.x), abs(vP.x)*.5+abs(vP.z)*.866); float ridge = smoothstep(.004,.001,abs(fract(hx*22.)-.5)*.045);
    vec3 c = vec3(.05,.024,.006) + vec3(.40,.19,.03)*up*exp(-hx*hx*20.)*uPulse + vec3(.5,.26,.05)*up*ridge*exp(-hx*5.)*uPulse + vec3(.075,.035,.007)*front;
    float s = smoothstep(.006,.003, abs(vP.y-uStripe)) * step(n.y,.5); c += vec3(1.,.62,.14)*s*vent*(.35+.65*front)*uPulse;
    gl_FragColor = vec4(c, 1.); }`,
};

export const GLOW = {
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: COMMON + /* glsl */`
  uniform float uPower; uniform vec3 uTint; varying vec2 vUv;
  void main(){ float d = length((vUv-.5)*2.); float g = pow(max(0., 1.-d), 2.4);
    g = g*uPower + (hash(gl_FragCoord.xy)-.5)*.012*step(d,1.); gl_FragColor = vec4(uTint*max(g,0.), 0.); }`,
};

export const MOTES = {
  vertexShader: COMMON + /* glsl */`
  attribute vec4 aSeed; uniform float uTime, uFloor, uPx, uDist, uEnv; uniform vec2 uSize; varying float vA;
  void main(){
    float y = fract(aSeed.y + uTime*(.02+.05*aSeed.z)); float r = mix(.1, 1.15, y);
    vec3 p = vec3((aSeed.x*2.-1.)*r + sin(uTime*.4+aSeed.w*20.)*.05, mix(-uFloor+.1, uSize.y*.75, y), (aSeed.w*2.-1.)*(.25+y*.9));
    vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
    gl_PointSize = clamp((.006+.012*aSeed.z*aSeed.z)*uPx*uDist/max(.4,-mv.z), 1.5, 16.);
    vA = sin(y*3.1416)*(.25+.6*aSeed.z)*(.55+.45*sin(uTime*1.7+aSeed.x*50.)); }`,
  fragmentShader: /* glsl */`
  precision mediump float; varying float vA; void main(){ float d = length(gl_PointCoord-.5)*2.; gl_FragColor = vec4(vec3(1.,.74,.26)*smoothstep(1.,.1,d)*vA, 0.); }`,
};
