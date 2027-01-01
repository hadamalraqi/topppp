const { AttachmentBuilder, EmbedBuilder } = require('discord.js');
const config = require('../config');
const { stmts, currentMonth, trackedIds } = require('../database');
const { renderRegionImage, LAYOUT_ROWS } = require('./regionImage');
const { buildTopServersEmbed, buildEmptyRegionEmbed, buildLegendLine } = require('./embeds');
const { nextRefreshUnix } = require('./refreshClock');
const { REGIONS, regionGuildIds } = require('./regions');
const { buildPanelComponents } = require('./regionPanelUi');
const { E } = require('./theme');

const EMPTY_PEAKS = { peak_before: 0, peak_bots: 0, peak_idle: 0, peak_real: 0 };

/**
 * opts.panel = true  → الرسالة الي تنزل باللوحة الدائمة: تكتب "⏳ التحديث القادم: بعد X ثانية"
 *                      وتحط أزرار اللوحة (components). بدونها (أزرار/سلاش) تكتب "آخر تحديث" وبدون أزرار.
 */
const nextUpdateLine = () => `${E('hourglass')} **التحديث القادم:** <t:${nextRefreshUnix()}:R>`;
const lastUpdateLine = (month, icon = `${E('calendar')}`) => `-# ${icon} ${month} • آخر تحديث <t:${Math.floor(Date.now() / 1000)}:R>`;

// ═══════════════ ريجن الفويس ═══════════════

/**
 * يجهز صفوف الصورة (مرتبة من الأول):
 *  - الأرقام الأربعة = أعلى قيمة وصلها كل سيرفر (لا تنزل ولا تتصفّر).
 *  - الترتيب = أعلى عدد متفاعلين وصله السيرفر، ولو تساووا: أعلى عدد قبل الفحص،
 *    ولو تساووا: ساعات التفاعل لهذا الشهر.
 *  - كل السيرفرات الي الحساب الشخصي موجود بيها (هو اللي يحسب).
 *    ملاحظة: client هنا لازم يكون عميل الحساب (src/account) حتى تجي الأسماء والصور صح.
 */
function collectRegionEntries(client, limit = LAYOUT_ROWS.length, region = null) {
  const month = currentMonth();
  const candidates = [];

  // إذا حُدد ريجن (gulf/iraq): بس السيرفرات المعيّنة له. بدون ريجن: كل السيرفرات المضافة.
  const allowed = new Set(region ? regionGuildIds(region) : trackedIds());

  for (const guild of client.guilds.cache.values()) {
    if (!allowed.has(guild.id)) continue;
    const peaks = stmts.getGuildPeaks.get(guild.id) || EMPTY_PEAKS;
    const bonus = stmts.getServerBonus.get(guild.id)?.amount || 0;
    candidates.push({
      guild,
      bonus,
      peaks: { ...peaks, peak_real: peaks.peak_real + bonus },
      minutes: stmts.getGuildStats.get(guild.id, month)?.person_minutes || 0,
    });
  }

  candidates.sort(
    (a, b) =>
      b.peaks.peak_real - a.peaks.peak_real ||
      b.peaks.peak_before - a.peaks.peak_before ||
      b.minutes - a.minutes
  );

  return candidates.slice(0, limit).map(({ guild, peaks, bonus }) => ({
    bonus,
    id: guild.id,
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
  const region = opts.region && REGIONS[opts.region] ? opts.region : null;
  // لوحات الريجنات: سطر عنوان يفرّق (🎙️ فويس • خليجي/عراقي) فوق سطر التحديث
  const header = region ? `**${E('voice')} فويس • ${REGIONS[region].emoji} ريجن ${REGIONS[region].label}**\n` : '';
  const withPanel = (payload) => payload; // بدون أزرار — اللوحة صورة + سطر التحديث فقط

  if (region && regionGuildIds(region).length === 0) {
    return withPanel({ content: '', files: [], embeds: [buildEmptyAssignedEmbed(region)] });
  }

  // الريجن = كل السيرفرات الي الحساب الشخصي موجود بيها
  if (client.guilds.cache.size === 0) {
    return withPanel({ content: '', files: [], embeds: [buildEmptyRegionEmbed()] });
  }

  const entries = collectRegionEntries(client, LAYOUT_ROWS.length, region);
  if (entries.length === 0) {
    if (region) return withPanel({ content: '', files: [], embeds: [buildEmptyAssignedEmbed(region)] });
    return withPanel(buildFallbackPayload(client, month));
  }

  try {
    const png = await renderRegionImage(entries, region);
    return withPanel({
      content: header + (opts.panel ? nextUpdateLine() : lastUpdateLine(month)),
      files: [new AttachmentBuilder(png, { name: 'region-top.png' })],
      embeds: [],
      // لوحات الريجنات: قائمة السيرفرات المصنفة (نفس سيرفرات الصورة بس) + الأزرار
      components: region && opts.panel ? buildPanelComponents('voice', region, collectRegionEntries(client, 10, region)) : [],
    });
  } catch (err) {
    console.error('❌ فشل رسم صورة توب الريجن:', err);
    if (opts.panel) throw err; // اللوحة الدائمة تبقى مثل ما هي وتنعاد المحاولة
    if (region) return withPanel({ content: header, files: [], embeds: [buildEmptyAssignedEmbed(region)] });
    return withPanel(buildFallbackPayload(client, month));
  }
}

function buildEmptyAssignedEmbed(region) {
  const r = REGIONS[region];
  return new EmbedBuilder()
    .setColor(config.colors.embed)
    .setTitle(`${r.emoji} ماكو سيرفرات بريجن ${r.label}`)
    .setDescription(`عيّن سيرفرات لهذا الريجن من \`/panel\` ← **${E('globe')} تعيين ريجن سيرفرات**.`);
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
