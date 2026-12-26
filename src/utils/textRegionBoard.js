const { AttachmentBuilder, EmbedBuilder } = require('discord.js');
const config = require('../config');
const { stmts, currentMonth } = require('../database');
const { renderTextRegionImage, LAYOUT_ROWS } = require('./textRegionImage');
const { nextRefreshUnix } = require('./refreshClock');
const { buildEmptyRegionEmbed } = require('./embeds');
const { REGIONS, regionGuildIds } = require('./regions');
const { buildPanelComponents } = require('./regionPanelUi');
const { E } = require('./theme');

const EMPTY_TEXT = { messages_month: 0, messages_today: 0, messages_week: 0, unique_talkers: 0 };

const nextUpdateLine = () => `${E('hourglass')} **التحديث القادم:** <t:${nextRefreshUnix()}:R>`;
const lastUpdateLine = (month, icon = `${E('calendar')}`) => `-# ${icon} ${month} • آخر تحديث <t:${Math.floor(Date.now() / 1000)}:R>`;

function collectTextEntries(client, limit = LAYOUT_ROWS.length, region = null) {
  const month = currentMonth();
  const candidates = [];

  // إذا حُدد ريجن (gulf/iraq): بس السيرفرات المعيّنة له. بدون ريجن: كل السيرفرات (السلوك القديم).
  const allowed = region ? new Set(regionGuildIds(region)) : null;

  for (const guild of client.guilds.cache.values()) {
    if (allowed && !allowed.has(guild.id)) continue;
    const stats = stmts.getTextStats.get(guild.id, month) || EMPTY_TEXT;
    candidates.push({
      guild,
      stats,
      messages_month: stats.messages_month || 0,
    });
  }

  candidates.sort((a, b) => b.messages_month - a.messages_month);

  return candidates.slice(0, limit).map(({ guild, stats }) => ({
    id: guild.id,
    name: guild.name,
    iconURL: guild.iconURL({ extension: 'png', size: 256, forceStatic: true }),
    members: guild.memberCount,
    vanity: guild.vanityURLCode || null,
    month:   Math.round(stats.messages_month || 0),
    today:   Math.round(stats.messages_today || 0),
    week:    Math.round(stats.messages_week || 0),
    talkers: Math.round(stats.unique_talkers || 0),
  }));
}

function buildEmptyAssignedEmbed(region) {
  const r = REGIONS[region];
  return new EmbedBuilder()
    .setColor(config.colors.embed)
    .setTitle(`${r.emoji} ماكو سيرفرات بريجن ${r.label}`)
    .setDescription(`عيّن سيرفرات لهذا الريجن من \`/panel\` ← **${E('globe')} تعيين ريجن سيرفرات**.`);
}

async function buildTextRegionBoardPayload(client, opts = {}) {
  const month = currentMonth();
  const region = opts.region && REGIONS[opts.region] ? opts.region : null;
  // لوحات الريجنات: سطر عنوان يفرّق (💬 كتابي • خليجي/عراقي) فوق سطر التحديث
  const header = region ? `**${E('text')} كتابي • ${REGIONS[region].emoji} ريجن ${REGIONS[region].label}**\n` : '';

  // ما نرجع رسالة فاضية أبدًا: ديسكورد يرفضها بـ "Cannot send an empty message"
  if (client.guilds.cache.size === 0) {
    return { content: '', files: [], embeds: [buildEmptyRegionEmbed('text')] };
  }

  const entries = collectTextEntries(client, LAYOUT_ROWS.length, region);
  if (entries.length === 0) {
    if (region) return { content: '', files: [], embeds: [buildEmptyAssignedEmbed(region)] };
    return { content: '', files: [], embeds: [buildEmptyRegionEmbed('text')] };
  }

  try {
    const png = await renderTextRegionImage(entries, region);
    return {
      content: header + (opts.panel ? nextUpdateLine() : lastUpdateLine(month)),
      files: [new AttachmentBuilder(png, { name: 'text-top.png' })],
      embeds: [],
      // لوحات الريجنات: قائمة بأعلى 10 سيرفرات كتابي + الأزرار
      components: region && opts.panel ? buildPanelComponents('text', region, collectTextEntries(client, 10, region)) : [],
    };
  } catch (err) {
    // نطلّع السبب الحقيقي: يظهر بالرسالة عند تفعيل اللوحة وبلوق الـ Deploy
    console.error('❌ فشل رسم صورة الريجن الكتابي:', err);
    throw new Error(`فشل رسم صورة الكتابي (${err.message})`);
  }
}

module.exports = { buildTextRegionBoardPayload, collectTextEntries };
