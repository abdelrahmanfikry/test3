// مزايا يتحكم فيها المستخدم من «الإعدادات ← مزايا إضافية»:
// هدف يومي (عدد مهام)، تذكير يومي في وقت محدد، ساعات هدوء لإشعارات المتصفح، وصوت خفيف عند إنجاز مهمة.
import { state, subscribe, setPref, taskBucket, isMyWork } from './store.js';
import { esc, isoDate, toMillis, inQuietHours, dailyReminderDue } from './utils.js';
import { toast } from './ui.js';
import { sysNotify } from './sysnotify.js';

const P = () => state.prefs;
const ls = { get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } } };

/** هل إشعارات المتصفح موقوفة الآن بسبب «ساعات الهدوء»؟ */
export const quietNow = () => inQuietHours(new Date(), P());

// ---------- الهدف اليومي ----------
export const dailyGoalOn = () => P().dailyGoalOn !== false;
export const dailyGoal = () => Math.max(1, Math.min(50, Math.round(Number(P().dailyGoal)) || 3));
export function doneToday() {
  const d = isoDate();
  return state.tasks.filter(t => t.completed && isMyWork(t) && isoDate(new Date(toMillis(t.completedAt || t.updatedAt))) === d).length;
}
/** بطاقة «هدف اليوم» في لوحة التحكم (فارغة لو الميزة مقفولة) */
export function dailyGoalKpi() {
  if (!dailyGoalOn()) return '';
  const n = doneToday(), g = dailyGoal(), pct = Math.min(100, Math.round((n / g) * 100));
  return `<div class="kpi" id="dailyGoalKpi"><span class="kpi-label">هدف اليوم</span><span class="kpi-value ${n >= g ? 'c-ok' : ''}">${n}<small>/${g}${n >= g ? ' ✓' : ''}</small></span><div class="progress"><div class="progress-bar" style="width:${pct}%"></div></div></div>`;
}
function checkGoal() {
  if (!dailyGoalOn()) return;
  const k = isoDate();
  if (doneToday() >= dailyGoal() && ls.get('goals.goalHit') !== k) { ls.set('goals.goalHit', k); toast(`🎯 حققت هدف اليوم: ${dailyGoal()} ${dailyGoal() === 1 ? 'مهمة' : 'مهام'}!`, { type: 'ok', ms: 4500 }); }
}

// ---------- صوت الإنجاز ----------
function beep() {
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = beep.ctx || (beep.ctx = new C()), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(660, ctx.currentTime); o.frequency.setValueAtTime(880, ctx.currentTime + 0.09);
    g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.28);
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.3);
  } catch { /* ignore */ }
}

// ---------- التذكير اليومي ----------
/** يُظهر تذكير اليوم مرة واحدة بعد الوقت المحدد. يرجّع true لو ظهر. */
export function checkDailyReminder(now = new Date()) {
  const p = P();
  if (!p.dailyRemindOn || !state.user) return false;
  if (!dailyReminderDue(now, p.dailyRemindTime || '09:00', ls.get('goals.dailyReminded'))) return false;
  const open = state.tasks.filter(t => !t.completed && isMyWork(t));
  const today = open.filter(t => taskBucket(t) === 'today').length, late = open.filter(t => taskBucket(t) === 'overdue').length;
  const body = today || late
    ? `${today ? `${today} مهمة مستحقة اليوم` : ''}${today && late ? ' · ' : ''}${late ? `${late} متأخرة` : ''}`
    : 'مفيش مهام مستحقة النهارده — يوم مناسب تبدأ فيه حاجة جديدة';
  ls.set('goals.dailyReminded', isoDate(now));
  toast('⏰ تذكير اليوم: ' + body, { ms: 6000 });
  if (!inQuietHours(now, p)) sysNotify('سجل أهدافي — تذكير اليوم', { body, tag: 'daily-' + isoDate(now) });
  return true;
}

