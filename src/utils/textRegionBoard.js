const { AttachmentBuilder } = require('discord.js');
const config = require('../config');
const { stmts, currentMonth } = require('../database');
const { renderTextRegionImage, LAYOUT_ROWS } = require('./textRegionImage');
const { nextRefreshUnix } = require('./refreshClock');
const { buildEmptyRegionEmbed } = require('./embeds');

const EMPTY_TEXT = { messages_month: 0, messages_today: 0, messages_week: 0, unique_talkers: 0 };

const nextUpdateLine = () => `⏳ **التحديث القادم:** <t:${nextRefreshUnix()}:R>`;
const lastUpdateLine = (month, icon = '📅') => `-# ${icon} ${month} • آخر تحديث <t:${Math.floor(Date.now() / 1000)}:R>`;

function collectTextEntries(client, limit = LAYOUT_ROWS.length) {
  const month = currentMonth();
  const candidates = [];

  for (const guild of client.guilds.cache.values()) {
    const stats = stmts.getTextStats.get(guild.id, month) || EMPTY_TEXT;
    candidates.push({
      guild,
      stats,
      messages_month: stats.messages_month || 0,
    });
  }

  candidates.sort((a, b) => b.messages_month - a.messages_month);

  return candidates.slice(0, limit).map(({ guild, stats }) => ({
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

async function buildTextRegionBoardPayload(client, opts = {}) {
  const month = currentMonth();

  // ما نرجع رسالة فاضية أبدًا: ديسكورد يرفضها بـ "Cannot send an empty message"
  if (client.guilds.cache.size === 0) {
    return { content: '', files: [], embeds: [buildEmptyRegionEmbed('text')] };
  }

  const entries = collectTextEntries(client);
  if (entries.length === 0) {
    return { content: '', files: [], embeds: [buildEmptyRegionEmbed('text')] };
  }

  try {
    const png = await renderTextRegionImage(entries);
    return {
      content: opts.panel ? nextUpdateLine() : lastUpdateLine(month),
      files: [new AttachmentBuilder(png, { name: 'text-top.png' })],
      embeds: [],
    };
  } catch (err) {
    // نطلّع السبب الحقيقي: يظهر بالرسالة عند تفعيل اللوحة وبلوق الـ Deploy
    console.error('❌ فشل رسم صورة الريجن الكتابي:', err);
    throw new Error(`فشل رسم صورة الكتابي (${err.message})`);
  }
}

module.exports = { buildTextRegionBoardPayload, collectTextEntries };
