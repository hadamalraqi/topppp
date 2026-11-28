const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  StringSelectMenuBuilder,
  ChannelType,
  PermissionFlagsBits,
} = require('discord.js');
const config = require('../config');
const { stmts } = require('../database');
const { isValidGuildId } = require('./region');
const { buildRegionBoardPayload } = require('./regionBoard');
const { buildTextRegionBoardPayload } = require('./textRegionBoard');
const { account } = require('../account');

const KINDS = {
  voice: {
    label: 'الفويس',
    emoji: '🎙️',
    regionName: 'ريجن الفويس',
    addStmt: stmts.addRegionServer,
    removeStmt: stmts.removeRegionServer,
    listStmt: stmts.listRegionServers,
    buildPayload: buildRegionBoardPayload,
    panelFields: { channel: 'leaderboard_channel_id', message: 'leaderboard_message_id' },
    savePanel: (guildId, channelId, messageId) =>
      stmts.upsertGuildConfig.run({
        guild_id: guildId,
        leaderboard_channel_id: channelId,
        leaderboard_message_id: messageId,
        extra_afk_channel_id: null,
        text_board_channel_id: null,
        text_board_message_id: null,
      }),
    cmd: { add: 'add', remove: 'remove', list: 'list', panel: 'panel' },
  },
  text: {
    label: 'الكتابي',
    emoji: '💬',
    regionName: 'ريجن الكتابي',
    addStmt: stmts.addRegionServer,
    removeStmt: stmts.removeRegionServer,
    listStmt: stmts.listRegionServers,
    buildPayload: buildTextRegionBoardPayload,
    panelFields: { channel: 'text_board_channel_id', message: 'text_board_message_id' },
    savePanel: (guildId, channelId, messageId) =>
      stmts.upsertGuildConfig.run({
        guild_id: guildId,
        leaderboard_channel_id: null,
        leaderboard_message_id: null,
        extra_afk_channel_id: null,
        text_board_channel_id: channelId,
        text_board_message_id: messageId,
      }),
    cmd: { add: 'add', remove: 'remove', list: 'list', panel: 'panel' },
  },
};

const BASE = {
  addBtn: 'region_menu_add',
  removeBtn: 'region_menu_remove',
  listBtn: 'region_menu_list',
  channelSelect: 'region_menu_channel',
  addModal: 'region_add_modal',
  removeSelect: 'region_remove_select',
};
const ADD_INPUT_ID = 'region_add_input';
const BASE_IDS = new Set(Object.values(BASE));

const makeId = (base, kind) => `${base}:${kind}`;
function parseId(customId) {
  const [base, kind] = String(customId || '').split(':');
  if (!BASE_IDS.has(base) || !KINDS[kind]) return null;
  return { base, kind };
}

function buildChannelRow(kind = 'voice', placeholderOverride = null) {
  const k = KINDS[kind];
  return new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId(makeId(BASE.channelSelect, kind))
      .setPlaceholder(placeholderOverride || `${k.emoji} اختر روم لوحة ${k.label}`)
      .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
      .setMinValues(1)
      .setMaxValues(1)
  );
}

function buildButtonsRow(kind) {
  const k = KINDS[kind];
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(makeId(BASE.addBtn, kind)).setLabel(`إضافة (${k.label})`).setEmoji('➕').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(makeId(BASE.removeBtn, kind)).setLabel(`إزالة (${k.label})`).setEmoji('➖').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(makeId(BASE.listBtn, kind)).setLabel(`عرض (${k.label})`).setEmoji('📋').setStyle(ButtonStyle.Secondary)
  );
}

function buildRegionMenu(kind = 'voice') {
  const k = KINDS[kind];
  const sec = config.panelRefreshSeconds;
  const embed = new EmbedBuilder()
    .setColor(config.colors.embed)
    .setTitle(`⚙️ إدارة ${k.regionName}`)
    .setDescription(
      [
        `${k.emoji} **ريجن ${k.label}**`,
        '',
        '➕ **إضافة** — حط آيدي سيرفر',
        '➖ **إزالة** — اختار من المضافين',
        '📋 **عرض** — السيرفرات المضافة',
        `📌 **القائمة** — اختار روم اللوحة (تتحدث كل **${sec}** ثانية)`,
      ].join('\n')
    );
  return {
    embeds: [embed],
    components: [buildButtonsRow(kind), buildChannelRow(kind)],
  };
}

/**
 * رسالة !panel: تختار رومين بنفس الرسالة — فويس + كتابي.
 */
function buildPanelChooser() {
  const sec = config.panelRefreshSeconds;
  const embed = new EmbedBuilder()
    .setColor(config.colors.embed)
    .setTitle('📌 تفعيل اللوحات')
    .setDescription(
      [
        `اختر روم الفويس وروم الكتابي — كل لوحة تنزل بالروم المختص، وتتحدث كل **${sec}** ثانية.`,
        '',
        '🎙️ **الفويس:** أعلى عدد متفاعلين',
        '💬 **الكتابي:** أعلى عدد رسائل شهرية',
      ].join('\n')
    );
  return {
    embeds: [embed],
    components: [
      buildChannelRow('voice', '🎙️ اختر روم لوحة الفويس'),
      buildChannelRow('text',  '💬 اختر روم لوحة الكتابي'),
    ],
  };
}

