const { ActionRowBuilder, StringSelectMenuBuilder } = require('discord.js');
const { stmts, currentMonth } = require('../database');
const { E } = require('./theme');

const BLOCK_SELECT_ID = 'unblock_select';
const MAX_OPTIONS = 25; // حد ديسكورد للقائمة المنسدلة

/** آيدي من نص عادي أو منشن: 123... أو <@123...> */
function parseUserId(raw) {
  const m = String(raw || '').match(/\d{17,20}/);
  return m ? m[0] : null;
}

/**
 * حجب حساب: يُنحسب خامل (أصفر) بالفويس بكل السيرفرات، ويُستثنى من المحادثين بكل السيرفرات.
 * @returns {boolean} true إذا انحجب الآن، false إذا كان محجوب من قبل
 */
function applyBlock(userId, byId) {
  const r = stmts.addBlockedUser.run(userId, byId, Date.now());
  if (r.changes === 0) return false;
  const month = currentMonth();
  stmts.removeTextTalkerEverywhere.run(userId, month);
  stmts.recountAllTextTalkers.run(month);
  return true;
}

/** قائمة منسدلة بالمحجوبين (الاسم + الآيدي، بدون وقت). null إذا ماكو أحد. */
async function buildBlockedSelect(client) {
  const rows = stmts.listBlocked.all();
  if (rows.length === 0) return null;

  const shown = rows.slice(0, MAX_OPTIONS);
  const options = await Promise.all(shown.map(async (row) => {
    const user = await client.users.fetch(row.user_id).catch(() => null);
    const name = (user?.globalName || user?.username || 'حساب غير معروف').slice(0, 100);
    return { label: name, description: row.user_id, value: row.user_id };
  }));

  const select = new StringSelectMenuBuilder()
    .setCustomId(BLOCK_SELECT_ID)
    .setPlaceholder('اختر حساب لإلغاء حجبه')
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(options);

  const hidden = rows.length - shown.length;
  const content =
    `${E('block')} **المحجوبين (${rows.length})** — اختر حساب لإلغاء حجبه:` +
    (hidden > 0 ? `\n-# ويوجد ${hidden} غيرهم، ألغِ حجبهم بالآيدي: unblock <id>` : '');

  return { content, components: [new ActionRowBuilder().addComponents(select)] };
}

module.exports = { BLOCK_SELECT_ID, parseUserId, applyBlock, buildBlockedSelect };
