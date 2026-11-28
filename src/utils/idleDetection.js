/**
 * يحدد لكل عضو موجود بروم صوتي: بوت؟ خامل (مدفون)؟
 *
 * الفكرة (نفس تصنيف اللوحة الأصلية):
 *  - قبل الفحص  = كل من هو داخل أي روم صوتي (بشر + بوتات + خاملين)
 *  - البوتات    = الحسابات التي member.user.bot === true
 *  - الخاملين   = حسابات موجودة لكن "مدفونة" (مكتومة + مصمّتة بنفس الوقت، أو بروم الـ AFK)
 *  - بعد الفحص  = قبل الفحص - البوتات - الخاملين  (المتفاعلين الحقيقيين)
 *
 * @param {import('discord.js').GuildMember} member
 * @param {import('discord.js').VoiceState} voiceState
 * @param {{afkChannelId: string|null, extraAfkChannelId: string|null}} guildOptions
 */
function classifyVoiceMember(member, voiceState, guildOptions = {}) {
  const isBot = Boolean(member.user.bot);

  const inAfkChannel =
    voiceState.channelId &&
    (voiceState.channelId === guildOptions.afkChannelId ||
      voiceState.channelId === guildOptions.extraAfkChannelId);

  // مكتوم + مصمّت بنفس الوقت (سواء بنفسه أو من الإدارة) = علامة كلاسيكية لحساب "مدفون"
  // مضاف لتفعيل ستريك أو رفع عدد الأونلاين بدون تفاعل حقيقي بالصوت
  const mutedAndDeafened =
    (voiceState.selfMute && voiceState.selfDeaf) ||
    (voiceState.serverMute && voiceState.serverDeaf);

  const isIdle = Boolean(inAfkChannel || mutedAndDeafened);

  return {
    isBot,
    isIdle: !isBot && isIdle, // البوت بينحسب "بوت" مو "خامل" حتى ما نعده مرتين
    isRealInteractor: !isBot && !isIdle,
  };
}

module.exports = { classifyVoiceMember };
