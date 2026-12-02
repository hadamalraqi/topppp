const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { stmts } = require('../database');
const { isValidGuildId, canManageRegion, NO_PERMISSION_TEXT } = require('../utils/region');
const { account } = require('../account');
const { E } = require('../utils/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('remove')
    .setDescription('إزالة سيرفر من الريجن')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('الايدي')
        .setDescription('آيدي السيرفر (إذا تتركه فاضي يشيل السيرفر الي أنت فيه)')
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!canManageRegion(interaction)) {
      await interaction.reply({ content: NO_PERMISSION_TEXT, ephemeral: true });
      return;
    }

    const guildId = (interaction.options.getString('الايدي') || interaction.guildId || '').trim();

    if (!isValidGuildId(guildId)) {
      await interaction.reply({ content: `${E('err')} الآيدي غلط. لازم يكون أرقام فقط (17 إلى 20 رقم).`, ephemeral: true });
      return;
    }

    const result = stmts.removeRegionServer.run(guildId);
    const total = stmts.listRegionServers.all().length;
    const guild = account.guilds.cache.get(guildId);
    const name = guild ? `**${guild.name}**` : `\`${guildId}\``;

    if (result.changes === 0) {
      await interaction.reply({ content: `${E('info')} ${name} مو موجود بالريجن أصلًا.`, ephemeral: true });
      return;
    }

    await interaction.reply({
      content: `${E('trash')} تمت إزالة ${name} من الريجن. (المتبقي: **${total}** سيرفر)`,
      ephemeral: true,
    });
  },
};
