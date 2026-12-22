// مشاركة مشروع برابط للقراءة فقط: لقطة في shares/{token} تُقرأ من share.html بدون حساب.
import { state, goalTasks, canEditGoal } from './store.js';
import { api, isDemo } from './data.js';
import { esc, toMillis, fmtDate, isoDate } from './utils.js';
import { projectStages } from './model.js';
import { toast, confirmDialog, copyText, openModal, closeModal } from './ui.js';

/** رمز عشوائي قوي (160 بت): الرابط هو كلمة السر الوحيدة للقطة، وMath.random يمكن توقعه */
function newToken() { const b = crypto.getRandomValues(new Uint8Array(20)); return [...b].map(x => x.toString(16).padStart(2, '0')).join(''); }

/** اسم للعرض العام: لا نكشف البريد أبداً */
function publicName(uid) { const u = uid === state.user.uid ? (state.profile || {}) : state.users.find(x => x.uid === uid); return (u && u.displayName) || ''; }

function snapshot(g, { names = true, expiresAt = null } = {}) {
  const strip = (x) => JSON.parse(JSON.stringify(x, (k, v) => (v && typeof v === 'object' && (v.seconds != null || v.toMillis) ? toMillis(v) : v)));
  return {
    goalId: g.id, createdBy: state.user.uid, ownerName: publicName(state.user.uid), updatedAt: Date.now(), expiresAt, names,
    goal: strip({ name: g.name, note: g.note || '', color: g.color || '#2563eb', startDate: g.startDate || null, endDate: g.endDate || null, stages: projectStages(g).map(s => ({ id: s.id, name: s.name, color: s.color, done: !!s.done })), milestones: (g.milestones || []).map(m => ({ id: m.id, name: m.name, date: m.date || null, done: !!m.done })), tags: g.tags || [] }),
    // ملاحظات المهام والساعات والمحادثات والمرفقات لا تخرج في اللقطة
    tasks: goalTasks(g.id).map(t => strip({ name: t.name, stageId: t.stageId || null, completed: !!t.completed, dueDate: t.dueDate || null, startDate: t.startDate || null, priority: t.priority || 'medium', tags: t.tags || [], parentId: t.parentId || null, assigneeName: names && t.assignedToUid ? publicName(t.assignedToUid) : '' })),
  };
}

export function shareUrl(token) { return `${location.origin}${location.pathname.replace(/index\.html$/, '')}share.html?t=${token}`; }

/** يعرض نافذة المشاركة: قبل الإنشاء اختيارات، وبعده الرابط */
export async function shareProject(g) {
  if (isDemo()) { toast('المشاركة برابط تعمل مع حساب Firebase (ليس في الوضع التجريبي)', { ms: 5000 }); return; }
  if (!canEditGoal(g)) { toast('المشاركة لصاحب المشروع أو المشرف فقط', { type: 'err' }); return; }
  const body = document.getElementById('shareLinkBody');
  const opts = g.shareOptions || {};
  const token = g.shareToken || null;
  const url = token ? shareUrl(token) : '';
  const read = () => { const v = body.querySelector('#shareDays').value; return { names: body.querySelector('#shareNames').checked, expiresAt: v === 'keep' ? opts.expiresAt || null : Number(v) ? Date.now() + Number(v) * 86400000 : null }; };
  const save = async (tk, msg) => {
    const o = read();
    await api.setShare(tk, snapshot(g, o));
    await api.updateGoal(g.id, { shareToken: tk, shareOptions: o });
    toast(msg, { type: 'ok' });
    shareProject({ ...g, shareToken: tk, shareOptions: o });
  };
  const guard = (fn) => async (e) => { const b = e.currentTarget; b.disabled = true; try { await fn(); } catch (err) { console.error(err); toast('تعذّر الحفظ — تأكد من الاتصال ومن نشر قواعد Firestore', { type: 'err', ms: 6000 }); } b.disabled = false; };
  body.innerHTML = `<h2>${token ? 'الرابط شغّال' : 'مشاركة برابط للقراءة فقط'}</h2>
    <p class="hint">أي شخص معه الرابط يرى لقطة من المشروع بدون حساب: الاسم والوصف وأسماء المهام والمراحل والمواعيد والمعالم. ملاحظات المهام والمحادثات والمرفقات والساعات لا تظهر.</p>
    ${token ? `<div class="search big"><input type="text" readonly value="${esc(url)}" id="shareUrlInput" aria-label="رابط المشاركة" dir="ltr"></div><p class="hint">${opts.expiresAt ? `ينتهي ${fmtDate(isoDate(new Date(opts.expiresAt)))}` : 'بدون تاريخ انتهاء'}</p>` : ''}
    <label class="field"><span>صلاحية الرابط</span><select id="shareDays">${token ? '<option value="keep">زي ما هي</option>' : ''}<option value="7">أسبوع</option><option value="30" ${token ? '' : 'selected'}>30 يوم</option><option value="90">90 يوم</option><option value="0">بدون انتهاء</option></select></label>
    <label class="switch"><input type="checkbox" id="shareNames" ${opts.names === false ? '' : 'checked'}><span>إظهار أسماء المكلّفين</span></label>
    <div class="btn-row">${token ? `<button class="btn btn-primary" id="shareCopy">نسخ الرابط</button><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">فتح</a><button class="btn" id="shareRefresh">تحديث اللقطة</button><button class="btn btn-danger" id="shareRevoke">إلغاء المشاركة</button>` : '<button class="btn btn-primary" id="shareCreate">إنشاء الرابط</button>'}</div>`;
  openModal('shareLinkModal');
  const on = (id, fn) => { const b = body.querySelector('#' + id); if (b) b.onclick = fn; };
  on('shareCreate', guard(() => save(newToken(), 'الرابط جاهز')));
  on('shareCopy', () => copyText(url, 'تم نسخ الرابط'));
  on('shareRefresh', guard(() => save(token, 'تم تحديث اللقطة')));
  on('shareRevoke', guard(async () => {
    if (!(await confirmDialog('إلغاء الرابط؟ لن يعمل بعد الآن.', { okLabel: 'إلغاء المشاركة' }))) return;
    await api.deleteShare(token); await api.updateGoal(g.id, { shareToken: null }); closeModal('shareLinkModal'); toast('أُلغيت المشاركة');
  }));
}
