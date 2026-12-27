import cfg from './config.js?v=5';
import { fromUrl } from './link.js?v=5';
import { mountCard, fillCard, fitCard } from './card.js?v=5';
import { Stage, treePoint, STAR } from './stage.js?v=5';
import { paintFront } from './front.js?v=5';
import { CH, THICK } from './shaders.js?v=5';

const $ = (id) => document.getElementById(id), root = document.documentElement;
const data = fromUrl(location.search), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const card = $('card'), back = $('back'), hint = $('hint'), sky = $('sky');
const FRONT_Z = THICK / 2 + 0.004;
if (data.to) $('hello').textContent = `${data.to}, с теплом и любовью в новом году! Вам подарочный сертификат`;
mountCard(back, cfg); fillCard(back, data, cfg);

let stage = null, W = 0, H = 0, cw = 0;
function layout() {
  W = innerWidth; H = innerHeight;
  const room = Math.min(190, H * 0.21);
  cw = Math.round(Math.min(W * 0.82, (H - room) / CH, 440));
  const left = Math.round((W - cw) / 2), top = Math.round((H - cw * CH) / 2 - Math.min(14, H * 0.015));
  for (const [k, v] of Object.entries({ cw, cl: left, ct: top, gap: Math.max(8, (H - top - cw * CH) * 0.24) })) root.style.setProperty(`--${k}`, `${v}px`);
  // кисточка ложится тем ниже, чем меньше места над открыткой
  const lay = 59.8 - Math.asin(Math.min(1, Math.max(0.3, (top / cw * 100 + 4.6) / 50.1))) * 57.3;
  root.style.setProperty('--lay', `${Math.min(30, Math.max(0, lay)).toFixed(1)}deg`);
  fitCard(back);
  if (!stage) return;
  const full = Math.max(H, sky.clientHeight), under = full - H; // небо продолжается под панелью браузера
  stage.low = under; stage.layout(W, full, cw, left + cw / 2, top + cw * CH / 2);
  const side = Math.max(W * 0.115, (W - cw) / 2 - cw * 0.13), low = H - top - cw * CH, size = Math.min(62, cw * 0.17), old = stage.fire.sticks;
  stage.fire.sticks = [[side, 0.20], [W - side, -0.24]].map(([x, a], i) => ({ x: x + a * (low * 0.62 + 30), y: under - 30, a: -a, len: low * 0.62 + 30, size: size * (i ? 0.92 : 1), on: 0, burn: 0, ...(old[i] && { on: old[i].on, burn: old[i].burn }) }));
}

// ---------- поворот открытки: пружина, палец может вести её сам ----------
const T = { a: 0, v: 0, n: 0, drag: null, byHand: false };
const front = () => T.n % 2 === 0;
function turn(dir = 1, hand = true) {
  T.n += dir; T.byHand ||= hand; hint.classList.remove('on');
  if (calm) { T.a = T.n * Math.PI; T.v = 0; }
  root.classList.toggle('turned', !front());
  back.setAttribute('aria-hidden', String(front()));
  navigator.vibrate?.(8);
}
card.addEventListener('pointerdown', (e) => { card.setPointerCapture(e.pointerId); T.drag = { x: e.clientX, a: T.a, dx: 0, last: e.clientX, t: performance.now(), v: 0 }; });
card.addEventListener('pointermove', (e) => {
  const d = T.drag; if (!d) return;
  const now = performance.now(); d.dx = e.clientX - d.x; d.v = d.v * 0.6 + (e.clientX - d.last) / Math.max(1, now - d.t) * 0.4; d.last = e.clientX; d.t = now;
});
const drop = (e) => {
  const d = T.drag; if (!d) return; T.drag = null;
  if (e.type === 'pointercancel') return;
  if (Math.abs(d.dx) < 9) turn(1); else if (Math.abs(d.dx) > cw * 0.28 || Math.abs(d.v) > 0.45) turn(Math.sign(d.dx));
};
card.addEventListener('pointerup', drop); card.addEventListener('pointercancel', drop);
card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); turn(1); } });

// наклон: мышь или гироскоп там, где он доступен без вопросов
const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { tilt.tx = (e.clientY / H - 0.5) * 2; tilt.ty = (e.clientX / W - 0.5) * 2; } });
if (window.DeviceOrientationEvent && !DeviceOrientationEvent.requestPermission) addEventListener('deviceorientation', (e) => {
  if (e.gamma == null) return;
  tilt.ty = Math.max(-1, Math.min(1, e.gamma / 28)); tilt.tx = Math.max(-1, Math.min(1, (e.beta - 42) / 32));
});

