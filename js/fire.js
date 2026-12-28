// Салют, бенгальские огни, искры от огонька на ёлочке.
import { SEG } from './shaders.js?v=6';

const N = 150, MAXS = 1500, MAXG = 90, rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
const GOLD = [1, 0.45, 0.14], ROSE = [1, 0.34, 0.25], RUBY = [1, 0.055, 0.085], WARM = [1, 0.70, 0.42], BLUSH = [1, 0.42, 0.42];
// k сопротивление воздуха, g падение, tr длина хвоста в секундах, life, w толщина, tw мерцание, warm остывание к янтарному, inner доля второй сферы
const KIND = {
  willow: { k: 1.5, g: 58, tr: 1.7, life: 3.6, w: 0.85, tw: 0.4, warm: 1, inner: 0.12, n: 130, gain: 3.8 },
  chrys: { k: 2.0, g: 40, tr: 0.95, life: 2.5, w: 0.85, tw: 0.7, warm: 0.7, inner: 0.25, n: 150, gain: 4.6 },
  peony: { k: 2.5, g: 32, tr: 0.48, life: 2.0, w: 1.15, tw: 0.25, warm: 0.15, inner: 0.35, n: 150, gain: 5.4 },
};

export class Fire {
  constructor(stage) {
    this.s = stage; const gl = this.gl = stage.gl;
    const D = [], R = [];
    for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, a = i * 2.39996 + rnd(0.25), r = Math.sqrt(1 - y * y); D.push(Math.cos(a) * r + rnd(0.05, -0.05), y + rnd(0.05, -0.05), Math.sin(a) * r); R.push(rnd(), rnd(), rnd(), rnd()); }
    const order = [...Array(N).keys()].sort(() => Math.random() - 0.5); // чтобы можно было взять любые первые n звёзд
    this.v = stage.vao([[new Float32Array(order.flatMap((i) => D.slice(i * 3, i * 3 + 3))), 3, 1], [new Float32Array(order.flatMap((i) => R.slice(i * 4, i * 4 + 4))), 4, 1]]);
    this.bursts = []; this.shells = []; this.queue = []; this.next = 0.2;
    this.sp = []; this.sd = new Float32Array(MAXS * 8); this.gd = new Float32Array(MAXG * 8); this.glows = [];
    this.sv = this.dyn(this.sd); this.gv = this.dyn(this.gd);
    this.level = 0.3; this.sticks = []; this.flash = new Float32Array(24); this.flashC = new Float32Array(18);
  }
  dyn(arr) {
    const gl = this.gl, v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr.byteLength, gl.DYNAMIC_DRAW);
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null); return { v, b };
  }

  // ---------- салют ----------
  launch(o = {}) {
    const { w, h } = this.s, m = Math.min(w, h * 0.8);
    const kind = o.kind || ['willow', 'chrys', 'chrys', 'peony', 'peony'][Math.floor(rnd(5))];
    const x = w * (o.x ?? rnd(0.95, 0.05)), y = h * (o.y ?? rnd(0.94, 0.70)), pal = o.pal || [[GOLD, RUBY], [RUBY, GOLD], [ROSE, WARM], [GOLD, WARM], [BLUSH, GOLD]][Math.floor(rnd(5))];
    const R = m * (o.r ?? rnd(0.34, 0.20)), T = rnd(1.25, 0.95);
    if (this.shells.length + this.bursts.length > 11) return;
    const s = { x, y, x0: x + (w / 2 - x) * 0.25 + rnd(30, -30), y0: y - h * 0.62, t: 0, T, b: { x, y, R, kind: kind === 'willow' ? 'willow' : kind, pal: kind === 'willow' ? [GOLD, WARM] : pal, t: 0, rot: rot(rnd(6.28), rnd(6.28)), gain: o.gain ?? 1 } };
    if (o.now) this.bursts.push(s.b); else this.shells.push(s);
  }
  salvo() {
    const q = [[0, { x: 0.5, y: 0.86, r: 0.50, kind: 'willow', now: 1, gain: 1.25 }], [0.28, { x: 0.14, y: 0.78, r: 0.34, kind: 'peony', pal: [RUBY, GOLD], now: 1 }], [0.5, { x: 0.88, y: 0.80, r: 0.36, kind: 'chrys', pal: [GOLD, RUBY], now: 1 }],
      [0.95, { x: 0.32, y: 0.93, r: 0.30, kind: 'chrys', pal: [ROSE, WARM], now: 1 }], [1.2, { x: 0.74, y: 0.94, r: 0.30, kind: 'peony', pal: [BLUSH, GOLD], now: 1 }], [1.9, { x: 0.05, y: 0.62, r: 0.30, kind: 'chrys', pal: [GOLD, WARM], now: 1 }], [2.1, { x: 0.96, y: 0.60, r: 0.30, kind: 'peony', pal: [RUBY, GOLD], now: 1 }],
      [2.7, { x: 0.50, y: 0.90, r: 0.46, kind: 'willow', now: 1 }]];
    this.queue.push(...q.map(([t, o]) => ({ t, o }))); this.next = 5;
  }

  // ---------- искры ----------
  spark(x, y, vx, vy, life, w, c, gain, o = {}) {
    if (this.sp.length >= MAXS) return;
    this.sp.push({ x, y, vx, vy, t: 0, life, w, c, gain, k: o.k ?? 3.2, g: o.g ?? 160, len: o.len ?? 0.030, x1: o.x1, y1: o.y1, far: o.far, fork: o.fork || 0 });
  }
  // бенгальский огонь: прямые тонкие лучи из точки, часть лопается звёздочкой
  sizzle(x, y, rate, dt, size, up = 0) {
    let n = rate * dt; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const a = rnd(6.283), v = size * (3.2 + 5.2 * Math.random() ** 1.6);
      this.spark(x, y, Math.cos(a) * v, Math.sin(a) * v + up, rnd(0.34, 0.13), rnd(0.62, 0.34), WARM, rnd(7, 3.4), { k: 4.2, g: 120, len: 0.052, fork: Math.random() < 0.30 ? 1 : 0 });
    }
  }
  glow(x, y, r, kind, c, k) { if (this.glows.length < MAXG) this.glows.push([x, y, r, kind, c[0] * k, c[1] * k, c[2] * k, 1]); }

  step(dt, time) {
    const S = this.s;
    this.glows.length = 0;
    for (const q of this.queue) q.t -= dt;
    for (const q of this.queue.filter((x) => x.t <= 0)) this.launch(q.o);
    this.queue = this.queue.filter((x) => x.t > 0);
    this.next -= dt; if (this.next < 0 && this.level > 0) { this.launch({ gain: 0.55 + 0.45 * this.level, r: rnd(0.26, 0.19) + 0.12 * this.level }); this.next = rnd(2.6, 1.5) / (0.45 + this.level); }
    for (const s of this.shells) {
      s.t += dt; const px = s.px ?? s.x0, py = s.py ?? s.y0, u = Math.min(1, s.t / s.T), e = 1 - (1 - u) ** 2, x = s.x0 + (s.x - s.x0) * e, y = s.y0 + (s.y - s.y0) * e;
      s.px = x; s.py = y; if (u < 0.93) this.spark(x, y, (x - px) / dt * 0.1 + rnd(5, -5), (y - py) / dt * 0.1, rnd(0.5, 0.25), 0.55, GOLD, 1.3, { g: 20, k: 1, len: 0.05, x1: px, y1: py, far: true });
    }
    for (const s of this.shells.filter((q) => q.t >= q.T)) this.bursts.push(s.b);
    this.shells = this.shells.filter((q) => q.t < q.T);
    for (const b of this.bursts) b.t += dt;
    this.bursts = this.bursts.filter((b) => b.t < KIND[b.kind].life * 1.3);
    // вспышки освещают дым и саму открытку
    this.flash.fill(1); this.flashC.fill(0);
    const br = this.bursts.map((b) => ({ b, e: (Math.exp(-b.t * 3.2) * 1.5 + 0.5 * Math.max(0, 1 - b.t / KIND[b.kind].life) ** 2) * b.gain * (b.R / (Math.min(S.w, S.h * 0.8) * 0.3)) })).sort((p, q) => q.e - p.e);
    for (let i = 0; i < 6; i++) {
      const f = br[i]; if (f) { const c = f.b.pal[0]; this.flash.set([f.b.x, f.b.y - f.b.t * 6, f.b.R * 1.5, 0], i * 4); this.flashC.set([c[0], c[1], c[2]].map((v) => v * f.e * 0.17), i * 3); }
      if (i < 4) { if (f) { const p = S.toWorld(f.b.x, f.b.y, 0.62); S.light(i, p, 0.35, f.b.pal[0].map((v, q) => v * 0.7 + [0.3, 0.22, 0.16][q]), f.e * 0.24); } else S.light(i, [0, 0, 1], 1, [0, 0, 0], 0); }
    }
    // бенгальские огни по краям
    this.sticks.forEach((q, i) => {
      if (q.on <= 0) { S.light(10 + i, [0, 0, 1], 1, [0, 0, 0], 0); return; }
      q.burn += dt; const l = q.len * (0.62 + 0.38 * Math.exp(-q.burn / 45)), x = q.x + Math.sin(q.a) * l, y = q.y + Math.cos(q.a) * l, fl = 0.82 + 0.36 * Math.random();
      q.tip = [x, y]; this.sizzle(x, y, 330 * q.on, dt, q.size, 26); this.glow(x, y, q.size * 1.25, 0, [1, 0.60, 0.28], 0.75 * fl * q.on); this.glow(x, y, q.size * 0.55, 1 + time * 3 + i, WARM, 1.5 * fl * q.on);
      S.light(10 + i, S.toWorld(x, y, 0.16), 0.03, [1, 0.62, 0.32], 0.052 * fl * q.on);
    });
    for (const p of this.sp) {
      p.t += dt; const d = Math.exp(-p.k * dt); p.vx *= d; p.vy = p.vy * d - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.x1 !== undefined) { p.x1 += p.vx * dt; p.y1 += p.vy * dt; }
      if (p.fork && p.t > p.life * 0.72) { p.fork = 0; const v = Math.hypot(p.vx, p.vy) * 0.75 + 40; for (let i = 0; i < 4; i++) { const a = rnd(6.283); this.spark(p.x, p.y, p.vx * 0.3 + Math.cos(a) * v, p.vy * 0.3 + Math.sin(a) * v, rnd(0.16, 0.07), 0.42, WARM, 5.5, { k: 5, g: 80, len: 0.04 }); } }
    }
    this.sp = this.sp.filter((p) => p.t < p.life);
  }

  // ---------- рисование ----------
  skyUniforms(u) { const gl = this.gl; gl.uniform4fv(u.uF, this.flash); gl.uniform3fv(u.uFC, this.flashC); gl.uniform1f(u.uWarm, this.level); }
  drawBursts() {
    const S = this.s, gl = this.gl, u = S.use(S.p.fire), px = 1 / S.dpr; gl.bindVertexArray(this.v);
    for (const b of this.bursts) {
      const K = KIND[b.kind], c = (v) => v.map((q) => q * K.gain * b.gain);
      gl.uniform4f(u.uO, b.x, b.y, b.R, b.t); gl.uniform4f(u.uK, K.k, K.g * (b.R / 120), K.tr, K.life); gl.uniform4f(u.uS, Math.max(K.w, px * 0.9), K.tw, K.warm, K.inner);
      gl.uniform3fv(u.uA, c(b.pal[0])); gl.uniform3fv(u.uB, c(b.pal[1])); gl.uniformMatrix3fv(u.uRot, false, b.rot);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, SEG * 2, K.n);
    }
    const pop = this.bursts.filter((b) => b.t < 0.35).slice(0, 8);
    pop.forEach((b, i) => this.gd.set([b.x, b.y, b.R * 0.9, 0, ...[1, 0.8, 0.6].map((v) => v * 1.6 * (1 - b.t / 0.35) ** 2 * b.gain), 1], i * 8));
    this.put(this.gv, this.gd, pop.length, S.p.glow); this.drawSparks(true);
  }
  // far: искры ракет летят за открыткой, остальные перед ней
  drawSparks(far = false) {
    const S = this.s, d = this.sd, thin = 0.45 / S.dpr; let n = 0;
    const add = (ax, ay, bx, by, r, g, b, w) => { if (n < MAXS) { d.set([ax, ay, bx, by, r, g, b, Math.max(w, thin)], n * 8); n++; } };
    // проволока: раскалена у верхушки, дальше чуть подсвечена искрами
    if (!far) for (const q of this.sticks) if (q.on > 0 && q.tip) for (let i = 0; i < 6; i++) {
      const [x, y] = q.tip, dx = -Math.sin(q.a) * 30, dy = -Math.cos(q.a) * 30, k = (1.1 * Math.exp(-i * 0.8) + 0.05) * q.on;
      add(x + dx * (i + 1.1), y + dy * (i + 1.1), x + dx * i, y + dy * i, k, 0.5 * k, 0.28 * k, 0.9);
    }
    for (const p of this.sp) if (!!p.far === far) {
      const k = p.t / p.life, e = p.gain * (1 - k) ** 0.8, l = Math.min(p.len, p.t);
      add(p.x1 ?? p.x - p.vx * l, p.y1 ?? p.y - p.vy * l, p.x, p.y, p.c[0] * e, p.c[1] * e * (1 - 0.35 * k), p.c[2] * e * (1 - 0.6 * k), p.w);
    }
    this.put(this.sv, d, n, S.p.spark);
    if (!far) { this.glows.forEach((g, i) => this.gd.set(g, i * 8)); this.put(this.gv, this.gd, this.glows.length, S.p.glow); }
  }
  put(dyn, arr, count, prog) {
    if (!count) return; const gl = this.gl; this.s.use(prog); gl.bindVertexArray(dyn.v); gl.bindBuffer(gl.ARRAY_BUFFER, dyn.b);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr.subarray(0, count * 8)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }
}
function rot(a, b) { const c = Math.cos(a), s = Math.sin(a), d = Math.cos(b), e = Math.sin(b); return new Float32Array([c, s * d, s * e, -s, c * d, c * e, 0, -e, d]); }
