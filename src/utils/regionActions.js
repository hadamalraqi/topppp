const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
  PermissionFlagsBits,
} = require('discord.js');
const config = require('../config');
const { stmts } = require('../database');
const { isValidGuildId } = require('./region');
const { buildRegionBoardPayload } = require('./regionBoard');
const { buildTextRegionBoardPayload } = require('./textRegionBoard');
const { account } = require('../account');
const { REGIONS, regionGuildIds } = require('./regions');
const { E, icon, LABELS } = require('./theme');
const { parseInvite } = require('./serverLink');

const KINDS = {
  voice: {
    label: 'الفويس',
    emoji: `${E('voice')}`,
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
    emoji: `${E('text')}`,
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

// ═══════════ لوحات الريجنات: فويس/كتابي × خليجي/عراقي = 4 لوحات ═══════════
const PANEL_TYPES = {
  voice: { label: 'الفويس', emoji: E('voice'), build: buildRegionBoardPayload },
  text: { label: 'الكتابي', emoji: E('text'), build: buildTextRegionBoardPayload },
};
const PANEL_KINDS = {};
for (const [type, t] of Object.entries(PANEL_TYPES)) {
  for (const [regionKey, r] of Object.entries(REGIONS)) {
    const key = `${type}_${regionKey}`;
    PANEL_KINDS[key] = {
      key,
      type,
      region: regionKey,
      label: t.label,
      emoji: t.emoji,
      regionName: `لوحة ${t.label} — ريجن ${r.label}`,
      buildPayload: (client, opts = {}) => t.build(client, { ...opts, region: regionKey }),
    };
  }
}

// أزرار/مودال "تعيين ريجن سيرفرات"
const ASSIGN = {
  startBtn: 'region_assign_start',
  pickBtn: 'region_assign_pick',   // region_assign_pick:gulf | :iraq
  modal: 'region_assign_modal',    // region_assign_modal:gulf | :iraq
  input: 'region_assign_input',
};
const REFRESH_BTN = 'region_refresh_panels';
const LINK_INPUT_ID = 'region_assign_link';

const makeId = (base, kind) => `${base}:${kind}`;
function parseId(customId) {
  const [base, kind] = String(customId || '').split(':');
  if (!BASE_IDS.has(base)) return null;
  // أزرار إدارة السيرفرات (add/remove/list) = KINDS القديمة؛ قوائم اختيار الروم = لوحات الريجنات
  if (base === BASE.channelSelect ? !PANEL_KINDS[kind] : !KINDS[kind]) return null;
  return { base, kind };
}

function buildChannelRow(kind = 'voice_gulf', placeholderOverride = null) {
  const k = PANEL_KINDS[kind] || KINDS[kind];
  return new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId(makeId(BASE.channelSelect, kind))
      .setPlaceholder(placeholderOverride || `اختر روم لوحة ${k.label}`)
      .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
      .setMinValues(1)
      .setMaxValues(1)
  );
}

function buildButtonsRow(kind) {
  const k = KINDS[kind];
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(makeId(BASE.addBtn, kind)).setLabel(`إضافة (${k.label})`).setEmoji(icon('plus')).setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(makeId(BASE.removeBtn, kind)).setLabel(`إزالة (${k.label})`).setEmoji(icon('minus')).setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(makeId(BASE.listBtn, kind)).setLabel(`عرض (${k.label})`).setEmoji(icon('list')).setStyle(ButtonStyle.Secondary)
  );
}

function buildRegionMenu(kind = 'voice') {
  const k = KINDS[kind];
  const embed = new EmbedBuilder()
    .setColor(config.colors.embed)
    .setTitle(`${E('settings')} إدارة ${k.regionName}`)
    .setDescription(
      [
        `${k.emoji} **ريجن ${k.label}**`,
        '',
        `${E('plus')} **إضافة** — حط آيدي سيرفر`,
        `${E('minus')} **إزالة** — اختار من المضافين`,
        `${E('list')} **عرض** — السيرفرات المضافة`,
        `${E('pin')} لوحات الريجنات (خليجي/عراقي) تفعّلها من \`/panel\``,
      ].join('\n')
    );
  return {
    embeds: [embed],
    components: [buildButtonsRow(kind)],
  };
}

