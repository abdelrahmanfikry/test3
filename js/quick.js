// الإضافة السريعة: تفهم الموعد والوقت والتكرار والأولوية من آخر الجملة (أو أولها) وتسيب باقي الاسم زي ما هو.
// "مراجعة الفصل 3 بكرة 17:30 !عالي" · "تمرين كل خميس" · "دفع الإيجار 1/2" · "ورد القراءة كل يوم"
// ملاحظة: \b في JavaScript لا يعرف حدود الكلمة العربية، فبنتعامل مع أطراف النص بدلها.
import { isoDate, addDays } from './utils.js';

const DAYS = [['الأحد', 'الاحد', 'أحد', 'احد', 'sunday'], ['الاثنين', 'الإثنين', 'الاتنين', 'الأتنين', 'الإتنين', 'اتنين', 'الأثنين', 'اثنين', 'monday'], ['الثلاثاء', 'التلات', 'التلاتاء', 'التلاتا', 'الثلاث', 'تلات', 'ثلاثاء', 'tuesday'], ['الأربعاء', 'الاربعاء', 'الأربع', 'الاربع', 'الأربعا', 'الاربعا', 'أربع', 'اربع', 'أربعاء', 'wednesday'], ['الخميس', 'خميس', 'thursday'], ['الجمعة', 'الجمعه', 'جمعة', 'friday'], ['السبت', 'سبت', 'saturday']];
const dayOf = (w) => DAYS.findIndex(l => l.includes(w.toLowerCase()));
const latin = (s) => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const pad = (n) => String(n).padStart(2, '0');
const DAY_RE = DAYS.flat().sort((a, b) => b.length - a.length).join('|');

/** «سورة الجمعة»، «صلاة الجمعة»، «موعد مع خميس»: اليوم هنا جزء من الاسم */
const inTitle = (m) => /(?:^| )(?:سور[ةه]|صلا[ةه]|خطب[ةه]|غسل|مع|شارع|مدين[ةه]|كتاب|فيلم|قص[ةه])$/.test(m.input.slice(0, m.index));
/** كل قاعدة: تعبير يطابق الكلام نفسه، ودالة ترجع القيم أو null لو مش صالحة */
function rules(now) {
  const plus = (n) => isoDate(addDays(now, n));
  const nextDay = (wd, same = false) => { const d = (wd - now.getDay() + 7) % 7; return plus(d || (same ? 0 : 7)); };
  /* من غير ص/م ومن غير صفر في الأول («الساعة 5») الوقت محتمل صبح أو مسا: amb، ويتحسم في الآخر حسب الموعد */
  const time = (h, m, half = '') => {
    const amb = !half && !/^0/.test(h) && h >= 1 && h <= 12; h = Number(h); m = Number(m || 0); if (h > 23 || m > 59) return null;
    if (/^(?:ص|الصبح|am)/i.test(half)) h %= 12; else if (/بالليل/.test(half)) h = h % 12 + (h % 12 >= 6 ? 12 : 0); else if (half && h < 12) h += 12;
    return { remindAt: `${pad(h)}:${pad(m)}`, amb };
  };
  const date = (d, m, y) => { const yr = y ? Number(y) : now.getFullYear(); let x = new Date(yr, m - 1, d); if (x.getMonth() !== m - 1 || x.getDate() !== Number(d)) return null; if (!y && isoDate(x) < isoDate(now)) x = new Date(yr + 1, m - 1, d); return { dueDate: isoDate(x) }; };
  return [
    ['(?:بعد غد|بعد غدًا|بعد بكرة|بعد بكره)', () => ({ dueDate: plus(2) })],
    ['(?:النهارده|النهاردة|today)', () => ({ dueDate: plus(0) })],
    ['اليوم', () => ({ dueDate: plus(0), keep: true })],
    ['(?:غداً|غدًا|غدا|غد|بكرة|بكره|tomorrow)', () => ({ dueDate: plus(1) })],
    ['(?:الأسبوع الجاي|الاسبوع الجاي|الأسبوع القادم|next week)', () => ({ dueDate: plus(7) })],
    ['بعد (\\d{1,3}) (?:يوم|أيام|ايام)', (m) => ({ dueDate: plus(Number(m[1])) })],
    ['بعد أسبوع', () => ({ dueDate: plus(7) })],
    ['(?:كل يوم|يومياً|يوميا|daily)', () => ({ recurrence: { freq: 'daily', interval: 1, until: null }, soft: plus(0) })],
    ['(?:كل أسبوع|كل اسبوع|أسبوعياً|weekly)', () => ({ recurrence: { freq: 'weekly', interval: 1, until: null }, soft: plus(0) })],
    ['(?:كل شهر|شهرياً|شهريا|monthly)', () => ({ recurrence: { freq: 'monthly', interval: 1, until: null }, soft: plus(0) })],
    [`كل (?:يوم )?(${DAY_RE})`, (m) => ({ recurrence: { freq: 'weekly', interval: 1, days: [dayOf(m[1])], until: null }, soft: nextDay(dayOf(m[1]), true) })],
    [`يوم (${DAY_RE})`, (m) => ({ dueDate: nextDay(dayOf(m[1])) })],
    [`(?:يوم )?(${DAY_RE}) (?:الجاي|الجاية|الجايه|القادم|القادمة)`, (m) => ({ dueDate: nextDay(dayOf(m[1])) })],
    // اسم اليوم لوحده ممكن يكون جزء من الاسم: ناخد منه الموعد ونسيبه مكتوب. من غير «ال» (خميس) مايتحسبش موعد
    [`(${DAY_RE})`, (m) => (inTitle(m) || !/^(ال|[a-z])/i.test(m[1]) ? null : { dueDate: nextDay(dayOf(m[1])), keep: true })],
    ['(\\d{4})-(\\d{1,2})-(\\d{1,2})', (m) => date(m[3], m[2], m[1])],
    ['(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}))?', (m) => date(m[1], m[2], m[3])],
    ['(?:الساعة |الساعه )?(\\d{1,2}):(\\d{2})(?: ?(صباحاً|صباحًا|صباحا|الصبح|ص|مساءً|مساءا|مساء|العصر|المغرب|بالليل|الضهر|الظهر|م|am|pm))?', (m) => time(m[1], m[2], m[3])],
    ['(?:الساعة|الساعه) (\\d{1,2})(?: ?(صباحاً|صباحًا|صباحا|الصبح|ص|مساءً|مساءا|مساء|العصر|المغرب|بالليل|الضهر|الظهر|م|am|pm))?', (m) => time(m[1], 0, m[2])],
  ];
}

