/**
 * مزامنة الإيموجيات المخصصة مع حساب البوت (Application Emojis) — تلقائيًا عند تشغيل البوت.
 *  - يقرأ إيموجيات التطبيق الحالية من ديسكورد (دائمًا آيدي صحيحة وحديثة).
 *  - يرفع الناقص من assets/emojis/*.png.
 *  - يحدّث الثيم بالذاكرة + يحفظ emojis.json (نسخة احتياطية).
 * أي فشل ما يوقف البوت: يرجع للإيموجيات العادية ويطبع السبب بالكونسول.
 */
const fs = require('fs');
const path = require('path');
const theme = require('./theme');

const API = 'https://discord.com/api/v10';
const DIR = path.join(__dirname, '..', '..', 'assets', 'emojis');
const OUT = path.join(__dirname, '..', '..', 'emojis.json');

async function call(token, method, url, body) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(`${API}${url}`, {
      method,
      signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429) {
      const data = await res.json().catch(() => ({}));
      await new Promise((r) => setTimeout(r, Math.ceil((data.retry_after || 1) * 1000) + 250));
      continue;
    }
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : {};
  }
  throw new Error(`${method} ${url} → rate limited`);
}

/** @returns {Promise<{ok:boolean, ready:number, total:number, uploaded:number, error?:string}>} */
async function syncEmojis({ token, clientId, log = console.log } = {}) {
  const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith('.png')) : [];
  const total = files.length;
  try {
    if (!token || !clientId) throw new Error('DISCORD_TOKEN / CLIENT_ID ناقصين');
    const existing = (await call(token, 'GET', `/applications/${clientId}/emojis`)).items || [];
    const byName = new Map(existing.map((e) => [e.name, e]));
    const map = {};
    let uploaded = 0;

    for (const file of files) {
      const key = path.basename(file, '.png');
      const name = `${theme.PREFIX}${key}`;
      let emoji = byName.get(name);
      if (!emoji) {
        const image = `data:image/png;base64,${fs.readFileSync(path.join(DIR, file)).toString('base64')}`;
        emoji = await call(token, 'POST', `/applications/${clientId}/emojis`, { name, image });
        uploaded += 1;
      }
      map[key] = { id: emoji.id, animated: Boolean(emoji.animated) };
    }

    theme.setIds(map);
    try { fs.writeFileSync(OUT, JSON.stringify(map, null, 2)); } catch (_) {}
    log(`🎨 الإيموجيات المخصصة جاهزة: ${Object.keys(map).length}/${total}` + (uploaded ? ` (انرفع ${uploaded} جديد)` : ''));
    return { ok: true, ready: Object.keys(map).length, total, uploaded };
  } catch (err) {
    log(`⚠️ تعذر تجهيز الإيموجيات المخصصة، راح تظهر العادية مؤقتًا: ${err.message}`);
    return { ok: false, ready: 0, total, uploaded: 0, error: err.message };
  }
}

module.exports = { syncEmojis };
