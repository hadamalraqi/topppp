const { stmts, currentMonth, isTracked } = require('./database');
const { classifyVoiceMember } = require('./utils/idleDetection');
const config = require('./config');
const { getOpt, getSpamLogChannelId } = require('./utils/botSettings');
const { E } = require('./utils/theme');

// الأعضاء المعتبرين توكن حاليًا: `${guildId}:${userId}`
const tokens = new Set();
const isVoiceToken = (guildId, userId) => getOpt('voice_protect') === '1' && tokens.has(`${guildId}:${userId}`);
let alertClient = null;

const forget = (key) => { channelSince.delete(key); tokens.delete(key); };

async function alertToken(guild, userId, minutes) {
  try {
    const id = getSpamLogChannelId();
    if (!id || !alertClient) return;
    const channel = await alertClient.channels.fetch(id);
    await channel.send({
      content: `${E('alert')} **حماية الفويس:** <@${userId}> (${userId}) بسيرفر **${guild.name}** صارله أكثر من ${minutes} دقيقة بنفس الروم، انحسب توكن لحد ما يغيّر أو يطلع.`,
      allowedMentions: { parse: [] },
    });
  } catch (err) {
    console.warn('⚠️ فشل تنبيه حماية الفويس:', err.message);
  }
}

// يتتبع من أي وقت كل عضو "مستقر" بنفس الروم الصوتي (بالذاكرة بس، يتصفّر مع إعادة تشغيل البوت
// وهذا مقبول لأنه مؤقت بطبيعته). key: `${guildId}:${userId}` → { channelId, since }
const channelSince = new Map();

function snapshotGuild(guild, cfg = {}) {
  const guildOptions = {
    afkChannelId: guild.afkChannelId,
    extraAfkChannelId: cfg.extra_afk_channel_id || null,
  };
  let beforeScreening = 0, bots = 0, idle = 0, realInteractors = 0;
  const realMemberIds = [];

  const raw = guild.voiceStates;
  const voiceStates = raw && raw.cache ? raw.cache : raw;
  if (!voiceStates || typeof voiceStates[Symbol.iterator] !== 'function') {
    return { beforeScreening, bots, idle, realInteractors, realMemberIds };
  }

  const now = Date.now();
  const protect = getOpt('voice_protect') === '1';
  const limitMin = Number(getOpt('voice_idle_minutes'));
  const seenKeys = new Set();

  for (const [, voiceState] of voiceStates) {
    if (!voiceState || !voiceState.channelId) continue;
    beforeScreening += 1;
    const member = voiceState.member || { user: { bot: false } };
    const { isBot, isIdle, isRealInteractor } = classifyVoiceMember(member, voiceState, guildOptions);

    // مكوث طويل (4 ساعات افتراضيًا) بنفس الروم بالضبط = يُنحسب خامل تلقائيًا.
    // أي تغيير روم (حتى لو رجع لنفس الروم بعدين) يصفّر العداد من جديد.
    let longStay = false;
    if (!isBot) {
      const key = `${guild.id}:${voiceState.id}`;
      seenKeys.add(key);
      const prev = channelSince.get(key);
      if (!prev || prev.channelId !== voiceState.channelId) {
        channelSince.set(key, { channelId: voiceState.channelId, since: now });
        tokens.delete(key);
      } else if (protect && now - prev.since >= limitMin * 60 * 1000) {
        longStay = true;
        if (!tokens.has(key)) { tokens.add(key); alertToken(guild, voiceState.id, limitMin); }
      }
      if (!longStay) tokens.delete(key);
    }

    // فحص الحجب: المحجوب يُنحسب خامل
    const blocked = stmts.isBlocked.get(voiceState.id);

    if (isBot) bots += 1;
    else if (isIdle || blocked || longStay) idle += 1;
    else if (isRealInteractor) {
      realInteractors += 1;
      realMemberIds.push(voiceState.id);
    }
  }

  // ننضف تتبع كل عضو طلع من الفويس بهذا السيرفر، عشان لو رجع يدخل يبدأ عدّ جديد من الصفر
  const guildPrefix = `${guild.id}:`;
  for (const key of channelSince.keys()) {
    if (key.startsWith(guildPrefix) && !seenKeys.has(key)) forget(key);
  }

  return { beforeScreening, bots, idle, realInteractors, realMemberIds };
}

function runTick(client) {
  if (client.isReady?.() === false) return; // منقطع: لا نعدّ من بيانات قديمة
  try { runTickInner(client); } catch (err) { console.error('⚠️ خطأ بلقطة الفويس:', err); }
}

function runTickInner(client) {
  const month = currentMonth();
  const minutesPerTick = config.tickIntervalSeconds / 60;

  for (const guild of client.guilds.cache.values()) {
    try {
      // المراقبة للسيرفرات المضافة فقط
      if (!isTracked(guild.id)) {
        for (const key of channelSince.keys()) if (key.startsWith(`${guild.id}:`)) forget(key);
        continue;
      }
      const cfg = stmts.getGuildConfig.get(guild.id) || {};
      const { beforeScreening, bots, idle, realInteractors, realMemberIds } = snapshotGuild(guild, cfg);

      stmts.bumpGuildStats.run({
        guild_id: guild.id, month,
        person_minutes: realInteractors * minutesPerTick,
        active_minutes: realInteractors > 0 ? minutesPerTick : 0,
        peak_concurrent: realInteractors,
        bot_minutes: bots * minutesPerTick,
        idle_minutes: idle * minutesPerTick,
        before_screening_minutes: beforeScreening * minutesPerTick,
      });

      stmts.bumpGuildPeaks.run({
        guild_id: guild.id,
        before: beforeScreening, bots, idle, real: realInteractors,
      });

      for (const userId of realMemberIds) {
        stmts.bumpMemberMinutes.run({
          guild_id: guild.id, user_id: userId, month, minutes: minutesPerTick,
        });
      }
    } catch (guildErr) {
      console.error(`⚠️ فشل لقطة ${guild.id}:`, guildErr);
    }
  }
}

function startVoiceTracker(client, botClient) {
  alertClient = botClient;
  // تغيير الروم أو الطلوع يصفّر فورًا (حتى لو صار بين لقطتين)
  client.on('voiceStateUpdate', (before, after) => {
    if (before.channelId !== after.channelId) forget(`${after.guild.id}:${after.id}`);
  });
  const intervalMs = config.tickIntervalSeconds * 1000;
  runTick(client);
  return setInterval(() => runTick(client), intervalMs);
}

module.exports = { startVoiceTracker, runTick, snapshotGuild, isVoiceToken };
