const { REST, Routes } = require('discord.js');
const config = require('./config');
const commands = require('./commands');

const body = commands.map((c) => c.data.toJSON());
const rest = new REST({ version: '10' }).setToken(config.token);

(async () => {
  try {
    console.log(`⏳ جاري رفع ${body.length} أمر...`);

    if (config.testGuildId) {
      // بسيرفر تجربة: ينزل فورًا (مفيد أثناء التطوير)
      await rest.put(Routes.applicationGuildCommands(config.clientId, config.testGuildId), { body });
      console.log('✅ تم رفع الأوامر بسيرفر التجربة.');
    } else {
      // عالمي: يأخذ وكت لين ينتشر (لحد ساعة تقريبًا)
      await rest.put(Routes.applicationCommands(config.clientId), { body });
      console.log('✅ تم رفع الأوامر عالميًا.');
    }
  } catch (err) {
    console.error('❌ صار خطأ برفع الأوامر:', err);
  }
})();
