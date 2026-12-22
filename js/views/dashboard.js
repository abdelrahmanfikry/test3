// لوحة التحكم.
import { state, notify, goalTasks, goalProgress, goalStatus, visibleGoals, taskBucket, sortTasks, stats, userLabel, canEditGoal, canEditTask, setPref, isMine, favorites, isFavorite } from '../store.js';
import { api, isDemo, resetDemo } from '../data.js';
import { esc, fmtDate, fmtDateTime, relativeDue, daysFromToday, isoDate, addDays, toMillis, PRIORITIES, CATEGORIES, GOAL_COLORS, QUOTES, groupBy } from '../utils.js';
import { toast, openModal, closeModal, confirmDialog, promptDialog, celebrate, setBusy, copyText } from '../ui.js';
import { ensureSortable } from '../lib.js';
import { bulk, toggleBulk, bulkCheckbox, bindBulk, snoozeMenu, deleteTaskWithUndo, deleteGoalWithUndo } from '../bulk.js';
import { exportJSON, importJSON, exportICS, exportProject, duplicateProject } from '../backup.js';
import { openFocus, sessionsToday } from '../focus.js';
import { dailyGoalKpi } from '../extras.js';
import { workload, rebalanceSuggestions, projectCost, pivot } from '../analytics.js';
import { templatePicker, templatesHtml, bindTemplates } from '../templates.js';
import { voiceButton, tasksFromPhoto } from '../capture.js';
import { hasAI, aiKey, setAiKey, AI_MODEL } from '../ai.js';
import { enablePush, pushEnabled } from '../notify.js';
import { previewDigest } from '../digest.js';
import { stageAutomationPatch, wipStatus } from '../model.js';
import { applyLang } from '../i18n.js';
import { projectStages, taskStage, stagePatch, completionPatch, subtaskProgress, blockers, checklistProgress, cloneFromTemplate, DEFAULT_STAGES, DEFAULT_PERSONAL_STAGES, myActivities, activityState, ACTIVITY_TYPES, hoursSpent } from '../model.js';
import { openTask } from '../task-panel.js';
import { renderKanban } from '../kanban.js';
import { renderGantt } from '../gantt.js';
import { kanbanCard } from '../project-page.js';
import { $, BUCKETS, STATUS, filters, goalById, avatar, priorityBadge, ring, emptyState, weekStart, heatmapHtml, weekStripHtml, workloadHtml, applyGanttChange, stageMovePatch, parseQuick, renderTaskGroups, taskList, taskRow, bindTaskList, exportCSV } from './shared.js';
import { openTaskModal, openGoalModal } from './modals.js';
import { plannedTasks, planAdd, planRemove, planOrder, leftovers, dismissLeftovers, suggestions, taskHours, dayHours } from '../plan.js';
import { isHabit, habitOn, habitPeriod, habitStreak } from '../habits.js';

