// إحصائيات شخصية خالصة (بدون DOM): أسابيع، أيام الأسبوع، الالتزام بالمواعيد، التقدير مقابل الفعلي.
import { isoDate, addDays, toMillis } from './utils.js';
const doneDay = (t) => { const m = toMillis(t.completedAt || t.updatedAt); return m ? isoDate(new Date(m)) : null; };
const gap = (a, b) => Math.round((new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 86400000);

/** بداية الأسبوع الذي فيه اليوم */
export function weekOf(iso, ws = 6) { const d = new Date(iso + 'T00:00:00'); return isoDate(addDays(d, -((d.getDay() - ws + 7) % 7))); }
/** آخر n أسابيع شاملة الأسبوع الحالي كله حتى اليوم */
export function weekly(tasks, n = 8, ws = 6, today = isoDate()) {
  const first = weekOf(today, ws), out = Array.from({ length: n }, (_, i) => ({ start: isoDate(addDays(first, -7 * (n - 1 - i))), done: 0, added: 0 })), at = new Map(out.map(w => [w.start, w]));
  for (const t of tasks) {
    const d = t.completed && doneDay(t); if (d && at.has(weekOf(d, ws))) at.get(weekOf(d, ws)).done++;
    const c = toMillis(t.createdAt); if (c) { const w = at.get(weekOf(isoDate(new Date(c)), ws)); if (w) w.added++; }
  }
  return out;
}
/** نظرة على آخر days يوماً مقارنة بالفترة التي قبلها */
export function insights(tasks, days = 28, today = isoDate()) {
  const from = isoDate(addDays(today, -(days - 1))), prev = isoDate(addDays(from, -days)), done = tasks.filter(t => t.completed && doneDay(t));
  const cur = done.filter(t => doneDay(t) >= from && doneDay(t) <= today), old = done.filter(t => doneDay(t) >= prev && doneDay(t) < from);
  const weekday = [0, 0, 0, 0, 0, 0, 0]; cur.forEach(t => { weekday[new Date(doneDay(t) + 'T12:00:00').getDay()]++; });
  const due = cur.filter(t => t.dueDate && t.completedAt), late = due.filter(t => doneDay(t) > t.dueDate);
  const est = cur.map(t => ({ plan: Number(t.plannedHours) || 0, real: (t.timesheets || []).reduce((a, x) => a + (Number(x.hours) || 0), 0) })).filter(x => x.plan && x.real), plan = est.reduce((a, x) => a + x.plan, 0), real = est.reduce((a, x) => a + x.real, 0);
  const best = Math.max(...weekday);
  return { done: cur.length, before: old.length, weekday, bestDay: best > 0 && weekday.filter(x => x === best).length === 1 && cur.length >= 5 ? weekday.indexOf(best) : null, onTime: due.length ? Math.round(((due.length - late.length) / due.length) * 100) : null, avgLate: late.length ? Math.round((late.reduce((a, t) => a + gap(doneDay(t), t.dueDate), 0) / late.length) * 10) / 10 : 0, activeDays: new Set(cur.map(doneDay)).size, days, estimate: est.length ? { n: est.length, plan, real, pct: Math.round((real / plan) * 100) } : null };
}
