// shaders.js — the light, the room and the glass.
//
//  ROOM   a sunlit atrium drawn by one fragment shader: back wall with tall arches, sky beyond, sun patches and leaf
//         shadow on a polished floor, light shafts, and what every pane does to the light (soft shadow, the site's own
//         colours thrown on the floor like stained glass, a bright rim, a contact pool underneath). Everything in it is
//         soft, so it is drawn at a fraction of the screen size.
//  PANE   one thick glass slab per site, ray-marched inside its own small box. Because the ray remembers how closely it
//         missed, the silhouette can be razor sharp or honestly out of focus with the same code. The glass refracts the
//         small ROOM picture that already exists, so there is no extra render of the scene.
export const SLOTS = 4;

const common = /* glsl */`
precision highp float;
const vec3 SUN = normalize(vec3(-.34, 2.0, -1.));
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
float rr(vec2 p, vec2 b, float r){ vec2 q = abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
`;

export const fullVert = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export const roomFrag = common + /* glsl */`
varying vec2 vUv;
uniform vec2 uView; uniform vec3 uLens; uniform vec3 uCam;      // view size in css px, lens (axis x, axis y, focal px), camera
uniform float uTime, uDawn, uWall, uArchTop, uPeriod;
uniform vec3 uPC[${SLOTS}], uPR[${SLOTS}], uPU[${SLOTS}], uPN[${SLOTS}];   // pane centre, right, up, normal
uniform vec4 uPS[${SLOTS}];                                     // atlas cell, strength, blur, clear glass
uniform vec2 uHalf; uniform sampler2D uAtlas; uniform float uCells;

float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }

float arch(vec2 q, float top, float hw, float soft){
  float x = mod(q.x + .5*uPeriod, uPeriod) - .5*uPeriod, y0 = top-hw;
  float d = q.y < y0 ? abs(x)-hw : length(vec2(x, q.y-y0))-hw;
  return 1.-smoothstep(-soft, soft, d);
}
vec3 sky(vec2 q){
  vec3 c = mix(vec3(.995,.972,.935), vec3(.545,.715,.840), smoothstep(.12,1.25,q.y/uArchTop));
  vec2 s = q-vec2(-1.9,1.1*uArchTop); return c + vec3(.22,.15,.07)*exp(-dot(s,s)*.42);
}
vec3 wall(vec2 q, float soft){
  vec3 plaster = mix(vec3(.665,.636,.604), vec3(.775,.752,.722), smoothstep(-.1,1.2,q.y/uArchTop));
  plaster *= 1.-.16*exp(-q.y*3.2);
  float m0 = arch(q, uArchTop+.13, .93, soft*.6), m1 = arch(q, uArchTop+.09, .89, soft*.6);
  plaster *= 1.-.10*m0*(1.-m1);
  float o1 = arch(q, uArchTop, .80, soft), o2 = arch(q+vec2(.20,.05), uArchTop, .80, soft);
  vec3 c = mix(plaster, vec3(.985,.925,.830), o1*(1.-o2)*.95);          // the sunlit side of each opening
  c = mix(c, sky(q), o1*o2);
  float halo = arch(q, uArchTop+.3, 1.10, .55);                         // light spilling round the openings
  return c + (1.-o1)*halo*.030;
}
// how much sun gets to a point: follow the sun back to the wall and look at the opening it came through
float sunAt(vec3 p, float leaves){
  float t = (p.z+uWall)/-SUN.z; if (t < 0.) return 0.;
  vec2 q = p.xy + SUN.xy*t;
  float soft = .05+.022*t;
  float m = arch(q+vec2(.1,0.), 22., .84, soft);
  float bar = smoothstep(.0,.10+soft*.5, abs(mod(q.y+.6,5.4)-2.7)-.05);  // glazing bars
  m *= mix(.62,1.,bar);
  if (leaves > 0.) {
    vec2 s = q*vec2(1.7,.52) + vec2(sin(uTime*.23)*.16+uTime*.012, cos(uTime*.19)*.11);
    s += .35*vec2(vnoise(s*1.7+3.), vnoise(s*1.7+9.));
    float n = vnoise(s)*.50 + vnoise(s*2.35+7.3+vec2(sin(uTime*.41)*.12,0.))*.30 + vnoise(s*vec2(6.1,4.9)+vec2(cos(uTime*.6)*.2,2.))*.20;
    m *= 1.-leaves*smoothstep(.47,.62,n);
  }
  return m;
}
vec3 cell(vec4 s, vec2 q, float r){
  vec2 u = clamp(q/uHalf*.5+.5, .012, .988);                              // four rows, each blurred further than the last
  float l = clamp(log2(max(r,.001)/.022), 0., 2.999), i = floor(l), x = (s.x+u.x)/uCells;
  return mix(texture2D(uAtlas, vec2(x,(3.-i+u.y)*.25)).rgb, texture2D(uAtlas, vec2(x,(3.-min(i+1.,3.)+u.y)*.25)).rgb, l-i);
}
void main(){
  vec2 px = vec2(vUv.x, 1.-vUv.y)*uView;
  vec3 ro = uCam, rd = vec3((px.x-uLens.x)/uLens.z, -(px.y-uLens.y)/uLens.z, -1.);
  float tw = ro.z+uWall, tf = rd.y < -1e-4 ? ro.y/-rd.y : 1e5;
  float isFloor = tf < tw ? 1. : 0.;
  vec3 col; float reach;
  vec3 pw = ro+rd*tw;
  vec3 wc = wall(pw.xy, .045);
  if (isFloor > .5) {
    vec3 p = ro+rd*tf; reach = tf;
    float sun = sunAt(p, .80);
    vec3 shade = vec3(.655,.648,.648), lit = vec3(.985,.950,.885);
    vec3 light = mix(shade, lit, sun);
    // stone joints, just enough to feel the perspective
    vec2 g = abs(fract(p.xz/vec2(1.5,1.5)+vec2(.5,.13))-.5)*1.5; float w = .006+.0022*tf;
    float joint = max(1.-smoothstep(0.,w,g.x), 1.-smoothstep(0.,w*1.8,g.y));
    light *= 1.-.075*joint*exp(-tf*.10);
    light *= .985+.03*vnoise(p.xz*1.3);
    vec3 glow = vec3(0.);
    for (int k=0;k<${SLOTS};k++){
      if (uPS[k].y < .01) continue;
      vec3 N = uPN[k]; float dn = dot(SUN,N);
      float t = dot(uPC[k]-p,N)/(abs(dn)<.05 ? sign(dn+1e-6)*.05 : dn);
      if (t > 0.) {
        vec3 q3 = p+SUN*t-uPC[k]; vec2 q = vec2(dot(q3,uPR[k]), dot(q3,uPU[k]));
        float soft = .024+.075*t+uPS[k].z*.6;
        float d = rr(q, uHalf, .1);
        float thin = smoothstep(.04,.22,abs(dn));
        float m = (1.-smoothstep(-soft,soft,d))*uPS[k].y*thin;
        vec3 tint = cell(uPS[k], q, soft*.8);
        float l = dot(tint, vec3(.3,.59,.11));
        vec3 stained = clamp(mix(vec3(l), tint, 2.3), 0., 1.3);          // light keeps the colour of the site it came through
        stained = mix(vec3(.60,.60,.62), vec3(1.06), smoothstep(0.,.85,l))*mix(vec3(1.), stained/max(l,.12), .62);
        stained = mix(stained, tint, uPS[k].w);
        light *= mix(vec3(1.), clamp(stained,.30,1.12), m*(.74+.26*sun));
        // bright rim: the bevel gathers light, and splits it a little
        float rw = .016+soft*.42; vec3 e = vec3(d-.010, d, d+.010)+rw*.7;
        glow += exp(-e*e/(rw*rw))*(.035/(.035+soft*.42))*.23*uPS[k].y*thin*(.45+.55*sun);
      }
      // contact pool straight underneath
      float hb = max(uPC[k].y-uHalf.y*abs(uPU[k].y), .02);
      vec2 dl = p.xz-uPC[k].xz, ax = uPR[k].xz; float al = dot(dl,ax);
      vec2 near = dl-ax*clamp(al,-uHalf.x*.86,uHalf.x*.86);
      float rad = .10+hb*.62;
      light *= 1.-.26*exp(-dot(near,near)/(rad*rad))/(1.+hb*2.4)*uPS[k].y;
    }
    col = light+glow;
    // polished stone: a faint soft reflection of the wall and the panes
    vec3 rr3 = vec3(rd.x,-rd.y,rd.z); float graze = pow(1.-clamp(-rd.y/length(rd),0.,1.), 4.);
    float tr = (p.z+uWall); vec3 rcol = wall((p+rr3*tr).xy, .3);
    for (int k=0;k<${SLOTS};k++){
      if (uPS[k].y < .01) continue;
      float dn = dot(rr3,uPN[k]); if (abs(dn)<.03) continue;
      float t = dot(uPC[k]-p,uPN[k])/dn; if (t<0.) continue;
      vec3 q3 = p+rr3*t-uPC[k]; vec2 q = vec2(dot(q3,uPR[k]),dot(q3,uPU[k]));
      float soft = .05+.10*t+uPS[k].z;
      rcol = mix(rcol, cell(uPS[k],q,soft), (1.-smoothstep(-soft,soft,rr(q,uHalf,.1)))*.7*uPS[k].y*(1.-uPS[k].w*.7));
    }
    col = mix(col, rcol, .05+.34*graze);
    col = mix(col, vec3(.88,.858,.828), 1.-exp(-max(tf-6.,0.)*.035));    // air
    col *= 1.-.20*smoothstep(tw-.9, tw, tf);
  } else { col = wc; reach = tw; }
  // shafts of light hanging in the air
  float sh = 0., j = ign(gl_FragCoord.xy);
  for (int i=0;i<5;i++){ float t = (float(i)+.25+.5*j)/5.*min(reach,tw); sh += sunAt(ro+rd*t, 0.); }
  col += vec3(1.,.95,.85)*(sh/5.)*.034;
  col = mix(vec3(.90,.895,.89), col, uDawn);                               // first second: the sun comes up
  gl_FragColor = vec4(col+(j-.5)/255., 1.);
}`;

