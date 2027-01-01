const { stmts } = require('../database');

const SPAM_LOG_CHANNEL_KEY = 'spam_log_channel_id';

function getSpamLogChannelId() {
  const row = stmts.getSetting.get(SPAM_LOG_CHANNEL_KEY);
  return row ? row.value : null;
}

function setSpamLogChannelId(channelId) {
  stmts.setSetting.run({ key: SPAM_LOG_CHANNEL_KEY, value: String(channelId) });
}

module.exports = { getSpamLogChannelId, setSpamLogChannelId };

// ═══════════ إعدادات البلاغات والحماية ═══════════
const config = require('../config');

const DEFAULTS = {
  report_channel_id: '',
  voice_protect: '1',
  voice_idle_minutes: String(Math.round(config.voiceIdleAfterHours * 60)),
  spam_repeat: '5',
  spam_window_sec: '10',
  spam_mute_min: '3',
  spam_words: '',
  voice_rows: '6',
};

const getOpt = (key) => stmts.getSetting.get(key)?.value ?? DEFAULTS[key];
const setOpt = (key, value) => stmts.setSetting.run({ key, value: String(value) });

module.exports.getOpt = getOpt;
module.exports.setOpt = setOpt;