// ---------- لوحة الإعدادات ----------
export function extrasSettingsHtml() {
  const p = P();
  return `<div class="panel" id="extrasPanel"><h2>مزايا إضافية</h2>
    <label class="switch"><input type="checkbox" id="exGoalOn" ${dailyGoalOn() ? 'checked' : ''}><span>هدف يومي: عدد المهام اللي عايز تخلّصها في اليوم (بطاقة في لوحة التحكم)</span></label>
    <label class="field"><span>عدد المهام في اليوم</span><input type="number" id="exGoal" min="1" max="50" value="${dailyGoal()}"></label>
    <label class="switch"><input type="checkbox" id="exRemindOn" ${p.dailyRemindOn ? 'checked' : ''}><span>تذكير يومي بمهام اليوم والمتأخرة في وقت تحدده</span></label>
    <label class="field"><span>وقت التذكير</span><input type="time" id="exRemindTime" value="${esc(p.dailyRemindTime || '09:00')}"></label>
    <label class="switch"><input type="checkbox" id="exQuietOn" ${p.quietOn ? 'checked' : ''}><span>ساعات هدوء: من غير إشعارات متصفح في الوقت ده</span></label>
    <div class="grid-f"><label class="field"><span>من</span><input type="time" id="exQuietFrom" value="${esc(p.quietFrom || '22:00')}"></label><label class="field"><span>إلى</span><input type="time" id="exQuietTo" value="${esc(p.quietTo || '07:00')}"></label></div>
    <label class="switch"><input type="checkbox" id="exSound" ${p.doneSound ? 'checked' : ''}><span>صوت خفيف عند إنجاز مهمة</span></label>
    <p class="hint">التذكير اليومي بيظهر مرة واحدة في اليوم كرسالة داخل التطبيق (وإشعار متصفح لو مسموح) — لو التطبيق مقفول وقتها بيظهر أول ما تفتحه. ساعات الهدوء بتوقف إشعارات المتصفح بس، الرسائل داخل التطبيق بتفضل.</p></div>`;
}
export function bindExtrasSettings() {
  const $ = (id) => document.getElementById(id);
  if (!$('extrasPanel')) return;
  $('exGoalOn').onchange = (e) => setPref('dailyGoalOn', e.target.checked);
  $('exGoal').onchange = (e) => { const v = Math.max(1, Math.min(50, Math.round(Number(e.target.value)) || 3)); e.target.value = v; setPref('dailyGoal', v); };
  $('exRemindOn').onchange = async (e) => {
    if (e.target.checked && 'Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch { /* ignore */ } }
    setPref('dailyRemindOn', e.target.checked);
    if (e.target.checked) toast('التذكير اليومي مفعّل' + (!('Notification' in window) || Notification.permission !== 'granted' ? ' — هيظهر داخل التطبيق بس (إشعارات المتصفح مش مسموحة)' : ''), { type: 'ok', ms: 4500 });
  };
  $('exRemindTime').onchange = (e) => { if (/^\d\d:\d\d$/.test(e.target.value)) setPref('dailyRemindTime', e.target.value); };
  $('exQuietOn').onchange = (e) => setPref('quietOn', e.target.checked);
  $('exQuietFrom').onchange = (e) => { if (/^\d\d:\d\d$/.test(e.target.value)) setPref('quietFrom', e.target.value); };
  $('exQuietTo').onchange = (e) => { if (/^\d\d:\d\d$/.test(e.target.value)) setPref('quietTo', e.target.value); };
  $('exSound').onchange = (e) => { setPref('doneSound', e.target.checked); if (e.target.checked) beep(); };
}

// ---------- التشغيل ----------
let started = false, lastDone = null;
export function initExtras() {
  if (started) return; started = true;
  lastDone = state.tasks.filter(t => t.completed).length;
  subscribe(() => {
    const d = state.tasks.filter(t => t.completed).length;
    if (lastDone != null && d > lastDone) { if (P().doneSound) beep(); checkGoal(); }
    lastDone = d;
  });
  setInterval(() => checkDailyReminder(), 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkDailyReminder(); });
  setTimeout(() => checkDailyReminder(), 6000);   // بعد ما المهام تتحمّل
}
