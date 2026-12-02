const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { applyBlock, parseUserId } = require('../utils/blockActions');
const { canManageRegion, NO_PERMISSION_TEXT } = require('../utils/region');
const { E } = require('../utils/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('block')
    .setDescription('حجب حساب: يُنحسب خامل بالفويس + يُستثنى من المحادثين')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) => o.setName('الايدي').setDescription('آيدي العضو').setRequired(true)),

  async execute(interaction) {
    if (!canManageRegion(interaction)) {
      await interaction.reply({ content: NO_PERMISSION_TEXT, ephemeral: true });
      return;
    }
    const id = parseUserId(interaction.options.getString('الايدي'));
    if (!id) {
      await interaction.reply({ content: `${E('err')} آيدي غلط.`, ephemeral: true });
      return;
    }
    const added = applyBlock(id, interaction.user.id);
    await interaction.reply({
      content: added ? `${E('block')} تم حجب <@${id}>.` : `${E('info')} <@${id}> محجوب من قبل.`,
      ephemeral: true,
      allowedMentions: { parse: [] },
    });
  },
};