/**
 * رسالة /panel: 4 قوائم (فويس + كتابي لكل ريجن) + زر تعيين ريجن السيرفرات.
 */
function buildPanelChooser() {
  const sec = config.panelRefreshSeconds;
  const g = REGIONS.gulf;
  const i = REGIONS.iraq;
  const embed = new EmbedBuilder()
    .setColor(config.colors.embed)
    .setTitle(`${E('pin')} تفعيل اللوحات`)
    .setDescription(
      [
        `اختر روم كل لوحة — كل لوحة تنزل بالروم الي تحدده وتتحدث كل **${sec}** ثانية.`,
        '',
        `${g.emoji} **ريجن ${g.label}:** ${E('voice')} فويس • ${E('text')} كتابي`,
        `${i.emoji} **ريجن ${i.label}:** ${E('voice')} فويس • ${E('text')} كتابي`,
        '',
        `${E('globe')} **${LABELS.assignRegion}:**` + ' حط آيدي سيرفر واختار خليجي أو عراقي، وينتقل للوحات ذاك الريجن.',
        `${E('refresh')} **${LABELS.refreshPanels}:** يحدّث كل اللوحات الحالية فورًا بدون ما تنزلها من جديد.`,
        `${E('trash')} **إزالة سيرفر:** يوقف مراقبته ويشيله من اللوحات.`,
        `${E('plus')} **زيادة أرقام سيرفر:** إضافة على متفاعلين الفويس، وتبين باللوحة إنها يدوية.`,
      ].join('\n')
    );
  const label = (kind) => {
    const k = PANEL_KINDS[kind];
    const r = REGIONS[k.region];
    // الـ placeholder نص عادي فقط (ديسكورد ما يعرض إيموجي مخصص بداخله)
    return `لوحة ${k.label} — ${r.label}`;
  };
  return {
    embeds: [embed],
    components: [
      buildChannelRow('voice_gulf', label('voice_gulf')),
      buildChannelRow('text_gulf', label('text_gulf')),
      buildChannelRow('voice_iraq', label('voice_iraq')),
      buildChannelRow('text_iraq', label('text_iraq')),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(ASSIGN.startBtn).setLabel(LABELS.assignRegion).setEmoji(icon('globe')).setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(REFRESH_BTN).setLabel(LABELS.refreshPanels).setEmoji(icon('refresh')).setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('cfg_open').setLabel('البلاغات والحماية').setEmoji(icon('settings')).setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('srv_remove').setLabel('إزالة سيرفر').setEmoji(icon('trash')).setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('srv_boost').setLabel('زيادة أرقام سيرفر').setEmoji(icon('plus')).setStyle(ButtonStyle.Secondary)
      ),
    ],
  };
}

// ═══════════ تعيين ريجن السيرفرات ═══════════

/** الخطوة 1: اختيار الريجن (خليجي / عراقي) */
function buildAssignPicker() {
  const g = REGIONS.gulf;
  const i = REGIONS.iraq;
  return {
    content: `${E('globe')} **${LABELS.assignRegion}** — اختر الريجن، بعدها تكتب آيدي السيرفر:`,
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(makeId(ASSIGN.pickBtn, 'gulf')).setLabel(`ريجن ${g.label}`).setEmoji(g.icon).setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(makeId(ASSIGN.pickBtn, 'iraq')).setLabel(`ريجن ${i.label}`).setEmoji(i.icon).setStyle(ButtonStyle.Success)
      ),
    ],
  };
}

