// Рисунок фольги на лицевой стороне: рамка и поздравление. Белое = золото.
import { CH } from './shaders.js?v=5';
import cfg from './config.js?v=5';
export const SCRIPT = '"Great Vibes"', PRINT = '"Playfair"';

function spaced(g, text, cx, y, gap) {
  const w = [...text].map((c) => g.measureText(c).width + gap); let x = cx - (w.reduce((a, b) => a + b, 0) - gap) / 2;
  g.textAlign = 'left'; [...text].forEach((c, i) => { g.fillText(c, x, y); x += w[i]; });
}
export function paintFront(W = 1100) {
  const c = document.createElement('canvas'); c.width = W; c.height = Math.round(W * CH);
  const g = c.getContext('2d'); g.scale(W, W);
  g.fillStyle = '#000'; g.fillRect(0, 0, 1, CH); g.fillStyle = g.strokeStyle = '#fff';
  const m = 0.052; g.lineWidth = 0.0032; g.strokeRect(m, m, 1 - 2 * m, CH - 2 * m);
  const [top, word, low] = cfg.front, k = 1000; // шрифты с долями пикселя рисуются криво, поэтому масштаб
  g.scale(1 / k, 1 / k);
  const caps = (t, y) => { let s = 47; g.font = `400 ${s}px ${PRINT}, "Times New Roman", serif`; const w = g.measureText(t).width + t.length * s * 0.24; if (w > 760) s *= 760 / w; g.font = `400 ${s}px ${PRINT}, "Times New Roman", serif`; spaced(g, t, 500, y, s * 0.24); };
  caps(top, 172);
  let s = 200; g.font = `400 ${s}px ${SCRIPT}, cursive`; s *= Math.min(1.25, 640 / g.measureText(word).width); g.font = `400 ${s}px ${SCRIPT}, cursive`;
  g.textAlign = 'center'; g.fillText(word, 500, 372);
  g.lineWidth = 1.1; g.lineJoin = 'round'; g.strokeText(word, 500, 372);
  caps(low, 492);
  return c;
}
