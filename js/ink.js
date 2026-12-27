// Превращает строку в «мазок»: для каждого пикселя считает толщину слоя и момент,
// когда до него дойдёт рука. Поэтому любое имя пишется вживую, без заготовок.
export function makeInk(lines, { width, size, stroke, leading, maxH = 1e9, scale = 1.5, font = 'Bad Script', slope = 0 }) {
  const pad = Math.ceil(stroke * 2 + size * 0.35);
  const probe = document.createElement('canvas').getContext('2d');
  const setFont = (g, s) => { g.font = `400 ${s}px "${font}", cursive`; };
  setFont(probe, 100);
  // каждая строка вписывается сама: длинное имя не мельчит соседние
  const sizes = (s) => lines.map((l) => Math.min(s, ((width - stroke * 2) / (probe.measureText(l.text).width + (l.dx || 0) * 100)) * 100));
  const stack = (fs) => fs.map((f, i) => (i ? leading * (f * 0.6 + fs[i - 1] * 0.4) : f * 1.02)).map(((y) => (d) => (y += d))(0));
  let fss = sizes(size), ys = stack(fss);
  const tall = ys.at(-1) + fss.at(-1) * 0.5;
  if (tall > maxH) { fss = sizes(size * maxH / tall); ys = stack(fss); }
  const boxW = width + pad * 2;
  const boxH = ys.at(-1) + fss.at(-1) * 0.5 + pad * 2;
  const W = Math.ceil(boxW * scale), H = Math.ceil(boxH * scale);
  const out = new Float32Array(W * H * 4);
  for (let i = 1; i < out.length; i += 4) out[i] = 9;

  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const dist = new Float32Array(W * H), time = new Float32Array(W * H), seen = new Int32Array(W * H);
  const queue = new Int32Array(W * H);
  let clock = 0, stamp = 0, top = H, bottom = 0;
  const feet = [];

  lines.forEach((line, li) => {
    const fs = fss[li], st = stroke * (0.35 + 0.65 * fs / size), half = (st * scale) / 2 + fs * scale * 0.012;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    setFont(probe, fs);
    const lw = probe.measureText(line.text).width;
    const x = pad + (line.align === 'left' ? 0 : line.align === 'right' ? width - lw : (width - lw) / 2) + (line.dx || 0) * fs;
    const y = pad + ys[li];
    g.setTransform(scale, 0, 0, scale, x * scale, y * scale);
    g.rotate(slope);
    setFont(g, fs);
    g.lineJoin = g.lineCap = 'round';
    g.lineWidth = st;
    g.strokeText(line.text, 0, 0);
    g.fillText(line.text, 0, 0);
    const a = g.getImageData(0, 0, W, H).data;
    const on = (i) => a[i * 4 + 3] > 10;

    // расстояние до края мазка
    dist.fill(0);
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
      const q = j * W + i;
      if (on(q)) dist[q] = Math.min(dist[q - 1] + 1, dist[q - W] + 1, dist[q - W - 1] + 1.414, dist[q - W + 1] + 1.414);
    }
    for (let j = H - 2; j > 0; j--) for (let i = W - 2; i > 0; i--) {
      const q = j * W + i;
      if (dist[q]) dist[q] = Math.min(dist[q], dist[q + 1] + 1, dist[q + W] + 1, dist[q + W + 1] + 1.414, dist[q + W - 1] + 1.414);
    }

    // порядок письма: волна бежит по штриху от его левого края
    for (let i = 1; i < W - 1; i++) for (let j = 1; j < H - 1; j++) {
      const s = j * W + i;
      if (!on(s) || seen[s]) continue;
      stamp++;
      let head = 0, tail = 0, far = 0;
      queue[tail++] = s; seen[s] = stamp; time[s] = clock;
      while (head < tail) {
        const q = queue[head++], t = time[q];
        if (t > far) far = t;
        for (let d = 0; d < 8; d++) {
          const nq = q + (d === 0 ? 1 : d === 1 ? -1 : d === 2 ? W : d === 3 ? -W : d === 4 ? W + 1 : d === 5 ? W - 1 : d === 6 ? -W + 1 : -W - 1);
          if (!seen[nq] && on(nq)) { seen[nq] = stamp; time[nq] = t + (d < 4 ? 1 : 1.3); queue[tail++] = nq; }
        }
      }
      let low = queue[0];
      for (let n = 0; n < tail; n++) {
        const q = queue[n], o = q * 4, cov = a[o + 3] / 255;
        if (q > low) low = q;
        if (q < top * W) top = Math.floor(q / W);
        if (cov >= out[o + 3]) {
          out[o] = Math.min(1, dist[q] / half); out[o + 1] = time[q]; out[o + 2] = dist[q] / half; out[o + 3] = cov;
        }
        seen[q] = 0; a[o + 3] = 0;
      }
      bottom = Math.max(bottom, Math.floor(low / W));
      if (tail > 60) feet.push({ x: (low % W) / scale, y: Math.floor(low / W) / scale, t: far });
      clock = Math.max(clock, far) - Math.min(8, (far - clock) * 0.1);
    }
    clock += 26 * scale;
  });

  // время нужно и чуть за краем штриха, иначе край «рвётся» при сглаживании
  for (let pass = 0; pass < 2; pass++) for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const o = (j * W + i) * 4;
    if (out[o + 1] === 9 && out[o + 3] === 0) {
      let m = 9e9;
      for (const n of [o - 4, o + 4, o - W * 4, o + W * 4]) if (out[n + 1] !== 9) m = Math.min(m, out[n + 1]);
      if (m < 9e9) out[o + 1] = m;
    }
  }
  for (let i = 1; i < out.length; i += 4) out[i] = out[i] === 9 ? 2 : out[i] / clock;
  // смягчить гребень толщины
  const tmp = new Float32Array(W * H);
  for (let pass = 0; pass < 2; pass++) {
    for (let q = W + 1; q < W * H - W - 1; q++) tmp[q] = (out[q * 4] * 4 + out[(q - 1) * 4] + out[(q + 1) * 4] + out[(q - W) * 4] + out[(q + W) * 4]) / 8;
    for (let q = 0; q < W * H; q++) out[q * 4] = tmp[q];
  }
  return { data: out, W, H, top: top / scale, bottom: bottom / scale, boxW, boxH, pad, length: clock / scale, feet: feet.map((f) => ({ ...f, t: f.t / clock })) };
}
