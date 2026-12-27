import cfg from './config.js';
import { fromUrl } from './code.js';
import { mountCard, fillCard } from './card.js';
import { Scene } from './scene.js';

const $ = (id) => document.getElementById(id);
const data = fromUrl(location.search);
const name = data.to.trim();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stage = $('stage'), card = $('card'), glass = $('glass');

if (name) $('hello').textContent = `С Новым годом, ${name}! Вам подарочный сертификат «Сам себе визажист»`;
if (cfg.phone) {
  const text = `Здравствуйте! У меня сертификат «Сам себе визажист»${data.num ? ` № ${data.num}` : ''}${name ? `, на имя: ${name}` : ''}. Хочу записаться.`;
  $('book').href = `https://wa.me/${cfg.phone}?text=${encodeURIComponent(text)}`;
  $('book').hidden = false;
}

// ---------- карточка на пружине ----------
const C = { y: 0, vy: 0, to: 0, rot: 0, tx: 0, ty: 0, hidden: 0, peek: 0, drag: null, mode: 'off' };
function measure() {
  const r = card.offsetTop, h = stage.clientHeight;
  C.peekPx = Math.round(card.offsetHeight * 0.36);
  stage.style.setProperty('--peek', `${C.peekPx}px`);
  C.hidden = h - r + 60; C.peek = h - r - C.peekPx;
}
function setCard(mode) {
  C.mode = mode;
  stage.classList.toggle('on', mode !== 'off');
  stage.classList.toggle('gift', mode === 'peek');
  stage.classList.toggle('open', mode === 'open');
  C.to = mode === 'open' ? 0 : mode === 'peek' ? C.peek : C.hidden;
  if (mode === 'off') { C.y = C.hidden; C.vy = 0; }
}
function stepCard(dt, t) {
  if (C.mode === 'off') return;
  if (!C.drag) {
    const bob = C.mode === 'peek' ? Math.max(0, Math.sin(t * 2.1)) * -7 : 0;
    for (let i = 0; i < 2; i++) { C.vy += ((C.to + bob - C.y) * 78 - C.vy * 13.5) * dt / 2; C.y += C.vy * dt / 2; }
  }
  const k = Math.min(1, Math.max(0, C.y / (C.peek || 1)));
  const idle = C.mode === 'open' ? 1 : 0;
  const rx = C.tx * 9 * (1 - k) + Math.sin(t * 0.8) * 1.6 * idle + Math.max(-14, Math.min(14, C.vy * 0.006));
  const ry = C.ty * 12 * (1 - k) + Math.cos(t * 0.62) * 2.4 * idle;
  card.style.transform = `translate3d(0,${C.y.toFixed(2)}px,0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${(-5 * k).toFixed(2)}deg)`;
  card.style.setProperty('--gx', `${(62 - ry * 5.5 + rx * 2 - k * 30).toFixed(1)}%`);
}
card.addEventListener('pointerdown', (e) => {
  if (C.mode !== 'peek') return;
  card.setPointerCapture(e.pointerId); C.drag = { y: e.clientY, from: C.y, moved: 0 };
});
card.addEventListener('pointermove', (e) => {
  if (!C.drag) return;
  const d = e.clientY - C.drag.y, was = C.y; C.drag.moved = d;
  C.y = Math.max(-20, Math.min(C.hidden - 60, C.drag.from + d)); C.vy = (C.y - was) * 40;
});
const drop = () => { if (!C.drag) return; const d = C.drag.moved; C.drag = null; if (d < 24) openCard(); };
card.addEventListener('pointerup', drop); card.addEventListener('pointercancel', drop);
stage.parentNode.addEventListener('pointermove', (e) => { C.tx = 0.5 - e.clientY / innerHeight; C.ty = (e.clientX / innerWidth - 0.5) * 2; });

// ---------- сценарий ----------
let scene = null, phase = 'off', tPhase = 0, idle = 0, hints = 0, anim = null, touched = false;
const go = (p) => { phase = p; tPhase = 0; };
function openCard() {
  if (phase === 'open') return;
  go('open'); setCard('open');
  navigator.vibrate?.(12);
}