let showAll = false;
const hrs = (n) => (Math.round(n * 10) / 10).toString();
/** صفحة اليوم: المختار بالترتيب، ثم اللي ينفع يتضاف */
function dayPage() {
  const plan = plannedTasks(), left = leftovers(), sug = suggestions(), now = new Date(), open = plan.filter(t => !t.completed), need = open.reduce((a, t) => a + taskHours(t), 0), can = dayHours(), over = need > can, done = plan.length - open.length;
  const due = sug.filter(t => ['overdue', 'today'].includes(taskBucket(t))), goals = visibleGoals().filter(g => !g.template && canAdd(g));
  return `<section class="panel day-page" aria-label="صفحة اليوم"><header class="dp-head"><div><p class="dp-day">${now.toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long' })}</p><p class="dp-date">${now.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
      <div class="dp-load ${over ? 'over' : ''}" title="المهمة من غير تقدير بتتحسب نص ساعة">${plan.length ? `<strong>${done} من ${plan.length}</strong><span>${open.length ? `باقي ${hrs(need)} س من ${hrs(can)} متاحة` : 'خلّصت صفحة اليوم'}</span>` : ''}</div></header>
    ${left.tasks.length ? `<div class="dp-left"><span>باقي ${left.tasks.length} من صفحة ${relativeDue(left.date) === 'أمس' ? 'امبارح' : fmtDate(left.date, { weekday: 'long' })}.</span><button class="btn btn-sm btn-primary" data-dp="carry">انقلهم لليوم</button><button class="btn btn-sm" data-dp="drop">سيبهم</button></div>` : ''}
    ${plan.length ? `<div class="dp-list" id="dpList">${plan.map(t => `<div class="dp-row">${taskRow(t, true)}<button class="iconbtn dp-x" data-unplan="${t.id}" aria-label="شيل «${esc(t.name)}» من صفحة اليوم"><svg class="ic"><use href="#i-close"/></svg></button></div>`).join('')}</div>` : `<p class="dp-empty">${sug.length ? 'الصفحة فاضية. اختار من تحت 3 لـ 5 حاجات هتعملهم النهارده فعلاً.' : 'الصفحة فاضية. اكتب أول حاجة هتعملها.'}</p>`}
    ${over ? `<p class="dp-warn">اللي على الصفحة أكتر من وقتك بـ ${hrs(need - can)} ساعة. رحّل حاجة أو قلّل.</p>` : ''}
    ${goals.length ? `<form class="dp-add" id="dpAdd"><input type="text" maxlength="200" autocomplete="off" placeholder="اكتب مهمة لليوم…" aria-label="مهمة جديدة لليوم"><select aria-label="المشروع">${goals.map(g => `<option value="${g.id}" ${g.id === lastGoal() ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select><button class="btn btn-primary">أضف</button></form>` : ''}
    ${sug.length ? `<div class="dp-sug"><div class="panel-head"><h3>ينفع تتضاف</h3>${due.length > 1 ? `<button class="linkbtn" data-dp="due">ضيف المستحق كله (${due.length})</button>` : ''}</div>${sug.slice(0, showAll ? 40 : 5).map(t => { const g = state.goals.find(x => x.id === t.goalId), b = taskBucket(t); return `<div class="dp-s"><button class="iconbtn" data-plan="${t.id}" aria-label="ضيف «${esc(t.name)}» لصفحة اليوم"><svg class="ic"><use href="#i-plus"/></svg></button><button class="dp-t" data-open-row="${t.id}">${esc(t.name)}</button><span class="hint">${t.dueDate ? `<span class="${b === 'overdue' ? 'c-danger' : ''}">${relativeDue(t.dueDate)}</span> · ` : ''}${g ? esc(g.name) : ''}</span></div>`; }).join('')}${sug.length > 5 ? `<button class="linkbtn" data-dp="more">${showAll ? 'أقل' : `كمان ${Math.min(35, sug.length - 5)}`}</button>` : ''}</div>` : ''}</section>`;
}
const canAdd = (g) => canEditGoal(g) || (g.assignedUserIds || []).includes(state.user.uid) || g.visibility === 'public';
const lastGoal = () => { try { return localStorage.getItem('goals.lastGoal') || ''; } catch { return ''; } };

/** الأهداف المتكررة: علامة لكل مرة، وآخر 7 أيام */
function habitsPanel(goals) {
  const list = goals.filter(isHabit); if (!list.length) return '';
  const days = Array.from({ length: 7 }, (_, i) => isoDate(addDays(new Date(), i - 6)));
  return `<section class="panel"><div class="panel-head"><h2>أهداف متكررة</h2></div>${list.map(g => { const p = habitPeriod(g, undefined, weekStart()), s = habitStreak(g, undefined, weekStart()), can = canEditGoal(g), daily = p.per === 'day'; return `<div class="hab" style="--gc:${g.color || '#2563eb'}"><div class="hab-m"><strong>${esc(g.name)}</strong><span class="hint">${p.done} من ${p.target} ${daily ? 'النهارده' : 'الأسبوع ده'}${s > 1 ? ` · ${s} ${daily ? 'يوم' : 'أسبوع'} ورا بعض` : ''}</span><div class="hab-d" role="img" aria-label="آخر 7 أيام: ${days.filter(d => habitOn(g, d)).length} يوم فيهم تسجيل">${days.map(d => `<i class="${habitOn(g, d) >= (daily ? p.target : 1) ? 'on' : habitOn(g, d) ? 'half' : ''} ${d === days[6] ? 'now' : ''}" title="${fmtDate(d)}: ${habitOn(g, d)}"></i>`).join('')}</div></div>${can ? `<button class="iconbtn" data-hab="${g.id}" data-n="-1" aria-label="نقّص مرة من ${esc(g.name)}" ${habitOn(g, days[6]) ? '' : 'disabled'}><svg class="ic" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M5 12h14"/></svg></button><button class="hab-b ${p.met ? 'met' : ''}" data-hab="${g.id}" data-n="1" aria-label="سجّل مرة في ${esc(g.name)}"><svg class="ic"><use href="#i-${p.met ? 'check' : 'plus'}"/></svg></button>` : ''}</div>`; }).join('')}</section>`;
}
function bindDay(el) {
  const q = (s, f) => el.querySelectorAll(s).forEach(b => { b.onclick = () => f(b); }), redraw = () => renderDashboard(el);
  q('[data-plan]', b => { planAdd(b.dataset.plan); redraw(); }); q('[data-unplan]', b => { planRemove(b.dataset.unplan); redraw(); }); q('[data-open-row]', b => openTask(b.dataset.openRow));
  q('[data-dp]', b => { const a = b.dataset.dp; if (a === 'carry') planAdd(...leftovers().tasks.map(t => t.id)); if (a === 'drop') dismissLeftovers(); if (a === 'due') planAdd(...suggestions().filter(t => ['overdue', 'today'].includes(taskBucket(t))).map(t => t.id)); if (a === 'more') showAll = !showAll; redraw(); });
  q('[data-hab]', async b => { const g = state.goals.find(x => x.id === b.dataset.hab), d = isoDate(); b.disabled = true; try { await api.logHabit(g.id, d, Math.max(0, habitOn(g, d) + Number(b.dataset.n))); } catch (e) { console.error(e); toast('تعذّر الحفظ', { type: 'err' }); b.disabled = false; } });
  const f = document.getElementById('dpAdd'); if (f) f.onsubmit = async (e) => { e.preventDefault(); const inp = f.querySelector('input'), goalId = f.querySelector('select').value, raw = inp.value.trim(); if (!raw) return; const p = parseQuick(raw), g = state.goals.find(x => x.id === goalId); inp.value = ''; try { localStorage.setItem('goals.lastGoal', goalId); } catch { /* ignore */ } try { const id = await api.createTask({ ...p, dueDate: p.dueDate || isoDate(), goalId, stageId: (projectStages(g).find(s => !s.done) || {}).id || null, assignedToUid: state.user.uid, assignedUserIds: [state.user.uid] }); if (!p.dueDate || p.dueDate <= isoDate()) planAdd(id); else toast(`اتضافت لـ ${relativeDue(p.dueDate)}`, { type: 'ok' }); if (inp.isConnected) inp.blur(); redraw(); const n = document.querySelector('#dpAdd input'); if (n) n.focus(); } catch (err) { console.error(err); inp.value = raw; toast('تعذّر الحفظ', { type: 'err' }); } };
  const l = document.getElementById('dpList'); if (l) ensureSortable().then(S => { if (l.isConnected) new S(l, { animation: 150, delay: 150, delayOnTouchOnly: true, filter: 'button, input, label', preventOnFilter: false, ghostClass: 'ghost', onEnd: () => planOrder([...l.querySelectorAll('.task')].map(x => x.dataset.task)) }); }).catch(() => {});
}
// ================= لوحة التحكم =================
export function renderDashboard(el) {
  const s = stats();
  const goals = visibleGoals().filter(g => !g.template);
  const myOpen = state.tasks.filter(t => !t.completed && goals.some(g => g.id === t.goalId));
  const acts = myActivities(state.tasks, state.user.uid).filter(a => activityState(a) !== 'planned').slice(0, 5);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'صباح الخير' : hour < 18 ? 'مساء الخير' : 'مساء النور';
  const name = (state.profile && state.profile.displayName) || (state.user.displayName) || (state.user.email || '').split('@')[0];
  const quote = QUOTES[new Date().getDate() % QUOTES.length];
  const nearGoals = goals.filter(g => goalStatus(g) !== 'done' && !isHabit(g)).map(g => ({ g, n: daysFromToday(g.endDate) })).filter(x => x.n != null && x.n <= 14).sort((a, b) => a.n - b.n).slice(0, 4);

  el.innerHTML = `
    <div class="hero">
      <div><h1>${greet}، ${esc(name)}</h1><p class="muted">${esc(quote)}</p></div>
      <div class="hero-actions">
        <button class="btn" data-act="add-goal"><svg class="ic"><use href="#i-flag"/></svg> هدف جديد</button>
        <button class="btn" data-act="focus" title="وضع التركيز (F)"><svg class="ic"><use href="#i-timer"/></svg> تركيز${sessionsToday() ? ` <small>${sessionsToday()}</small>` : ''}</button>
      </div>
    </div>
    <div class="grid-2">
      ${dayPage()}
      <div class="stack">
        ${habitsPanel(goals)}
        <div class="panel">
          <div class="panel-head"><h2><svg class="ic"><use href="#i-flag"/></svg> أهداف قريبة من موعدها</h2><a href="#goals" class="link">كل الأهداف →</a></div>
          ${nearGoals.length ? nearGoals.map(({ g, n }) => `<div class="mini-goal" data-open-goal="${g.id}">${ring(goalProgress(g), 40, g.color)}<div class="mini-goal-body"><strong>${esc(g.name)}</strong><span class="hint ${n < 0 ? 'c-danger' : n <= 3 ? 'c-warn' : ''}">${n < 0 ? `متأخر ${-n} يوم` : n === 0 ? 'ينتهي اليوم' : `باقي ${n} يوم`} · ${goalTasks(g.id).filter(t => !t.completed).length} مهمة مفتوحة</span></div></div>`).join('') : `<p class="muted">لا توجد أهداف تنتهي خلال أسبوعين.</p>`}
        </div>
        <div class="panel">
          <div class="panel-head"><h2><svg class="ic"><use href="#i-history"/></svg> أنشطة مستحقة</h2><a href="#activities" class="link">كل الأنشطة →</a></div>
          ${acts.length ? acts.map(a => `<div class="act ${activityState(a) === 'overdue' ? 'late' : ''}"><span class="act-ico">${ACTIVITY_TYPES[a.type] ? ACTIVITY_TYPES[a.type][1] : '✅'}</span><div class="act-main"><strong>${esc(a.summary || '')}</strong><div class="hint"><button class="linkbtn" data-open-task="${a.task.id}">${esc(a.task.name)}</button> · ${a.due ? relativeDue(a.due) : ''}</div></div></div>`).join('') : `<p class="muted">لا أنشطة مستحقة اليوم.</p>`}
        </div>
      </div>
    </div>
    <div class="kpis">
      <div class="kpi"><span class="kpi-label">مهام اليوم</span><span class="kpi-value ${s.today ? 'c-warn' : ''}">${s.today}</span></div>
      <div class="kpi"><span class="kpi-label">متأخرة</span><span class="kpi-value ${s.overdue ? 'c-danger' : ''}">${s.overdue}</span></div>
      <div class="kpi"><span class="kpi-label">أُنجزت هذا الأسبوع</span><span class="kpi-value c-ok">${s.doneThisWeek}</span></div>
      <div class="kpi"><span class="kpi-label">سلسلة الإنجاز</span><span class="kpi-value">${s.streak} <small>يوم</small></span></div>
      ${dailyGoalKpi()}
      <div class="kpi"><span class="kpi-label">الأهداف المكتملة</span><span class="kpi-value">${s.completedGoals}<small>/${s.goals}</small></span></div>
      <div class="kpi"><span class="kpi-label">نسبة الإنجاز</span><span class="kpi-value">${s.rate}%</span><div class="progress"><div class="progress-bar" style="width:${s.rate}%"></div></div></div>
    </div>
    <div class="grid-2">
      <div class="panel"><div class="panel-head"><h2><svg class="ic"><use href="#i-cal"/></svg> الأيام السبعة القادمة</h2><a href="#calendar" class="link">التقويم →</a></div>${weekStripHtml(myOpen)}</div>
      <div class="panel"><div class="panel-head"><h2><svg class="ic"><use href="#i-chart"/></svg> إنجازك خلال 12 أسبوعاً</h2><a href="#reports" class="link">التقارير →</a></div>${heatmapHtml()}</div>
    </div>
    ${state.users.length > 1 ? `<div class="panel"><div class="panel-head"><h2><svg class="ic"><use href="#i-users"/></svg> عبء العمل على الفريق (7 أيام)</h2>${state.isAdmin ? '<a href="#team" class="link">الفريق →</a>' : ''}</div>${workloadHtml()}</div>` : ''}`;
  bindTaskList(el);
  bindDay(el);
  el.querySelector('[data-act="add-goal"]').onclick = () => openGoalModal();
  el.querySelector('[data-act="focus"]').onclick = () => openFocus();
  el.querySelectorAll('.week-day').forEach(b => { b.onclick = () => { filters.calendarSelected = b.dataset.day; filters.calendarMonth = b.dataset.day.slice(0, 7); location.hash = 'calendar'; }; });
  const rb = el.querySelector('[data-rebalance]'); if (rb) rb.onclick = () => { Object.assign(filters.tasks, { assignee: rb.dataset.rebalance, status: 'open', view: 'list', savedId: null }); toggleBulk(); if (!bulk.on) toggleBulk(); location.hash = 'tasks'; window.dispatchEvent(new Event('hashchange')); toast('حدّد المهام ثم «المكلّف» من الشريط السفلي لنقلها', { ms: 5000 }); };
  el.querySelectorAll('[data-open-goal]').forEach(x => { x.onclick = () => { location.hash = 'project/' + x.dataset.openGoal; }; });
  el.querySelectorAll('[data-open-task]').forEach(x => { x.onclick = () => openTask(x.dataset.openTask, 'activities'); });
}
