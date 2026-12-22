// تنظيف المستندات القادمة من Firestore قبل ما توصل للشاشات.
// أي مستخدم مسجّل يقدر يكتب قيمة غريبة في لون/معرّف/تاريخ/رابط، والقيم دي بتتحط جوه style و data-* و href؛
// هنا بنسمح بالشكل المعروف بس. الحقول النصية (الأسماء والملاحظات) بتفضل زي ما هي وبتتهرّب بـ esc عند العرض.
import { PRIORITIES, CATEGORIES } from './utils.js';

const ID = /^[^<>"'`&\\\s]{1,200}$/;
export const safeId = (v) => (typeof v === 'string' && ID.test(v) ? v : null);
export const safeColor = (v, d = '#2563eb') => (typeof v === 'string' && /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v.trim()) ? v.trim() : d);
export const safeDate = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
export const safeTime = (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null);
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const arr = (v) => (Array.isArray(v) ? v : []);
const objs = (v) => arr(v).filter(x => x && typeof x === 'object');
const ids = (v) => arr(v).map(safeId).filter(Boolean);
const str = (v) => (v == null ? '' : String(v));
/** روابط المرفقات: https أو صورة مضمّنة (الوضع التجريبي) فقط — يمنع javascript: */
export const safeUrl = (v) => (typeof v === 'string' && /^(https:\/\/|data:(image\/(png|jpe?g|gif|webp)|application\/pdf|text\/plain)[;,])/i.test(v) ? v : '');

/** يطبّق المنظّف على الحقول الموجودة فقط: الحقل الغائب يفضل غائب (المستندات القديمة) */
function apply(doc, map) {
  const out = { ...doc };
  for (const [k, fn] of Object.entries(map)) if (out[k] !== undefined && out[k] !== null) out[k] = fn(out[k]);
  return out;
}
const stage = (s) => apply(s, { id: safeId, name: str, color: (c) => safeColor(c, '#64748b'), limit: num, autoAssign: safeId });
const tag = (t) => apply(t, { id: safeId, name: str, color: (c) => safeColor(c, '#475569') });
const milestone = (m) => apply(m, { id: safeId, name: str, date: safeDate });
const withId = (list) => list.filter(x => x.id);

function habit(h) {
  if (!h || typeof h !== 'object') return null;
  return { per: h.per === 'week' ? 'week' : 'day', target: Math.max(1, Math.min(50, Math.round(num(h.target)) || 1)) };
}
function habitLog(l) {
  const out = {};
  if (l && typeof l === 'object') for (const [k, v] of Object.entries(l)) if (safeDate(k) && num(v) > 0) out[k] = Math.min(999, num(v));
  return out;
}

export function cleanGoal(g) {
  if (!g || !safeId(g.id)) return null;
  return apply(g, {
    name: str, note: str, color: (c) => safeColor(c), startDate: safeDate, endDate: safeDate, priority: (p) => (PRIORITIES[p] ? p : 'medium'), category: (c) => (Object.hasOwn(CATEGORIES, c) ? c : 'other'),
    stages: (l) => withId(objs(l).map(stage)), tags: (l) => withId(objs(l).map(tag)), milestones: (l) => withId(objs(l).map(milestone)),
    assignedUserIds: ids, blockedUserIds: ids, manager: safeId, createdBy: safeId, plannedHours: num, budget: num, progress: (p) => Math.max(0, Math.min(100, num(p))), habit, habitLog, shareToken: safeId,
  });
}
export function cleanTask(t) {
  if (!t || !safeId(t.id)) return null;
  return apply(t, {
    name: str, notes: str, goalId: safeId, parentId: safeId, repeatOf: safeId, stageId: safeId, dueDate: safeDate, startDate: safeDate, remindAt: safeTime, priority: (p) => (PRIORITIES[p] ? p : 'medium'),
    assignedToUid: safeId, assignedUserIds: ids, createdBy: safeId, tags: ids, blockedBy: ids, plannedHours: num,
    timesheets: (l) => withId(objs(l).map(x => apply(x, { id: safeId, uid: safeId, date: safeDate, hours: num, note: str }))),
    checklist: (l) => withId(objs(l).map(x => apply(x, { id: safeId, text: str }))),
    activities: (l) => withId(objs(l).map(x => apply(x, { id: safeId, uid: safeId, due: safeDate, summary: str }))),
    attachments: (l) => objs(l).map(x => apply(x, { id: safeId, name: str, url: safeUrl, size: num })),
    recurrence: (r) => (r && typeof r === 'object' && ['daily', 'weekly', 'biweekly', 'monthly'].includes(r.freq) ? { ...apply(r, { until: safeDate, interval: num, day: num }), ...(r.days ? { days: arr(r.days).map(num).filter(n => n >= 0 && n <= 6) } : {}) } : null),
  });
}
export function cleanUser(u) {
  if (!u || !safeId(u.uid)) return null;
  return apply(u, { displayName: str, email: str, photoURL: (v) => (/^https:\/\//i.test(str(v)) ? str(v) : ''), hourlyRate: num, weeklyCapacity: num, favorites: ids, personalStages: (l) => withId(objs(l).map(stage)) });
}
export function cleanTemplate(t) {
  if (!t || !safeId(t.id)) return null;
  return apply(t, { name: str, notes: str, plannedHours: num, durationDays: num, checklist: (l) => arr(l).map(str), priority: (p) => (PRIORITIES[p] ? p : 'medium') });
}
export const cleanList = (docs, fn) => docs.map(fn).filter(Boolean);
