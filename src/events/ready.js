const { stmts } = require('../database');
const { KINDS } = require('../utils/regionActions');
const config = require('../config');
const { account } = require('../account');
const { setNextRefreshAt } = require('../utils/refreshClock');

let refreshing = false;

async function refreshAllPanels(client) {
  if (refreshing) return;
  refreshing = true;
  try {
    for (const k of Object.values(KINDS)) await refreshKind(client, k);
  } finally {
    refreshing = false;
  }
}

async function refreshKind(client, k) {
  let payload = null;
  for (const guild of client.guilds.cache.values()) {
    const cfg = stmts.getGuildConfig.get(guild.id);
    const channelId = cfg?.[k.panelFields.channel];
    const messageId = cfg?.[k.panelFields.message];
    if (!channelId || !messageId) continue;
    try {
      const channel = await client.channels.fetch(channelId);
      const message = await channel.messages.fetch(messageId);
      if (!payload) payload = await k.buildPayload(account, { panel: true });
      await message.edit({ ...payload, attachments: [] });
    } catch (err) {
      console.warn(`⚠️ تعذر تحديث لوحة ${k.regionName} بسيرفر ${guild.id}:`, err.message);
    }
  }
}

module.exports = {
  refreshAllPanels,
  name: 'ready',
  once: true,
  async execute(client) {
    console.log(`✅ البوت شغال باسم ${client.user.tag}`);
    const intervalMs = config.panelRefreshSeconds * 1000;
    const cycle = async () => {
      const startedAt = Date.now();
      setNextRefreshAt(startedAt + intervalMs);
      try { await refreshAllPanels(client); } catch (err) { console.error('خطأ بتحديث اللوحات:', err); }
      setTimeout(cycle, Math.max(1000, startedAt + intervalMs - Date.now()));
    };
    setTimeout(cycle, 5000);
    console.log(`🔄 اللوحات تتحدث كل ${config.panelRefreshSeconds} ثانية.`);
  },
};
