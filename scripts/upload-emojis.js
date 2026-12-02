/**
 * يرفع إيموجيات المشروع (assets/emojis/*.png) كإيموجيات للتطبيق (Application Emojis)
 * ويحفظ آيديهم بـ emojis.json. شغّله مرة وحدة: npm run emojis
 * الإيموجيات الموجودة مسبقًا ما تنرفع مرتين (لو تريد تبدلها: احذفها من
 * Developer Portal ← Emojis، وشغّل الأمر من جديد).
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const API = 'https://discord.com/api/v10';
const PREFIX = 'vx_';
const DIR = path.join(__dirname, '..', 'assets', 'emojis');
const OUT = path.join(__dirname, '..', 'emojis.json');

const token = process.env.DISCORD_TOKEN;
const appId = process.env.CLIENT_ID;
if (!token || !appId) {
  console.error('❌ لازم DISCORD_TOKEN و CLIENT_ID بملف .env');
  process.exit(1);
}
const headers = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' };

async function call(method, url, body) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${API}${url}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 429) {
      const data = await res.json().catch(() => ({}));
      await new Promise((r) => setTimeout(r, Math.ceil((data.retry_after || 1) * 1000) + 200));
      continue;
    }
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${text}`);
    return text ? JSON.parse(text) : {};
  }
  throw new Error(`${method} ${url} → rate limited`);
}

(async () => {
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.png'));
  const existing = (await call('GET', `/applications/${appId}/emojis`)).items || [];
  const byName = new Map(existing.map((e) => [e.name, e]));
  const result = {};

  for (const file of files) {
    const key = path.basename(file, '.png');
    const name = `${PREFIX}${key}`;
    let emoji = byName.get(name);
    if (emoji) {
      console.log(`↺ موجود: ${name}`);
    } else {
      const image = `data:image/png;base64,${fs.readFileSync(path.join(DIR, file)).toString('base64')}`;
      emoji = await call('POST', `/applications/${appId}/emojis`, { name, image });
      console.log(`✅ انرفع: ${name}`);
    }
    result[key] = { id: emoji.id, animated: Boolean(emoji.animated) };
  }

  fs.writeFileSync(OUT, JSON.stringify(result, null, 2));
  console.log(`\n💾 انحفظ ${Object.keys(result).length} إيموجي بـ emojis.json — أعد تشغيل البوت.`);
})().catch((err) => { console.error('❌', err.message); process.exit(1); });
