/** رفع/مزامنة الإيموجيات يدويًا: npm run emojis (البوت يسوي نفس الشي تلقائيًا عند التشغيل) */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { syncEmojis } = require('../src/utils/emojiSync');

syncEmojis({ token: process.env.DISCORD_TOKEN, clientId: process.env.CLIENT_ID }).then((r) => process.exit(r.ok ? 0 : 1));