/** يرجّع { name, dueDate, priority } + اختيارياً remindAt و recurrence */
export function parseQuick(raw, now = new Date()) {
  const out = { name: '', dueDate: null, priority: 'medium' };
  let s = String(raw || '').replace(/\s+/g, ' ').trim(), soft = null, head = '', tail = '';
  s = s.replace(/(^| )!(عالية|عالي|مهم|high|متوسطة|متوسط|medium|منخفضة|منخفض|low)(?= |$)/i, (_, a, v) => { out.priority = /^(عالي|مهم|high)/i.test(v) ? 'high' : /^(منخفض|low)/i.test(v) ? 'low' : 'medium'; return ''; }).trim();
  const list = rules(now);
  for (let again = true; again;) {
    again = false;
    const probe = latin(s);
    for (const [re, fn] of list) {
      const m = probe.match(new RegExp(`(?:^| )${re}$`, 'i')) || probe.match(new RegExp(`^${re} `, 'i'));
      if (!m || m[0].trim() === probe) continue; // لازم يفضل اسم للمهمة
      const v = fn(m); if (!v) continue;
      if ((v.dueDate && out.dueDate) || (v.remindAt && out.remindAt) || (v.recurrence && out.recurrence)) continue;
      if (v.soft) { soft = v.soft; delete v.soft; }
      const keep = v.keep; delete v.keep; Object.assign(out, v); again = true;
      if (keep) { if (m.index) tail = ' ' + m[0].trim(); else head = m[0].trim() + ' '; } // اليوم اللي بيفضل في الاسم يتركن على جنب، عشان «الساعة 5 م» اللي جنبه تتقري
      s = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).trim(); break;
    }
  }
  const today = isoDate(now), hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`, given = !!out.dueDate; if (!given && soft) out.dueDate = soft;
  if (out.remindAt) {
    if (out.amb) { const [h, m] = out.remindAt.split(':').map(Number), at = (x) => `${pad(x)}:${pad(m)}`, both = [at(h % 12), at(h % 12 + 12)]; out.remindAt = (!out.dueDate || out.dueDate === today) && both.find((x) => x > hm) || (h <= 6 || h === 12 ? both[1] : both[0]); }
    if (!out.dueDate) out.dueDate = today;
    if (!given && out.dueDate === today && out.remindAt <= hm && (!out.recurrence || out.recurrence.freq === 'daily')) out.dueDate = isoDate(addDays(now, 1)); // الوقت عدّى النهارده
  }
  delete out.amb;
  out.name = head + s + tail;
  return out;
}
