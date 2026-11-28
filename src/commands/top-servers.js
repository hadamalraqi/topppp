const { SlashCommandBuilder } = require('discord.js');
const { buildRegionBoardPayload } = require('../utils/regionBoard');
const { account } = require('../account');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('توب-سيرفرات')
    .setDescription('صورة ترتيب أفضل 5 سيرفرات بالريجن حسب التفاعل الحقيقي بالفويس لهذا الشهر'),

  async execute(interaction) {
    // رسم الصورة + تحميل الأيقونات ممكن ياخذ أكثر من ثانية، فنأجل الرد أول
    await interaction.deferReply();
    const payload = await buildRegionBoardPayload(account);
    await interaction.editReply(payload);
  },
};
