/**
 * عدّاد الرسائل الكتابية — من الحساب الشخصي (selfbot).
 *
 * المنطق:
 *  - كل رسالة (author.bot === false) = +1 للسيرفر.
 *  - نفس الرسالة تزيد: رسائل اليوم + الأسبوع + الشهر (عدّادات متراكمة).
 *  - المحادثون = set من user_ids الفريدين هذا الشهر (بدون بوتات، بدون محجوبين).
 *  - المحجوبون (!block) يُستثنون من المحادثين.
 *  - البوتات تُتجاهل بالكامل.
 *
 * العدّادات اليومية/الأسبوعية تُصفّر تلقائيًا عند تغير اليوم.
 *
 * كشف السبام:
 *  - لو نفس العضو أرسل نفس الرسالة بالضبط 5 مرات خلال 10 ثواني، ينحظر مؤقتًا
 *    (رسائله ما تُحسب ولا يُحسب كمحادث) لمدة 3 دقايق، وبعدها يرجع يُحسب طبيعي.
 *  - يُرسل تنبيه لروم اللوق المحدد بأمر `-log` (إذا محدد).
 *  - التتبع بالذاكرة بس (مؤقت بطبيعته، يتصفّر مع إعادة تشغيل البوت).
 */
const { stmts, currentMonth, currentDay, currentWeekStart } = require('./database');
const config = require('./config');
const { getSpamLogChannelId } = require('./utils/botSettings');
const { E } = require('./utils/theme');

const { getOpt } = require('./utils/botSettings');
const { normalize, isJunk, hasBlockedWord } = require('./utils/spamFilter');

// key: `${guildId}:${userId}` → [{ content, ts }, ...] (آخر 5 رسائل بس)
const recentMessages = new Map();
// key: `${guildId}:${userId}` → timestamp يوقف عنده الحظر المؤقت
const mutedUntil = new Map();

function todayKey() {
  return currentDay();
}

function isCurrentlyMuted(key, now) {
  const until = mutedUntil.get(key);
  if (!until) return false;
  if (now >= until) {
    mutedUntil.delete(key); // انتهت المدة — يرجع يُحسب طبيعي من هالرسالة
    return false;
  }
  return true;
}

async function sendSpamAlert(botClient, { guild, author, content, minutes }) {
  try {
    const channelId = getSpamLogChannelId();
    if (!channelId || !botClient) return;
    const channel = await botClient.channels.fetch(channelId).catch(() => null);
    if (!channel) return;
    const preview = content.length > 300 ? `${content.slice(0, 300)}…` : content;
    await channel.send({
      content:
        `${E('alert')} **سبام مكتشف بالكتابي**\n` +
        `${E('user')} العضو: <@${author.id}> (${author.id})\n` +
        `${E('home')} السيرفر: ${guild.name} (${guild.id})\n` +
        `${E('timer')} انحظر من عدّاد الكتابي لمدة ${minutes} دقيقة\n` +
        `${E('text')} آخر رسالة:\n> ${preview}`,
      allowedMentions: { parse: [] },
    });
  } catch (err) {
    console.error('⚠️ فشل إرسال تنبيه السبام:', err.message);
  }
}

/** يُستدعى مرة لكل رسالة جديدة (event messageCreate) */
function handleMessage(message, botClient) {
  if (!config.textCountingEnabled) return;
  if (!message.guild) return;                    // تجاهل DMs
  if (!message.author) return;
  if (message.author.bot) return;                // البوتات لا تُحسب
  if (message.system || message.webhookId) return; // رسائل النظام (انضمام/بوست/تثبيت/ثريد) والويبهوك مو رسائل أعضاء
  if (!message.content || message.content.length === 0) return; // رسائل فارغة (مرفقات فقط)؟ تُحسب إذا فيها محتوى

  const guildId = message.guild.id;
  const userId = message.author.id;
  const key = `${guildId}:${userId}`;
  const now = Date.now();

  // عضو تحت حظر سبام مؤقت حالياً: نتجاهل رسالته كليًا
  if (isCurrentlyMuted(key, now)) return;

  // ── كشف السبام: تكرار (حتى مع تغيير بسيط) أو إغراق رسائل ──
  const content = message.content;
  const repeat = Number(getOpt('spam_repeat'));
  const windowMs = Number(getOpt('spam_window_sec')) * 1000;
  const flood = repeat * 2; // رسائل مختلفة بس هواية جدًا بنفس المدة
  const norm = normalize(content) || content.trim();

  const history = (recentMessages.get(key) || []).filter((m) => now - m.ts <= windowMs);
  history.push({ norm, ts: now });
  while (history.length > flood) history.shift();
  recentMessages.set(key, history);

  if (history.filter((m) => m.norm === norm).length >= repeat || history.length >= flood) {
    const minutes = Number(getOpt('spam_mute_min'));
    mutedUntil.set(key, now + minutes * 60 * 1000);
    recentMessages.delete(key);
    sendSpamAlert(botClient, { guild: message.guild, author: message.author, content, minutes });
    return; // الرسالة اللي كشفت السبام نفسها ما تُحسب
  }

  // حشو أو كلمة مفلترة: ما تنحسب (بدون حظر)
  if (isJunk(content) || hasBlockedWord(content, getOpt('spam_words'))) return;

  const month = currentMonth();
  const today = todayKey();
  const weekStart = currentWeekStart();

  // إذا المستخدم محجوب، ما يدخل ضمن "المحادثون"
  const isBlocked = Boolean(stmts.isBlocked.get(userId));

  try {
    stmts.bumpTextStats.run({
      guild_id: guildId,
      month,
      today_date: today,
      week_start: weekStart,
      messages: 1,
    });

    if (!isBlocked) {
      stmts.addTextTalker.run({ guild_id: guildId, month, user_id: userId });
      stmts.updateTextTalkerCount.run(guildId, month, guildId, month);
      stmts.bumpTextMember.run({ guild_id: guildId, month, user_id: userId });
    }
  } catch (err) {
    console.error('⚠️ خطأ بعدّاد الكتابي:', err.message);
  }
}

/**
 * يبدأ الاشتراك بأحداث messageCreate على عميل الحساب (selfbot).
 * botClient (اختياري): البوت الرسمي، يُستخدم بس لإرسال تنبيه السبام لروم اللوق.
 */
function startTextTracker(accountClient, botClient) {
  if (!config.textCountingEnabled) {
    console.log('⏸️ عدّاد الكتابي متوقف (TEXT_COUNTING_ENABLED=false)');
    return;
  }
  accountClient.on('messageCreate', (message) => handleMessage(message, botClient));
  console.log('📝 عدّاد الكتابي شغال — يعدّ من كل الرومات النصية بكل سيرفرات الحساب.');
}

module.exports = { startTextTracker, handleMessage };
