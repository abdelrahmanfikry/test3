// إنجاز مهمة من أي مكان في التطبيق: نفس الخطوات دايماً (المرحلة + وقت الإنجاز + التكرار التالي) والتراجع يرجّع كل ده.
import { state } from './store.js';
import { api, isDemo } from './data.js';
import { isoDate, addDays, uid, fmtDate, toMillis } from './utils.js';
import { completionPatch, projectStages, nextOccurrence, monthDay } from './model.js';
import { toast } from './ui.js';

export function serverNow() { return isDemo() ? Date.now() : window.firebase.firestore.FieldValue.serverTimestamp(); }

/** ينشئ التكرار التالي ويعيد معرّفه. المتأخرة أيام كتير بترجع لأقرب موعد من النهارده، مش لموعد فات. */
export async function spawnRecurrence(t) {
  if (!t.recurrence || !t.recurrence.freq) return null;
  const due = t.dueDate || isoDate();
  const next = nextOccurrence(t.recurrence, due, isoDate());
  if (!next) return null;
  const g = state.goals.find(x => x.id === t.goalId);
  const first = projectStages(g).find(s => !s.done);
  const span = t.startDate && t.dueDate ? Math.max(0, Math.round((new Date(t.dueDate + 'T00:00:00') - new Date(t.startDate + 'T00:00:00')) / 86400000)) : null;
  const recurrence = t.recurrence.freq === 'monthly' ? { ...t.recurrence, day: monthDay(t.recurrence, due) } : t.recurrence;
  const id = await api.createTask({
    repeatOf: t.id, name: t.name, goalId: t.goalId, dueDate: next, startDate: span != null ? isoDate(addDays(next, -span)) : null, priority: t.priority || 'medium', notes: t.notes || '',
    assignedToUid: t.assignedToUid || null, assignedUserIds: t.assignedUserIds || [], tags: t.tags || [], recurrence, stageId: first ? first.id : null, plannedHours: t.plannedHours || 0,
    ...(t.remindAt ? { remindAt: t.remindAt } : {}), checklist: (t.checklist || []).map(c => ({ ...c, id: uid(), done: false })),
  });
  toast(`المرة الجاية: ${fmtDate(next)}`, { type: 'ok' });
  return id;
}

const nextOf = (id) => state.tasks.filter(x => x.repeatOf === id);
/** المرة الجاية لسه زي ما اتولدت؟ (لو اتعدّلت أو اشتُغل عليها ما نمسحهاش) */
function untouched(n, t) {
  const expected = nextOccurrence(t.recurrence, t.dueDate || isoDate(), isoDate(new Date(toMillis(t.completedAt) || Date.now())));
  return !n.completed && n.name === t.name && n.goalId === t.goalId && n.dueDate === expected && !(n.timesheets || []).length && !(n.attachments || []).length && !(n.checklist || []).some(c => c.done) && (n.notes || '') === (t.notes || '');
}
let queue = Promise.resolve();
/**
 * يعلّم المهمة منجزة/مفتوحة. extra: حقول إضافية (نقل مرحلة مثلاً). يعيد دالة تراجع.
 * المرة الجاية مربوطة بأصلها بـ repeatOf: إعادة الفتح تشيلها، والإنجاز تاني ما يعملش نسخة تانية. الضغطات السريعة تتنفّذ بالدور.
 */
export function setTaskDone(task, done, extra = null) { const run = queue.then(() => apply(task, done, extra)); queue = run.catch(() => {}); return run; }
async function apply(task, done, extra) {
  const t = { ...(state.tasks.find(x => x.id === task.id) || task) }, g = state.goals.find(x => x.id === t.goalId);
  const before = { completed: !!t.completed, completedAt: t.completedAt || null, stageId: t.stageId || null }, repeats = t.recurrence && t.recurrence.freq;
  const p = { ...(extra || completionPatch(g, done)) };
  if (done && !before.completed) p.completedAt = serverNow();
  const drop = !done && before.completed && repeats ? nextOf(t.id).filter(n => untouched(n, t)) : [];
  await api.updateTask(t.id, p);
  let spawned = null; const dropped = [];
  for (const n of drop) { try { await api.deleteTask(n.id); dropped.push(n.id); } catch (e) { console.warn('recurrence', e); } }
  if (done && !before.completed && !nextOf(t.id).length) { try { spawned = await spawnRecurrence(t); } catch (e) { console.warn('recurrence', e); } }
  return async () => { await api.updateTask(t.id, before); if (spawned) await api.deleteTask(spawned); for (const id of dropped) await api.restoreTask(id); };
}
