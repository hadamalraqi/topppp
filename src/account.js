// حسابك الشخصي — هو اللي يحسب الفويس بكل السيرفرات الي أنت داخلها.
// البوت الرسمي يبقى للوحات والأوامر فقط، والحساب هو مصدر البيانات.
const { Client } = require('discord.js-selfbot-v13');
const config = require('./config');

const account = new Client({ checkUpdate: false });

let resolveReady;
const readyPromise = new Promise((resolve) => {
  resolveReady = resolve;
});

let announced = false;
const onReady = () => {
  if (announced) return; // بعض النسخ ترسل الحدث مرتين
  announced = true;
  console.log(`🔑 الحساب متصل: ${account.user.tag}`);
  console.log(`📡 الحساب موجود بـ ${account.guilds.cache.size} سيرفر — ينحسب منها المضافة فقط`);
  resolveReady(account);
};

// discord.js-selfbot-v13 v3 غيّر اسم الحدث لـ clientReady — نسمع الاثنين
account.on('clientReady', onReady);
account.on('ready', onReady);

account.on('disconnected', () => {
  announced = false;
  console.warn('⚠️ الحساب انقطع عن ديسكورد، بنحاول إعادة الاتصال تلقائيًا.');
});

account.on('error', (err) => {
  console.error('⚠️ خطأ بالحساب:', err && err.message ? err.message : err);
});

/** يدخل بالحساب، ينتظر جاهزيته، ويرجع العميل */
async function startAccount() {
  const rawToken = config.accountToken;
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';

  if (!token) {
    console.warn('⚠️ ACCOUNT_TOKEN فاضي أو غير موجود — لن يتم تشغيل الحساب.');
    return null;
  }

  try {
    await account.login(token);
    return await readyPromise;
  } catch (err) {
    const code = err && err.code ? err.code : '';
    const msg = err && err.message ? err.message : String(err);
    console.error(`❌ فشل تشغيل الحساب${code ? ` [${code}]` : ''}: ${msg}`);
    account.badToken = /TOKEN_INVALID|invalid token/i.test(`${code} ${msg}`);
    return null;
  }
}

module.exports = { account, startAccount };