// ---------- сценарий ----------
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const INTRO = 1.5, PAUSE = 2.1;
let clock = 0, starAt = 0, ready = false;
if (new URLSearchParams(location.search).has('debug')) window.dbg = { get stage() { return stage; }, T, turn, get clock() { return clock; }, set clock(v) { clock = v; } };
function story(dt) {
  const s = stage, f = s.fire;
  s.fade = Math.min(1, s.fade + dt / 0.9); for (const q of f.sticks) q.on += ((s.time > 0.5 ? 1 : 0) - q.on) * Math.min(1, dt * 1.6);
  if (!ready) return;
  clock += dt; s.glint = -1.2 + 2.6 * ss(0.7, 3.2, clock) + (clock > 14 ? (clock % 9) / 9 * 6 - 1.2 : 0);
  const u = Math.min(1, Math.max(0, (clock - INTRO) / cfg.burn));
  s.lit = u; f.level = starAt ? (front() ? 0.75 : 0.5) : 0.22 + 0.4 * u;
  if (clock > INTRO + 3.2 && !T.byHand && !starAt) hint.classList.add('on');
  if (u >= 1 && !starAt) { starAt = clock; f.salvo(); navigator.vibrate?.([10, 40, 18]); burst(); }
  s.starLit = starAt ? ss(0, 0.5, clock - starAt) : 0;
  if (starAt && clock - starAt > PAUSE && clock - starAt < PAUSE + 1 && !T.byHand) turn(1, false), T.byHand = true;
}
function burst() {
  const s = stage, [x, y] = s.toScreen([...STAR, FRONT_Z]); if (!front()) return;
  for (let i = 0; i < 130; i++) { const a = Math.random() * 6.283, v = cw * (0.5 + 2.2 * Math.random()); s.fire.spark(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.35 + Math.random() * 0.7, 0.6, [1, 0.74, 0.44], 6, { k: 3.6, g: 150, len: 0.05, fork: Math.random() < 0.3 ? 1 : 0 }); }
}

// что светит на открытку: огонёк, уже горящая часть линии, звезда
const BULBS = Array.from({ length: 34 }, (_, i) => ({ t: (i + 0.6) / 34.4, c: [[1, 0.62, 0.26], [1, 0.80, 0.55], [1, 0.20, 0.14]][i % 3], p: (i * 2.4) % 6.28 }));
function treeLight(dt) {
  const s = stage, f = s.fire, face = Math.max(0, s.M[10]), M = s.M, seen = ss(0.05, 0.4, face);
  const world = (p, z) => { const v = [p[0], p[1], FRONT_Z + z]; return [0, 1, 2].map((i) => M[i] * v[0] + M[4 + i] * v[1] + M[8 + i] * v[2] + M[12 + i]); };
  const burning = s.lit > 0 && s.lit < 1, h = treePoint(s.lit), fl = 0.75 + 0.5 * Math.random();
  s.light(4, world(h, 0.045), 0.006, [1, 0.58, 0.26], burning ? 0.030 * fl : 0);
  for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4, on = ss(i / 4, (i + 1) / 4, s.lit); s.light(5 + i, world([0, treePoint(t)[1]], 0.10), 0.022, [1, 0.46, 0.18], on * 0.020 * (0.94 + 0.06 * Math.sin(clock * 3 + i * 2))); }
  s.light(9, world(STAR, 0.09), 0.012, [1, 0.70, 0.40], s.starLit * 0.040 * (1 + 2.5 * Math.exp(-(clock - starAt) * 2.4)));
  if (seen <= 0 || !ready) return;
  if (burning) {
    const [x, y] = s.toScreen([...h, FRONT_Z + 0.01]);
    f.sizzle(x, y, 230 * seen, dt, cw * 0.10); f.glow(x, y, cw * 0.17, 0, [1, 0.62, 0.30], 0.9 * fl * seen); f.glow(x, y, cw * 0.10, 1 + clock * 2, [1, 0.86, 0.66], 1.5 * fl * seen);
  }
  for (const b of BULBS) {
    if (b.t > s.lit) continue;
    const [x, y] = s.toScreen([...treePoint(b.t), FRONT_Z]), pop = Math.exp(-(s.lit - b.t) * 40), tw = 0.55 + 0.45 * Math.sin(clock * 2.1 + b.p * 3) ** 3;
    f.glow(x, y, cw * (0.026 + 0.03 * pop), 0, b.c, (0.75 * tw + 1.6 * pop) * seen);
  }
  if (s.starLit) {
    const [x, y] = s.toScreen([...STAR, FRONT_Z]), k = s.starLit * seen, boom = Math.exp(-(clock - starAt) * 1.8);
    f.glow(x, y, cw * (0.16 + 0.5 * boom), 1, [1, 0.76, 0.48], (0.85 + 0.12 * Math.sin(clock * 5) + 2.2 * boom) * k); f.glow(x, y, cw * (0.22 + 0.7 * boom), 0, [1, 0.55, 0.24], (0.35 + 1.2 * boom) * k);
  }
}

