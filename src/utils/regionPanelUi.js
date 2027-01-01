/**
 * عناصر التفاعل تحت لوحات الريجنات (خليجي/عراقي، فويس/كتابي):
 *  - قائمة اختيار سيرفر → رسالة مخفية بأعلى 10 تفاعل بالسيرفر.
 *      فويس: أول المصنفين بس (نفس سيرفرات الصورة) | كتابي: أعلى 10 سيرفرات.
 *  - 🔎 بحث عن عضو  - 🏅 توب الشهر (أعلى 10 بالريجن كله)  - ⭐ توب الأعضاء (أعلى 10 بالسيرفر).
 */
const {
  ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder,
} = require('discord.js');
const config = require('../config');
const { db, stmts, currentMonth } = require('../database');
const { REGIONS, isRegion, regionGuildIds } = require('./regions');
const { parseUserId } = require('./blockActions');
const { account } = require('../account');
const { E, icon, LABELS } = require('./theme');
const { isVoiceToken, snapshotGuild } = require('../voiceTracker');
const { activeTalkersNow } = require('../textTracker');
const { serverLink } = require('./serverLink');
const { reportRow } = require('./reports');

const ID = {
  select: 'rb_select',
  search: 'rb_search',
  month: 'rb_month',
  members: 'rb_members',
  searchModal: 'rb_search_modal',
  searchInput: 'rb_search_input',
};
const RB_BASES = new Set([ID.select, ID.search, ID.month, ID.members, ID.searchModal]);

const RANK = Array.from({ length: 10 }, (_, i) => E(`r${i + 1}`));
const MONTHS_AR = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const monthName = () => MONTHS_AR[Number(currentMonth().split('-')[1]) - 1] || currentMonth();
const nf = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');
const hours = (min) => `${((Number(min) || 0) / 60).toFixed(1)}`;
const gName = (id) => account.guilds.cache.get(id)?.name || id;

const makeId = (base, kind) => `${base}:${kind}`;
function parseKind(kind) {
  const [type, region] = String(kind || '').split('_');
  if (!['voice', 'text'].includes(type) || !isRegion(region)) return null;
  return { type, region };
}

/** يبني صفوف (قائمة السيرفرات + الأزرار) تحت اللوحة. entries = سيرفرات القائمة بالترتيب. */
function buildPanelComponents(type, region, entries) {
  const kind = `${type}_${region}`;
  const rows = [];

  if (entries.length > 0) {
    const select = new StringSelectMenuBuilder()
      .setCustomId(makeId(ID.select, kind))
      .setPlaceholder(LABELS.serverSelect)
      .addOptions(entries.slice(0, 25).map((e, i) => ({
        label: `${i + 1}. ${e.name}`.slice(0, 100),
        emoji: icon(i === 0 ? 'crown' : 'star'),
        description: (type === 'voice' ? `متفاعلين: ${nf(e.real)}${e.bonus ? ` (منها ${nf(e.bonus)} يدوي)` : ''}` : `رسائل الشهر: ${nf(e.month)}`).slice(0, 100),
        value: e.id,
      })));
    rows.push(new ActionRowBuilder().addComponents(select));
  }

  rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(makeId(ID.search, kind)).setLabel(LABELS.searchMember).setEmoji(icon('search')).setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(makeId(ID.month, kind)).setLabel(LABELS.monthTop(monthName())).setEmoji(icon('trophy')).setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(makeId(ID.members, kind)).setLabel(LABELS.serverTop).setEmoji(icon('star')).setStyle(ButtonStyle.Secondary)
  ));
  return rows;
}

// ───────────────────────── استعلامات ─────────────────────────

const NOT_BLOCKED = `user_id NOT IN (SELECT user_id FROM blocked_users)`;

function topMembersInGuild(type, guildId, limit = 10) {
  const month = currentMonth();
  return type === 'voice'
    ? db.prepare(`SELECT user_id, minutes AS value FROM member_stats WHERE guild_id = ? AND month = ? AND ${NOT_BLOCKED} ORDER BY minutes DESC LIMIT ?`).all(guildId, month, limit)
    : db.prepare(`SELECT user_id, messages AS value FROM text_member_stats WHERE guild_id = ? AND month = ? AND ${NOT_BLOCKED} ORDER BY messages DESC LIMIT ?`).all(guildId, month, limit);
}