/** الخطوة 2: نافذة كتابة آيدي السيرفر (أو أكثر) */
function buildAssignModal(region) {
  const r = REGIONS[region];
  const modal = new ModalBuilder().setCustomId(makeId(ASSIGN.modal, region)).setTitle(`تعيين سيرفر لريجن ${r.label}`);
  const input = new TextInputBuilder()
    .setCustomId(ASSIGN.input)
    .setLabel('آيدي السيرفر (أو أكثر)')
    .setPlaceholder('123456789012345678')
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(true);
  const link = new TextInputBuilder()
    .setCustomId(LINK_INPUT_ID)
    .setLabel('رابط السيرفر (اختياري، لسيرفر واحد)')
    .setPlaceholder('discord.gg/xxxx')
    .setStyle(TextInputStyle.Short)
    .setRequired(false);
  modal.addComponents(new ActionRowBuilder().addComponents(input), new ActionRowBuilder().addComponents(link));
  return modal;
}

/** يعيّن السيرفرات للريجن. لو السيرفر كان بالريجن الثاني ينتقل منه. */
function assignServersToRegion(userId, rawText, region, rawLink = '') {
  const tokens = [...new Set(String(rawText || '').split(/[\s,،;]+/).filter(Boolean))];
  const result = { assigned: [], moved: [], same: [], invalid: [], notInAccount: [] };
  for (const id of tokens) {
    if (!isValidGuildId(id)) { result.invalid.push(id); continue; }
    const prev = stmts.getServerRegion.get(id);
    const entry = { id, name: account.guilds.cache.get(id)?.name || null, from: prev?.region || null };
    if (!account.guilds.cache.get(id)) result.notInAccount.push(entry);
    if (prev && prev.region === region) { result.same.push(entry); continue; }
    stmts.setServerRegion.run({ guild_id: id, region, set_by: userId, set_at: Date.now() });
    (prev ? result.moved : result.assigned).push(entry);
  }
  result.total = regionGuildIds(region).length;
  if (String(rawLink).trim()) {
    const url = parseInvite(rawLink);
    const ids = tokens.filter(isValidGuildId);
    if (url && ids.length === 1) { stmts.setServerLink.run(ids[0], url); result.link = 'saved'; }
    else result.link = 'rejected';
  }
  return result;
}

function formatAssignResult(result, region) {
  const r = REGIONS[region];
  if (result.assigned.length + result.moved.length + result.same.length + result.invalid.length === 0) {
    return `${E('err')} ما كتبت أي آيدي.`;
  }
  const label = (e) => (e.name ? `**${e.name}**` : `\`${e.id}\``);
  const lines = [];
  if (result.assigned.length) lines.push(`${E('ok')} انعيّنت لريجن ${r.label}: ${result.assigned.map(label).join('، ')}`);
  if (result.moved.length) {
    lines.push(`${E('move')} انتقلت لريجن ${r.label}: ${result.moved.map((e) => `${label(e)} (من ${REGIONS[e.from]?.label || e.from})`).join('، ')}`);
  }
  if (result.same.length) lines.push(`${E('info')} كانت بريجن ${r.label} من قبل: ${result.same.map(label).join('، ')}`);
  if (result.invalid.length) lines.push(`${E('err')} آيدي غلط: ${result.invalid.map((x) => `\`${x}\``).join('، ')}`);
  if (result.notInAccount.length) {
    lines.push(`${E('warn')} الحساب الشخصي مو موجود بهذي السيرفرات (ما تطلع باللوحة إلا إذا الحساب داخلها): ${result.notInAccount.map(label).join('، ')}`);
  }
  if (result.link === 'saved') lines.push(`${E('ok')} انحفظ رابط السيرفر.`);
  if (result.link === 'rejected') lines.push(`${E('warn')} الرابط ما انحفظ: لازم يكون discord.gg/… ومع آيدي سيرفر واحد فقط.`);
  lines.push(`${E('stats')} سيرفرات ريجن ${r.label}: **${result.total}**`);
  return lines.join('\n');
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
  if (result.added.length + result.existing.length + result.invalid.length === 0) return `${E('err')} ما كتبت أي آيدي.`;
  const k = KINDS[kind];
  const label = (e) => (e.name ? `**${e.name}**` : `\`${e.id}\``);
  const lines = [];
  if (result.added.length) lines.push(`${E('ok')} تمت إضافة لـ${k.regionName}: ${result.added.map(label).join('، ')}`);
  if (result.existing.length) lines.push(`${E('info')} موجودة من قبل: ${result.existing.map(label).join('، ')}`);
  if (result.invalid.length) lines.push(`${E('err')} آيدي غلط: ${result.invalid.map((x) => `\`${x}\``).join('، ')}`);
  lines.push(`${E('stats')} المجموع بـ${k.regionName}: **${result.total}** سيرفر`);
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
      ? `**${i + 1}.** ${E('ok')} ${guild.name} — \`${row.guild_id}\``
      : `**${i + 1}.** ${E('hourglass')} \`${row.guild_id}\` — الحساب مو موجود`;
  });
  if (rows.length > MAX) lines.push(`… و ${rows.length - MAX} سيرفر`);
  embed.setDescription(lines.join('\n'));
  return embed;
}

