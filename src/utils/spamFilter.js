/** فلترة كلام الكتابي: توحيد النص حتى ما ينفع التحايل بتغيير بسيط */
function normalize(raw) {
  return String(raw || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/<a?:\w+:\d+>/g, ' e ')                  // إيموجي مخصص
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '') // حروف مخفية
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')      // تشكيل وتطويل
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/(\p{L})\1{2,}/gu, '$1')                 // هلوووو → هلو
    .replace(/[\p{P}\p{S}]+(?=\p{L}|\s|$)/gu, '')     // رموز وترقيم
    .replace(/\s+/g, ' ')
    .trim();
}

/** رسالة حشو ما تستاهل تنحسب: حرف واحد مكرر، أو نفس الكلمة مكررة هواية */
function isJunk(content) {
  const compact = String(content).replace(/\s/g, '');
  if (compact.length >= 6 && new Set(compact).size === 1) return true;
  const words = normalize(content).split(' ');
  return words.length >= 6 && new Set(words).size === 1;
}

/** كلمة ممنوعة من العدّ (مطابقة كلمة/جملة كاملة بعد التوحيد) */
function hasBlockedWord(content, list) {
  const hay = ` ${normalize(content)} `;
  return String(list || '').split(/[\n,،]+/).map(normalize).filter(Boolean).some((w) => hay.includes(` ${w} `));
}

module.exports = { normalize, isJunk, hasBlockedWord };
