const config = require('./config');
const { syncEmojis } = require('./utils/emojiSync');

process.on('unhandledRejection', (err) => console.error('⚠️ unhandledRejection:', err));
process.on('uncaughtException', (err) => console.error('⚠️ uncaughtException:', err));

if (!config.token || !config.clientId) {
  console.error('❌ لازم تحط DISCORD_TOKEN و CLIENT_ID بملف .env.');
  process.exit(1);
}

async function main() {
  // 1) الإيموجيات المخصصة أولًا (ترفع الناقص تلقائيًا) — قبل تحميل باقي الملفات حتى تنطبق على كل شي
  await syncEmojis({ token: config.token, clientId: config.clientId });

  // الخزن الدائم: نحمّل البيانات من Postgres قبل أي شي يقرأها
  try {
    await require('./pgSync').startPostgres();
  } catch (err) {
    console.error('❌ فشل الاتصال بـ Postgres:', err.message);
    process.exit(1);
  }

  // 2) بعدها نحمّل البوت
  const { Client, GatewayIntentBits, Collection } = require('discord.js');
  const commands = require('./commands');
  const readyEvent = require('./events/ready');
  const interactionCreateEvent = require('./events/interactionCreate');
  const messageCreateEvent = require('./events/messageCreate');
  const { startVoiceTracker } = require('./voiceTracker');
  const { startAccount } = require('./account');
  const { startTextTracker } = require('./textTracker');

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildVoiceStates,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
  });
  client.commands = new Collection();
  for (const command of commands) client.commands.set(command.data.name, command);

  client.once(readyEvent.name, (c) => readyEvent.execute(c));
  client.on(interactionCreateEvent.name, (i) => interactionCreateEvent.execute(i));
  client.on(messageCreateEvent.name, (m) => messageCreateEvent.execute(m));

  startAccount()
    .then((acc) => {
      try {
        startVoiceTracker(acc, client);
        startTextTracker(acc, client); // عدّاد الكتابي من نفس الحساب؛ client (البوت الرسمي) لإرسال تنبيه السبام
      } catch (err) {
        console.error('⚠️ خطأ بتشغيل المتتبعات:', err);
      }
    })
    .catch((err) => console.error('❌ فشل تشغيل الحساب:', err));

  client.login(config.token).catch((err) => {
    console.error('❌ فشل تسجيل البوت:', err.message);
    process.exit(1);
  });
}

main();
