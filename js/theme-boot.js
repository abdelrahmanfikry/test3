// قبل رسم صفحة المشاركة: المظهر المحفوظ. ملف منفصل علشان سياسة CSP تمنع أي سكربت مكتوب جوه الصفحة.
(function () {
  try {
    var p = JSON.parse(localStorage.getItem('goals.prefs') || '{}'), th = p.theme || 'auto', h = document.documentElement;
    if (th === 'auto') th = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    h.setAttribute('data-theme', th);
  } catch (e) { /* ignore */ }
})();
