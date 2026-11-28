const { AttachmentBuilder, EmbedBuilder } = require('discord.js');
const config = require('../config');
const { stmts, currentMonth } = require('../database');
const { renderRegionImage, LAYOUT_ROWS } = require('./regionImage');
const { buildTopServersEmbed, buildEmptyRegionEmbed, buildLegendLine } = require('./embeds');
const { nextRefreshUnix } = require('./refreshClock');

const EMPTY_PEAKS = { peak_before: 0, peak_bots: 0, peak_idle: 0, peak_real: 0 };

/**
 * opts.panel = true  → الرسالة الي تنزل باللوحة الدائمة: تكتب "⏳ التحديث القادم: بعد X ثانية"
 *                      وتحط أزرار اللوحة (components). بدونها (أزرار/سلاش) تكتب "آخر تحديث" وبدون أزرار.
 */
const nextUpdateLine = () => `⏳ **التحديث القادم:** <t:${nextRefreshUnix()}:R>`;
const lastUpdateLine = (month, icon = '📅') => `-# ${icon} ${month} • آخر تحديث <t:${Math.floor(Date.now() / 1000)}:R>`;

// ═══════════════ ريجن الفويس ═══════════════

/**
 * يجهز صفوف الصورة (مرتبة من الأول):
 *  - الأرقام الأربعة = أعلى قيمة وصلها كل سيرفر (لا تنزل ولا تتصفّر).
 *  - الترتيب = أعلى عدد متفاعلين وصله السيرفر، ولو تساووا: أعلى عدد قبل الفحص،
 *    ولو تساووا: ساعات التفاعل لهذا الشهر.
 *  - كل السيرفرات الي الحساب الشخصي موجود بيها (هو اللي يحسب).
 *    ملاحظة: client هنا لازم يكون عميل الحساب (src/account) حتى تجي الأسماء والصور صح.
 */
function collectRegionEntries(client, limit = LAYOUT_ROWS.length) {
  const month = currentMonth();
  const candidates = [];

  for (const guild of client.guilds.cache.values()) {
    candidates.push({
      guild,
      peaks: stmts.getGuildPeaks.get(guild.id) || EMPTY_PEAKS,
      minutes: stmts.getGuildStats.get(guild.id, month)?.person_minutes || 0,
    });
  }

  candidates.sort(
    (a, b) =>
      b.peaks.peak_real - a.peaks.peak_real ||
      b.peaks.peak_before - a.peaks.peak_before ||
      b.minutes - a.minutes
  );

  return candidates.slice(0, limit).map(({ guild, peaks }) => ({
    name: guild.name,
    iconURL: guild.iconURL({ extension: 'png', size: 256, forceStatic: true }),
    members: guild.memberCount,
    vanity: guild.vanityURLCode || null, // اختصار السيرفر (لو ما عنده، ما ينكتب شي)
    before: peaks.peak_before,
    real: peaks.peak_real,
    bots: peaks.peak_bots,
    idle: peaks.peak_idle,
  }));
}

/**
 * يبني رسالة "توب الريجن" الجاهزة للإرسال (أو التعديل).
 * لو صار خطأ بالرسم أو ماكو بيانات، يرجع الإيمبد القديم بدل ما ينهار الأمر.
 *
 * @returns {Promise<{content: string, files: AttachmentBuilder[], embeds: any[], components?: any[]}>}
 */
async function buildRegionBoardPayload(client, opts = {}) {
  const month = currentMonth();
  const withPanel = (payload) => payload; // بدون أزرار — اللوحة صورة + سطر التحديث فقط

  // الريجن = كل السيرفرات الي الحساب الشخصي موجود بيها
  if (client.guilds.cache.size === 0) {
    return withPanel({ content: '', files: [], embeds: [buildEmptyRegionEmbed()] });
  }

  const entries = collectRegionEntries(client);
  if (entries.length === 0) return withPanel(buildFallbackPayload(client, month));

  try {
    const png = await renderRegionImage(entries);
    return withPanel({
      content: opts.panel ? nextUpdateLine() : lastUpdateLine(month),
      files: [new AttachmentBuilder(png, { name: 'region-top.png' })],
      embeds: [],
    });
  } catch (err) {
    console.error('❌ فشل رسم صورة توب الريجن، راح نرجع للإيمبد:', err);
    return withPanel(buildFallbackPayload(client, month));
  }
}

function buildFallbackPayload(client, month) {
  const rows = stmts.topRegionGuildsForMonth.all(month, LAYOUT_ROWS.length);
  return {
    content: buildLegendLine(),
    files: [],
    embeds: [buildTopServersEmbed(client, rows, month)],
  };
}

module.exports = {
  buildRegionBoardPayload,
  collectRegionEntries,
};