function topMembersInRegion(type, region, limit = 10) {
  const ids = regionGuildIds(region);
  if (ids.length === 0) return [];
  const month = currentMonth();
  const marks = ids.map(() => '?').join(',');
  return type === 'voice'
    ? db.prepare(`SELECT user_id, SUM(minutes) AS value FROM member_stats WHERE month = ? AND guild_id IN (${marks}) AND ${NOT_BLOCKED} GROUP BY user_id ORDER BY value DESC LIMIT ?`).all(month, ...ids, limit)
    : db.prepare(`SELECT user_id, SUM(messages) AS value FROM text_member_stats WHERE month = ? AND guild_id IN (${marks}) AND ${NOT_BLOCKED} GROUP BY user_id ORDER BY value DESC LIMIT ?`).all(month, ...ids, limit);
}

function memberRows(type, region, userId) {
  const ids = regionGuildIds(region);
  if (ids.length === 0) return [];
  const month = currentMonth();
  const marks = ids.map(() => '?').join(',');
  return type === 'voice'
    ? db.prepare(`SELECT guild_id, minutes AS value FROM member_stats WHERE user_id = ? AND month = ? AND guild_id IN (${marks}) AND minutes > 0 ORDER BY minutes DESC`).all(userId, month, ...ids)
    : db.prepare(`SELECT guild_id, messages AS value FROM text_member_stats WHERE user_id = ? AND month = ? AND guild_id IN (${marks}) AND messages > 0 ORDER BY messages DESC`).all(userId, month, ...ids);
}

