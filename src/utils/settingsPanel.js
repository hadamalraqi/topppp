/** إعدادات البلاغات وحماية الخاملين والسبام (من زر داخل /panel) */
const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelSelectMenuBuilder, ChannelType,
  ModalBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder,
} = require('discord.js');
const config = require('../config');
const { getOpt, setOpt, getSpamLogChannelId, setSpamLogChannelId } = require('./botSettings');
const { canManageRegion, NO_PERMISSION_TEXT } = require('./region');
const { E, icon } = require('./theme');

const ch = (id) => (id ? `<#${id}>` : 'غير محدد');

function view() {
  const on = getOpt('voice_protect') === '1';
  const words = getOpt('spam_words').split(/[\n,،]+/).filter((w) => w.trim()).length;
  const embed = new EmbedBuilder().setColor(config.colors.embed).setTitle(`${E('settings')} البلاغات والحماية`).setDescription([
    `${E('alert')} روم البلاغات: ${ch(getOpt('report_channel_id'))}`,
    `${E('note')} روم تنبيهات الحماية: ${ch(getSpamLogChannelId())}`,
    `${E('voice')} حماية الخاملين: **${on ? 'شغالة' : 'متوقفة'}** — بعد **${getOpt('voice_idle_minutes')}** دقيقة بنفس الروم`,
    `${E('block')} السبام: **${getOpt('spam_repeat')}** تكرار خلال **${getOpt('spam_window_sec')}** ثانية ← إيقاف العدّ **${getOpt('spam_mute_min')}** دقيقة`,
    `${E('list')} كلمات مفلترة: **${words}**`,
  ].join('\n'));
  const channels = (id, placeholder) => new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder().setCustomId(id).setPlaceholder(placeholder).setChannelTypes(ChannelType.GuildText)
  );
  const btn = (id, label, emoji, style = ButtonStyle.Secondary) =>
    new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(icon(emoji)).setStyle(style);
  return {
    embeds: [embed],
    components: [
      channels('cfg_report', 'اختر روم البلاغات'),
      channels('cfg_log', 'اختر روم تنبيهات الحماية'),
      new ActionRowBuilder().addComponents(
        btn('cfg_toggle', on ? 'إيقاف حماية الخاملين' : 'تشغيل حماية الخاملين', 'voice', on ? ButtonStyle.Danger : ButtonStyle.Success),
        btn('cfg_voice', 'مدة الخمول', 'timer'),
        btn('cfg_spam', 'إعدادات السبام', 'block'),
        btn('cfg_words', 'كلمات مفلترة', 'list')
      ),
    ],
  };
}

const MODALS = {
  cfg_voice: { title: 'مدة الخمول', fields: [['voice_idle_minutes', 'عدد الدقائق (5 إلى 10080)', 5, 10080]] },
  cfg_spam: { title: 'إعدادات السبام', fields: [
    ['spam_repeat', 'عدد التكرارات (3 إلى 20)', 3, 20],
    ['spam_window_sec', 'خلال كم ثانية (3 إلى 120)', 3, 120],
    ['spam_mute_min', 'مدة إيقاف العدّ بالدقائق (1 إلى 1440)', 1, 1440],
  ] },
  cfg_words: { title: 'كلمات ما تنحسب', fields: [['spam_words', 'كل كلمة بسطر (فاضي = إلغاء)']] },
};

function modal(id) {
  const m = MODALS[id];
  return new ModalBuilder().setCustomId(`${id}:save`).setTitle(m.title).addComponents(m.fields.map(([key, label, min]) => {
    const input = new TextInputBuilder().setCustomId(key).setLabel(label)
      .setStyle(min === undefined ? TextInputStyle.Paragraph : TextInputStyle.Short)
      .setRequired(min !== undefined);
    if (getOpt(key)) input.setValue(getOpt(key));
    return new ActionRowBuilder().addComponents(input);
  }));
}

async function handleSettings(interaction) {
  const [id, action] = String(interaction.customId || '').split(':');
  if (!id.startsWith('cfg_')) return false;
  if (!canManageRegion(interaction)) {
    await interaction.reply({ content: NO_PERMISSION_TEXT, ephemeral: true });
    return true;
  }
  if (id === 'cfg_open') await interaction.reply({ ...view(), ephemeral: true });
  else if (id === 'cfg_report') { setOpt('report_channel_id', interaction.values[0]); await interaction.update(view()); }
  else if (id === 'cfg_log') { setSpamLogChannelId(interaction.values[0]); await interaction.update(view()); }
  else if (id === 'cfg_toggle') { setOpt('voice_protect', getOpt('voice_protect') === '1' ? '0' : '1'); await interaction.update(view()); }
  else if (action === 'save') {
    const values = MODALS[id].fields.map(([key, , min, max]) => {
      const raw = interaction.fields.getTextInputValue(key).trim();
      if (min === undefined) return [key, raw];
      const n = Number(raw);
      return [key, Number.isInteger(n) && n >= min && n <= max ? n : null];
    });
    if (values.some(([, v]) => v === null)) {
      await interaction.reply({ content: `${E('err')} اكتب أرقام صحيحة ضمن الحدود المكتوبة.`, ephemeral: true });
    } else {
      values.forEach(([k, v]) => setOpt(k, v));
      await interaction.reply({ content: `${E('ok')} انحفظ.`, ephemeral: true });
    }
  } else await interaction.showModal(modal(id));
  return true;
}

module.exports = { handleSettings };
