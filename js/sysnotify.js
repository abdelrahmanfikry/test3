// إشعار نظام يشتغل على الكمبيوتر والموبايل: كروم أندرويد يرفض new Notification() ويقبل إشعار الـ service worker فقط.
export const canNotify = () => 'Notification' in window && Notification.permission === 'granted';
export async function sysNotify(title, { body = '', tag, url } = {}) {
  if (!canNotify()) return false;
  const opt = { body, tag, icon: 'icons/icon-192.png', dir: 'rtl', lang: 'ar', data: { url: url || './' } };
  try { const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration(); if (reg && reg.active) { await reg.showNotification(title, opt); return true; } } catch { /* نجرّب الطريقة العادية */ }
  try { const n = new Notification(title, opt); n.onclick = () => { window.focus(); if (url) location.href = url; n.close(); }; return true; } catch { return false; }
}