function layout() {
  const w = scene.w, h = Math.min(scene.h, innerHeight);
  const bw = Math.min(w * 0.82, h * 0.52), x = (w - bw) / 2;
  const fog = name
    ? [{ text: `${name},`, align: 'left' }, { text: 'протри', dx: 0.05 }, { text: 'зеркало', align: 'right' }]
    : [{ text: 'Протри', align: 'left' }, { text: 'зеркало', align: 'right' }];
  const wax = name
    ? [{ text: 'С Новым', align: 'left' }, { text: 'годом,', align: 'right' }, { text: name, align: name.length > 8 ? 'center' : 'left', dx: name.length > 6 ? 0 : 0.1 }]
    : [{ text: 'С Новым', align: 'left' }, { text: 'годом!', align: 'right' }];
  // y считается от верхнего края бокса чернил; фаска зеркала сверху остаётся свободной
  const at = (c) => (i) => Math.max(w * 0.026 + 16 - i.top, h * c - (i.top + i.bottom) / 2) + i.pad;
  scene.setFinger(fitLines(fog), { width: bw, size: bw * 0.30, stroke: bw * 0.028, leading: 1.06, slope: -0.05, x, maxH: h * 0.46, y: at(0.35) });
  scene.setInk(fitLines(wax), { width: bw, size: bw * 0.32, stroke: bw * 0.0235, leading: 1.14, slope: -0.05, x, maxH: h * 0.43, y: at(0.27) });
}
// длинное имя не должно мельчить всю надпись, поэтому переносим его по пробелу или дефису
function fitLines(lines) {
  return lines.flatMap((l) => (l.text.length > 12 && /[ -]/.test(l.text)
    ? l.text.split(/(?<=-)| /).map((text, i) => ({ text, align: i ? 'right' : 'left' })) : [l]));
}

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const mix = (a, b, t) => a + (b - a) * t;
const far = (v, to, dt, s) => v + (to - v) * Math.min(1, dt * s);

function update(dt) {
  tPhase += dt; idle += dt;
  const s = scene;
  if (phase === 'mist') return;
  if (phase === 'write') {
    s.fingerT = Math.max(0, (tPhase - 0.7) / 2.4) * 1.03;
    if (tPhase > 3.2) {
      [...s.finger.feet].sort((a, b) => b.y - a.y).slice(0, 7).forEach((f, i) => { if (i % 2 === 0) s.addDrop(f.x, f.y - 2, 3.3 + (i % 3) * 0.7, 0.1 + i * 0.45); });
      go('fog'); idle = 1;
    }
  }
  if (phase === 'write' || phase === 'fog') {
    if (s.coverage > (s.w > 700 ? 0.24 : 0.34)) { go('clear'); navigator.vibrate?.(8); }
  }
  if (phase === 'fog') {
    // если человек не понял, что делать, стекло протирается само
    if (!anim && idle > 4.2) { hints++; anim = { t: 0, dur: hints > 2 ? 2.6 : 1.1, rows: hints > 2 ? 6 : 1, at: 0.56 + hints * 0.09 }; }
    if (anim) {
      const point = (u) => {
        const r = Math.min(anim.rows - 1e-4, u * anim.rows), i = Math.floor(r), f = i % 2 ? 1 - (r - i) : r - i;
        const y0 = anim.rows > 1 ? 0.14 + 0.72 * (r / anim.rows) : anim.at;
        return [s.w * mix(0.14, 0.86, f), s.h * (y0 + 0.02 * Math.sin(f * 5))];
      };
      const a = point(ease(anim.t / anim.dur)); anim.t = Math.min(anim.dur, anim.t + dt); const b = point(ease(anim.t / anim.dur));
      s.stroke(...a, ...b, s.brush * (anim.rows > 1 ? 1.25 : 0.8));
      if (anim.t >= anim.dur) { anim = null; idle = 0; }
    }
  }
  if (phase === 'clear') {
    s.evap = Math.min(1, tPhase / 1.7); s.focus = mix(1.3, 1, ease(Math.min(1, tPhase / 2.2)));
    if (tPhase > 1.5) go('wax');
  }
  if (phase === 'wax') {
    s.evap = Math.min(1, s.evap + dt); s.focus = far(s.focus, 1, dt, 3);
    s.inkT = (tPhase / 3.6) * 1.02;
    if (tPhase > 4.3) { s.inkT = 1.1; setCard('peek'); go('gift'); }
  }
  if (phase === 'gift' && tPhase > 8 && !C.drag) openCard();
  if (phase === 'open') { s.evap = 1; s.inkT = 1.1; s.dim = far(s.dim, 0.5, dt, 3); s.focus = far(s.focus, 1.75, dt, 2); }
}