function addRegionServers(client, userId, rawText, kind = 'voice') {
  const k = KINDS[kind];
  const tokens = [...new Set(String(rawText || '').split(/[\s,،;]+/).filter(Boolean))];
  const result = { added: [], existing: [], invalid: [], total: 0 };

  for (const id of tokens) {
    if (!isValidGuildId(id)) { result.invalid.push(id); continue; }
    const r = k.addStmt.run(id, userId, Date.now());
    const entry = { id, name: client.guilds.cache.get(id)?.name || null };
    (r.changes > 0 ? result.added : result.existing).push(entry);
  }
  result.total = k.listStmt.all().length;
  return result;
}

function formatAddResult(result, kind = 'voice') {
  if (result.added.length + result.existing.length + result.invalid.length === 0) return '❌ ما كتبت أي آيدي.';
  const k = KINDS[kind];
  const label = (e) => (e.name ? `**${e.name}**` : `\`${e.id}\``);
  const lines = [];
  if (result.added.length) lines.push(`✅ تمت إضافة لـ${k.regionName}: ${result.added.map(label).join('، ')}`);
  if (result.existing.length) lines.push(`ℹ️ موجودة من قبل: ${result.existing.map(label).join('، ')}`);
  if (result.invalid.length) lines.push(`❌ آيدي غلط: ${result.invalid.map((x) => `\`${x}\``).join('، ')}`);
  lines.push(`📊 المجموع بـ${k.regionName}: **${result.total}** سيرفر`);
  return lines.join('\n');
}

function buildRemoveSelect(client, kind = 'voice') {
  const rows = KINDS[kind].listStmt.all();
  if (rows.length === 0) return null;
  const shown = rows.slice(0, 25);
  const select = new StringSelectMenuBuilder()
    .setCustomId(makeId(BASE.removeSelect, kind))
    .setPlaceholder('اختر السيرفر (أو أكثر)')
    .setMinValues(1)
    .setMaxValues(shown.length)
    .addOptions(shown.map((row) => {
      const guild = account.guilds.cache.get(row.guild_id);
      const label = (guild ? guild.name : 'الحساب مو موجود بالسيرفر').slice(0, 100) || row.guild_id;
      return { label, description: row.guild_id, value: row.guild_id };
    }));
  return { select: new ActionRowBuilder().addComponents(select), hiddenCount: Math.max(0, rows.length - shown.length) };
}

function removeRegionServers(ids, kind = 'voice') {
  const k = KINDS[kind];
  let removed = 0;
  for (const id of ids) removed += k.removeStmt.run(id).changes;
  return { removed, total: k.listStmt.all().length };
}

function buildRegionListEmbed(client, kind = 'voice') {
  const k = KINDS[kind];
  const rows = k.listStmt.all();
  const embed = new EmbedBuilder()
    .setColor(config.colors.embed)
    .setTitle(`${k.emoji} سيرفرات ${k.regionName} (${rows.length})`);
  if (rows.length === 0) {
    embed.setDescription(`ماكو سيرفرات مضافة. اكتب \`${config.commandPrefix}${k.cmd.add}\`.`);
    return embed;
  }
  const MAX = 30;
  const lines = rows.slice(0, MAX).map((row, i) => {
    const guild = account.guilds.cache.get(row.guild_id);
    return guild
      ? `**${i + 1}.** ✅ ${guild.name} — \`${row.guild_id}\``
      : `**${i + 1}.** ⏳ \`${row.guild_id}\` — الحساب مو موجود`;
  });
  if (rows.length > MAX) lines.push(`… و ${rows.length - MAX} سيرفر`);
  embed.setDescription(lines.join('\n'));
  return embed;
}

async function activatePanel(client, guild, channel, kind = 'voice') {
  const k = KINDS[kind];
  if (!channel || typeof channel.send !== 'function') {
    return { ok: false, message: '❌ لازم تختار روم نصي.' };
  }
  const perms = channel.permissionsFor(guild.members.me);
  const needed = [
    [PermissionFlagsBits.ViewChannel, 'View Channel'],
    [PermissionFlagsBits.SendMessages, 'Send Messages'],
    [PermissionFlagsBits.AttachFiles, 'Attach Files'],
  ];
  const missing = needed.filter(([flag]) => !perms?.has(flag)).map(([, name]) => name);
  if (missing.length) {
    return { ok: false, message: `❌ البوت ما عنده صلاحيات بـ <#${channel.id}>: **${missing.join('، ')}**` };
  }

  let message;
  try {
    const payload = await k.buildPayload(account, { panel: true });
    message = await channel.send(payload);
  } catch (err) {
    return { ok: false, message: `❌ ما قدرت أنزل اللوحة: ${err.message}` };
  }

  const previous = stmts.getGuildConfig.get(guild.id);
  const oldChannelId = previous?.[k.panelFields.channel];
  const oldMessageId = previous?.[k.panelFields.message];
  if (oldChannelId && oldMessageId) {
    try {
      const oldChannel = await client.channels.fetch(oldChannelId);
      const oldMessage = await oldChannel.messages.fetch(oldMessageId);
      if (oldMessage.id !== message.id) await oldMessage.delete();
    } catch (_) {}
  }

  k.savePanel(guild.id, channel.id, message.id);
  return { ok: true, message: `✅ نزلت لوحة ${k.regionName} بـ <#${channel.id}>.` };
}

module.exports = {
  KINDS, BASE, ADD_INPUT_ID,
  makeId, parseId,
  buildRegionMenu, buildPanelChooser, buildChannelRow,
  addRegionServers, formatAddResult,
  buildRemoveSelect, removeRegionServers,
  buildRegionListEmbed, activatePanel,
};
