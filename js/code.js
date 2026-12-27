// Данные сертификата упаковываются прямо в ссылку: сервер и база не нужны.
// Только латиница и цифры, чтобы WhatsApp не обрезал ссылку на спецсимволах.
const ABC = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
let table = '\n';
for (let i = 32; i < 127; i++) table += String.fromCharCode(i);
for (let i = 0x410; i < 0x450; i++) table += String.fromCharCode(i);
table += 'ЁёӘәҒғҚқҢңӨөҰұҮүҺһІі«»—–…№’“”';

const sum = (bytes) => bytes.reduce((h, b) => (h * 31 + b) & 255, 7);

export function encode({ to = '', from = '', msg = '', num = '', until = '', what = '' }) {
  const text = [to, from, num, until.replaceAll('-', '').slice(2), msg.replaceAll('\n', ' '), what]
    .map((s) => s.trim()).join('\n').replace(/\n+$/, '');
  const chars = [...text];
  const plain = chars.every((c) => table.includes(c));
  const body = plain ? chars.map((c) => table.indexOf(c)) : [...new TextEncoder().encode(text)];
  const bytes = [plain ? 1 : 2, ...body];
  bytes.push(sum(bytes));
  let n = 0n;
  for (const b of bytes) n = n * 256n + BigInt(b);
  let out = '';
  while (n > 0n) { out = ABC[Number(n % 58n)] + out; n /= 58n; }
  return out;
}

export function decode(str) {
  try {
    let n = 0n;
    for (const c of str) {
      const i = ABC.indexOf(c);
      if (i < 0) return null;
      n = n * 58n + BigInt(i);
    }
    const bytes = [];
    while (n > 0n) { bytes.unshift(Number(n & 255n)); n >>= 8n; }
    const check = bytes.pop();
    if (check !== sum(bytes)) return null;
    const [mode, ...body] = bytes;
    const text = mode === 1
      ? body.map((b) => table[b]).join('')
      : new TextDecoder().decode(new Uint8Array(body));
    const [to = '', from = '', num = '', u = '', msg = '', what = ''] = text.split('\n');
    const until = /^\d{6}$/.test(u) ? `20${u.slice(0, 2)}-${u.slice(2, 4)}-${u.slice(4)}` : '';
    return { to, from, num, until, msg, what };
  } catch { return null; }
}

export function fromUrl(search) {
  const q = new URLSearchParams(search);
  const c = q.get('c') && decode(q.get('c'));
  return c || { to: (q.get('n') || '').slice(0, 40), from: '', num: '', until: '', msg: '', what: '' };
}

export function longDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  return `${d} ${months[m - 1]} ${y}`;
}
