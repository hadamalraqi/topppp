/**
 * ثيم المشروع: الإيموجيات المخصصة + أسماء الأزرار والقوائم — كلها بمكان واحد.
 *
 * الإيموجيات: بعد ما تشغّل `npm run emojis` ينرفعون كإيموجيات للتطبيق (Application Emojis)
 * ويتحفظ آيديهم بـ emojis.json، وبعدها تظهر بكل اللوحات. قبل الرفع (أو لو الملف مفقود)
 * يرجع للإيموجي العادي (fallback) وكل شي يشتغل.
 */
const fs = require('fs');
const path = require('path');

const PREFIX = 'vx2_'; // بادئة جديدة حتى تنرفع الأيقونات البيضاء بدل القديمة

// المفتاح ← الإيموجي العادي الاحتياطي. (أسماء ملفات assets/emojis/<key>.png)
const FALLBACK = {
  voice: '🎙️', text: '💬', gulf: '🌴', iraq: '🇮🇶', globe: '🌍', refresh: '🔄', search: '🔎',
  trophy: '🏅', star: '⭐', crown: '👑', hourglass: '⏳',
  ok: '✅', err: '❌', warn: '⚠️', info: 'ℹ️', stats: '📊', block: '🚫', trash: '🗑️',
  plus: '➕', minus: '➖', list: '📋', pin: '📌', note: '📝', calendar: '📅', alert: '🚨',
  user: '👤', home: '🏠', timer: '⏱️', settings: '⚙️', move: '🔀',
  r1: '🥇', r2: '🥈', r3: '🥉', r4: '4️⃣', r5: '5️⃣', r6: '6️⃣', r7: '7️⃣', r8: '8️⃣', r9: '9️⃣', r10: '🔟',
  dot_red: '🔴', dot_blue: '🔵', dot_yellow: '🟡', dot_green: '🟢',
};

let ids = {};
try {
  ids = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'emojis.json'), 'utf8'));
} catch (_) { /* ما انرفعت بعد — نستعمل الاحتياطي */ }

/** إيموجي للنص (رسائل/إيمبد/وصف): <:vx_voice:123> أو الاحتياطي */
function E(key) {
  const e = ids[key];
  return e?.id ? `<${e.animated ? 'a' : ''}:${PREFIX}${key}:${e.id}>` : (FALLBACK[key] || '');
}

/** إيموجي للأزرار وخيارات القوائم: { id, name } أو الاحتياطي */
function icon(key) {
  const e = ids[key];
  return e?.id ? { id: e.id, name: `${PREFIX}${key}`, animated: Boolean(e.animated) } : (FALLBACK[key] || undefined);
}

// ─────────── أسماء الأزرار والقوائم (غيّرها كما تحب) ───────────
const LABELS = {
  assignRegion: 'تعيين ريجن سيرفرات',
  refreshPanels: 'تحديث اللوحات',
  serverSelect: 'تفاصيل سيرفر — اختر من القائمة',
  searchMember: 'ملف عضو',
  monthTop: (monthName) => `نخبة ${monthName}`,
  serverTop: 'متصدرين السيرفر',
};

/** يحدّث آيديات الإيموجيات بالذاكرة (تُستدعى من المزامنة التلقائية) */
function setIds(map) { ids = map || {}; }

module.exports = { E, icon, LABELS, PREFIX, FALLBACK, setIds };
