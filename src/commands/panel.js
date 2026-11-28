const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { buildPanelChooser } = require('../utils/regionActions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('panel')
    .setDescription('اختر روم الفويس وروم الكتابي — كل لوحة تتحدث تلقائيًا')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    await interaction.reply({ ...buildPanelChooser(), ephemeral: true });
  },
};
