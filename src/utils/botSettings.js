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
