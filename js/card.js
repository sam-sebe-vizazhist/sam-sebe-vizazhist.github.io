// Оборот открытки: обычный текст страницы, поэтому он чёткий, а контакты нажимаются.
import { longDate } from './code.js?v=6';
import { WORD } from './word.js?v=6';

const WA = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z';

const INNER = `
  <div class="hang" aria-hidden="true"><svg viewBox="-30 -30 60 60"><defs><linearGradient id="brass" x1="0" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#f6e7b4"/><stop offset=".35" stop-color="#b8964f"/><stop offset=".6" stop-color="#e9d397"/><stop offset="1" stop-color="#7c5d2a"/></linearGradient></defs>
    <circle cx="1.5" cy="3" r="27" fill="#3c1e18" opacity=".22"/><circle r="25" fill="url(#brass)"/><circle r="17.5" fill="#8a6a34"/><circle r="15.5" fill="#23090f"/></svg><i></i></div>
  <h2><span class="caps">Подарочный</span><svg class="word" viewBox="${WORD.box}" role="img" aria-label="сертификат"><path d="${WORD.path}"/></svg></h2>
  <div class="row what"><span class="caps" data-label>На услугу</span><b data-f="what"></b></div>
  <p class="terms">Сроком <span class="term"></span><span class="until">, по <span data-f="until"></span></span></p>
  <div class="row line to"><span class="low">Кому:</span><b data-f="to"></b></div>
  <div class="row line from"><span class="low">От кого:</span><b data-f="from"></b></div>
  <p class="msg" data-f="msg"></p>
  <svg class="heart" viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21.4C8.600 18.300 1 13.200 1 7.100 1 3.300 3.800.9 6.900.9c2.300 0 4.200 1.300 5.100 3.200C13 2.100 15 .8 17.300.8c3.200 0 5.800 2.500 5.700 6.200-.1 6.300-7.700 11.200-11 14.400Z"/></svg>
  <footer>
    <p class="caps">Контакты для связи</p>
    <a class="wa" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${WA}"/></svg><span></span></a>
    <span class="num" data-f="num"></span>
    <a class="ig" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="1.6" y="1.6" width="20.8" height="20.8" rx="6.2"/><circle cx="12" cy="12" r="4.9"/><circle cx="18" cy="6" r="1.4" fill="currentColor" stroke="none"/></svg><span></span></a>
  </footer>`;

export const months = (n) => `до ${n} ${n % 10 === 1 && n % 100 !== 11 ? 'месяца' : 'месяцев'}`;

// «20000», «20 000 тг», «20000 ₸» это сумма, всё остальное услуга
export function readWhat(raw, cfg) {
  const v = (raw || '').trim(), m = v.match(/^(\d[\d\s.,]*?)\s*(?:₸|тг\.?|тенге|kzt)?$/i);
  if (m) { const n = m[1].replace(/\D/g, ''); return { sum: true, code: n, label: 'На сумму', text: `${n.replace(/\B(?=(\d{3})+$)/g, '\u00a0')}\u00a0₸` }; }
  return { sum: false, code: v === cfg.what ? '' : v, label: 'На услугу', text: v || cfg.what };
}

export function mountCard(el, cfg) {
  el.innerHTML = INNER;
  el.querySelector('.term').textContent = months(cfg.validMonths);
  const wa = el.querySelector('.wa'), ig = el.querySelector('.ig');
  wa.querySelector('span').textContent = cfg.phoneShown; ig.querySelector('span').textContent = `@${cfg.instagram}`;
  wa.setAttribute('aria-label', `Написать в WhatsApp: ${cfg.phoneShown}`); ig.setAttribute('aria-label', `Открыть Instagram: ${cfg.instagram}`);
  wa.href = `https://wa.me/${cfg.phone}`; ig.href = `https://www.instagram.com/${cfg.instagram}/`;
}

export function fillCard(el, d, cfg) {
  const put = (k, v) => {
    const n = el.querySelector(`[data-f=${k}]`); n.textContent = v;
    (k === 'until' ? n.parentNode : n.closest('.row') || n).hidden = !v;
  };
  const w = readWhat(d.what, cfg);
  put('to', d.to); put('from', d.from); put('msg', d.msg && `«${d.msg.replace(/^[«"“]|[»"”]$/g, '')}»`); put('num', d.num && `№ ${d.num}`); put('until', longDate(d.until)); el.querySelector('.what').classList.toggle('sum', w.sum);
  put('what', w.text); el.querySelector('[data-label]').textContent = w.label;
  const text = `Здравствуйте! У меня подарочный сертификат${d.num ? ` № ${d.num}` : ''}${d.to ? ` (${d.to})` : ''}. Хочу записаться.`;
  el.querySelector('.wa').href = `https://wa.me/${cfg.phone}?text=${encodeURIComponent(text)}`;
  fitCard(el);
}
// длинный текст: имена ужимаются до одной строки, потом чуть уменьшается всё, контакты остаются на месте
export function fitCard(el) {
  for (const b of el.querySelectorAll('.to b, .from b, .what b')) {
    if (b.firstElementChild) continue; // на странице создания здесь поле ввода
    b.style.cssText = 'white-space:nowrap;width:max-content;flex:none'; const row = b.parentNode, side = row.classList.contains('line') ? row.firstElementChild.offsetWidth + parseFloat(getComputedStyle(row).columnGap) : 0, k = (row.clientWidth - side) / b.offsetWidth;
    b.style.cssText = k >= 1 || !b.offsetWidth ? '' : k > 0.66 ? `white-space:nowrap;--s:${(k * 0.985).toFixed(3)}` : '--s:.8';
  }
  for (let k = 1; k > 0.62; k -= 0.03) { el.style.setProperty('--k', k.toFixed(2)); if (el.scrollHeight <= el.clientHeight + 1) return; }
}
