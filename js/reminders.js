// تذكير بوقت محدد لكل مهمة (remindAt على مهمة موعدها اليوم). يعمل والتطبيق مفتوح أو في الخلفية؛ والتطبيق مقفول: ملف .ics فيه منبّه للتقويم.
import { state, isMyWork } from './store.js';
import { isoDate, inQuietHours } from './utils.js';
import { toast } from './ui.js';
import { sysNotify } from './sysnotify.js';
import { openTask } from './task-panel.js';

const KEY = 'goals.reminded';
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v.day === isoDate() && Array.isArray(v.ids) ? v : { day: isoDate(), ids: [] }; } catch { return { day: isoDate(), ids: [] }; } };
export function dueReminders(tasks, now = new Date(), sent = []) {
  const day = isoDate(now), hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return tasks.filter(t => !t.completed && t.remindAt && t.dueDate === day && t.remindAt <= hm && !sent.includes(`${t.id}@${t.remindAt}`));
}
function check() {
  if (!state.user || state.loading) return;
  const s = read(), list = dueReminders(state.tasks.filter(isMyWork), new Date(), s.ids); if (!list.length) return;
  s.ids.push(...list.map(t => `${t.id}@${t.remindAt}`)); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
  for (const t of list.slice(0, 3)) { toast(`${t.remindAt} · ${t.name}`, { ms: 12000, action: 'افتح', onAction: () => openTask(t.id) }); if (!inQuietHours(new Date(), state.prefs)) sysNotify(t.name, { body: `ميعادها ${t.remindAt}`, tag: 'task-' + t.id, url: './#task/' + t.id }); }
  if (list.length > 3) toast(`و${list.length - 3} تذكيرات تانية`, { ms: 6000 });
}
export function startReminders() { setInterval(check, 20000); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); }); setTimeout(check, 4000); }
