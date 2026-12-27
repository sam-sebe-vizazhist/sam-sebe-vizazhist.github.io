import { makeInk } from './ink.js';

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
`;
const QUAD = `${HEAD}
void main(){ vec2 p = vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); gl_Position = vec4(p,0.,1.); }`;

// Комната в отражении: темнота, силуэт ёлки, отсвет на полу
const ROOM = `${HEAD}
uniform vec2 uRes, uPix; uniform vec3 uTree; uniform float uSoft; out vec4 o;
void main(){
  vec2 p = vec2(gl_FragCoord.x/uPix.x, 1.-gl_FragCoord.y/uPix.y)*uRes;
  vec2 q = p/uRes;
  vec3 c = mix(vec3(.060,.040,.066), vec3(.105,.048,.046), smoothstep(.1,1.,q.y));
  c += vec3(.10,.045,.02)*exp(-pow((q.y-.93)*7.,2.))*exp(-pow((p.x-uTree.x)/uRes.y*2.6,2.));
  c += vec3(.030,.040,.075)*exp(-pow(length((q-vec2(.02,.16))*vec2(1.6,2.4)),2.)*3.);
  float ty = (p.y-uTree.y)/uTree.z;
  float half_ = .02+.31*pow(clamp(ty,0.,1.),.92);
  float d = abs(p.x-uTree.x)/uTree.z - half_;
  float body = smoothstep(.05,-.07,d)*smoothstep(-.05,.10,ty)*smoothstep(1.06,.93,ty);
  c = mix(c, vec3(.030,.052,.040)+vec3(.13,.062,.020)*(.35+.65*ty), body*.85);
  o = vec4(c*(uSoft>.5?1.25:1.),1.);
}`;

const LIGHT_VS = `${HEAD}
layout(location=0) in vec4 a0; layout(location=1) in vec4 a1;
uniform vec2 uRes, uPar; uniform vec3 uTree; uniform float uT, uFocus, uSoft, uUnit;
out vec2 q; out vec3 col; out vec2 cat; out float soft;
void main(){
  q = vec2(gl_VertexID&1, gl_VertexID>>1)*2.-1.;
  vec2 c = a0.w < 0. ? a0.xy*uRes : uTree.xy + a0.xy*uTree.z;
  c += uPar*(a0.w < 0. ? 5. : 9.+a0.z*9.);
  float r = abs(a0.w)*uUnit*uFocus*(1.+a0.z*.18);
  float tw = .80+.20*sin(uT*(.5+fract(a1.w*7.3)*1.4)+a1.w*40.);
  tw *= mix(1., .35+.65*smoothstep(-.3,.5,sin(uT*.7+a1.w*90.)), step(.80,fract(a1.w*3.7)));
  col = a1.rgb*tw/(.55+.45*uFocus*uFocus);
  cat = (c-uRes*.5)/uRes.y*1.05; soft = uSoft;
  vec2 p = c + q*r*mix(1.,3.6,uSoft);
  gl_Position = vec4(p.x/uRes.x*2.-1., 1.-p.y/uRes.y*2., 0., 1.);
}`;
const LIGHT_FS = `${HEAD}
in vec2 q; in vec3 col; in vec2 cat; in float soft; out vec4 o;
void main(){
  float d = length(q);
  if (soft>.5) { o = vec4(col*exp(-d*d*3.2)*(1.-d*d)*.27*step(d,1.),1.); return; }
  float a = smoothstep(1.,.93,d)*smoothstep(1.,.93,length(q+cat*.62)/1.04);
  float ring = mix(.66,1.,smoothstep(.55,.95,d));
  o = vec4(col*a*ring,1.);
}`;

// След пальца: капсула от точки к точке
const WIPE_VS = `${HEAD}
uniform vec2 uRes, uA, uB; uniform float uR; out vec2 p;
void main(){
  vec2 q = vec2(gl_VertexID&1, gl_VertexID>>1);
  p = mix(min(uA,uB)-uR, max(uA,uB)+uR, q);
  gl_Position = vec4(p.x/uRes.x*2.-1., 1.-p.y/uRes.y*2., 0., 1.);
}`;
const WIPE_FS = `${HEAD}
in vec2 p; uniform vec2 uA,uB; uniform float uR; out vec4 o;
void main(){
  vec2 d=uB-uA; float t=clamp(dot(p-uA,d)/max(dot(d,d),1e-4),0.,1.);
  o = vec4(clamp(1.-length(p-uA-d*t)/uR,0.,1.)); }`;

const DROP_VS = `${HEAD}
layout(location=0) in vec4 a; uniform vec2 uRes; out vec2 q; out float st;
void main(){ q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; st=a.w;
  vec2 p=a.xy+q*a.z*vec2(1.,1.+a.w)*1.12; gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);}`;
const DROP_FS = `${HEAD}
in vec2 q; in float st; out vec4 o;
void main(){ vec2 e=q*1.12; e.x*=1.+max(0.,-e.y)*st*.55; float d=length(e); float a=smoothstep(1.,.86,d);
  if(a<=0.) discard; float h=sqrt(max(0.,1.-d*d)); o=vec4(e*.5+.5,h,a); }`;

const MAIN = `${HEAD}
uniform sampler2D uBg,uSoftT,uWipe,uDrops,uNoise,uInk,uFinger;
uniform vec2 uRes; uniform float uDpr,uT,uInkT,uFingerT,uEvap,uInkLen,uDim,uBevel;
uniform vec4 uInkR,uFingerR; uniform vec2 uPar; out vec4 o;
vec2 T(vec2 p){ return vec2(p.x/uRes.x,1.-p.y/uRes.y); }
vec3 room(vec2 p){ return texture(uBg,T(p)).rgb; }
vec3 soft(vec2 p){ return texture(uSoftT,T(p)).rgb; }
vec4 ink(sampler2D s, vec4 r, vec2 p){ return texture(s,(p-r.xy)/r.zw); }
float clearAt(vec2 p){
  float n = texture(uNoise,p/210.).r;
  float m = texture(uWipe,T(p)).r;
  float w = smoothstep(.10,.42,m+(n-.5)*.16);
  vec4 f = ink(uFinger,uFingerR,p);
  float g = f.a*smoothstep(0.,.35,f.r+(n-.5)*.2)*smoothstep(0.,.008,uFingerT-f.g);
  return max(w,g*.96);
}
float waxH(vec2 p){
  vec4 L = ink(uInk,uInkR,p);
  // борозды тянутся вдоль штриха, но «плывут», чтобы не было ровных колец
  float w = texture(uNoise,p/170.).r-.5;
  float s = texture(uNoise,vec2(L.b*.030+w*.10+.13,L.g*uInkLen/2600.+w*.05)).g;
  float s2 = texture(uNoise,p/120.+.4).r;
  float ridge = smoothstep(-.05,.42,L.r)*(1.-.20*smoothstep(.42,1.,L.r));
  return ridge*(.80+.13*s+.34*(s2-.3));
}
void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y*uDpr-gl_FragCoord.y)/uDpr;
  // фаска зеркала
  vec2 e2 = min(p,uRes-p); float e = min(e2.x,e2.y);
  vec2 en = e2.x<e2.y ? vec2(p.x<uRes.x*.5?-1.:1.,0.) : vec2(0.,p.y<uRes.y*.5?-1.:1.);
  float bev = 1.-smoothstep(uBevel-.6,uBevel+.6,e);
  vec2 bp = p + en*bev*(-46.);
  float line = exp(-pow((e-uBevel)/.75,2.));

  vec4 N = texture(uNoise,p/256.);
  vec4 D = texture(uDrops,T(p));
  float dc = D.a; vec2 dn = (D.rg/max(D.a,.001)*2.-1.);

  float c0 = clearAt(p), cx = clearAt(p+vec2(1.4,0.)), cy = clearAt(p+vec2(0.,1.4));
  vec2 cg = vec2(cx-c0,cy-c0);
  float big = texture(uNoise,p/620.+.3).r;
  float ev = smoothstep(big*.62,big*.62+.38,uEvap);
  float fog = (1.-c0)*(1.-ev);
  float rim = clamp(length(cg)*2.2,0.,1.)*(1.-ev);

  vec3 clean = room(bp - cg*22.*(1.-ev));
  clean += soft(bp)*.42;
  clean *= 1.-.10*bev;

  // конденсат: свет ёлки рассеивается в мелких каплях
  vec2 mn = N.ba*2.-1.;
  vec3 s = soft(bp+mn*9.);
  float cool = mix(1.10,.60,smoothstep(0.,1.,p.y/uRes.y));
  vec3 haze = s*1.28 + vec3(.440,.418,.462)*cool*(.90+.22*(big-.5));
  haze *= .955+.075*N.g+.05*(N.r-.5);
  haze *= 1.-.045*length(mn);
  haze += .022*dot(mn,normalize(vec2(-.5,-.8)));
  float dens = .90+.10*big;
  vec3 col = mix(clean,haze,fog*dens);

  // водяной валик по краю следа
  float lit = dot(normalize(cg+1e-5),normalize(vec2(.5,.85)));
  col += rim*(max(lit,0.)*.22*vec3(1.,.95,.95) + max(-lit,0.)*-.10);

  // помада и её отражение в амальгаме
  vec4 G = ink(uInk,uInkR,p-vec2(2.6,3.8));
  float ghost = G.a*smoothstep(0.,.35,G.r)*smoothstep(0.,.010,uInkT-G.g);
  col = mix(col,col*vec3(.36,.20,.22),ghost*.80);
  vec4 L = ink(uInk,uInkR,p);
  float on = L.a*smoothstep(0.,.006,uInkT-L.g);
  if(on>.002){
    float h0=waxH(p),hx=waxH(p+vec2(.7,0.)),hy=waxH(p+vec2(0.,.7));
    vec3 n = normalize(vec3((h0-hx)*2.1,(h0-hy)*2.1,1.));
    vec3 l = normalize(vec3(-.42,-.62,.66)), hv = normalize(l+vec3(0.,0.,1.));
    float df = max(dot(n,l),0.);
    vec3 wax = vec3(.700,.014,.075)*(.24+1.16*df);
    wax += pow(max(dot(n,hv),0.),22.)*.20*vec3(1.,.72,.72);
    wax += pow(max(dot(n,normalize(vec3(-.55,-.80,.75))),0.),90.)*.55*vec3(1.,.90,.88);
    wax += pow(max(dot(n,normalize(vec3(.55,.75,.45))),0.),6.)*.10*vec3(1.,.45,.25);
    wax += soft(p+n.xy*160.)*.22;
    float gap = texture(uNoise,vec2(L.b*.30+.37,L.g*uInkLen/520.)).g*.6+texture(uNoise,p/96.).r*.4;
    float body = smoothstep(.10,.30,L.r*1.15+(gap-.5)*.75);
    col = mix(col,mix(col*.35+wax*.55,wax,body),on*smoothstep(.0,.12,L.r+(gap-.42)*.35));
  }

  // капли переворачивают картинку, как линзы
  if(dc>.01){
    float h = D.b/max(D.a,.001);
    vec3 r = room(bp-dn*(34.+20.*h))*1.15+soft(bp-dn*60.)*.35;
    r += pow(max(0.,dot(normalize(vec3(dn,h+.25)),normalize(vec3(-.45,-.62,.62)))),26.)*.95;
    r *= mix(.42,1.,smoothstep(.0,.55,h));
    r += .10*smoothstep(.2,1.,dn.y)*(1.-h);
    col = mix(col,r,dc*.94);
  }

  col += line*(.16+.5*soft(p+en*30.))*(p.x+p.y<(uRes.x+uRes.y)*.5?1.:.55);
  vec2 v = p/uRes-.5; col *= 1.-dot(v,v)*.62;
  col *= uDim;
  col = col/(1.+max(col-.72,0.)*.55);
  col += (fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)-.5)/170.;
  o = vec4(col,1.);
}`;

const rnd = ((s) => () => ((s = (s * 16807) % 2147483647) / 2147483647))(20271);

function noiseTexture() {
  const S = 512, px = new Uint8Array(S * S * 4);
  const layer = (cells) => {
    const g = Float32Array.from({ length: cells * cells }, rnd);
    return (x, y) => {
      const u = (x / S) * cells, v = (y / S) * cells, i = Math.floor(u), j = Math.floor(v);
      let f = u - i, h = v - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h);
      const a = (m, n) => g[((n % cells) * cells) + (m % cells)];
      return (a(i, j) * (1 - f) + a(i + 1, j) * f) * (1 - h) + (a(i, j + 1) * (1 - f) + a(i + 1, j + 1) * f) * h;
    };
  };
  const o1 = layer(8), o2 = layer(16), o3 = layer(32), o4 = layer(64), f1 = layer(256), f2 = layer(128);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    px[i] = 255 * Math.min(1, Math.max(0, (o1(x, y) * 0.46 + o2(x, y) * 0.28 + o3(x, y) * 0.16 + o4(x, y) * 0.1 - 0.5) * 1.7 + 0.5));
    px[i + 1] = 255 * (f1(x, y) * 0.6 + f2(x, y) * 0.4);
    px[i + 2] = px[i + 3] = 128;
  }
  // микрокапли конденсата: нормали маленьких полусфер
  for (let n = 0; n < 15000; n++) {
    const cx = rnd() * S, cy = rnd() * S, r = 1.1 + rnd() ** 4 * 3.6, R = Math.ceil(r);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const d = Math.hypot(i, j) / r; if (d > 1) continue;
      const q = ((((cy + j) | 0) + S) % S * S + (((cx + i) | 0) + S) % S) * 4;
      px[q + 2] = 128 + (i / r) * 120; px[q + 3] = 128 + (j / r) * 120;
    }
  }
  return { S, px };
}

function makeLights() {
  const L = [];
  const warm = [1.0, 0.56, 0.22], pale = [1.0, 0.74, 0.44], red = [0.95, 0.10, 0.09], ice = [0.55, 0.72, 0.95];
  const add = (x, y, z, r, c, k) => L.push(x, y, z, r, c[0] * k, c[1] * k, c[2] * k, rnd());
  // гирлянда по спирали вокруг ёлки
  const turns = 9.3, N = 250;
  for (let i = 0; i < N; i++) {
    const t = Math.sqrt((i + 0.5) / N), a = t * turns * Math.PI * 2;
    const w = 0.015 + 0.30 * t;
    const z = Math.sin(a);
    if (z < -0.35 && rnd() < 0.7) continue;
    const x = Math.cos(a) * w * (0.86 + rnd() * 0.2) + (rnd() - 0.5) * 0.03;
    const y = 0.05 + t * 0.90 + z * 0.03 * (0.4 + t) + (rnd() - 0.5) * (0.03 + 0.045 * t);
    const c = rnd() < 0.17 ? red : rnd() < 0.08 ? ice : rnd() < 0.45 ? pale : warm;
    const big = rnd() < 0.12;
    add(x, y, z, big ? 1.15 + rnd() * 0.35 : 0.42 + rnd() * 0.45, c, big ? 0.20 + rnd() * 0.18 : (0.42 + rnd() * 0.62) * (z < 0 ? 0.5 : 1));
  }
  add(0, 0.012, 1, 1.35, [1.0, 0.80, 0.52], 1.1);
  add(0.004, 0.016, 1, 0.8, [1.0, 0.86, 0.66], 0.6);
  // далёкие окна за спиной
  for (let i = 0; i < 26; i++) {
    const left = rnd() < 0.5;
    add(left ? rnd() * 0.24 : 0.78 + rnd() * 0.24, 0.05 + rnd() * 0.62, 0, -(0.9 + rnd() * 1.1), rnd() < 0.6 ? ice : pale, 0.05 + rnd() * 0.10);
  }
  return new Float32Array(L);
}

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    gl.getExtension('EXT_color_buffer_float');
    this.p = {
      room: this.program(QUAD, ROOM), light: this.program(LIGHT_VS, LIGHT_FS),
      wipe: this.program(WIPE_VS, WIPE_FS), drop: this.program(DROP_VS, DROP_FS), main: this.program(QUAD, MAIN),
    };
    this.empty = gl.createVertexArray();
    const lights = makeLights();
    this.nLights = lights.length / 8;
    this.lightVao = this.instanced(lights, [4, 4], gl.STATIC_DRAW).vao;
    this.maxDrops = 420;
    this.dropData = new Float32Array(this.maxDrops * 4);
    this.dropBuf = this.instanced(this.dropData, [4], gl.DYNAMIC_DRAW);
    const n = noiseTexture();
    this.noise = this.texture(n.S, n.S, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, n.px, gl.REPEAT);
    this.blank = this.texture(1, 1, gl.RGBA16F, gl.RGBA, gl.FLOAT, new Float32Array([0, 2, 0, 0]));
    this.ink = this.finger = null;
    this.inkT = this.fingerT = 0; this.evap = 0; this.focus = 1.25; this.dim = 1;
    this.par = [0, 0]; this.parTo = [0, 0];
    this.drops = []; this.t = 0; this.quality = 1;
    this.resize();
  }

  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  instanced(data, sizes, usage) {
    const gl = this.gl, vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    const stride = sizes.reduce((a, b) => a + b) * 4; let off = 0;
    sizes.forEach((s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(i, 1); off += s * 4; });
    gl.bindVertexArray(null);
    return { vao, buf };
  }

  texture(w, h, internal, format, type, data, wrap) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, wrap || gl.CLAMP_TO_EDGE);
    return t;
  }

  target(w, h) {
    const gl = this.gl; w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    const tex = this.texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null), fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fb, w, h };
  }

  resize() {
    const gl = this.gl, c = this.canvas;
    this.w = c.clientWidth; this.h = c.clientHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2) * this.quality;
    c.width = Math.round(this.w * this.dpr); c.height = Math.round(this.h * this.dpr);
    for (const k of ['bg', 'softT', 'wipe', 'dropT']) if (this[k]) { gl.deleteTexture(this[k].tex); gl.deleteFramebuffer(this[k].fb); }
    const b = Math.min(1.2, this.dpr * 0.6);
    this.bg = this.target(this.w * b, this.h * b);
    this.softT = this.target(this.w / 7, this.h / 7);
    this.wipe = this.target(this.w * 0.6, this.h * 0.6);
    this.dropT = this.target(this.w * Math.min(this.dpr, 1.6), this.h * Math.min(this.dpr, 1.6));
    const th = Math.min(this.h * 0.60, this.w * 1.36);
    this.tree = [this.w * 0.5, this.h * 0.955 - th, th];
    this.unit = Math.max(9, th * 0.027);
    this.brush = Math.min(92, Math.max(40, this.w * 0.115));
    this.cell = 22; this.gw = Math.ceil(this.w / this.cell); this.gh = Math.ceil(this.h / this.cell);
    this.grid = new Uint8Array(this.gw * this.gh); this.wiped = 0;
  }

  upload(ink, x, y, old) {
    const gl = this.gl;
    if (old) gl.deleteTexture(old.tex);
    const tex = this.texture(ink.W, ink.H, gl.RGBA16F, gl.RGBA, gl.FLOAT, ink.data);
    return { tex, rect: [x - ink.pad, y - ink.pad, ink.boxW, ink.boxH], length: ink.length, feet: ink.feet.map((f) => ({ x: f.x + x - ink.pad, y: f.y + y - ink.pad, t: f.t })) };
  }

  reset() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.wipe.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    this.grid.fill(0); this.wiped = 0; this.inkT = this.fingerT = this.evap = 0; this.focus = 1.3; this.dim = 1; this.drops = [];
    for (let i = 0; i < 46; i++) this.addDrop(rnd() * this.w, rnd() * this.h, 0.8 + rnd() ** 3 * 2.4, 1e9);
  }

  setFinger(lines, o) { const i = makeInk(lines, o); this.finger = this.upload(i, o.x, o.y(i), this.finger); }
  setInk(lines, o) { const i = makeInk(lines, o); this.ink = this.upload(i, o.x, o.y(i), this.ink); }

  addDrop(x, y, r, wait = 0) {
    if (this.drops.length >= this.maxDrops) this.drops.splice(this.drops.findIndex((d) => d.wait > 1e6), 1);
    this.drops.push({ x, y, r, v: 0, wait, st: 0, ph: rnd() * 9, trail: 0 });
  }

  stroke(x0, y0, x1, y1, R = this.brush, track = true) {
    const gl = this.gl, { p, u } = this.p.wipe;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.wipe.fb); gl.viewport(0, 0, this.wipe.w, this.wipe.h);
    gl.useProgram(p); gl.bindVertexArray(this.empty);
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform2f(u.uRes, this.w, this.h); gl.uniform2f(u.uA, x0, y0); gl.uniform2f(u.uB, x1, y1); gl.uniform1f(u.uR, R);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
    if (!track) return;
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len / 12));
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n, r = R * 0.8;
      for (let gy = Math.max(0, ((y - r) / this.cell) | 0); gy <= Math.min(this.gh - 1, ((y + r) / this.cell) | 0); gy++)
        for (let gx = Math.max(0, ((x - r) / this.cell) | 0); gx <= Math.min(this.gw - 1, ((x + r) / this.cell) | 0); gx++) {
          const q = gy * this.gw + gx;
          if (!this.grid[q] && Math.hypot((gx + 0.5) * this.cell - x, (gy + 0.5) * this.cell - y) < r) { this.grid[q] = 1; this.wiped++; }
        }
    }
    // палец сгребает воду к краю следа
    for (const d of this.drops) if (d.wait > 0 && Math.hypot(d.x - x1, d.y - y1) < R * 0.75) d.dead = true;
    if (Math.random() < len / 52) {
      const a = Math.atan2(y1 - y0, x1 - x0) + (Math.random() < 0.5 ? 1 : -1) * (1.2 + Math.random() * 0.5), k = R * (0.72 + Math.random() * 0.16);
      const r = 1 + Math.random() ** 2.4 * 4.4;
      if (this.evap < 0.2) this.addDrop(x1 + Math.cos(a) * k, y1 + Math.sin(a) * k, r, r > 3.3 ? 0.25 + Math.random() * 1.6 : 1e9);
    }
  }

  get coverage() { return this.wiped / (this.gw * this.gh); }

  stepDrops(dt) {
    for (const d of this.drops) {
      if (this.evap > 0.25) { d.r -= dt * (d.r > 2.6 ? 1.5 : 0.7); if (d.r < 0.5) d.dead = true; }
      if (d.wait > 0) { d.wait -= dt; continue; }
      // капля то цепляется, то срывается
      const goal = Math.max(0, d.r - 2.4) * 46 * (0.35 + 0.65 * Math.max(0, Math.sin(this.t * 1.7 + d.ph) + 0.35));
      d.v += (goal - d.v) * Math.min(1, dt * 5);
      const y0 = d.y, x0 = d.x;
      d.y += d.v * dt; d.x += Math.sin(d.y * 0.045 + d.ph) * d.v * dt * 0.10;
      d.st += (Math.min(0.75, d.v / 150) - d.st) * Math.min(1, dt * 6);
      if (d.v > 1) {
        this.stroke(x0, y0 - d.r, d.x, d.y, d.r * 1.55, false);
        d.trail += d.v * dt;
        if (d.trail > 13 + d.ph * 3) { d.trail = 0; this.addDrop(d.x + (Math.random() - 0.5) * 2, d.y - d.r * 2.4, 0.8 + Math.random() * 1.1, 1e9); d.r *= 0.965; }
      }
      if (d.y > this.h + 20) d.dead = true;
    }
    for (const a of this.drops) if (a.v > 4 && !a.dead) for (const b of this.drops) {
      if (a === b || b.dead || b.y < a.y - a.r) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r) { b.dead = true; a.r = Math.min(8, Math.cbrt(a.r ** 3 + b.r ** 3)); }
    }
    this.drops = this.drops.filter((d) => !d.dead);
  }

  frame(dt) {
    const gl = this.gl; this.t += dt;
    for (let i = 0; i < 2; i++) this.par[i] += (this.parTo[i] + Math.sin(this.t * (0.23 + i * 0.08)) * 0.25 - this.par[i]) * Math.min(1, dt * 3);
    this.stepDrops(dt);

    for (const [t, s] of [[this.bg, 0], [this.softT, 1]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); gl.disable(gl.BLEND);
      const r = this.p.room; gl.useProgram(r.p); gl.bindVertexArray(this.empty);
      gl.uniform2f(r.u.uRes, this.w, this.h); gl.uniform2f(r.u.uPix, t.w, t.h); gl.uniform3fv(r.u.uTree, this.tree); gl.uniform1f(r.u.uSoft, s);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const l = this.p.light; gl.useProgram(l.p); gl.bindVertexArray(this.lightVao);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform2f(l.u.uRes, this.w, this.h); gl.uniform2fv(l.u.uPar, this.par); gl.uniform3fv(l.u.uTree, this.tree);
      gl.uniform1f(l.u.uT, this.t); gl.uniform1f(l.u.uFocus, this.focus); gl.uniform1f(l.u.uSoft, s); gl.uniform1f(l.u.uUnit, this.unit);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nLights);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.dropT.fb); gl.viewport(0, 0, this.dropT.w, this.dropT.h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (this.drops.length) {
      this.drops.forEach((d, i) => this.dropData.set([d.x, d.y, d.r, d.st], i * 4));
      gl.useProgram(this.p.drop.p); gl.bindVertexArray(this.dropBuf.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.dropBuf.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.dropData, 0, this.drops.length * 4);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(this.p.drop.u.uRes, this.w, this.h);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.drops.length);
    }
    gl.disable(gl.BLEND);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const { p, u } = this.p.main; gl.useProgram(p); gl.bindVertexArray(this.empty);
    const bind = (i, name, tex) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u[name], i); };
    bind(0, 'uBg', this.bg.tex); bind(1, 'uSoftT', this.softT.tex); bind(2, 'uWipe', this.wipe.tex); bind(3, 'uDrops', this.dropT.tex);
    bind(4, 'uNoise', this.noise); bind(5, 'uInk', this.ink?.tex || this.blank); bind(6, 'uFinger', this.finger?.tex || this.blank);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(u.uRes, this.w, this.h); gl.uniform1f(u.uDpr, this.canvas.height / this.h);
    gl.uniform1f(u.uInkT, this.inkT); gl.uniform1f(u.uFingerT, this.fingerT); gl.uniform1f(u.uEvap, this.evap);
    gl.uniform1f(u.uInkLen, this.ink?.length || 1); gl.uniform1f(u.uDim, this.dim); gl.uniform1f(u.uBevel, Math.max(9, this.w * 0.026));
    gl.uniform4fv(u.uInkR, this.ink?.rect || [0, 0, 1, 1]); gl.uniform4fv(u.uFingerR, this.finger?.rect || [0, 0, 1, 1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
