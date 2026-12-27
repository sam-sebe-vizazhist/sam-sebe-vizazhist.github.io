// Сцена на WebGL2: ночь, салют, открытка с бантом, ёлочка, свечение.
import * as S from './shaders.js?v=4';
import { Fire } from './fire.js?v=4';
import { treePath, starPath } from './tree.js?v=4';

const { CAM, CH, THICK, LIGHTS } = S;
export const BOW_Y = 0.05, STAR = [0, -0.185];
const TREE = treePath(), STARLINE = starPath();
// лучики вокруг звезды
const RAYS = Array.from({ length: 8 }, (_, i) => { const a = Math.PI * (i / 4 + 0.125), r0 = 0.043, r1 = i % 2 ? 0.056 : 0.053; return [[Math.cos(a) * r0, Math.sin(a) * r0], [Math.cos(a) * r1, Math.sin(a) * r1]]; });

export function treePoint(t) {
  const f = Math.min(1, Math.max(0, t)) * (TREE.length - 1), i = Math.min(TREE.length - 2, Math.floor(f)), k = f - i;
  return [0, 1].map((q) => TREE[i][q] + (TREE[i + 1][q] - TREE[i][q]) * k + STAR[q]);
}

export class Stage {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    this.canvas = canvas;
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const P = (v, f) => program(gl, v, f);
    this.p = {
      sky: P(S.quadVS, S.skyFS), bokeh: P(S.bokehVS, S.bokehFS), fire: P(S.fireVS, S.fireFS), spark: P(S.sparkVS, S.sparkFS), glow: P(S.glowVS, S.glowFS),
      card: P(S.cardVS, S.cardFS), line: P(S.lineVS, S.lineFS), down: P(S.quadVS, S.downFS), up: P(S.quadVS, S.upFS), out: P(S.quadVS, S.outFS),
    };
    this.empty = gl.createVertexArray();
    this.card = this.boxVao(); this.tree = this.lineVao(TREE, 0, 1); this.star = this.lineVao(STARLINE, 0, 1);
    this.rays = this.lineVao(RAYS, 0, 1, true);
    this.bokeh = this.bokehVao();
    this.lp = new Float32Array(LIGHTS * 4).fill(1); this.lc = new Float32Array(LIGHTS * 3);
    this.quality = 1; this.maxDpr = 3; this.time = 0; this.fade = 0; this.lit = 0; this.starLit = 0; this.glint = -2; this.tilt = [0, 0];
    this.pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
    this.M = new Float32Array(16);
    this.fire = new Fire(this);
    this.ink = null; this.shade = null; this.bow = null;
  }

  async load(base) {
    const img = (name) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(name)); i.src = new URL(`../assets/${name}`, base).href; });
    const [bow, shade] = await Promise.all([img('bow.webp'), img('shade.png')]);
    this.shade = this.texture(shade, true); this.bow = this.texture(bow, false, true);
  }
  setInk(canvas) { if (this.ink) this.gl.deleteTexture(this.ink); this.ink = this.texture(canvas, false); }

  texture(src, flip, premul = false) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return t;
  }
  vao(attrs, index) {
    const gl = this.gl, v = gl.createVertexArray(); gl.bindVertexArray(v);
    attrs.forEach(([data, size, div, norm], i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, data instanceof Uint8Array ? gl.UNSIGNED_BYTE : gl.FLOAT, !!norm, 0, 0);
      if (div) gl.vertexAttribDivisor(i, div);
    });
    if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
    gl.bindVertexArray(null);
    return v;
  }
  boxVao() {
    const x = 0.5, y = CH / 2, z = THICK / 2, p = [], n = [];
    const f = (a, b, c, d, m) => { for (const q of [a, b, c, a, c, d]) { p.push(...q); n.push(...m); } };
    f([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], [0, 0, 1]); f([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], [0, 0, -1]);
    f([x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], [1, 0, 0]); f([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], [-1, 0, 0]);
    f([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], [0, 1, 0]); f([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [0, -1, 0]);
    return this.vao([[new Float32Array(p), 3], [new Float32Array(n), 3]]);
  }
  lineVao(path, t0, t1, separate) {
    const P = [], N = [], I = [], segs = separate ? path : [path]; let base = 0;
    for (const s of segs) {
      s.forEach((q, i) => {
        const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d;
        for (const k of [-1, 1]) { P.push(q[0], q[1], t0 + (t1 - t0) * (i / (s.length - 1)), k); N.push(nx, ny); }
        if (i) { const v = base + i * 2; I.push(v - 2, v - 1, v, v, v - 1, v + 1); }
      });
      base += s.length * 2;
    }
    return { v: this.vao([[new Float32Array(P), 4], [new Float32Array(N), 2]], new Uint16Array(I)), n: I.length };
  }
  bokehVao() {
    let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, P = [], C = [];
    const tint = [[1, 0.13, 0.06], [1, 0.36, 0.12], [1, 0.20, 0.14], [1, 0.55, 0.26], [0.75, 0.04, 0.07]];
    for (let i = 0; i < 20; i++) {
      const x = r() * 1.1 - 0.05, y = r() ** 1.5 * 0.62 - 0.03, z = 0.018 + r() ** 2 * 0.055, c = tint[Math.floor(r() * 5)], k = (0.02 + r() * 0.085) * (1.1 - y);
      P.push(x, y, z, r()); C.push(c[0] * k, c[1] * k, c[2] * k, 1);
    }
    this.nBokeh = 20;
    return this.vao([[new Float32Array(P), 4, 1], [new Float32Array(C), 4, 1]]);
  }

  // cw: ширина открытки в css-пикселях, cx/cy: её центр
  layout(w, h, cw, cx, cy) {
    this.w = w; this.h = h; this.cw = cw; this.cx = cx; this.cy = cy;
    const dpr = Math.min(this.maxDpr, devicePixelRatio || 1) * this.quality, W = Math.round(w * dpr), H = Math.round(h * dpr);
    this.dpr = W / w; if (W === this.W && H === this.H) return;
    this.W = W; this.H = H; this.canvas.width = W; this.canvas.height = H; this.targets();
  }
  targets() {
    const gl = this.gl;
    for (const t of this.rt || []) { gl.deleteFramebuffer(t.f); if (t.t) gl.deleteTexture(t.t); }
    if (this.ms) { gl.deleteFramebuffer(this.ms.f); gl.deleteRenderbuffer(this.ms.c); gl.deleteRenderbuffer(this.ms.d); }
    const make = (w, h) => {
      const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t);
      if (this.hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return { t, f, w, h };
    };
    this.rt = [make(this.W, this.H)];
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && this.hdr) { this.hdr = false; this.targets(); return; }
    let w = this.W, h = this.H;
    for (let i = 0; i < 6 && Math.min(w, h) > 12; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); this.rt.push(make(w, h)); }
    const f = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(), fmt = this.hdr ? gl.RGBA16F : gl.RGBA8;
    const samples = Math.min(4, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES) || [0]).slice(0, 1));
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, this.W, this.H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
    gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, this.W, this.H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    this.ms = { f, c, d };
  }

  matrix() {
    const { x, y, z, rx, ry, rz } = this.pose, a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz), M = this.M;
    // T · Rx · Ry · Rz
    const m = [c * e, a * f + b * d * e, b * f - a * d * e, 0, -c * f, a * e - b * d * f, b * e + a * d * f, 0, d, -b * c, a * c, 0, x, y, z, 1];
    M.set(m); return M;
  }
  // та же матрица для css: оборот открытки накладывается точно на свой прямоугольник
  cssBack() {
    const M = this.M, k = this.cw, z = -THICK / 2 - 0.001, r = (i, j) => M[j * 4 + i];
    const col = (j, s) => [r(0, j) * s, -r(1, j) * s, r(2, j) * s, 0];
    const X = col(0, -1), Y = col(1, -1), Z = col(2, -1), T = [(r(0, 3) + r(0, 2) * z) * k, -(r(1, 3) + r(1, 2) * z) * k, (r(2, 3) + r(2, 2) * z) * k, 1];
    return `perspective(${(CAM * k).toFixed(1)}px) matrix3d(${[...X, ...Y, ...Z, ...T].map((v) => +v.toFixed(6)).join(',')})`;
  }
  // точка открытки -> css-пиксели, начало слева снизу
  toScreen(p) {
    const M = this.M, w = [0, 1, 2].map((i) => M[i] * p[0] + M[4 + i] * p[1] + M[8 + i] * p[2] + M[12 + i]), q = CAM / (CAM - w[2]);
    return [this.cx + w[0] * this.cw * q, this.h - this.cy + w[1] * this.cw * q, w];
  }
  toWorld(px, py, z = 0) { return [(px - this.cx) / this.cw, (py - (this.h - this.cy)) / this.cw, z]; }
  light(i, p, eps, c, k) { this.lp.set([p[0], p[1], p[2], eps], i * 4); this.lc.set([c[0] * k, c[1] * k, c[2] * k], i * 3); }

  use(p) {
    const gl = this.gl; gl.useProgram(p.id); this.cur = p;
    const u = p.u;
    if (u.uRes) gl.uniform2f(u.uRes, this.w, this.h);
    if (u.uT) gl.uniform1f(u.uT, this.time % 600);
    if (u.uM) gl.uniformMatrix4fv(u.uM, false, this.M);
    if (u.uV) gl.uniform4f(u.uV, 2 * this.cw / this.w, 2 * this.cw / this.h, 2 * this.cx / this.w - 1, 1 - 2 * this.cy / this.h);
    if (u.uLP) { gl.uniform4fv(u.uLP, this.lp); gl.uniform3fv(u.uLC, this.lc); }
    if (u.uGlint) gl.uniform1f(u.uGlint, this.glint);
    if (u.uBowY) gl.uniform1f(u.uBowY, BOW_Y);
    return u;
  }
  bind(unit, t, loc) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); }

  render() {
    const gl = this.gl; if (gl.isContextLost()) return;
    this.matrix();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.f); gl.viewport(0, 0, this.W, this.H);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthMask(false);
    let u = this.use(this.p.sky); this.fire.skyUniforms(u); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    u = this.use(this.p.bokeh); gl.uniform2f(u.uPar, this.tilt[1], -this.tilt[0]); gl.bindVertexArray(this.bokeh); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nBokeh);
    this.fire.drawBursts();
    if (this.ink && this.bow) {
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE); u = this.use(this.p.card); this.bind(0, this.ink, u.tInk); this.bind(1, this.shade, u.tShade); this.bind(2, this.bow, u.tBow); gl.uniform2f(u.uTilt, ...this.tilt); gl.bindVertexArray(this.card); gl.drawArrays(gl.TRIANGLES, 0, 36); gl.disable(gl.CULL_FACE);
      const facing = this.M[10] > -0.05;
      if (facing) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        u = this.use(this.p.line); this.bind(1, this.shade, u.tShade); gl.uniform1f(u.uW, 0.0085); gl.uniform2f(u.uC, ...STAR);
        const go = (g, lit, gain) => { gl.uniform1f(u.uLit, lit); gl.uniform1f(u.uGain, gain); gl.bindVertexArray(g.v); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0); };
        go(this.tree, this.lit * 1.004, 1); go(this.star, this.starLit > 0 ? 9 : -1, this.starLit); go(this.rays, this.starLit > 0.5 ? 9 : -1, Math.max(0, this.starLit * 2 - 1) * 0.8);
      }
      gl.disable(gl.DEPTH_TEST);
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.fire.drawSparks();
    // сведение сглаживания, свечение, вывод
    gl.disable(gl.BLEND); gl.bindVertexArray(this.empty);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.rt[0].f); gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    const pass = (dst) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : this.W, dst ? dst.h : this.H); };
    u = this.use(this.p.down);
    for (let i = 1; i < this.rt.length; i++) { const s = this.rt[i - 1]; pass(this.rt[i]); gl.uniform1f(u.uFirst, i === 1 ? 1 : 0); gl.uniform2f(u.uP, 1 / s.w, 1 / s.h); this.bind(0, s.t, u.t); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    u = this.use(this.p.up); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.rt.length - 1; i > 1; i--) { const s = this.rt[i]; pass(this.rt[i - 1]); gl.uniform1f(u.uK, 0.82); gl.uniform2f(u.uP, 0.5 / s.w, 0.5 / s.h); this.bind(0, s.t, u.t); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.disable(gl.BLEND); pass(null); u = this.use(this.p.out); gl.uniform1f(u.uFade, this.fade); gl.uniform1f(u.uLow, this.low || 0); this.bind(0, this.rt[0].t, u.tS); this.bind(1, this.rt[1].t, u.tB); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}

function program(gl, vs, fs) {
  const id = gl.createProgram();
  for (const [k, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(id, s); s.src = src; id[k] = s; }
  gl.linkProgram(id);
  if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw new Error([gl.getShaderInfoLog(id[gl.VERTEX_SHADER]), gl.getShaderInfoLog(id[gl.FRAGMENT_SHADER]), gl.getProgramInfoLog(id)].join('\n'));
  const u = {}, n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(id, i).name; u[name.replace('[0]', '')] = gl.getUniformLocation(id, name); }
  return { id, u };
}
