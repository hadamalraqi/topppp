const {
  ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder,
} = require('discord.js');
const { stmts, currentMonth } = require('../database');
const { buildTopMembersEmbed } = require('../utils/embeds');
const { buildRegionBoardPayload } = require('../utils/regionBoard');
const { buildTextRegionBoardPayload } = require('../utils/textRegionBoard');
const { canManageRegion, NO_PERMISSION_TEXT } = require('../utils/region');
const R = require('../utils/regionActions');
const { account } = require('../account');
const { isRegion } = require('../utils/regions');
const { refreshAllPanels } = require('./ready');
const { handleRegionPanelInteraction } = require('../utils/regionPanelUi');
const { BLOCK_SELECT_ID } = require('../utils/blockActions');
const { E } = require('../utils/theme');
const { handleReport } = require('../utils/reports');
const { handleSettings } = require('../utils/settingsPanel');
const { handleServerManage } = require('../utils/serverManage');

module.exports = {
  name: 'interactionCreate',
  async execute(interaction) {
    try {
      if (interaction.isChatInputCommand()) {
        const command = interaction.client.commands.get(interaction.commandName);
        if (!command) return;
        await command.execute(interaction);
        return;
      }

      if (await handleReport(interaction)) return;
      if (await handleSettings(interaction)) return;
      if (await handleServerManage(interaction)) return;

      // ── قوائم/أزرار لوحات الريجنات (متاحة للكل) ──
      if (!interaction.isChatInputCommand() && (await handleRegionPanelInteraction(interaction))) return;

      // ── 🔄 تحديث لوحات: يحدّث كل لوحات الريجنات فورًا ──
      if (interaction.isButton() && interaction.customId === R.REFRESH_BTN) {
        if (!canManageRegion(interaction)) {
          await interaction.reply({ content: NO_PERMISSION_TEXT, ephemeral: true });
          return;
        }
        await interaction.deferReply({ ephemeral: true });
        const r = await refreshAllPanels(interaction.client);
        let text;
        if (r.offline) text = `${E('hourglass')} الحساب بعده ديتصل، جرّب بعد دقيقة.`;
        else if (r.busy) text = `${E('hourglass')} فيه تحديث شغال حاليًا، جرّب بعد ثواني.`;
        else if (r.updated + r.failed === 0) text = `${E('info')} ماكو لوحات مفعّلة لحد الآن. فعّلها من القوائم بنفس الرسالة.`;
        else text = `${E('ok')} تم تحديث **${r.updated}** لوحة` + (r.failed ? `\n${E('warn')} تعذر تحديث **${r.failed}** (تأكد من صلاحيات البوت أو إن الرسالة موجودة).` : '.');
        await interaction.editReply({ content: text });
        return;
      }

      // ── 🌍 تعيين ريجن سيرفرات: زر ← اختيار الريجن ← مودال آيدي السيرفر ──
      const [assignBase, assignRegion] = String(interaction.customId || '').split(':');
      if (Object.values(R.ASSIGN).includes(assignBase) && assignBase !== R.ASSIGN.input) {
        if (!canManageRegion(interaction)) {
          await interaction.reply({ content: NO_PERMISSION_TEXT, ephemeral: true });
          return;
        }
        if (interaction.isButton() && assignBase === R.ASSIGN.startBtn) {
          await interaction.reply({ ...R.buildAssignPicker(), ephemeral: true });
          return;
        }
        if (interaction.isButton() && assignBase === R.ASSIGN.pickBtn && isRegion(assignRegion)) {
          await interaction.showModal(R.buildAssignModal(assignRegion));
          return;
        }
        if (interaction.isModalSubmit() && assignBase === R.ASSIGN.modal && isRegion(assignRegion)) {
          const raw = interaction.fields.getTextInputValue(R.ASSIGN.input);
          const result = R.assignServersToRegion(interaction.user.id, raw, assignRegion,
            interaction.fields.getTextInputValue(R.LINK_INPUT_ID));
          const text = R.formatAssignResult(result, assignRegion);
          await interaction.reply({ content: text.length > 1900 ? `${text.slice(0, 1900)}…` : text, ephemeral: true });
          return;
        }
      }

      const regionId = R.parseId(interaction.customId);
      if (regionId) {
        const { base, kind } = regionId;
        const k = R.KINDS[kind];
        if (!canManageRegion(interaction)) {
          await interaction.reply({ content: NO_PERMISSION_TEXT, ephemeral: true });
          return;
        }

        if (interaction.isButton() && base === R.BASE.addBtn) {
          const modal = new ModalBuilder().setCustomId(R.makeId(R.BASE.addModal, kind)).setTitle(`إضافة سيرفر لـ${k.regionName}`);
          const input = new TextInputBuilder()
            .setCustomId(R.ADD_INPUT_ID)
            .setLabel('آيدي السيرفر (أو أكثر)')
            .setPlaceholder('123456789012345678')
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true);
          modal.addComponents(new ActionRowBuilder().addComponents(input));
          await interaction.showModal(modal);
          return;
        }

        if (interaction.isModalSubmit() && base === R.BASE.addModal) {
          const raw = interaction.fields.getTextInputValue(R.ADD_INPUT_ID);
          const result = R.addRegionServers(interaction.client, interaction.user.id, raw, kind);
          const text = R.formatAddResult(result, kind);
          await interaction.reply({ content: text.length > 1900 ? `${text.slice(0, 1900)}…` : text, ephemeral: true });
          return;
        }

        if (interaction.isButton() && base === R.BASE.removeBtn) {
          const built = R.buildRemoveSelect(interaction.client, kind);
          if (!built) { await interaction.reply({ content: `${E('info')} فاضي.`, ephemeral: true }); return; }
          await interaction.reply({ content: `${E('minus')} اختر:`, components: [built.select], ephemeral: true });
          return;
        }

        if (interaction.isStringSelectMenu() && base === R.BASE.removeSelect) {
          const { removed, total } = R.removeRegionServers(interaction.values, kind);
          await interaction.update({ content: `${E('trash')} تمت إزالة **${removed}**. (المتبقي: **${total}**)`, components: [] });
          return;
        }

        if (interaction.isButton() && base === R.BASE.listBtn) {
          await interaction.reply({ embeds: [R.buildRegionListEmbed(interaction.client, kind)], ephemeral: true });
          return;
        }

        if (interaction.isChannelSelectMenu() && base === R.BASE.channelSelect) {
          await interaction.deferUpdate();
          const channelId = interaction.values[0];
          const channel = interaction.guild.channels.cache.get(channelId)
            || (await interaction.guild.channels.fetch(channelId).catch(() => null));
          const result = await R.activatePanel(interaction.client, interaction.guild, channel, kind);
          await interaction.followUp({ content: result.message, ephemeral: true });
          return;
        }
      }

      if (interaction.isStringSelectMenu() && interaction.customId === BLOCK_SELECT_ID) {
        if (!canManageRegion(interaction)) {
          await interaction.reply({ content: NO_PERMISSION_TEXT, ephemeral: true });
          return;
        }
        const id = interaction.values[0];
        const r = stmts.removeBlockedUser.run(id);
        await interaction.update({
          content: r.changes > 0 ? `${E('ok')} تم إلغاء حجب <@${id}>.` : `${E('info')} <@${id}> مو محجوب أصلًا.`,
          components: [],
          allowedMentions: { parse: [] },
        });
        return;
      }

      if (interaction.isButton()) {
        const month = currentMonth();
        if (interaction.customId === 'panel_top_servers') {
          await interaction.deferReply({ ephemeral: true });
          const payload = await buildRegionBoardPayload(account);
          await interaction.editReply(payload);
          return;
        }
        if (interaction.customId === 'panel_top_members') {
          const rows = stmts.topMembersForGuild.all(interaction.guild.id, month, 10);
          const embed = buildTopMembersEmbed(interaction.guild, rows, month);
          await interaction.reply({ embeds: [embed], ephemeral: true });
          return;
        }
        if (interaction.customId === 'panel_search_member') {
          const modal = new ModalBuilder().setCustomId('panel_search_member_modal').setTitle('بحث عن عضو');
          const input = new TextInputBuilder().setCustomId('user_id_input').setLabel('آيدي العضو').setStyle(TextInputStyle.Short).setRequired(true);
          modal.addComponents(new ActionRowBuilder().addComponents(input));
          await interaction.showModal(modal);
          return;
        }
      }

      if (interaction.isModalSubmit() && interaction.customId === 'panel_search_member_modal') {
        const userId = interaction.fields.getTextInputValue('user_id_input').trim();
        const month = currentMonth();
        const row = stmts.getMember.get(interaction.guild.id, userId, month);
        const minutes = row ? row.minutes : 0;
        const hours = (minutes / 60).toFixed(1);
        await interaction.reply({ content: `${E('stats')} <@${userId}> عنده **${hours}** ساعة تفاعل هذا الشهر.`, ephemeral: true });
        return;
      }
      // زر/قائمة قديمة ما إلها معالج: نرد بدل "فشل التفاعل"
      if ((interaction.isMessageComponent() || interaction.isModalSubmit()) && !interaction.replied && !interaction.deferred) {
        await interaction.reply({ content: `${E('info')} هذا الزر قديم، استخدم اللوحة الجديدة أو \`/panel\`.`, ephemeral: true });
      }
    } catch (err) {
      // 10062 / 40060: ديسكورد سد التفاعل (تأخر أو انرد عليه)، ماكو شي نسويه
      if (err.code === 10062 || err.code === 40060) return console.warn('⚠️ تفاعل منتهي:', err.message);
      console.error('خطأ بمعالجة التفاعل:', err);
      if (interaction.isRepliable()) {
        const msg = { content: `${E('warn')} صار خطأ مؤقت، جرّب مرة ثانية بعد شوي.`, ephemeral: true };
        // followUp حتى ما نكتب الخطأ فوق رسالة موجودة
        if (interaction.deferred || interaction.replied) await interaction.followUp(msg).catch(() => {});
        else await interaction.reply(msg).catch(() => {});
      }
    }
  },
};
