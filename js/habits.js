// الأهداف المتكررة (العادات): هدف له عدد مرات في اليوم أو في الأسبوع بدل قائمة مهام.
// التخزين اختياري على مستند الهدف: habit {per:'day'|'week', target} و habitLog {'YYYY-MM-DD': عدد}. دوال خالصة بدون DOM.
import { isoDate, addDays } from './utils.js';

export const isHabit = (g) => !!(g && g.habit && g.habit.target);
export const habitTarget = (g) => Math.max(1, Number(g.habit && g.habit.target) || 1);
export const habitOn = (g, iso) => Number((g.habitLog || {})[iso]) || 0;

/** أول يوم في الفترة (اليوم نفسه، أو بداية الأسبوع) */
export function periodStart(g, iso, weekStart = 6) {
  if (g.habit.per !== 'week') return iso;
  const d = new Date(iso + 'T00:00:00');
  return isoDate(addDays(d, -((d.getDay() - weekStart + 7) % 7)));
}
const len = (g) => (g.habit.per === 'week' ? 7 : 1);
const count = (g, start) => { let n = 0; for (let i = 0; i < len(g); i++) n += habitOn(g, isoDate(addDays(start, i))); return n; };

export function habitPeriod(g, today = isoDate(), weekStart = 6) {
  const done = count(g, periodStart(g, today, weekStart)), target = habitTarget(g);
  return { done, target, met: done >= target, per: g.habit.per };
}
/** فترات متتالية مكتملة. الفترة الحالية لو لسه ما اكتملتش ما بتكسرش السلسلة. */
export function habitStreak(g, today = isoDate(), weekStart = 6) {
  let start = periodStart(g, today, weekStart), n = 0;
  if (count(g, start) >= habitTarget(g)) n++;
  for (let i = 0; i < 3000; i++) { start = isoDate(addDays(start, -len(g))); if (count(g, start) >= habitTarget(g)) n++; else break; }
  return n;
}
/** الفترات من بداية الهدف (أو أول تسجيل لو أقدم) لحد النهارده: المكتمل منها كام */
export function habitHistory(g, today = isoDate(), weekStart = 6, max = 400) {
  const first = [g.startDate, ...Object.keys(g.habitLog || {})].filter(Boolean).sort()[0] || today;
  const out = []; let s = periodStart(g, today, weekStart);
  while (s >= periodStart(g, first, weekStart) && out.length < max) { const done = count(g, s); out.unshift({ start: s, done, met: done >= habitTarget(g) }); s = isoDate(addDays(s, -len(g))); }
  return out;
}
/** نسبة الالتزام: الفترة الجارية تتحسب بس لو اكتملت، علشان أول اليوم ما ينقصش النسبة */
export function habitRate(g, today = isoDate(), weekStart = 6) {
  const h = habitHistory(g, today, weekStart); if (!h.length) return 0;
  const closed = h[h.length - 1].met ? h : h.slice(0, -1);
  return closed.length ? Math.round((closed.filter(x => x.met).length / closed.length) * 100) : 0;
}
