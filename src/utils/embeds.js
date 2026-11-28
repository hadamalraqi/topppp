const { EmbedBuilder } = require('discord.js');
const config = require('../config');

const RANK_EMOJI = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

function fmt(n) {
  const num = Number(n) || 0;
  if (num >= 1000) return `${(num / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return Math.round(num).toString();
}

function buildTopServersEmbed(client, rows, month) {
  const embed = new EmbedBuilder()
    .setColor(config.colors.embed)
    .setTitle('⭐ توب السيرفرات هذا الشهر')
    .setFooter({ text: `الشهر: ${month} • يُصفّر مع بداية كل شهر` })
    .setTimestamp();

  if (rows.length === 0) {
    embed.setDescription('ما زال ماكو بيانات كافية لهذا الشهر.');
    return embed;
  }

  const lines = rows.map((row, i) => {
    const guild = client.guilds.cache.get(row.guild_id);
    const name = guild ? guild.name : row.guild_id;
    const hours = (row.person_minutes / 60).toFixed(1);
    const avgInteractors =
      row.active_minutes > 0 ? (row.person_minutes / row.active_minutes).toFixed(1) : '0';

    return (
      `${RANK_EMOJI[i] || `#${i + 1}`} **${name}**\n` +
      `> 🔴 قبل الفحص: **${fmt(row.before_screening_minutes / (config_minutesPerTick()))}** ` +
      `• 🔵 بوتات: **${fmt(row.bot_minutes / config_minutesPerTick())}** ` +
      `• 🟡 خاملين: **${fmt(row.idle_minutes / config_minutesPerTick())}**\n` +
      `> 🟢 متفاعلين حقيقيين (متوسط): **${avgInteractors}** • الذروة: **${row.peak_concurrent}** ` +
      `• ساعات تفاعل: **${hours}س**`
    );
  });

  embed.setDescription(lines.join('\n\n'));
  return embed;
}

function config_minutesPerTick() {
  return config.tickIntervalSeconds / 60;
}

function buildTopMembersEmbed(guild, rows, month) {
  const embed = new EmbedBuilder()
    .setColor(config.colors.embed)
    .setTitle(`⭐ توب المتفاعلين بالفويس - ${guild.name}`)
    .setFooter({ text: `الشهر: ${month} • يُصفّر مع بداية كل شهر` })
    .setTimestamp();

  if (rows.length === 0) {
    embed.setDescription('ما زال ماكو بيانات كافية لهذا الشهر.');
    return embed;
  }

  const lines = rows.map((row, i) => {
    const hours = (row.minutes / 60).toFixed(1);
    return `${RANK_EMOJI[i] || `#${i + 1}`} <@${row.user_id}> — **${hours}** ساعة تفاعل`;
  });

  embed.setDescription(lines.join('\n'));
  return embed;
}

function buildEmptyRegionEmbed(kind = 'voice') {
  const p = config.commandPrefix;
  return new EmbedBuilder()
    .setColor(config.colors.embed)
    .setTitle('🌐 ماكو سيرفرات متاحة')
    .setDescription('البوت غير موجود بأي سيرفر حاليًا.');
}

function buildLegendLine() {
  return (
    '🔴 قبل الفحص  •  🔵 البوتات بالرومات الصوتية  •  ' +
    '🟡 الحسابات الخاملة (المدفونة)  •  🟢 العدد بعد الفحص'
  );
}

module.exports = {
  buildTopServersEmbed,
  buildTopMembersEmbed,
  buildEmptyRegionEmbed,
  buildLegendLine,
  fmt,
};