function pose(dt) {
  if (T.drag && Math.abs(T.drag.dx) > 8) { const to = T.drag.a + T.drag.dx / cw * 2.3; T.v = (to - T.a) / Math.max(dt, 0.008) * 0.35; T.a += (to - T.a) * Math.min(1, dt * 22); }
  else for (let i = 0; i < 3; i++) { const h = dt / 3; T.v += ((T.n * Math.PI - T.a) * 20 - T.v * 6.4) * h; T.a += T.v * h; }
  const e = Math.min(1, dt * 5); tilt.x += (tilt.tx - tilt.x) * e; tilt.y += (tilt.ty - tilt.y) * e;
  const side = Math.abs(Math.sin(T.a)), come = 1 - ss(0, 1.7, clock), idle = calm ? 0 : 1, p = stage.pose;
  p.ry = T.a + tilt.y * 0.13 + Math.sin(clock * 0.62) * 0.035 * idle - come * 0.5 * idle;
  p.rx = -tilt.x * -0.09 + Math.sin(clock * 0.47 + 1) * 0.022 * idle + side * 0.10 + come * 0.25 * idle;
  p.rz = Math.sin(clock * 0.39) * 0.006 * idle - side * 0.03; p.z = side * 0.22 - come * 0.7 * idle; p.y = Math.sin(clock * 0.8) * 0.004 * idle - come * 0.1 * idle; p.x = 0;
  stage.tilt = [p.rx, p.ry - T.a];
}
const S = { a: 0, v: 0 }; // кисточка отстаёт от поворота и успокаивается
function sway(dt) {
  const to = Math.max(-0.7, Math.min(0.7, -T.v * 0.16)) + (calm ? 0 : Math.sin(clock * 0.9) * 0.018);
  for (let i = 0; i < 2; i++) { S.v += ((to - S.a) * 46 - S.v * 3.1) * dt / 2; S.a += S.v * dt / 2; }
  if (stage.M[10] < 0.2) back.style.setProperty('--sway', `${(S.a * 57.3).toFixed(2)}deg`);
}
function placeBack() {
  const on = stage.M[10] < 0.2; back.classList.toggle('on', on);
  back.classList.toggle('live', !front() && Math.abs(T.a - T.n * Math.PI) < 0.3);
  if (on) back.style.transform = stage.cssBack();
}

let last = 0, frames = 0, spent = 0;
function loop(now) {
  if (!stage) return;
  const raw = (now - last) / 1000 || 0, dt = Math.min(0.05, raw); last = now;
  // слабый телефон: рисуем в меньшем разрешении, но плавно
  if (raw < 0.3 && clock > 1) { spent += raw; if (++frames === 45) { if (spent / 45 > 0.0235 && stage.quality > 0.45) { stage.quality *= 0.78; layout(); } frames = 0; spent = 0; } }
  pose(dt); stage.matrix(); stage.time += dt; stage.fire.step(dt, stage.time); story(dt); treeLight(dt); sway(dt); stage.render(); placeBack();
  requestAnimationFrame(loop);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fonts = () => Promise.all([document.fonts.load('80px "Great Vibes"', cfg.front[1]), document.fonts.load('400 40px "Playfair"', cfg.front.join('')), document.fonts.load('600 20px "Playfair"', back.textContent)]).then(() => fitCard(back));
function flat(err) {
  console.warn(err); stage = null; root.classList.add('flat'); back.style.transform = ''; back.className = 'back'; hint.classList.add('on');
  if (!T.byHand) setTimeout(() => { if (!T.byHand) turn(1, false); }, calm ? 6000 : 4000);
}

(async () => {
  layout(); back.setAttribute('aria-hidden', 'true');
  try {
    stage = new Stage(sky); layout();
    sky.addEventListener('webglcontextlost', (e) => { e.preventDefault(); flat('context lost'); });
    requestAnimationFrame((t) => { last = t; loop(t); }); // небо и огни видны сразу, открытка выходит, когда готова
    await Promise.all([stage.load(import.meta.url), Promise.race([fonts().catch(() => {}), wait(9000)])]);
    if (!stage) return;
    stage.setInk(paintFront(Math.min(1400, Math.max(900, Math.round(cw * stage.dpr))))); ready = true;
    if (calm) clock = 3;
  } catch (e) { flat(e); }
})();
addEventListener('resize', layout);