export const blitFrag = common + /* glsl */`
varying vec2 vUv; uniform sampler2D uBg;
void main(){ gl_FragColor = vec4(texture2D(uBg, vUv).rgb+(ign(gl_FragCoord.xy+3.)-.5)/200., 1.); }`;

export const paneVert = /* glsl */`
uniform vec3 uB; uniform float uPad; varying vec3 vP;
void main(){ vP = position*2.*(uB+uPad); gl_Position = projectionMatrix*modelViewMatrix*vec4(vP,1.); }`;

export const paneFrag = common + /* glsl */`
varying vec3 vP;
uniform vec3 uB, uRo; uniform mat3 uRot; uniform float uPad, uBlur, uPix, uHaze, uImgOn, uClear, uFade, uFocal;
uniform vec2 uRes, uImgC, uImgH, uLabC, uLabH; uniform sampler2D uImg, uBg, uLab, uTall;
uniform float uTallMix, uScroll, uTexW, uHover;
const float RC = .085, RE = .026;

float sd(vec3 p){ vec2 w = vec2(rr(p.xy,uB.xy,RC), abs(p.z)-uB.z)+RE; return min(max(w.x,w.y),0.)+length(max(w,0.))-RE; }
vec3 nrm(vec3 p, float e){ vec2 k = vec2(1,-1); return normalize(k.xyy*sd(p+k.xyy*e)+k.yyx*sd(p+k.yyx*e)+k.yxy*sd(p+k.yxy*e)+k.xxx*sd(p+k.xxx*e)); }
vec2 iuv(vec2 h){ return clamp((h-uImgC)/uImgH*.5+.5, .0035, .9965); }
vec3 site(vec2 h, float r, vec2 gx, vec2 gy){                                             // the website, in or out of focus
  vec2 u = iuv(h);
  if (r < .0035) {
    vec3 a = textureGrad(uImg, u, gx, gy).rgb;
    if (uTallMix > .001) a = mix(a, textureGrad(uTall, vec2(u.x, 1.-((1.-u.y)*.25+uScroll*.75)), gx*vec2(1.,.25), gy*vec2(1.,.25)).rgb, uTallMix);
    return a;
  }
  vec3 c = vec3(0.); float lod = max(0., log2(r/(2.*uImgH.x)*uTexW*.55)), j = ign(gl_FragCoord.xy)*6.283;
  for (int i=0;i<14;i++){ float a = float(i)*2.39996+j*.35, q = sqrt((float(i)+.5)/14.);
    c += textureLod(uImg, iuv(h+vec2(cos(a),sin(a))*r*q), lod).rgb; }
  return c/14.;
}
float ink(vec2 q, float bias){ vec2 u = (q-uLabC)/uLabH*.5+.5; vec2 in01 = step(vec2(0.),u)*step(u,vec2(1.)); return texture2D(uLab,u,bias).a*in01.x*in01.y; }
vec3 film(float x){ return .5+.5*cos(6.28318*(x+vec3(.0,.36,.68))); }

void main(){
  vec3 rd = normalize(vP-uRo), ro = uRo, B = uB+uPad, iv = 1./rd;
  vec3 a0 = (-B-ro)*iv, a1 = (B-ro)*iv, mn = min(a0,a1), mx = max(a0,a1);
  float tN = max(max(mn.x,max(mn.y,mn.z)),0.), tF = min(mx.x,min(mx.y,mx.z));
  float t = tN, best = 1e9, bt = t; bool hit = false;
  for (int i=0;i<30;i++){ float d = sd(ro+rd*t); if (d<best){best=d;bt=t;} if (d<.0005){hit=true;break;} t += d; if (t>tF) break; }
  if (!hit) t = bt;
  float pix = uPix*t, cone = uBlur+pix*1.1;
  float cov = hit ? 1. : 1.-smoothstep(0.,cone,best);
  cov *= uFade;
  if (cov < .004) discard;
  vec3 p = ro+rd*t, n = nrm(p, .0012+uBlur*.35);
  if (!hit) p -= n*sd(p);                                                // near misses are shaded from the true surface
  if (dot(n,rd) > 0.) n = normalize(n-rd*dot(n,rd)*1.02);
  float detail = 1.-smoothstep(.002,.032,uBlur);
  float ndv = mix(.92,clamp(-dot(n,rd),.10,1.),detail), bev = 1.-abs(n.z), crisp = 1./(1.+uBlur*28.);
  vec3 nW = uRot*n, rW = uRot*rd, R = reflect(rW,nW);

  // into the glass
  vec3 r1 = refract(rd,n,.665);
  float zi = -uB.z*.5, ti = (zi-p.z)/(abs(r1.z)<1e-3 ? 1e-3 : r1.z);
  float tb = ((r1.z<0.?-uB.z:uB.z)-p.z)/(abs(r1.z)<1e-3 ? 1e-3 : r1.z);
  vec2 h = p.xy+r1.xy*clamp(ti,0.,.6), qb = p.xy+r1.xy*clamp(tb,0.,.6);
  vec2 gx = clamp(dFdx(h)/uImgH*.5, -.006, .006)*.66, gy = clamp(dFdy(h)/uImgH*.5, -.006, .006)*.66;   // taken here: gradients are undefined inside a branch
  h = h-2.*sign(h)*max(abs(h)-uB.xy,0.);                                // bounce off the side walls, like real acrylic
  float back = step(0.,rd.z);

  vec2 su = gl_FragCoord.xy/uRes;
  vec2 bend = -nW.xy*.085*bev - (p.xy/uB.xy)*pow(max(abs(p.x)/uB.x,abs(p.y)/uB.y),6.)*.012*vec2(1.,1.);
  vec3 bg = texture2D(uBg, clamp(su+bend*uFocal/uRes, .002,.998)).rgb;
  vec3 clear = bg*vec3(.962,.974,.972)+.020;

  float idd = rr(h-uImgC,uImgH,.035), aa = max(pix*1.2,uBlur*.9);
  float ia = step(0.,ti)*(1.-smoothstep(-aa,aa,idd))*uImgOn*(1.-uClear);
  vec3 base = clear;
  // the far edge of the slab, seen through the front face: this is what makes it thick
  float db = rr(qb,uB.xy,RC), fine = detail*(1.-smoothstep(.0035,.010,fwidth(db)));   // drop lines thinner than a pixel
  float dk = exp(-pow((db+.016)/.0075,2.))*fine, ln = exp(-pow((db+.031)/.0050,2.))*fine;
  vec3 fl = film(ndv*1.6+p.x*.55+p.y*.8+rd.x*1.2);
  vec3 amber = vec3(1.,.69,.125);
  base *= 1.-.30*dk;
  base = mix(base, mix(fl*.55+.45,amber,uClear), ln*mix(.62,.96,uClear));
  // a hairline of shadow round the picture so it sits inside, not on top
  base *= 1.-.16*exp(-max(idd,0.)*55.)*uImgOn*(1.-uClear)*step(0.,ti);
  if (ia > .003) {
    vec3 im = site(h, uBlur+(1.-crisp)*.002, gx, gy);
    im = mix(im, im*.72+.25, back);                                     // from behind, through the backing
    base = mix(base, im, ia);
  }
  // lettering on the front face, and its soft shadow deeper in the glass
  if (uBlur < .12) {
    float front = smoothstep(.5,.9,abs(n.z));
    float s = ink(mix(p.xy,qb,.45)+vec2(.006,-.004),2.2)*.20*uClear*smoothstep(-.40,-.36,p.y), k = ink(p.xy,-.4+uBlur*70.)*front;
    base *= 1.-s*crisp;
    base = mix(base, vec3(.078,.070,.059), k*.94*mix(1.,.35,back)*crisp*crisp);
  }
  // bevel and side walls: the picture's own colour carried to the edge
  vec3 bleed = mix(clear, textureLod(uImg, iuv(p.xy), 5.).rgb*.9+.16, .62*uImgOn*(1.-uClear));
  bleed = mix(bleed, amber, uClear*.22);
  float side = smoothstep(.10,.75,bev);
  vec3 col = mix(base, bleed, side*.88);
  col *= mix(1., mix(.50,1.,smoothstep(0.,.55,ndv)), .85*detail);         // glass on white is drawn by its dark line
  col = mix(col, fl*.72+.30, (side*.44+pow(1.-ndv,3.)*.30)*mix(1.,.55,uClear)*mix(.22,1.,detail));
  // sun and skylight on the surface
  float F = min(.035+.965*pow(1.-ndv,5.), .38);
  vec3 env = mix(vec3(.80,.79,.775), vec3(1.,.99,.97), smoothstep(-.25,.7,R.y));
  col = mix(col, env, F*.75*mix(.35,1.,detail));
  float sp = pow(max(dot(R,SUN),0.),70.)*.6+pow(max(dot(R,normalize(vec3(.45,.8,.55))),0.),26.)*.75*side+pow(max(dot(R,normalize(vec3(-.8,.35,.5))),0.),30.)*.5*side;
  col += sp*vec3(1.,.97,.9)*mix(.1,1.,detail);
  float face = 1.-smoothstep(.0,.010,bev), bd = R.x+R.y*.55;
  float st = exp(-pow((bd-.30)/.070,2.))*.16+exp(-pow((bd-.45)/.016,2.))*.15+exp(-pow((bd+.62)/.12,2.))*.12;
  col += st*face*(1.-back)*vec3(1.,.985,.95)*(1.+uHover*.5);
  col += fl*face*st*.10;
  col = mix(col, vec3(.945,.932,.910), uHaze);
  col += (ign(gl_FragCoord.xy)-.5)/255.;
  gl_FragColor = vec4(clamp(col,0.,1.)*cov, cov);
}`;
