const config = require('./config');
const { syncEmojis } = require('./utils/emojiSync');

process.on('unhandledRejection', (err) => console.error('⚠️ unhandledRejection:', err));
process.on('uncaughtException', (err) => console.error('⚠️ uncaughtException:', err));

if (!config.token || !config.clientId) {
  console.error('❌ لازم تحط DISCORD_TOKEN و CLIENT_ID بملف .env.');
  process.exit(1);
}

/** يحاول يدخل الحساب لحد ما ينجح (إلا إذا التوكن نفسه غلط) */
async function connectAccount(startAccount, onReady) {
  if (!config.accountToken) return startAccount(); // يطبع التنبيه فقط
  for (let delay = 30000; ; delay = Math.min(delay * 2, 10 * 60 * 1000)) {
    const acc = await startAccount();
    if (acc) {
      try { onReady(acc); } catch (err) { console.error('⚠️ خطأ بتشغيل المتتبعات:', err); }
      return;
    }
    if (require('./account').account.badToken) return console.error('❌ توكن الحساب غلط، بدّله وشغّل من جديد.');
    await sleep(delay);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  // 1) الإيموجيات المخصصة أولًا (ترفع الناقص تلقائيًا) — قبل تحميل باقي الملفات حتى تنطبق على كل شي
  await syncEmojis({ token: config.token, clientId: config.clientId });

  // الخزن الدائم: نحمّل البيانات من Postgres قبل أي شي يقرأها
  for (let attempt = 1; ; attempt++) {
    try {
      await require('./pgSync').startPostgres();
      break;
    } catch (err) {
      console.error(`❌ فشل الاتصال بـ Postgres (محاولة ${attempt}/10):`, err.message);
      if (attempt >= 10) process.exit(1);
      await sleep(Math.min(attempt * 3000, 15000));
    }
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

  // أخطاء الاتصال تنطبع بس، والمكتبة تعيد الاتصال وحدها
  client.on('error', (err) => console.error('⚠️ خطأ بالبوت:', err.message));
  client.on('shardError', (err) => console.error('⚠️ خطأ باتصال البوت:', err.message));

  // إذا ديسكورد طلّع الحساب أثناء الشغل: ننبه بالكونسول وبروم تنبيهات الحماية
  const { account } = require('./account');
  const accountLost = async (reason) => {
    const text = `🚨 الحساب طلع من ديسكورد (${reason}) والعدّ متوقف. افتح الحساب بالتطبيق وشوف إذا طالب تحقق أو تغيير كلمة سر، وبعدها حدّث ACCOUNT_TOKEN وأعد التشغيل.`;
    console.error(text);
    try {
      const id = require('./utils/botSettings').getSpamLogChannelId();
      if (id) await (await client.channels.fetch(id)).send(text);
    } catch (err) {
      console.warn('⚠️ ما انرسل تنبيه الحساب:', err.message);
    }
  };
  account.on('invalidated', () => accountLost('الجلسة انلغت'));
  account.on('shardDisconnect', (event) => accountLost(`رمز ${event?.code ?? 'غير معروف'}`));

  connectAccount(startAccount, (acc) => {
    startVoiceTracker(acc, client);
    startTextTracker(acc, client); // عدّاد الكتابي من نفس الحساب؛ client (البوت الرسمي) لإرسال تنبيه السبام
  });

  for (let delay = 5000; ; delay = Math.min(delay * 2, 5 * 60 * 1000)) {
    try {
      await client.login(config.token);
      break;
    } catch (err) {
      console.error('❌ فشل تسجيل البوت:', err.message);
      if (/TokenInvalid|invalid token|disallowed intents/i.test(`${err.code} ${err.message}`)) process.exit(1);
      await sleep(delay);
    }
  }
}

main();