const fmtValue = (type, v) => (type === 'voice' ? `**${hours(v)}** ساعة` : `**${nf(v)}** رسالة`);
const lines = (type, rows) => rows.map((r, i) => `${RANK[i] || `#${i + 1}`} <@${r.user_id}> — ${fmtValue(type, r.value)}`).join('\n');

function baseEmbed(title) {
  return new EmbedBuilder().setColor(config.colors.embed).setTitle(title).setFooter({ text: `${currentMonth()} • يُصفّر مع بداية كل شهر` });
}

// ───────────────────────── المعالجة ─────────────────────────

/** يرجع true إذا التفاعل يخص أزرار/قوائم لوحات الريجن وتمت معالجته. */
async function handleRegionPanelInteraction(interaction) {
  const [base, kind] = String(interaction.customId || '').split(':');
  if (!RB_BASES.has(base)) return false;
  const parsed = parseKind(kind);
  if (!parsed) return false;
  const { type, region } = parsed;
  const r = REGIONS[region];
  const typeLabel = type === 'voice' ? 'الفويس' : 'الكتابي';
  const tail = type === 'voice' ? 'ساعة' : 'رسالة';

  // ── اختيار سيرفر من القائمة ──
  if (interaction.isStringSelectMenu() && base === ID.select) {
    const guildId = interaction.values[0];
    if (stmts.getServerRegion.get(guildId)?.region !== region) {
      await interaction.reply({ content: `${E('err')} هذا السيرفر مو من ريجن ${r.label}.`, ephemeral: true });
      return true;
    }
    const month = currentMonth();
    const rows = topMembersInGuild(type, guildId, 25)
      .filter((x) => type !== 'voice' || !isVoiceToken(guildId, x.user_id)).slice(0, 10);
    const embed = baseEmbed(`${E(type)} أعلى 10 تفاعل ${typeLabel} — ${gName(guildId)}`);
    embed.setDescription(rows.length ? lines(type, rows) : 'ماكو بيانات كافية لهذا الشهر لحد الآن.');
    const guild = account.guilds.cache.get(guildId);
    const field = (name, value) => ({ name, value: `**${value}**`, inline: true });
    const members = guild ? nf(guild.memberCount) : '—';
    if (type === 'voice') {
      // أرقام لحظية من رومات الفويس
      const live = guild ? snapshotGuild(guild, stmts.getGuildConfig.get(guildId) || {}) : null;
      const total = stmts.getGuildStats.get(guildId, month)?.person_minutes || 0;
      const bonus = stmts.getServerBonus.get(guildId)?.amount || 0;
      embed.addFields(
        field('الوهمي (بوتات بالفويس)', live ? nf(live.bots) : '—'),
        field('الخاملين', live ? nf(live.idle) : '—'),
        field('العدد الآن بالفويس', live ? nf(live.beforeScreening) : '—'),
        field('المتفاعلين الآن', live ? nf(live.realInteractors) : '—'),
        field('مجموع أعضاء السيرفر', members),
        ...(bonus ? [field('إضافة يدوية باللوحة', `+${nf(bonus)}`)] : []),
        { name: 'مجموع الفويس الكامل بالسيرفر', value: `**${hours(total)}** ${tail} هذا الشهر`, inline: false }
      );
    } else {
      const stats = stmts.getTextStats.get(guildId, month);
      const total = stats?.messages_month || 0;
      const silent = guild ? nf(Math.max(0, guild.memberCount - (stats?.unique_talkers || 0))) : '—';
      embed.addFields(
        field('رسائل البوتات (هذا الشهر)', nf(stmts.getBotMessages.get(guildId, month)?.messages)),
        field('الخاملين (ما كتبوا هذا الشهر)', silent),
        field('المتفاعلين الآن (آخر 5 دقايق)', nf(activeTalkersNow(guildId))),
        field('مجموع أعضاء السيرفر', members),
        { name: 'مجموع الرسائل الكامل بالسيرفر', value: `**${nf(total)}** ${tail} هذا الشهر`, inline: false }
      );
    }
    const row = reportRow(kind, guildId);
    const url = serverLink(guildId, guild);
    if (url) row.addComponents(new ButtonBuilder().setLabel('رابط السيرفر').setStyle(ButtonStyle.Link).setURL(url));
    await interaction.reply({ embeds: [embed], components: [row], ephemeral: true, allowedMentions: { parse: [] } });
    return true;
  }

  // ── 🔎 بحث عن عضو ──
  if (interaction.isButton() && base === ID.search) {
    const modal = new ModalBuilder().setCustomId(makeId(ID.searchModal, kind)).setTitle('بحث عن عضو');
    modal.addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId(ID.searchInput).setLabel('آيدي العضو').setPlaceholder('123456789012345678').setStyle(TextInputStyle.Short).setRequired(true)
    ));
    await interaction.showModal(modal);
    return true;
  }
  if (interaction.isModalSubmit() && base === ID.searchModal) {
    const userId = parseUserId(interaction.fields.getTextInputValue(ID.searchInput));
    if (!userId) {
      await interaction.reply({ content: `${E('err')} اكتب آيدي صحيح (أرقام).`, ephemeral: true });
      return true;
    }
    const rows = memberRows(type, region, userId);
    const total = rows.reduce((a, x) => a + x.value, 0);
    const embed = baseEmbed(`${E('search')} ${userId} — ${typeLabel} (${r.emoji} ${r.label})`);
    embed.setDescription(
      rows.length
        ? `<@${userId}> — المجموع: ${fmtValue(type, total)}\n\n` +
          rows.slice(0, 10).map((x, i) => `${RANK[i] || `#${i + 1}`} ${gName(x.guild_id)} — ${fmtValue(type, x.value)}`).join('\n')
        : `<@${userId}> ما عنده تفاعل ${typeLabel} هذا الشهر بسيرفرات ريجن ${r.label}.`
    );
    await interaction.reply({ embeds: [embed], ephemeral: true, allowedMentions: { parse: [] } });
    return true;
  }

  // ── 🏅 توب الشهر: أعلى 10 بالريجن كله ──
  if (interaction.isButton() && base === ID.month) {
    const rows = topMembersInRegion(type, region, 10);
    const embed = baseEmbed(`${E('trophy')} ${LABELS.monthTop(monthName())} — ${typeLabel} ${r.emoji} ريجن ${r.label}`);
    embed.setDescription(rows.length ? lines(type, rows) : 'ماكو بيانات كافية لهذا الشهر لحد الآن.');
    await interaction.reply({ embeds: [embed], ephemeral: true, allowedMentions: { parse: [] } });
    return true;
  }

  // ── ⭐ توب الأعضاء: أعلى 10 بالسيرفر الي انضغط فيه الزر ──
  if (interaction.isButton() && base === ID.members) {
    const gid = interaction.guildId;
    const rows = gid ? topMembersInGuild(type, gid, 10) : [];
    const embed = baseEmbed(`${E('star')} ${LABELS.serverTop} ${typeLabel} — ${interaction.guild?.name || ''}`);
    embed.setDescription(rows.length ? lines(type, rows) : 'ماكو بيانات كافية لهذا السيرفر لهذا الشهر.');
    await interaction.reply({ embeds: [embed], ephemeral: true, allowedMentions: { parse: [] } });
    return true;
  }
  return false;
}

module.exports = { buildPanelComponents, handleRegionPanelInteraction, RB_BASES };
