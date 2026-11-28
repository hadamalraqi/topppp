const config = require('../config');

/**
 * ساعة التحديث: تحفظ متى راح يصير التحديث الجاي للوحات، عشان اللوحة تكتب
 * "⏳ التحديث القادم: بعد X ثانية" بشكل دقيق (ديسكورد يعدّها تنازليًا لحاله).
 */
let nextRefreshAtMs = 0;

function setNextRefreshAt(ms) {
  nextRefreshAtMs = ms;
}

/** وقت التحديث الجاي بالثواني (Unix). إذا ما نعرفه بعد، نقدّره بـ الآن + مدة التحديث */
function nextRefreshUnix() {
  const now = Date.now();
  const at = nextRefreshAtMs > now ? nextRefreshAtMs : now + config.panelRefreshSeconds * 1000;
  return Math.floor(at / 1000);
}

module.exports = { setNextRefreshAt, nextRefreshUnix };
