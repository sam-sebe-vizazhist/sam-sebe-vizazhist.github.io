import cfg from '../js/config.js?v=6';
import { longDate } from '../js/code.js?v=6';
import { toQuery } from '../js/link.js?v=6';
import { mountCard, readWhat, fitCard } from '../js/card.js?v=6';

const $ = (id) => document.getElementById(id);
const KEY = 'sam-sebe-vizazhist';
const card = $('card');
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
let items = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(items));

mountCard(card, cfg);
const f = {};
function place(key, tag, attrs) {
  const host = card.querySelector(`[data-f=${key}]`), el = document.createElement(tag);
  Object.assign(el, attrs, { id: `f-${key}`, autocomplete: 'off' });
  host.append(el); f[key] = el;
  return host;
}
place('num', 'input', { maxLength: 8 }).prepend('№');
place('to', 'input', { maxLength: 40, placeholder: 'Имя' });
place('what', 'input', { maxLength: 60, placeholder: cfg.what });
place('from', 'input', { maxLength: 40, placeholder: 'Имя дарителя' });
place('msg', 'textarea', { maxLength: 120, rows: 2, placeholder: 'Пожелание от дарителя' });
card.querySelectorAll('footer a').forEach((a) => a.removeAttribute('href'));
const label = card.querySelector('[data-label]'), relabel = () => { const w = readWhat(f.what.value, cfg); label.textContent = w.label; };
f.what.addEventListener('input', relabel);
const grow = () => { f.msg.style.height = 'auto'; f.msg.style.height = `${f.msg.scrollHeight}px`; fitCard(card); };
f.msg.addEventListener('input', grow);
// длинное имя пишется мельче, чтобы было видно целиком
const slim = () => { for (const [k, n] of [['to', 17], ['what', 23], ['from', 17]]) f[k].style.fontSize = `max(16px, ${Math.min(1, n / Math.max(1, f[k].value.length)).toFixed(3)}em)`; };
for (const k of ['to', 'what', 'from']) f[k].addEventListener('input', slim);
const until = card.querySelector('.until'), shown = card.querySelector('[data-f=until]');
f.until = Object.assign(document.createElement('input'), { type: 'date', id: 'f-until' });
until.append(f.until);
f.until.addEventListener('click', () => { try { f.until.showPicker(); } catch { /* откроется само */ } });
f.until.addEventListener('input', () => { shown.textContent = longDate(f.until.value) || 'выберите дату'; });
for (const [k, label] of Object.entries({ num: 'Номер сертификата', to: 'Кому', what: 'Сумма или услуга', from: 'От кого', msg: 'Пожелание', until: 'Действует до' })) f[k].setAttribute('aria-label', label);

function defaultUntil() {
  const d = new Date(), day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + cfg.validMonths);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const nextNum = () => String(Math.max(0, ...items.map((i) => parseInt(i.num, 10) || 0)) + 1).padStart(3, '0');
function fill(d) {
  for (const k of Object.keys(f)) f[k].value = d[k] || '';
  shown.textContent = longDate(f.until.value) || 'выберите дату';
  relabel(); slim(); grow();
}
const read = () => { const d = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value.replace(/\s+/g, ' ').trim()])); d.what = readWhat(d.what, cfg).code; return d; };
const link = (d) => `${new URL('../', location.href).href}${toQuery(d)}`;
const say = (t) => { $('status').textContent = t; };

function commit() {
  const d = read();
  if (!d.num) { d.num = nextNum(); f.num.value = d.num; }
  items = load();
  const i = items.findIndex((x) => x.num === d.num);
  if (i >= 0 && items[i].to !== d.to && !confirm(`Номер ${d.num} уже выдан${items[i].to ? `: ${items[i].to}` : ''}. Заменить запись?`)) { f.num.focus(); return null; }
  if (i >= 0) items[i] = { ...items[i], ...d }; else items.unshift({ ...d, used: false });
  save(); draw(); $('next').hidden = false;
  return d;
}
async function copy(text, ok) {
  try { await navigator.clipboard.writeText(text); say(ok); } catch { prompt('Скопируйте вручную:', text); }
}

$('send').addEventListener('click', () => {
  const d = commit(); if (!d) return;
  say(`Сертификат № ${d.num} записан в список.`);
  open(`https://wa.me/?text=${encodeURIComponent(`${d.to ? `${d.to}, вам` : 'Вам'} подарок! Откройте открытку:\n${link(d)}`)}`, '_blank', 'noopener');
});
$('copy').addEventListener('click', () => { const d = commit(); if (d) copy(link(d), `Ссылка скопирована. Сертификат № ${d.num} записан в список.`); });
$('view').addEventListener('click', () => open(link(read()), '_blank', 'noopener'));
$('next').addEventListener('click', () => { fill({ num: nextNum(), until: defaultUntil() }); $('next').hidden = true; say(''); f.to.focus(); });
$('export').addEventListener('click', () => copy(
  ['№\tКому\tСумма или услуга\tОт кого\tДействует до\tИспользован\tСсылка', ...items.map((d) => [d.num, d.to, readWhat(d.what, cfg).text, d.from, longDate(d.until), d.used ? 'да' : 'нет', link(d)].join('\t'))].join('\n'),
  'Список скопирован. Его можно вставить в заметки или таблицу.',
));

function draw() {
  $('log').hidden = !items.length;
  $('list').replaceChildren(...items.map((d) => {
    const li = document.createElement('li'), who = document.createElement('div'), b = document.createElement('b'), small = document.createElement('small');
    li.className = d.used ? 'used' : ''; who.className = 'who';
    b.textContent = `№ ${d.num}`; small.textContent = [readWhat(d.what, cfg).text, d.from && `от кого: ${d.from}`, d.until && `до ${longDate(d.until)}`].filter(Boolean).join(', ');
    who.append(b, d.to || 'без имени', small);
    const label = document.createElement('label'), box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: d.used });
    box.addEventListener('change', () => { d.used = box.checked; save(); draw(); });
    label.append(box, 'Использован');
    const btn = (t, fn) => { const x = Object.assign(document.createElement('button'), { className: 'text', textContent: t }); x.addEventListener('click', fn); return x; };
    li.append(who, label, btn('Ссылка', () => copy(link(d), `Ссылка на № ${d.num} скопирована.`)),
      btn('Удалить', () => { if (confirm(`Удалить № ${d.num}${d.to ? ` (${d.to})` : ''} из списка? Сама ссылка продолжит открываться.`)) { items = items.filter((x) => x !== d); save(); draw(); } }));
    return li;
  }));
}
fill({ num: nextNum(), until: defaultUntil() });
draw();
document.fonts.ready.then(grow); addEventListener('resize', grow);
