// التقارير: الرسوم، الالتزام، الساعات، التكلفة، الجدول المحوري.
import { state, notify, goalTasks, goalProgress, goalStatus, visibleGoals, taskBucket, sortTasks, stats, userLabel, canEditGoal, canEditTask, setPref, isMine, isMyWork, favorites, isFavorite } from '../store.js';
import { columns, hbars } from '../charts.js';
import { weekly, insights } from '../insights.js';
import { isHabit, habitRate, habitStreak } from '../habits.js';
import { api, isDemo, resetDemo } from '../data.js';
import { esc, fmtDate, fmtDateTime, relativeDue, daysFromToday, isoDate, addDays, toMillis, PRIORITIES, CATEGORIES, GOAL_COLORS, QUOTES, groupBy } from '../utils.js';
import { toast, openModal, closeModal, confirmDialog, promptDialog, celebrate, setBusy, copyText } from '../ui.js';
import { ensureSortable } from '../lib.js';
import { bulk, toggleBulk, bulkCheckbox, bindBulk, snoozeMenu, deleteTaskWithUndo, deleteGoalWithUndo } from '../bulk.js';
import { exportJSON, importJSON, exportICS, exportProject, duplicateProject } from '../backup.js';
import { openFocus, sessionsToday } from '../focus.js';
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
// ================= التقارير =================
export function renderReports(el) {
  const s = stats();
  const goals = visibleGoals();
  const weeks = Number(filters.reportWeeks) || 8;
  const scope = filters.reportScope === 'all' ? state.tasks.filter(t => goals.some(g => g.id === t.goalId && !g.template)) : state.tasks.filter(isMyWork);
  const wk = weekly(scope, weeks, weekStart()), labels = wk.map(w => fmtDate(w.start, { day: 'numeric', month: 'short' })), doneW = wk.map(w => w.done), createdW = wk.map(w => w.added);
  const ins = insights(scope, weeks * 7), dayOrder = Array.from({ length: 7 }, (_, i) => (weekStart() + i) % 7), DAY = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const habits = goals.filter(g => isHabit(g) && !g.template);
  const perUser = [...groupBy(state.tasks.filter(t => t.assignedToUid), t => t.assignedToUid).entries()].map(([u, ts]) => ({ u, total: ts.length, done: ts.filter(t => t.completed).length, late: ts.filter(t => taskBucket(t) === 'overdue').length })).sort((a, b) => b.done - a.done);
  const byCat = [...groupBy(goals, g => g.category || 'other').entries()].map(([k, gs]) => ({ k, n: gs.length, p: Math.round(gs.reduce((a, g) => a + goalProgress(g), 0) / gs.length) }));
  // الالتزام بالمواعيد، السرعة، الساعات
  const withDue = scope.filter(t => t.completed && t.dueDate && t.completedAt);
  const onTime = withDue.filter(t => isoDate(new Date(toMillis(t.completedAt))) <= t.dueDate).length;
  const onTimeRate = withDue.length ? Math.round((onTime / withDue.length) * 100) : null;
  const velocity = (doneW.slice(-4).reduce((a, b) => a + b, 0) / Math.min(4, weeks)).toFixed(1);
  const since30 = isoDate(addDays(new Date(), -30));
  const sheets = state.tasks.flatMap(t => (t.timesheets || []).filter(x => x.date >= since30).map(x => ({ ...x, task: t })));
  const hours30 = Math.round(sheets.reduce((a, x) => a + (Number(x.hours) || 0), 0) * 10) / 10;
  const byMemberProject = [...groupBy(sheets, x => `${x.uid}|${x.task.goalId}`).entries()].map(([k, xs]) => { const [u, gid] = k.split('|'); return { u, gid, h: Math.round(xs.reduce((a, x) => a + (Number(x.hours) || 0), 0) * 10) / 10 }; }).sort((a, b) => b.h - a.h).slice(0, 12);
  const perProject = goals.filter(g => !g.template).map(g => { const ts = goalTasks(g.id); const open = ts.filter(t => !t.completed); return { g, total: ts.length, open: open.length, done: ts.length - open.length, late: open.filter(t => taskBucket(t) === 'overdue').length, hours: Math.round(ts.reduce((a, t) => a + (t.timesheets || []).reduce((b, x) => b + (Number(x.hours) || 0), 0), 0) * 10) / 10, pct: goalProgress(g) }; }).sort((a, b) => b.open - a.open);
  const costs = goals.filter(g => !g.template).map(g => ({ g, c: projectCost(g, state.tasks, state.users) })).filter(x => x.c.hours || x.c.budget);
  const totalCost = costs.reduce((a, x) => a + x.c.cost, 0);
  const pv = pivot(goals.filter(g => !g.template), state.users, state.tasks, filters.pivotMeasure || 'open');
  el.innerHTML = `
    <div class="toolbar"><h2><svg class="ic"><use href="#i-chart"/></svg> التقارير</h2><div class="toolbar-right"><select id="repScope" aria-label="النطاق"><option value="mine">شغلي أنا</option><option value="all" ${filters.reportScope === 'all' ? 'selected' : ''}>كل المشاريع</option></select><select id="repWeeks" aria-label="الفترة">${[[4, '4 أسابيع'], [8, '8 أسابيع'], [12, '12 أسبوع'], [26, '6 شهور']].map(([k, v]) => `<option value="${k}" ${weeks === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn" id="repCsv"><svg class="ic"><use href="#i-download"/></svg> تصدير CSV</button><button class="btn" id="repPrint"><svg class="ic"><use href="#i-print"/></svg> طباعة</button></div></div>
    <div class="kpis">
      <div class="kpi"><span class="kpi-label">إجمالي المهام</span><span class="kpi-value">${s.tasks}</span></div>
      <div class="kpi"><span class="kpi-label">منجزة</span><span class="kpi-value c-ok">${s.done}</span></div>
      <div class="kpi"><span class="kpi-label">متأخرة</span><span class="kpi-value c-danger">${s.overdue}</span></div>
      <div class="kpi"><span class="kpi-label">نسبة الإنجاز</span><span class="kpi-value">${s.rate}%</span></div>
      <div class="kpi"><span class="kpi-label">أهداف مكتملة</span><span class="kpi-value">${s.completedGoals}/${s.goals}</span></div>
      <div class="kpi"><span class="kpi-label">متوسط أسبوعي</span><span class="kpi-value">${(doneW.reduce((a, b) => a + b, 0) / weeks).toFixed(1)}</span></div>
      <div class="kpi"><span class="kpi-label">السرعة (آخر 4 أسابيع)</span><span class="kpi-value">${velocity}<small>/أسبوع</small></span></div>
      <div class="kpi"><span class="kpi-label">الالتزام بالمواعيد</span><span class="kpi-value ${onTimeRate == null ? '' : onTimeRate >= 70 ? 'c-ok' : 'c-warn'}">${onTimeRate == null ? '—' : onTimeRate + '%'}</span></div>
      <div class="kpi"><span class="kpi-label">ساعات مسجّلة (30 يوم)</span><span class="kpi-value">${hours30}<small> س</small></span></div>
    </div>
    <div class="grid-2">
      <div class="panel"><h2>المنجز والمُضاف كل أسبوع</h2>${columns({ labels, label: 'أسبوع يبدأ', series: [{ name: 'منجزة', data: doneW }, { name: 'مُضافة', data: createdW }] })}
        <p class="read">${ins.done ? `خلّصت <strong>${ins.done}</strong> مهمة في الفترة دي${ins.before ? `، والفترة اللي قبلها ${ins.before}` : ''}، في ${ins.activeDays} يوم من ${ins.days}.` : 'لسه مفيش إنجاز في الفترة دي.'}</p></div>
      <div class="panel"><h2>تقدّم الأهداف</h2><div class="goal-bars">${goals.length ? goals.filter(g => !g.template).map(g => `<div class="gbar"><span class="gbar-name" title="${esc(g.name)}">${esc(g.name)}</span><div class="progress"><div class="progress-bar" style="width:${goalProgress(g)}%;background:${g.color || 'var(--primary)'}"></div></div><span class="gbar-pct">${goalProgress(g)}%</span></div>`).join('') : '<p class="muted">لا أهداف.</p>'}</div></div>
    </div>
    <div class="grid-2">
      <div class="panel"><h2>أيام الأسبوع</h2>${columns({ labels: dayOrder.map(i => DAY[i]), label: 'اليوم', series: [{ name: 'منجزة', data: dayOrder.map(i => ins.weekday[i]) }] })}
        <p class="read">${ins.bestDay != null ? `أكتر يوم بتخلّص فيه: <strong>${DAY[ins.bestDay]}</strong>. ` : ''}${ins.avgLate ? `لما بتتأخر، بتتأخر ${ins.avgLate} يوم في المتوسط. ` : ''}${ins.estimate ? `وقتك الفعلي ${ins.estimate.pct}% من تقديرك (${ins.estimate.n} مهمة مسجّل عليها ساعات).` : ''}</p></div>
      <div class="panel"><h2>الأهداف المتكررة</h2>${habits.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>الهدف</th><th>المطلوب</th><th>الالتزام</th><th>ورا بعض</th></tr></thead><tbody>${habits.map(g => `<tr><td>${esc(g.name)}</td><td>${g.habit.target} ${g.habit.per === 'week' ? 'في الأسبوع' : 'في اليوم'}</td><td>${habitRate(g, undefined, weekStart())}%</td><td>${habitStreak(g, undefined, weekStart())} ${g.habit.per === 'week' ? 'أسبوع' : 'يوم'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">من «هدف جديد» فعّل «هدف متكرر» لحاجة بتعملها كل يوم أو كام مرة في الأسبوع.</p>'}</div>
    </div>
    <div class="grid-2">
      <div class="panel"><h2>حسب المكلّف</h2>${perUser.length ? `<table class="table"><thead><tr><th>المستخدم</th><th>الكل</th><th>منجز</th><th>متأخر</th><th>النسبة</th></tr></thead><tbody>${perUser.map(r => `<tr><td>${avatar(r.u, 22)} ${esc(userLabel(r.u))}</td><td>${r.total}</td><td class="c-ok">${r.done}</td><td class="${r.late ? 'c-danger' : ''}">${r.late}</td><td><div class="progress sm"><div class="progress-bar" style="width:${r.total ? (r.done / r.total) * 100 : 0}%"></div></div></td></tr>`).join('')}</tbody></table>` : '<p class="muted">لا مهام مكلّفة.</p>'}</div>
      <div class="panel"><h2>متوسط التقدّم حسب التصنيف</h2>${byCat.length ? hbars(byCat.map(x => ({ name: CATEGORIES[x.k] || x.k, value: x.p, note: `${x.n} هدف` })), { unit: '%' }) : '<p class="muted">لا أهداف.</p>'}</div>
    </div>
    <div class="grid-2">
      <div class="panel"><h2>حسب المشروع</h2>${perProject.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>المشروع</th><th>مفتوحة</th><th>منجزة</th><th>متأخرة</th><th>ساعات</th><th>التقدّم</th></tr></thead><tbody>${perProject.map(r => `<tr><td><a href="#project/${r.g.id}" class="goal-tag" style="--gc:${r.g.color || '#2563eb'}">${esc(r.g.name)}</a></td><td>${r.open}</td><td class="c-ok">${r.done}</td><td class="${r.late ? 'c-danger' : ''}">${r.late}</td><td>${r.hours || '—'}</td><td><div class="progress sm"><div class="progress-bar" style="width:${r.pct}%;background:${r.g.color || 'var(--primary)'}"></div></div></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">لا مشاريع.</p>'}</div>
      <div class="panel"><h2>الساعات المسجّلة خلال 30 يوماً</h2>${byMemberProject.length ? `<table class="table"><thead><tr><th>العضو</th><th>المشروع</th><th>الساعات</th></tr></thead><tbody>${byMemberProject.map(r => `<tr><td>${avatar(r.u, 22)} ${esc(userLabel(r.u))}</td><td>${esc(goalById(r.gid)?.name || '—')}</td><td><strong>${r.h}</strong></td></tr>`).join('')}</tbody></table>` : '<p class="muted">لا ساعات مسجّلة. سجّل الوقت من بطاقة المهمة أو عبر وضع التركيز 🍅.</p>'}</div>
    </div>
    <div class="grid-2">
      <div class="panel"><h2>التكلفة مقابل الميزانية</h2>${costs.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>المشروع</th><th>ساعات</th><th>التكلفة</th><th>الميزانية</th><th>الاستهلاك</th></tr></thead><tbody>${costs.map(({ g, c }) => `<tr><td><a href="#project/${g.id}" class="goal-tag" style="--gc:${g.color || '#2563eb'}">${esc(g.name)}</a></td><td>${c.hours}</td><td><strong>${c.cost.toLocaleString('ar-EG-u-nu-latn')}</strong></td><td>${c.budget ? c.budget.toLocaleString('ar-EG-u-nu-latn') : '—'}</td><td>${c.pct != null ? `<div class="progress sm"><div class="progress-bar" style="width:${Math.min(100, c.pct)}%;background:${c.over ? 'var(--danger)' : c.pct > 80 ? 'var(--warning)' : 'var(--success)'}"></div></div><small class="${c.over ? 'c-danger' : ''}">${c.pct}%</small>` : '—'}</td></tr>`).join('')}<tr><td><strong>الإجمالي</strong></td><td></td><td><strong>${totalCost.toLocaleString('ar-EG-u-nu-latn')}</strong></td><td colspan="2"></td></tr></tbody></table></div><p class="hint">التكلفة = الساعات المسجّلة × سعر ساعة العضو (يضبطه المشرف في صفحة الفريق). الميزانية من إعدادات المشروع.</p>` : '<p class="muted">حدّد سعر الساعة للأعضاء (الفريق) وميزانية المشروع (إعدادات المشروع) لتظهر التكلفة.</p>'}</div>
      <div class="panel"><div class="panel-head"><h2>جدول محوري: مشروع × عضو</h2><select id="pivotMeasure">${[['open', 'مفتوحة'], ['done', 'منجزة'], ['late', 'متأخرة'], ['tasks', 'كل المهام'], ['hours', 'ساعات']].map(([k, v]) => `<option value="${k}" ${(filters.pivotMeasure || 'open') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
        ${pv.rows.length ? `<div class="table-wrap"><table class="table pivot"><thead><tr><th>المشروع</th>${pv.cols.map(u => `<th title="${esc(u.email || '')}">${esc((u.displayName || u.email || '').split(' ')[0])}</th>`).join('')}<th>الإجمالي</th></tr></thead><tbody>${pv.rows.map(r => `<tr><td><span class="goal-tag" style="--gc:${r.goal.color || '#2563eb'}">${esc(r.goal.name)}</span></td>${r.cells.map(c => `<td class="${c ? '' : 'hint'}">${c || '·'}</td>`).join('')}<td><strong>${r.total}</strong></td></tr>`).join('')}<tr><td><strong>الإجمالي</strong></td>${pv.totals.map(c => `<td><strong>${c}</strong></td>`).join('')}<td><strong>${pv.grand}</strong></td></tr></tbody></table></div>` : '<p class="muted">لا بيانات.</p>'}</div>
    </div>`;
  $('pivotMeasure').onchange = (e) => { filters.pivotMeasure = e.target.value; renderReports(el); };
  $('repCsv').onclick = exportCSV;
  $('repPrint').onclick = () => window.print();
  $('repScope').onchange = (e) => { filters.reportScope = e.target.value; renderReports(el); };
  $('repWeeks').onchange = (e) => { filters.reportWeeks = Number(e.target.value); renderReports(el); };
}
