import { longDate } from './code.js';

const INNER = `
  <header><span>Подарочный сертификат</span><span class="num" data-f="num"></span></header>
  <h2><canvas class="smear" width="1100" height="400"></canvas><span>Сам</span><span class="on">себе</span><span>визажист</span></h2>
  <p class="what"></p>
  <div class="hand">
    <div class="row"><b>Кому</b><span class="to" data-f="to"></span></div>
    <div class="row"><b>От кого</b><span class="from" data-f="from"></span></div>
    <p class="msg" data-f="msg"></p>
  </div>
  <footer><span class="until">Действует до <span data-f="until"></span></span><span class="master"></span></footer>
  <i class="sheen"></i>`;

export function mountCard(el, cfg) {
  el.innerHTML = INNER;
  el.querySelector('.what').textContent = cfg.what;
  el.querySelector('.master').textContent = cfg.master;
  smear(el.querySelector('.smear'));
  el.style.setProperty('--grain', `url(${grain()})`);
}

export function fillCard(el, d) {
  const put = (k, v) => {
    const n = el.querySelector(`[data-f=${k}]`);
    n.textContent = v;
    (k === 'until' ? n.parentNode : n.closest('.row') || n).hidden = !v;
  };
  put('to', d.to); put('from', d.from); put('msg', d.msg);
  put('num', d.num && `№ ${d.num}`); put('until', longDate(d.until));
  // длинное имя ужимается, а не переносится
  const n = [...d.to].length;
  el.style.setProperty('--fit', n > 13 ? Math.max(0.5, 13 / n) : 1);
}

function field(seed) {
  const g = new Float32Array(256 * 256);
  for (let i = 0; i < g.length; i++) { seed = (seed * 16807) % 2147483647; g[i] = seed / 2147483647; }
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y); let f = x - i, h = y - j;
    f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h);
    const a = (m, n) => g[((n & 255) << 8) + (m & 255)];
    return (a(i, j) * (1 - f) + a(i + 1, j) * f) * (1 - h) + (a(i, j + 1) * (1 - f) + a(i + 1, j + 1) * f) * h;
  };
}
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Мазок помады: плотный вход слева, полосы от кисти, сухой хвост справа
export function smear(cv) {
  const W = cv.width, H = cv.height, n = field(4127), h = new Float32Array(W * H), al = new Float32Array(W * H);
  for (let x = 0; x < W; x++) {
    const u = x / W, bend = 0.15 * Math.sin(u * 3.1 - 0.5) - 0.05;
    const wide = 0.74 + 0.07 * (n(u * 9, 3) - 0.5) - 0.10 * u;
    for (let y = 0; y < H; y++) {
      const v = (y / H - 0.5) * 2 - bend, r = v / wide;
      const line = n(u * 2.2 + 40, v * 26 + 90) * 0.5 + n(u * 3.5, v * 62 + 30) * 0.32 + n(u * 60, v * 60) * 0.18;
      const edge = 1 - Math.abs(r) + (n(u * 26, r > 0 ? 11 : 47) - 0.5) * 0.07;
      const cap = u - 0.035 - 0.055 * r * r - 0.018 * n(v * 9, 77);
      const dry = ss(0.52, 1.0, u + 0.07 * Math.abs(r));
      const cover = ss(0, 0.035, edge) * ss(0, 0.012, cap) * ss(dry * 0.98 - 0.09, dry * 0.98 + 0.02, line);
      const ridge = Math.exp(-(((Math.abs(r) - 0.93) / 0.055) ** 2)) * 0.34 + Math.exp(-(((cap - 0.02) / 0.016) ** 2)) * 0.4;
      h[y * W + x] = (line * 0.85 + ridge + 0.25 * n(u * 12, v * 5)) * (1 - 0.35 * u);
      al[y * W + x] = cover;
    }
  }
  const g = cv.getContext('2d'), im = g.createImageData(W, H), d = im.data;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const q = y * W + x; if (!al[q]) continue;
    const nx = (h[q - 1] - h[q + 1]) * 3.4, ny = (h[q - W] - h[q + W]) * 3.4, l = 1 / Math.hypot(nx, ny, 1);
    const df = Math.max(0, (nx * -0.35 + ny * -0.62 + 0.70) * l), sp = Math.max(0, (nx * -0.20 + ny * -0.36 + 0.91) * l) ** 34;
    const k = 0.42 + 0.78 * df;
    d[q * 4] = 186 * k + 46 * sp; d[q * 4 + 1] = 13 * k + 34 * sp; d[q * 4 + 2] = 38 * k + 38 * sp; d[q * 4 + 3] = 255 * al[q];
  }
  g.putImageData(im, 0, 0);
}

function grain() {
  const c = document.createElement('canvas'); c.width = c.height = 220;
  const g = c.getContext('2d'), im = g.createImageData(220, 220), n = field(991);
  for (let y = 0; y < 220; y++) for (let x = 0; x < 220; x++) {
    const v = (n(x * 0.97, y * 0.97) - 0.5) * 0.62 + (n(x * 0.07, y * 0.93 + 60) - 0.5) * 0.22, q = (y * 220 + x) * 4;
    im.data[q] = im.data[q + 1] = im.data[q + 2] = v > 0 ? 255 : 60; im.data[q + 3] = Math.min(255, Math.abs(v) * 70);
  }
  g.putImageData(im, 0, 0);
  return c.toDataURL();
}
