/** زرّي «إزالة سيرفر» و«عدد سيرفرات الفويس» داخل /panel */
const { ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { stmts, trackedIds } = require('../database');
const { account } = require('../account');
const { canManageRegion, NO_PERMISSION_TEXT } = require('./region');
const { REGIONS } = require('./regions');
const { setOpt } = require('./botSettings');
const { voiceRows, ROW_CHOICES } = require('./regionImage');
const { E } = require('./theme');

const PAGE = 25; // حد ديسكورد للقائمة المنسدلة

function removeView(page = 0, notice = '') {
  const ids = trackedIds();
  if (ids.length === 0) return { content: `${notice}${E('info')} ماكو سيرفرات مضافة.`, components: [] };
  const pages = Math.ceil(ids.length / PAGE);
  const current = Math.min(Math.max(0, page), pages - 1);
  const shown = ids.slice(current * PAGE, (current + 1) * PAGE);
  const select = new StringSelectMenuBuilder()
    .setCustomId('srv_remove_select')
    .setPlaceholder('اختر السيرفر (أو أكثر) للإزالة')
    .setMinValues(1)
    .setMaxValues(shown.length)
    .addOptions(shown.map((id) => {
      const region = REGIONS[stmts.getServerRegion.get(id)?.region]?.label;
      return {
        label: (account.guilds.cache.get(id)?.name || id).slice(0, 100),
        description: region ? `${id} • ${region}` : id,
        value: id,
      };
    }));
  const components = [new ActionRowBuilder().addComponents(select)];
  if (pages > 1) {
    const btn = (to, label, disabled) => new ButtonBuilder()
      .setCustomId(`srv_remove:${to}`).setLabel(label).setStyle(ButtonStyle.Secondary).setDisabled(disabled);
    components.push(new ActionRowBuilder().addComponents(
      btn(current - 1, 'السابق', current === 0),
      btn(current + 1, 'التالي', current === pages - 1)
    ));
  }
  return { content: `${notice}${E('minus')} السيرفرات المضافة: **${ids.length}** — صفحة ${current + 1}/${pages}`, components };
}

function rowsView() {
  const now = voiceRows();
  const select = new StringSelectMenuBuilder()
    .setCustomId('srv_rows_select')
    .setPlaceholder('اختر العدد')
    .addOptions(ROW_CHOICES.map((n) => ({ label: `${n} سيرفر`, value: String(n), default: n === now })));
  return {
    content: `${E('stats')} عدد السيرفرات بلوحة الفويس حاليًا: **${now}**`,
    components: [new ActionRowBuilder().addComponents(select)],
  };
}

async function handleServerManage(interaction) {
  const [id, arg] = String(interaction.customId || '').split(':');
  if (!['srv_remove', 'srv_remove_select', 'srv_rows', 'srv_rows_select'].includes(id)) return false;
  if (!canManageRegion(interaction)) {
    await interaction.reply({ content: NO_PERMISSION_TEXT, ephemeral: true });
    return true;
  }
  if (id === 'srv_remove') {
    if (arg === undefined) await interaction.reply({ ...removeView(), ephemeral: true });
    else await interaction.update(removeView(Number(arg)));
  } else if (id === 'srv_remove_select') {
    const removed = interaction.values.reduce((n, g) => n + stmts.removeRegionServer.run(g).changes, 0);
    await interaction.update(removeView(0, `${E('trash')} تمت إزالة **${removed}** سيرفر. اضغط «تحديث اللوحات» حتى يبين فورًا.\n`));
  } else if (id === 'srv_rows') {
    await interaction.reply({ ...rowsView(), ephemeral: true });
  } else {
    const n = Number(interaction.values[0]);
    if (ROW_CHOICES.includes(n)) setOpt('voice_rows', n);
    await interaction.update(rowsView());
  }
  return true;
}

module.exports = { handleServerManage };
