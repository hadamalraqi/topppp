const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { stmts } = require('../database');
const { isValidGuildId, canManageRegion, NO_PERMISSION_TEXT } = require('../utils/region');
const { account } = require('../account');
const { E } = require('../utils/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('add')
    .setDescription('إضافة سيرفر للريجن (يتحسب بصورة توب الريجن)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('الايدي')
        .setDescription('آيدي السيرفر (إذا تتركه فاضي يضيف السيرفر الي أنت فيه)')
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!canManageRegion(interaction)) {
      await interaction.reply({ content: NO_PERMISSION_TEXT, ephemeral: true });
      return;
    }

    const guildId = (interaction.options.getString('الايدي') || interaction.guildId || '').trim();

    if (!isValidGuildId(guildId)) {
      await interaction.reply({
        content: `${E('err')} الآيدي غلط. لازم يكون أرقام فقط (17 إلى 20 رقم).\nمن ديسكورد: يمين على أيقونة السيرفر ← **Copy Server ID** (لازم وضع المطور مفعّل).`,
        ephemeral: true,
      });
      return;
    }

    const result = stmts.addRegionServer.run(guildId, interaction.user.id, Date.now());
    const total = stmts.listRegionServers.all().length;
    const guild = account.guilds.cache.get(guildId);

    if (result.changes === 0) {
      const name = guild ? `**${guild.name}**` : `\`${guildId}\``;
      await interaction.reply({ content: `${E('info')} ${name} موجود بالريجن من قبل. (المجموع: **${total}** سيرفر)`, ephemeral: true });
      return;
    }

    if (guild) {
      await interaction.reply({
        content: `${E('ok')} تمت إضافة **${guild.name}** للريجن. (المجموع: **${total}** سيرفر)`,
        ephemeral: true,
      });
    } else {
      await interaction.reply({
        content:
          `${E('ok')} انضاف الآيدي \`${guildId}\` للريجن. (المجموع: **${total}** سيرفر)\n` +
          `${E('warn')} بس الحساب الشخصي **مو موجود** بهذا السيرفر — الفويس ما ينحسب إلا إذا الحساب نفسه داخل السيرفر.`,
        ephemeral: true,
      });
    }
  },
};
