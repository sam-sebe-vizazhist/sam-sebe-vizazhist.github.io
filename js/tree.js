// Ёлочка одной непрерывной линией: снизу вверх, петля за петлёй, до звезды.
// Координаты в долях ширины открытки, начало в центре звезды, y вверх.
export function treePath({ H = 0.40, A = 0.165, turns = 4.5, loop = 2.1, lean = 0.62, n = 1400 } = {}) {
  const raw = [], total = Math.PI * 2 * turns, tip = 0.088;
  for (let i = 0; i <= n; i++) {
    const s = i / n, f = s * total, k = 1 - s;
    const a = A * (0.13 + 0.87 * k ** 0.92) * Math.min(1, 0.80 + s * 4);
    const c = (H - tip) / total, b = c * loop * (0.55 + 0.75 * k);
    raw.push([a * Math.sin(f + Math.PI), -H + 0.045 + (H - tip - 0.045) * s ** 0.93 + b * Math.sin(2 * f + lean) * Math.min(1, s * 9)]);
  }
  // ножка внизу и хвостик, который приходит точно под звезду
  const dir = (a, b, m) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / d * m, (b[1] - a[1]) / d * m]; };
  const curve = (p0, p1, p2, p3) => Array.from({ length: 80 }, (_, i) => { const t = i / 79, u = 1 - t; return [0, 1].map((q) => u ** 3 * p0[q] + 3 * u * u * t * p1[q] + 3 * u * t * t * p2[q] + t ** 3 * p3[q]); });
  const s0 = raw[0], d0 = dir(raw[0], raw[8], 0.075), s1 = raw.at(-1), d1 = dir(raw.at(-8), raw.at(-1), 0.03);
  const foot = curve([0.006, -H], [-0.004, -H + 0.030], [s0[0] - d0[0], s0[1] - d0[1]], s0).slice(0, -1);
  const end = curve(s1, [s1[0] + d1[0], s1[1] + d1[1]], [-0.004, -0.058], [0, -0.034]).slice(1);
  // равномерный шаг по длине, лёгкое сглаживание стыков
  let p = [...foot, ...raw, ...end];
  p = even(p, 1100);
  for (let r = 0; r < 10; r++) p = p.map((v, i) => (i && i < p.length - 1 ? [0, 1].map((q) => v[q] * 0.5 + (p[i - 1][q] + p[i + 1][q]) * 0.25) : v));
  return even(p, 900);
}
function even(p, n) {
  const d = [0];
  for (let i = 1; i < p.length; i++) d.push(d[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const out = []; let k = 0;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) * d.at(-1);
    while (k < d.length - 2 && d[k + 1] < t) k++;
    const f = Math.min(1, (t - d[k]) / (d[k + 1] - d[k] || 1));
    out.push([0, 1].map((q) => p[k][q] + (p[k + 1][q] - p[k][q]) * f));
  }
  return out;
}
export function starPath(r = 0.030) {
  const p = [];
  for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.44 : r; p.push([Math.cos(a) * q, Math.sin(a) * q]); }
  return even(p, 201);
}
