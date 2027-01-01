/** زرّي «إزالة سيرفر» و«زيادة أرقام سيرفر» داخل /panel */
const {
  ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');
const { stmts, trackedIds } = require('../database');
const { account } = require('../account');
const { canManageRegion, NO_PERMISSION_TEXT } = require('./region');
const { REGIONS } = require('./regions');
const { E } = require('./theme');

const PAGE = 25; // حد ديسكورد للقائمة المنسدلة
const MAX_BONUS = 10000;
const MODES = {
  remove: { placeholder: 'اختر السيرفر (أو أكثر) للإزالة', multi: true },
  boost: { placeholder: 'اختر السيرفر الي تزيد أرقامه', multi: false },
};
const bonusOf = (id) => stmts.getServerBonus.get(id)?.amount || 0;

function serverList(mode, page = 0, notice = '') {
  const ids = trackedIds();
  if (ids.length === 0) return { content: `${notice}${E('info')} ماكو سيرفرات مضافة.`, components: [] };
  const pages = Math.ceil(ids.length / PAGE);
  const current = Math.min(Math.max(0, page), pages - 1);
  const shown = ids.slice(current * PAGE, (current + 1) * PAGE);
  const select = new StringSelectMenuBuilder()
    .setCustomId(`srv_${mode}_select`)
    .setPlaceholder(MODES[mode].placeholder)
    .setMinValues(1)
    .setMaxValues(MODES[mode].multi ? shown.length : 1)
    .addOptions(shown.map((id) => {
      const region = REGIONS[stmts.getServerRegion.get(id)?.region]?.label;
      return {
        label: (account.guilds.cache.get(id)?.name || id).slice(0, 100),
        description: [id, region, bonusOf(id) ? `يدوي +${bonusOf(id)}` : null].filter(Boolean).join(' • '),
        value: id,
      };
    }));
  const components = [new ActionRowBuilder().addComponents(select)];
  if (pages > 1) {
    const btn = (to, label, disabled) => new ButtonBuilder()
      .setCustomId(`srv_${mode}:${to}`).setLabel(label).setStyle(ButtonStyle.Secondary).setDisabled(disabled);
    components.push(new ActionRowBuilder().addComponents(
      btn(current - 1, 'السابق', current === 0),
      btn(current + 1, 'التالي', current === pages - 1)
    ));
  }
  return { content: `${notice}${E('minus')} السيرفرات المضافة: **${ids.length}** — صفحة ${current + 1}/${pages}`, components };
}

function boostModal(guildId) {
  const input = new TextInputBuilder()
    .setCustomId('amount')
    .setLabel('العدد المضاف (0 = إلغاء الإضافة)')
    .setStyle(TextInputStyle.Short)
    .setMaxLength(5)
    .setValue(String(bonusOf(guildId)))
    .setRequired(true);
  return new ModalBuilder().setCustomId(`srv_boost_save:${guildId}`).setTitle('زيادة أرقام سيرفر')
    .addComponents(new ActionRowBuilder().addComponents(input));
}

const IDS = ['srv_remove', 'srv_remove_select', 'srv_boost', 'srv_boost_select', 'srv_boost_save'];

async function handleServerManage(interaction) {
  const [id, arg] = String(interaction.customId || '').split(':');
  if (!IDS.includes(id)) return false;
  if (!canManageRegion(interaction)) {
    await interaction.reply({ content: NO_PERMISSION_TEXT, ephemeral: true });
    return true;
  }
  if (id === 'srv_remove' || id === 'srv_boost') {
    const mode = id.slice(4);
    if (arg === undefined) await interaction.reply({ ...serverList(mode), ephemeral: true });
    else await interaction.update(serverList(mode, Number(arg)));
  } else if (id === 'srv_remove_select') {
    const removed = interaction.values.reduce((n, g) => n + stmts.removeRegionServer.run(g).changes, 0);
    await interaction.update(serverList('remove', 0, `${E('trash')} تمت إزالة **${removed}** سيرفر. اضغط «تحديث اللوحات» حتى يبين فورًا.\n`));
  } else if (id === 'srv_boost_select') {
    await interaction.showModal(boostModal(interaction.values[0]));
  } else {
    const raw = interaction.fields.getTextInputValue('amount').trim();
    const n = Number(raw);
    let content;
    if (!/^\d+$/.test(raw) || n > MAX_BONUS) content = `${E('err')} اكتب رقم من 0 إلى ${MAX_BONUS}.`;
    else if (!trackedIds().includes(arg)) content = `${E('err')} هذا السيرفر مو مضاف.`;
    else {
      stmts.setServerBonus.run(arg, n);
      content = `${E('ok')} الإضافة اليدوية صارت **${n}**. اضغط «تحديث اللوحات» حتى تبين فورًا.`;
    }
    await interaction.reply({ content, ephemeral: true });
  }
  return true;
}

module.exports = { handleServerManage };
