const config = require('../config');
const { hasRegionAccess, NO_PERMISSION_TEXT } = require('../utils/region');
const R = require('../utils/regionActions');
const { stmts } = require('../database');
const { applyBlock, parseUserId, buildBlockedSelect } = require('../utils/blockActions');
const { setSpamLogChannelId } = require('../utils/botSettings');
const { E } = require('../utils/theme');

const COMMANDS = {
  add: { action: 'add', kind: 'voice' },
  remove: { action: 'remove', kind: 'voice' },
  list: { action: 'list', kind: 'voice' },
  panel: { action: 'panel', kind: 'voice' },
  block: { action: 'block' },
  unblock: { action: 'unblock' },
  listblock: { action: 'listblock' },
  blocklist: { action: 'listblock' },
  log: { action: 'setlog' },
};
const NO_PING = { parse: [], repliedUser: false };
const cut = (text) => (text.length > 1900 ? `${text.slice(0, 1900)}…` : text);

module.exports = {
  name: 'messageCreate',
  async execute(message) {
    if (message.author.bot || !message.guild) return;

    const content = message.content.trim();
    const prefix = config.commandPrefix;
    if (!content.startsWith(prefix)) return;

    const [rawName, ...args] = content.slice(prefix.length).trim().split(/\s+/);
    const spec = COMMANDS[(rawName || '').toLowerCase()];
    if (!spec) return;

    const reply = (options) => message.reply({ ...options, allowedMentions: NO_PING });

    try {
      const member = message.member ?? (await message.guild.members.fetch(message.author.id).catch(() => null));
      if (!hasRegionAccess(message.author.id, member?.permissions)) {
        await reply({ content: NO_PERMISSION_TEXT });
        return;
      }

      // ── listblock (أو unblock بدون آيدي): قائمة منسدلة بالمحجوبين ──
      if (spec.action === 'listblock' || (spec.action === 'unblock' && args.length === 0)) {
        const built = await buildBlockedSelect(message.client);
        if (!built) { await reply({ content: `${E('info')} ماكو أحد محجوب.` }); return; }
        await reply(built);
        return;
      }

      // ── block / unblock بالآيدي ──
      if (spec.action === 'block' || spec.action === 'unblock') {
        const id = parseUserId(args[0]);
        if (!id) {
          await reply({ content: `${E('err')} اكتب آيدي صحيح: \`` + prefix + spec.action + ' 123456789012345678`' });
          return;
        }
        if (spec.action === 'block') {
          const added = applyBlock(id, message.author.id);
          await reply({ content: added ? `${E('block')} تم حجب <@${id}>.` : `${E('info')} <@${id}> محجوب من قبل.` });
        } else {
          const r = stmts.removeBlockedUser.run(id);
          await reply({ content: r.changes > 0 ? `${E('ok')} تم إلغاء حجب <@${id}>.` : `${E('info')} <@${id}> مو محجوب.` });
        }
        return;
      }

      // ── log: يحدد هذا الروم كلوق تنبيهات السبام (الكتابي) ──
      if (spec.action === 'setlog') {
        setSpamLogChannelId(message.channel.id);
        await reply({ content: `${E('note')} صار روم <#${message.channel.id}> هو لوق السبام. أي عضو يسوي سبام بأي سيرفر، التنبيه يجي هنا.` });
        return;
      }

      // ── panel: رسالة فيها قوائم الفويس والكتابي ──
      if (spec.action === 'panel') {
        await reply(R.buildPanelChooser());
        return;
      }

      // ── add / remove / list (فويس فقط حالياً بالكتابي) ──
      const { action, kind } = spec;
      const k = R.KINDS[kind];
      const client = message.client;

      if (action === 'add') {
        if (args.length === 0) await reply(R.buildRegionMenu(kind));
        else {
          const result = R.addRegionServers(client, message.author.id, args.join(' '), kind);
          await reply({ content: cut(R.formatAddResult(result, kind)) });
        }
        return;
      }
      if (action === 'remove') {
        if (args.length > 0) {
          const ids = args.join(' ').split(/[\s,،;]+/).filter(Boolean);
          const { removed, total } = R.removeRegionServers(ids, kind);
          await reply({ content: removed > 0 ? `${E('trash')} تمت إزالة **${removed}** سيرفر. (المتبقي: **${total}**)` : `${E('info')} ما لقيت.` });
          return;
        }
        const built = R.buildRemoveSelect(client, kind);
        if (!built) { await reply({ content: `${E('info')} فاضي.` }); return; }
        await reply({ content: `${E('minus')} اختر السيرفر:`, components: [built.select] });
        return;
      }
      if (action === 'list') {
        await reply({ embeds: [R.buildRegionListEmbed(client, kind)] });
      }
    } catch (err) {
      console.error('خطأ بأمر الرسائل:', err);
    }
  },
};
