const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { canManageRegion, NO_PERMISSION_TEXT } = require('../utils/region');
const { buildBlockedSelect } = require('../utils/blockActions');
const { E } = require('../utils/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('listblock')
    .setDescription('قائمة المحجوبين — اختر واحد لإلغاء حجبه')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    if (!canManageRegion(interaction)) {
      await interaction.reply({ content: NO_PERMISSION_TEXT, ephemeral: true });
      return;
    }
    const built = await buildBlockedSelect(interaction.client);
    if (!built) {
      await interaction.reply({ content: `${E('info')} ماكو أحد محجوب.`, ephemeral: true });
      return;
    }
    await interaction.reply({ ...built, ephemeral: true });
  },
};
