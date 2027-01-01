const { stmts } = require('../database');
const { PANEL_KINDS } = require('../utils/regionActions');
const config = require('../config');
const { account } = require('../account');
const { setNextRefreshAt } = require('../utils/refreshClock');

let refreshing = false;

/** يحدّث كل لوحات الريجنات فورًا. يرجع { busy } أو { updated, failed } */
async function refreshAllPanels(client) {
  if (refreshing) return { busy: true, updated: 0, failed: 0 };
  // الحساب مو متصل = ما نلمس اللوحات (حتى ما تنمسح أو تطلع فارغة)
  if (!account.isReady()) return { busy: false, offline: true, updated: 0, failed: 0 };
  refreshing = true;
  const stats = { busy: false, updated: 0, failed: 0 };
  try {
    for (const k of Object.values(PANEL_KINDS)) await refreshKind(client, k, stats);
  } finally {
    refreshing = false;
  }
  return stats;
}

async function refreshKind(client, k, stats = { updated: 0, failed: 0 }) {
  let payload = null;
  for (const guild of client.guilds.cache.values()) {
    const cfg = stmts.getRegionPanel.get(guild.id, k.key);
    const channelId = cfg?.channel_id;
    const messageId = cfg?.message_id;
    if (!channelId || !messageId) continue;
    try {
      const channel = await client.channels.fetch(channelId);
      const message = await channel.messages.fetch(messageId);
      if (!payload) payload = await k.buildPayload(account, { panel: true });
      await message.edit({ ...payload, components: payload.components ?? [], attachments: [] });
      stats.updated += 1;
    } catch (err) {
      stats.failed += 1;
      // الرسالة أو الروم انمسح: ننسى اللوحة بدل ما نعيد المحاولة للأبد
      if (err.code === 10008 || err.code === 10003) stmts.deleteRegionPanel.run(guild.id, k.key);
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
