require('dotenv').config({ quiet: true });

const cleanEnv = (val) => {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/^["']|["']$/g, '');
};

module.exports = {
  token: cleanEnv(process.env.DISCORD_TOKEN),
  clientId: cleanEnv(process.env.CLIENT_ID),
  accountToken: cleanEnv(process.env.ACCOUNT_TOKEN),
  testGuildId: cleanEnv(process.env.GUILD_ID_FOR_TESTING) || null,
  tickIntervalSeconds: parseInt(process.env.TICK_INTERVAL_SECONDS || '60', 10),

  // تشغيل/إيقاف عدّاد الرسائل الكتابية (selfbot). اطفيه إذا السيرفرات كثيرة وصار ثقيل.
  textCountingEnabled: (process.env.TEXT_COUNTING_ENABLED || 'true').toLowerCase() !== 'false',

  panelRefreshSeconds: (() => {
    const sec = parseInt(process.env.PANEL_REFRESH_SECONDS || '', 10);
    if (sec > 0) return Math.max(15, sec);
    const min = parseInt(process.env.PANEL_REFRESH_MINUTES || '', 10);
    if (min > 0) return Math.max(15, min * 60);
    return 60;
  })(),

  timezoneOffsetHours: Number.isFinite(parseFloat(process.env.TIMEZONE_OFFSET_HOURS))
    ? parseFloat(process.env.TIMEZONE_OFFSET_HOURS)
    : 3,

  // إذا ضل عضو بنفس الروم الصوتي هالعدد من الساعات بدون ما يغيّر الروم، يُنحسب خامل تلقائيًا
  // (حتى لو مو مكتوم/مصمّت). يتغيّر الروم (حتى لو رجع لنفس الروم) يصفّر العداد ويرجع يُنحسب طبيعي.
  voiceIdleAfterHours: Number.isFinite(parseFloat(process.env.VOICE_IDLE_AFTER_HOURS))
    ? Math.max(0.1, parseFloat(process.env.VOICE_IDLE_AFTER_HOURS))
    : 4,

  boardLink: cleanEnv(process.env.BOARD_LINK) || '', // رابط يظهر تحت عنوان اللوحة (اختياري)

  commandPrefix: cleanEnv(process.env.COMMAND_PREFIX) || '-',

  ownerIds: (process.env.OWNER_IDS || '')
    .split(',')
    .map((x) => cleanEnv(x))
    .filter(Boolean),

  colors: {
    beforeScreening: 0xed4245,
    bots: 0x5865f2,
    idle: 0xfee75c,
    afterScreening: 0x57f287,
    embed: 0xff6b1a,
  },
};
