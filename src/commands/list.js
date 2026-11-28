const { SlashCommandBuilder } = require('discord.js');
const { buildRegionListEmbed } = require('../utils/regionActions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('list')
    .setDescription('عرض السيرفرات المضافة للريجن')
    .setDMPermission(false),

  async execute(interaction) {
    await interaction.reply({ embeds: [buildRegionListEmbed(interaction.client)], ephemeral: true });
  },
};
