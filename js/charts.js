// رسوم خفيفة بـ HTML/SVG بدون مكتبة: تعمل أوفلاين، بتلميح عند المرور أو التركيز، وجدول أرقام تحت كل رسم.
import { esc } from './utils.js';
const nice = (m) => { if (m <= 4) return Math.max(1, m); const p = 10 ** Math.floor(Math.log10(m)); return [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= m && k % 1 === 0) || Math.ceil(m); };
const table = (head, rows) => `<details class="ch-table"><summary>الأرقام</summary><div class="table-wrap"><table class="table"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
const legend = (series) => (series.length > 1 ? `<div class="ch-legend">${series.map((s, i) => `<span><i class="s${i + 1}"></i>${esc(s.name)}</span>`).join('')}</div>` : '');

/** أعمدة: labels[], series [{ name, data[] }] (حتى سلسلتين) */
export function columns({ labels, series, unit = '', label = 'الفترة' }) {
  const max = nice(Math.max(0, ...series.flatMap(s => s.data)));
  const tip = (i) => `${labels[i]}: ${series.map(s => `${series.length > 1 ? s.name + ' ' : ''}${s.data[i]}${unit}`).join('، ')}`;
  return `${legend(series)}<div class="cols" role="group" aria-label="${esc(series.map(s => s.name).join(' و'))}"><div class="cols-y" aria-hidden="true"><span>${max}</span><span>${max % 2 ? '' : max / 2}</span><span>0</span></div><div class="cols-p">${labels.map((l, i) => `<div class="col" tabindex="0" role="img" aria-label="${esc(tip(i))}" data-tip="${esc(tip(i))}"><div class="col-b">${series.map((s, k) => `<i class="s${k + 1}" style="height:${(s.data[i] / max) * 100}%"></i>`).join('')}</div><small>${esc(l)}</small></div>`).join('')}</div></div>${table([label, ...series.map(s => s.name)], labels.map((l, i) => [l, ...series.map(s => s.data[i])]))}`;
}

/** خط زمني: points [{ label, value }]، وخط مرجعي اختياري { name, value } */
export function lineChart({ points, name, reference = null, label = 'اليوم' }) {
  const max = nice(Math.max(1, reference ? reference.value : 0, ...points.map(p => p.value))), W = 600, H = 180, x = (i) => W - (i / Math.max(1, points.length - 1)) * W, y = (v) => H - (v / max) * H; // الأقدم يميناً كما يُقرأ بالعربية
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(''), last = points[points.length - 1];
  return `<div class="line-c" role="group" aria-label="${esc(name)}"><div class="cols-y" aria-hidden="true"><span>${max}</span><span>${max % 2 ? '' : max / 2}</span><span>0</span></div><div class="line-p"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="area" d="${d}L${x(points.length - 1)} ${H}L${W} ${H}Z"/>${reference ? `<path class="ref" d="M0 ${y(reference.value)}H${W}"/>` : ''}<path class="ln" d="${d}"/></svg>${reference ? `<em class="ref-l" style="bottom:${(reference.value / max) * 100}%">${esc(reference.name)} ${reference.value}</em>` : ''}<b class="end" style="bottom:${(last.value / max) * 100}%">${last.value}</b><div class="hits">${points.map(p => `<span class="hit" tabindex="-1" data-tip="${esc(`${p.label}: ${p.value}`)}"></span>`).join('')}</div></div></div><div class="line-x" aria-hidden="true"><span>${esc(points[0].label)}</span><span>${esc(last.label)}</span></div>${table([label, name], points.map(p => [p.label, p.value]))}`;
}

/** أشرطة أفقية: rows [{ name, value, note }] */
export function hbars(rows, { unit = '', label = 'البند', measure = 'القيمة' } = {}) {
  const max = Math.max(1, ...rows.map(r => r.value));
  return `<div class="hb">${rows.map(r => `<div class="hb-r" tabindex="0" data-tip="${esc(`${r.name}: ${r.value}${unit}${r.note ? ' · ' + r.note : ''}`)}"><span>${esc(r.name)}</span><div><i style="width:${(r.value / max) * 100}%"></i><b>${r.value}${unit}</b></div></div>`).join('')}</div>${rows.length > 6 ? table([label, measure], rows.map(r => [r.name, r.value])) : ''}`;
}
