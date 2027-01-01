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
    await interaction.deferReply({ ephemeral: true }); // جلب الأسماء ممكن ياخذ أكثر من 3 ثواني
    const built = await buildBlockedSelect(interaction.client);
    if (!built) {
      await interaction.editReply({ content: `${E('info')} ماكو أحد محجوب.` });
      return;
    }
    await interaction.editReply(built);
  },
};
