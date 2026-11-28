const { SlashCommandBuilder } = require('discord.js');
const { buildTextRegionBoardPayload } = require('../utils/textRegionBoard');
const { account } = require('../account');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('توب-كتابي')
    .setDescription('صورة ترتيب أفضل السيرفرات حسب التفاعل الكتابي لهذا الشهر'),

  async execute(interaction) {
    await interaction.deferReply();
    const payload = await buildTextRegionBoardPayload(account);
    await interaction.editReply(payload);
  },
};