async function activatePanel(client, guild, channel, kind = 'voice_gulf') {
  const k = PANEL_KINDS[kind];
  if (!k) return { ok: false, message: `${E('err')} نوع لوحة غير معروف.` };
  if (!channel || typeof channel.send !== 'function') {
    return { ok: false, message: `${E('err')} لازم تختار روم نصي.` };
  }
  const perms = channel.permissionsFor(guild.members.me);
  const needed = [
    [PermissionFlagsBits.ViewChannel, 'View Channel'],
    [PermissionFlagsBits.SendMessages, 'Send Messages'],
    [PermissionFlagsBits.AttachFiles, 'Attach Files'],
  ];
  const missing = needed.filter(([flag]) => !perms?.has(flag)).map(([, name]) => name);
  if (missing.length) {
    return { ok: false, message: `${E('err')} البوت ما عنده صلاحيات بـ <#${channel.id}>: **${missing.join('، ')}**` };
  }

  if (!account.isReady()) return { ok: false, message: `${E('hourglass')} الحساب بعده ديتصل، جرّب بعد دقيقة.` };

  let message;
  try {
    const payload = await k.buildPayload(account, { panel: true });
    message = await channel.send(payload);
  } catch (err) {
    return { ok: false, message: `${E('err')} ما قدرت أنزل اللوحة: ${err.message}` };
  }

  // نحذف اللوحة القديمة من نفس النوع (نفس الريجن) إذا موجودة
  const previous = stmts.getRegionPanel.get(guild.id, kind);
  if (previous?.channel_id && previous?.message_id) {
    try {
      const oldChannel = await client.channels.fetch(previous.channel_id);
      const oldMessage = await oldChannel.messages.fetch(previous.message_id);
      if (oldMessage.id !== message.id) await oldMessage.delete();
    } catch (_) {}
  }

  stmts.saveRegionPanel.run({ guild_id: guild.id, kind, channel_id: channel.id, message_id: message.id });

  let text = `${E('ok')} نزلت ${k.regionName} بـ <#${channel.id}>.`;
  if (regionGuildIds(k.region).length === 0) {
    text += `\n${E('warn')} ماكو سيرفرات معيّنة لريجن ${REGIONS[k.region].label} بعد — استخدم زر **${E('globe')} تعيين ريجن سيرفرات**.`;
  }
  return { ok: true, message: text };
}

module.exports = {
  KINDS, PANEL_KINDS, BASE, ASSIGN, REFRESH_BTN, ADD_INPUT_ID, LINK_INPUT_ID,
  makeId, parseId,
  buildRegionMenu, buildPanelChooser, buildChannelRow,
  buildAssignPicker, buildAssignModal, assignServersToRegion, formatAssignResult,
  addRegionServers, formatAddResult,
  buildRemoveSelect, removeRegionServers,
  buildRegionListEmbed, activatePanel,
};
