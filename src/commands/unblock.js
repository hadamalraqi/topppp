const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { stmts } = require('../database');
const { canManageRegion, NO_PERMISSION_TEXT } = require('../utils/region');
const { E } = require('../utils/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unblock')
    .setDescription('إلغاء حجب حساب')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) => o.setName('الايدي').setDescription('آيدي العضو').setRequired(true)),

  async execute(interaction) {
    if (!canManageRegion(interaction)) {
      await interaction.reply({ content: NO_PERMISSION_TEXT, ephemeral: true });
      return;
    }
    const id = interaction.options.getString('الايدي').trim();
    const r = stmts.removeBlockedUser.run(id);
    await interaction.reply({
      content: r.changes > 0 ? `${E('ok')} تم إلغاء حجب <@${id}>.` : `${E('info')} <@${id}> مو محجوب أصلًا.`,
      ephemeral: true,
    });
  },
};
