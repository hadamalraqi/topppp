const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { stmts, currentMonth } = require('../database');
const config = require('../config');
const { E } = require('../utils/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('بحث-عضو')
    .setDescription('عرض ساعات تفاعل عضو معين بالفويس لهذا الشهر')
    .addUserOption((opt) => opt.setName('العضو').setDescription('العضو المطلوب').setRequired(true)),

  async execute(interaction) {
    const user = interaction.options.getUser('العضو');
    const month = currentMonth();
    const row = stmts.getMember.get(interaction.guild.id, user.id, month);
    const minutes = row ? row.minutes : 0;
    const hours = (minutes / 60).toFixed(1);

    // ترتيب العضو داخل توب السيرفر
    const all = stmts.topMembersForGuild.all(interaction.guild.id, month, 10000);
    const rank = all.findIndex((r) => r.user_id === user.id) + 1;

    const embed = new EmbedBuilder()
      .setColor(config.colors.embed)
      .setTitle(`${E('stats')} إحصائيات ${user.username}`)
      .setThumbnail(user.displayAvatarURL())
      .addFields(
        { name: 'ساعات التفاعل هذا الشهر', value: `${hours} ساعة`, inline: true },
        { name: 'الترتيب بالسيرفر', value: rank > 0 ? `#${rank}` : 'لا يوجد بيانات بعد', inline: true }
      )
      .setFooter({ text: `الشهر: ${month}` });

    await interaction.reply({ embeds: [embed] });
  },
};
