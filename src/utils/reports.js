/** زر البلاغ → نافذة (نص + صورة مرفوعة أو رابط) → روم بلاغات الإدارة */
const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle,
  LabelBuilder, FileUploadBuilder, EmbedBuilder,
} = require('discord.js');
const config = require('../config');
const { stmts } = require('../database');
const { account } = require('../account');
const { getOpt } = require('./botSettings');
const { E, icon } = require('./theme');

const COOLDOWN_MS = 60 * 1000;
const lastReport = new Map();

const reportRow = (kind, guildId) => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`rp_open:${kind}:${guildId}`).setLabel('بلاغ').setEmoji(icon('alert')).setStyle(ButtonStyle.Danger)
);

function buildModal(kind, guildId) {
  const body = new TextInputBuilder().setCustomId('body').setStyle(TextInputStyle.Paragraph).setMinLength(5).setMaxLength(1500).setRequired(true);
  const link = new TextInputBuilder().setCustomId('link').setStyle(TextInputStyle.Short).setMaxLength(500).setRequired(false);
  const file = new FileUploadBuilder().setCustomId('file').setMinValues(0).setMaxValues(3).setRequired(false);
  return new ModalBuilder().setCustomId(`rp_send:${kind}:${guildId}`).setTitle('إرسال بلاغ').addLabelComponents(
    new LabelBuilder().setLabel('اكتب البلاغ').setTextInputComponent(body),
    new LabelBuilder().setLabel('صور (اختياري)').setFileUploadComponent(file),
    new LabelBuilder().setLabel('رابط (اختياري)').setTextInputComponent(link)
  );
}

async function handleReport(interaction) {
  const [base, kind, guildId] = String(interaction.customId || '').split(':');
  if (base === 'rp_open' && interaction.isButton()) {
    if (!getOpt('report_channel_id')) {
      await interaction.reply({ content: `${E('info')} الإدارة بعدها ما حددت روم البلاغات.`, ephemeral: true });
    } else await interaction.showModal(buildModal(kind, guildId));
    return true;
  }
  if (base !== 'rp_send' || !interaction.isModalSubmit()) return false;

  await interaction.deferReply({ ephemeral: true });
  const uid = interaction.user.id;
  const wait = COOLDOWN_MS - (Date.now() - (lastReport.get(uid) || 0));
  if (wait > 0) {
    await interaction.editReply(`${E('hourglass')} انتظر ${Math.ceil(wait / 1000)} ثانية قبل بلاغ ثاني.\n\nنص بلاغك:\n${interaction.fields.getTextInputValue('body')}`);
    return true;
  }

  const body = interaction.fields.getTextInputValue('body').trim();
  const link = interaction.fields.getTextInputValue('link').trim();
  const files = [...(interaction.fields.getUploadedFiles('file')?.values() || [])];
  const guild = account.guilds.cache.get(guildId);
  const peaks = stmts.getGuildPeaks.get(guildId);
  const [type, region] = kind.split('_');

  const embed = new EmbedBuilder()
    .setColor(config.colors.embed)
    .setTitle(`${E('alert')} بلاغ جديد`)
    .setDescription(body)
    .addFields(
      { name: 'المبلّغ', value: `<@${uid}>\n${interaction.user.tag}\n\`${uid}\``, inline: true },
      { name: 'السيرفر المبلّغ عنه', value: `${guild?.name || 'غير معروف'}\n\`${guildId}\`\nالأعضاء: ${guild?.memberCount ?? '—'}${guild?.vanityURLCode ? `\ndiscord.gg/${guild.vanityURLCode}` : ''}`, inline: true },
      { name: 'اللوحة', value: `${type === 'voice' ? 'فويس' : 'كتابي'} • ${region === 'iraq' ? 'عراقي' : 'خليجي'}`, inline: true },
      { name: 'أرقام الفويس وقت البلاغ', value: peaks ? `قبل الفحص: ${peaks.peak_before} • بعد الفحص: ${peaks.peak_real} • بوتات: ${peaks.peak_bots} • خاملين: ${peaks.peak_idle}` : '—' },
      { name: 'انرسل من', value: `${interaction.guild?.name || '—'} • <#${interaction.channelId}>` }
    )
    .setTimestamp();
  if (link) embed.addFields({ name: 'الرابط', value: link.slice(0, 1000) });

  try {
    const channel = await interaction.client.channels.fetch(getOpt('report_channel_id'));
    await channel.send({
      embeds: [embed],
      files: files.map((f) => ({ attachment: f.url, name: f.name })),
      allowedMentions: { parse: [] },
    });
    lastReport.set(uid, Date.now());
    await interaction.editReply(`${E('ok')} وصل بلاغك للإدارة.`);
  } catch (err) {
    console.error('⚠️ فشل إرسال البلاغ:', err.message);
    await interaction.editReply(`${E('err')} ما انرسل البلاغ، خبّر الإدارة تتأكد من روم البلاغات وصلاحيات البوت.\n\nنص بلاغك:\n${body}`);
  }
  return true;
}

module.exports = { reportRow, handleReport };
