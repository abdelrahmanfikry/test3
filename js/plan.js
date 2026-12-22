// «صفحة اليوم»: تختار من مهامك اللي هتعمله النهارده فعلاً، بترتيبه، مقابل وقتك المتاح.
// التخزين: userProfiles/{uid}.dayPlan = { date, ids[], at } (اختياري) + نسخة على الجهاز لو الحفظ فشل أو القواعد القديمة منعته.
import { state, taskBucket, sortTasks, isMyWork, visibleGoals } from './store.js';
import { api } from './data.js';
import { isoDate } from './utils.js';

const KEY = () => 'goals.dayPlan.' + (state.demo ? 'demo' : state.user ? state.user.uid : '');
const valid = (p) => (p && typeof p === 'object' && typeof p.date === 'string' && Array.isArray(p.ids) ? { date: p.date, ids: p.ids.filter(x => typeof x === 'string'), at: Number(p.at) || 0 } : null);
function stored() { let l = null; try { l = valid(JSON.parse(localStorage.getItem(KEY()) || 'null')); } catch { /* ignore */ } const r = valid(state.profile && state.profile.dayPlan); return l && r ? (l.at >= r.at ? l : r) : l || r || { date: '', ids: [], at: 0 }; }

let timer = null;
function save(ids) {
  const p = { date: isoDate(), ids: [...new Set(ids)].slice(0, 60), at: Date.now() };
  try { localStorage.setItem(KEY(), JSON.stringify(p)); } catch { /* ignore */ }
  if (state.profile) state.profile.dayPlan = p;
  clearTimeout(timer); timer = setTimeout(() => api.updateProfile({ dayPlan: p }).catch(e => console.warn('dayPlan', e)), 1500); // كتابة واحدة لكل مجموعة تغييرات
}
const find = (id) => state.tasks.find(t => t.id === id);
export function plannedTasks() { const p = stored(); return p.date === isoDate() ? p.ids.map(find).filter(Boolean) : []; }
// المعرّفات الخام: مهمة لسه ما اتحمّلتش ما تتشالش من الصفحة
const raw = () => { const p = stored(); return p.date === isoDate() ? p.ids : []; };
export function planAdd(...ids) { save([...raw(), ...ids]); }
export function planRemove(id) { save(raw().filter(x => x !== id)); }
export function planOrder(ids) { const cur = raw(); save([...ids.filter(x => cur.includes(x)), ...cur.filter(x => !ids.includes(x))]); }
/** ما بقي من آخر يوم خُطّط له */
export function leftovers() { const p = stored(); return p.date && p.date < isoDate() ? { date: p.date, tasks: p.ids.map(find).filter(t => t && !t.completed) } : { date: '', tasks: [] }; }
export function dismissLeftovers() { save([]); }
export function suggestions() {
  const inPlan = new Set(plannedTasks().map(t => t.id)), gid = new Set(visibleGoals().filter(g => !g.template).map(g => g.id));
  const l = state.tasks.filter(t => !t.completed && gid.has(t.goalId) && isMyWork(t) && !inPlan.has(t.id)), rank = { overdue: 0, today: 1, week: 3, noDate: 4, later: 5 };
  return sortTasks(l).map((t, i) => [t, i, t.starred ? Math.min(2, rank[taskBucket(t)]) : rank[taskBucket(t)]]).filter(x => x[2] < 5).sort((a, b) => a[2] - b[2] || a[1] - b[1]).map(x => x[0]);
}
export const taskHours = (t) => { const spent = (t.timesheets || []).reduce((a, x) => a + (Number(x.hours) || 0), 0); return t.plannedHours ? Math.max(0, t.plannedHours - spent) : 0.5; };
export const dayHours = () => Math.max(1, Math.min(16, Number(state.prefs.dayHours) || 6));
