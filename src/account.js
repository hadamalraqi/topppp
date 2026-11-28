// حسابك الشخصي — هو اللي يحسب الفويس بكل السيرفرات الي أنت داخلها.
// البوت الرسمي يبقى للوحات والأوامر فقط، والحساب هو مصدر البيانات.
const { Client } = require('discord.js-selfbot-v13');
const config = require('./config');

const account = new Client({ checkUpdate: false });

let resolveReady;
const readyPromise = new Promise((resolve) => { resolveReady = resolve; });

let announced = false;
const onReady = () => {
  if (announced) return; // بعض النسخ ترسل الحدث مرتين
  announced = true;
  console.log(`🔑 الحساب متصل: ${account.user.tag}`);
  console.log(`📡 الحساب موجود بـ ${account.guilds.cache.size} سيرفر — كلها بتنحسب`);
  resolveReady(account);
};
// discord.js-selfbot-v13 v3 غيّر اسم الحدث لـ clientReady — نسمع الاثنين
account.on('clientReady', onReady);
account.on('ready', onReady);

account.on('disconnected', () => console.warn('⚠️ الحساب انقطع عن ديسكورد، بنحاول أعادة الاتصال تلقائيًا.'));
account.on('error', (err) => console.error('⚠️ خطأ بالحساب:', err.message));

/** يدخل بالحساب، ينتظر جاهزيته، ويرجع العميل */
async function startAccount() {
  if (!config.accountToken) {
    throw new Error('ACCOUNT_TOKEN فاضي بملف .env — هذا التوكن هو اللي يحسب الفويس بكل سيرفراتك.');
  }
  await account.login(config.accountToken);
  return await readyPromise;
}

module.exports = { account, startAccount };
