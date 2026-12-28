// Короткая ссылка: ?XXXXXXXXXXX. На букву уходит 6 бит, на дату 11, на номер 10.
// Если что-то не помещается в эту схему (латиница, эмодзи), берётся прежний формат ?c=…
import { encode, fromUrl as fromLong } from './code.js?v=6';

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const SHIFT = '\u0001';
const LETTERS = `\n${SHIFT} абвгдеёжзийклмнопрстуфхцчшщъыьэюяәғқңөұүһі-.,!?'()0123456789+`;
const DAY0 = Date.UTC(2026, 11, 1), DAY = 864e5;

// заглавная буква в начале поля и в каждой части имени подразумевается, SHIFT меняет регистр
const bigHere = (field, prev) => prev === undefined || (field === 0 && ' -'.includes(prev));

function pack(d) {
  const num = d.num ? Number(d.num) : 0;
  if (d.num && (!(num > 0 && num < 1024) || String(num).padStart(3, '0') !== d.num)) return null;
  let day = 0;
  if (d.until) {
    const [y, m, n] = d.until.split('-').map(Number);
    day = (Date.UTC(y, m - 1, n) - DAY0) / DAY + 1;
    if (!(day > 0 && day < 2048)) return null;
  }
  let v = 1n;
  const put = (c) => { const i = LETTERS.indexOf(c); if (i < 0) return false; v = (v << 6n) | BigInt(i); return true; };
  const fields = [d.to, d.from, d.msg, d.what];
  while (fields.length && !fields.at(-1)) fields.pop();
  for (const [f, text] of fields.entries()) {
    if (f && !put('\n')) return null;
    let prev;
    for (const c of text) {
      const low = c.toLowerCase(), letter = low !== c.toUpperCase();
      if (c === '\n' || c === SHIFT) return null;
      if (letter && (c !== low) !== bigHere(f, prev)) put(SHIFT);
      if (!put(low)) return null;
      prev = c;
    }
  }
  v = (((v << 11n) | BigInt(day)) << 10n) | BigInt(num);
  v = (v << 8n) | (v % 251n);
  let out = '';
  while (v > 0n) { out = B58[Number(v % 58n)] + out; v /= 58n; }
  return out;
}

function unpack(s) {
  let v = 0n;
  for (const c of s) { const i = B58.indexOf(c); if (i < 0) return null; v = v * 58n + BigInt(i); }
  const take = (bits) => { const x = Number(v & ((1n << BigInt(bits)) - 1n)); v >>= BigInt(bits); return x; };
  const check = take(8);
  if (v < 1n || Number(v % 251n) !== check) return null;
  const num = take(10), day = take(11), codes = [];
  while (v > 1n) codes.unshift(take(6));
  if (v !== 1n) return null;
  const fields = ['']; let prev, flip = false;
  for (const i of codes) {
    const c = LETTERS[i];
    if (c === undefined) return null;
    if (c === '\n') { fields.push(''); prev = undefined; continue; }
    if (c === SHIFT) { flip = true; continue; }
    const f = fields.length - 1, out = bigHere(f, prev) !== flip ? c.toUpperCase() : c;
    fields[f] += out; prev = out; flip = false;
  }
  const [to = '', from = '', msg = '', what = ''] = fields;
  return { to, from, num: num ? String(num).padStart(3, '0') : '', until: day ? new Date(DAY0 + (day - 1) * DAY).toISOString().slice(0, 10) : '', msg, what };
}

export function toQuery(raw) {
  const d = Object.fromEntries(['to', 'from', 'num', 'until', 'msg', 'what'].map((k) => [k, (raw[k] || '').replaceAll('\n', ' ').trim()]));
  const s = pack(d), back = s && unpack(s);
  return back && Object.keys(d).every((k) => back[k] === d[k]) ? `?${s}` : `?c=${encode(d)}`;
}

export function fromUrl(search) {
  const first = search.slice(1).split('&')[0];
  return (first && !first.includes('=') && unpack(first)) || fromLong(search);
}