let last = 0, clock = 0, slow = 0, frames = 0;
function loop(now) {
  const raw = (now - last) / 1000 || 0; last = now;
  const dt = Math.min(0.05, raw); clock += dt;
  if (scene) {
    // слабый телефон: рисуем в меньшем разрешении, но плавно
    if (!touched && phase === 'write' && ++frames > 12 && frames < 60 && raw < 0.4) {
      slow += raw; if (frames === 59 && slow / 47 > 0.026) { scene.quality = 0.62; scene.resize(); }
    }
    update(dt); scene.frame(dt);
  }
  stepCard(dt, clock);
  requestAnimationFrame(loop);
}

function begin() {
  anim = null; hints = 0; idle = 0; setCard('off');
  if (calm) { scene.fingerT = 0; openCard(); } else go('write');
}

let finger = null;
glass.addEventListener('pointerdown', (e) => {
  if (!scene || !['mist', 'write', 'fog', 'clear'].includes(phase)) return;
  glass.setPointerCapture(e.pointerId); finger = [e.clientX, e.clientY]; touched = true; idle = 0; anim = null;
  scene.stroke(...finger, ...finger);
});
glass.addEventListener('pointermove', (e) => {
  if (scene) scene.parTo = [(0.5 - e.clientX / innerWidth) * 2, (0.5 - e.clientY / innerHeight) * 2];
  if (!finger) return;
  idle = 0;
  for (const p of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { scene.stroke(...finger, p.clientX, p.clientY); finger = [p.clientX, p.clientY]; }
});
for (const k of ['pointerup', 'pointercancel']) glass.addEventListener(k, () => { finger = null; });

// наклон телефона двигает огни и блик (там, где браузер не просит разрешения)
if (window.DeviceOrientationEvent && !DeviceOrientationEvent.requestPermission) addEventListener('deviceorientation', (e) => {
  if (e.gamma == null) return;
  C.ty = Math.max(-1, Math.min(1, e.gamma / 30)); C.tx = Math.max(-1, Math.min(1, (45 - e.beta) / 45));
  if (scene) scene.parTo = [C.ty, C.tx];
});

$('skip').addEventListener('click', () => { if (phase !== 'open' && phase !== 'mist' && phase !== 'off') { if (C.mode === 'off') setCard('off'); openCard(); $('again').focus(); } });
$('again').addEventListener('click', () => { if (scene) { scene.reset(); begin(); } else location.reload(); });

let lastW = innerWidth;
addEventListener('resize', () => {
  measure();
  if (C.mode === 'peek') C.to = C.peek;
  if (scene && innerWidth !== lastW) { lastW = innerWidth; scene.resize(); layout(); }
});

// Шрифты грузятся, пока человек уже видит запотевшее стекло. Писать начинаем только нужным почерком.
const FONTS = 'https://fonts.googleapis.com/css2?family=Bad+Script&family=Golos+Text:wght@400;500&family=Noto+Serif+Display:wdth,wght@62.5,500&display=swap';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function fonts() {
  for (let i = 0; i < 3; i++) {
    const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: FONTS });
    const ok = await new Promise((r) => { css.onload = () => r(true); css.onerror = () => r(false); document.head.append(css); });
    if (ok) break;
    await wait(900);
  }
  const all = `${name}С Новымгодом,!Протизекал${data.msg}${data.from}`;
  await Promise.all([document.fonts.load('40px "Bad Script"', all), document.fonts.load('500 40px "Noto Serif Display"', 'Самсебвизжт'), document.fonts.load('500 16px "Golos Text"', 'Подарчный№1')]);
}

(async () => {
  try {
    scene = new Scene(glass); scene.reset(); go('mist');
    glass.addEventListener('webglcontextlost', (e) => { e.preventDefault(); scene = null; document.documentElement.classList.add('no-gl'); setCard('off'); openCard(); });
  } catch (err) {
    console.warn(err); scene = null; document.documentElement.classList.add('no-gl');
  }
  document.documentElement.classList.add('ready');
  requestAnimationFrame(loop);
  const loaded = Promise.race([fonts().catch(() => {}), wait(15000)]);
  await wait(60);
  mountCard(card, cfg); fillCard(card, data);
  await loaded;
  measure();
  if (scene) { layout(); begin(); } else { setCard('off'); openCard(); }
})();
