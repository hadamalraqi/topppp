const { PermissionFlagsBits } = require('discord.js');
const config = require('../config');
const { E } = require('./theme');

/** آيدي سيرفر ديسكورد صالح = أرقام فقط (17 إلى 20 رقم) */
function isValidGuildId(value) {
  return /^\d{17,20}$/.test(String(value || '').trim());
}

/** رابط دعوة البوت لأي سيرفر ينضاف للريجن (عرض القنوات + إرسال + إيمبد + ملفات) */
function inviteUrl() {
  return (
    `https://discord.com/oauth2/authorize?client_id=${config.clientId}` +
    `&scope=bot%20applications.commands&permissions=52224`
  );
}

/**
 * مين يقدر يضيف/يشيل سيرفرات؟
 *  - إذا OWNER_IDS محدد: فقط الي آيديهم هناك.
 *  - وإلا: أي شخص عنده Manage Server.
 */
function hasRegionAccess(userId, permissions) {
  if (config.ownerIds.length > 0) return config.ownerIds.includes(userId);
  return Boolean(permissions?.has(PermissionFlagsBits.ManageGuild));
}

function canManageRegion(interaction) {
  return hasRegionAccess(interaction.user.id, interaction.memberPermissions);
}

const NO_PERMISSION_TEXT = `${E('err')} ما عندك صلاحية تستخدم هذا الأمر.`;

module.exports = { isValidGuildId, inviteUrl, hasRegionAccess, canManageRegion, NO_PERMISSION_TEXT };
