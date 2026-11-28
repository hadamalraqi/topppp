const { SlashCommandBuilder } = require('discord.js');
const { stmts, currentMonth } = require('../database');
const { buildTopMembersEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('توب-متفاعلين')
    .setDescription('عرض توب الأعضاء المتفاعلين بالفويس بهذا السيرفر لهذا الشهر (بدون بوتات وخاملين)')
    .addIntegerOption((opt) =>
      opt.setName('العدد').setDescription('كم عضو تريد تعرض (افتراضي 10)').setMinValue(1).setMaxValue(25)
    ),

  async execute(interaction) {
    const limit = interaction.options.getInteger('العدد') || 10;
    const month = currentMonth();
    const rows = stmts.topMembersForGuild.all(interaction.guild.id, month, limit);
    const embed = buildTopMembersEmbed(interaction.guild, rows, month);
    await interaction.reply({ embeds: [embed] });
  },
};
