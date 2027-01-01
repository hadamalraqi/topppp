const { stmts } = require('../database');

/** يقبل discord.gg/xxx أو discord.com/invite/xxx فقط، ويرجع رابط كامل أو null */
function parseInvite(raw) {
  const m = String(raw || '').trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord\.com\/invite)\/([A-Za-z0-9-]{2,32})\/?$/i);
  return m ? `https://discord.gg/${m[1]}` : null;
}

/** الرابط المحفوظ يدويًا أولًا، وإلا رابط السيرفر المخصص (vanity)، وإلا null */
function serverLink(guildId, guild) {
  return stmts.getServerLink.get(guildId)?.url
    || parseInvite(guild?.vanityURLCode ? `discord.gg/${guild.vanityURLCode}` : '');
}

module.exports = { parseInvite, serverLink };
