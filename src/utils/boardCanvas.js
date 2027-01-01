/**
 * تصميم اللوحة الموحد (فويس + كتابي): 3 بطاقات للأوائل، صفوف 4-6، ودليل ألوان.
 * الخلفية والشعار من assets/brand/
 */
const path = require('path');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const config = require('../config');

const ASSETS = path.join(__dirname, '..', '..', 'assets');
GlobalFonts.registerFromPath(path.join(ASSETS, 'fonts', 'Arimo-Bold.ttf'), 'RegionLatin');
GlobalFonts.registerFromPath(path.join(ASSETS, 'fonts', 'Tajawal-ExtraBold.ttf'), 'RegionArabic');

const W = 1385;
const H = 940;
const INK = '#2a2150';
const BG_STOPS = [[0, '#f2b2e9'], [0.35, '#bdc0e1'], [0.65, '#85d2dd'], [1, '#2fe6da']];
const font = (s) => `${s}px RegionLatin, RegionArabic, "Noto Sans Arabic", sans-serif`;
const arFont = (s) => `${s}px RegionArabic, RegionLatin, "Noto Sans Arabic", sans-serif`;

let brandPromise;
function brand() {
  if (!brandPromise) {
    const load = (f) => loadImage(path.join(ASSETS, 'brand', f));
    brandPromise = Promise.all(['logo.png', 'palms-left.png', 'palms-right.png', 'iraqi-region.png'].map(load))
      .then(([logo, left, right, word]) => ({ logo, left, right, word }));
  }
  return brandPromise;
}

const iconCache = new Map();
async function loadIcon(url) {
  if (!url) return null;
  if (iconCache.has(url)) return iconCache.get(url);
  let img = null;
  try {
    if (url.startsWith('data:')) img = await loadImage(url);
    else {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.ok) img = await loadImage(Buffer.from(await res.arrayBuffer()));
    }
  } catch (err) {
    console.warn('⚠️ تعذر تحميل أيقونة السيرفر:', err.message);
  }
  if (iconCache.size >= 60) iconCache.delete(iconCache.keys().next().value);
  if (img) iconCache.set(url, img); // الفشل ما ينخزن، ينعاد بالتحديث الجاي
  return img;
}

const cleanName = (raw) => String(raw || '').replace(/[\p{Extended_Pictographic}\u200d\ufe0f\u20e3]/gu, '').replace(/\s+/g, ' ').trim() || '—';
const isRtl = (t) => /^[^A-Za-z]*[\u0600-\u06FF]/.test(t);
const count = (v) => {
  const n = Math.max(0, Math.round(Number(v) || 0));
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1e5) return `${Math.round(n / 1000)}K`;
  return n.toLocaleString('en-US');
};

function box(ctx, x, y, w, h, r, fill, stroke, lw = 1.5) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
}

function text(ctx, str, x, y, { size = 20, color = INK, align = 'center', max = 9999, ar = false } = {}) {
  let t = String(str);
  const set = () => { ctx.font = ar ? arFont(size) : font(size); };
  set();
  while (size > 14 && ctx.measureText(t).width > max) { size -= 1; set(); }
  if (ctx.measureText(t).width > max) {
    while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
    t += '…';
  }
  ctx.direction = isRtl(t) ? 'rtl' : 'ltr';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(t, x, y);
  return ctx.measureText(t).width;
}

function avatar(ctx, img, name, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (img) {
    const s = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, cx - r, cy - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = '#7b6fc4';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    text(ctx, [...cleanName(name)][0].toUpperCase(), cx, cy + 2, { size: r, color: '#fff' });
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
}

function stat(ctx, x, y, w, h, col, entry) {
  box(ctx, x, y, w, h, 14, 'rgba(255,255,255,0.88)');
  text(ctx, col.label, x + w / 2, y + 17, { size: 15, color: col.color, max: w - 10, ar: true });
  text(ctx, count(entry[col.key]), x + w / 2, y + h - 21, { size: 29, color: col.color, max: w - 10, ar: true });
}

function podium(ctx, entry, img, rank, x, y, w, h, cols) {
  const first = rank === 1;
  const cx = x + w / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(40,25,90,0.30)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  box(ctx, x, y, w, h, 28, 'rgba(255,255,255,0.46)');
  ctx.restore();
  box(ctx, x, y, w, h, 28, 'rgba(0,0,0,0)', first ? '#ffd56a' : '#ffffff', first ? 3 : 1.5);

  const r = first ? 55 : 46;
  const ay = y + 30 + r;
  avatar(ctx, img, entry.name, cx, ay, r);

  const medal = ['#f2a900', '#8d93b8', '#c9784f'][rank - 1];
  ctx.beginPath();
  ctx.arc(cx, y, 23, 0, Math.PI * 2);
  ctx.fillStyle = medal;
  ctx.fill();
  text(ctx, rank, cx, y + 2, { size: 25, color: '#fff', ar: true });

  let ty = ay + r + 24;
  text(ctx, cleanName(entry.name), cx, ty, { size: first ? 28 : 21, max: w - 36 });
  ty += first ? 31 : 27;
  const vanity = /^[A-Za-z0-9-]{2,32}$/.test(entry.vanity || '') ? `  •  discord.gg/${entry.vanity}` : '';
  text(ctx, `member: ${entry.members || 0}${vanity}`, cx, ty, { size: 15, color: '#43386f', max: w - 30 });

  const pad = 20;
  const bw = (w - pad * 2 - 10) / 2;
  const by = y + h - 146;
  cols.forEach((col, i) => stat(ctx, x + pad + (i % 2) * (bw + 10), by + Math.floor(i / 2) * 68, bw, 61, col, entry));
}

function listRow(ctx, entry, img, rank, y, cols) {
  box(ctx, 48, y, 1289, 90, 24, 'rgba(255,255,255,0.44)', '#ffffff');
  text(ctx, rank, 96, y + 46, { size: 42, ar: true });
  avatar(ctx, img, entry.name, 172, y + 45, 33);
  text(ctx, cleanName(entry.name), 224, y + 32, { size: 21, align: 'left', max: 420 });
  const vanity = /^[A-Za-z0-9-]{2,32}$/.test(entry.vanity || '') ? `   discord.gg/${entry.vanity}` : '';
  text(ctx, `member: ${entry.members || 0}${vanity}`, 224, y + 62, { size: 15, color: '#43386f', align: 'left', max: 420 });
  // من اليسار لليمين: الأخضر، الأحمر، الأصفر، السماوي (مثل التصميم المطلوب)
  [cols[1], cols[0], cols[2], cols[3]].forEach((col, i) => stat(ctx, 672 + i * 164, y + 10, 150, 70, col, entry));
}

/**
 * cols = [أعلى يمين، أعلى يسار، أسفل يسار، أسفل يمين] = [{key,label,color,legend}]
 */
async function renderBoard(entries, { title, region, cols }) {
  const b = await brand();
  const shown = entries.slice(0, 15);
  const height = H + Math.max(0, shown.length - 6) * 98; // اللوحة تطول حسب عدد السيرفرات
  const icons = await Promise.all(shown.map((e) => loadIcon(e.iconURL)));

  const canvas = createCanvas(W, height);
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, height);
  BG_STOPS.forEach(([p, c]) => g.addColorStop(p, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, height);
  ctx.globalAlpha = 0.6;
  ctx.drawImage(b.left, 0, height - b.left.height);
  ctx.drawImage(b.right, W - b.right.width, height - b.right.height);
  ctx.globalAlpha = 1;

  // الرأس: اسم الريجن يسار، العنوان بالنص، الشعار يمين
  if (region === 'iraq') {
    const h = 96;
    ctx.drawImage(b.word, 48, 6, (b.word.width * h) / b.word.height, h);
  } else if (region === 'gulf') {
    text(ctx, 'Gulf Region', 48, 52, { size: 40, color: '#fff', align: 'left' });
  }
  text(ctx, title, W / 2, 46, { size: 36, ar: true });
  if (config.boardLink) text(ctx, config.boardLink, W / 2, 84, { size: 18, color: '#43386f' });
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(W - 134, 12, 86, 86, 22);
  ctx.clip();
  ctx.drawImage(b.logo, W - 134, 12, 86, 86);
  ctx.restore();

  // ترتيب البطاقات: الثاني يسار، الأول بالنص، الثالث يمين
  const spots = [[492, 130, 402, 388], [60, 170, 400, 350], [925, 170, 400, 350]];
  shown.slice(0, 3).forEach((e, i) => podium(ctx, e, icons[i], i + 1, ...spots[i], cols));
  shown.slice(3).forEach((e, i) => listRow(ctx, e, icons[i + 3], i + 4, 540 + i * 98, cols));

  box(ctx, 48, height - 102, 1289, 82, 22, 'rgba(255,255,255,0.80)', '#ffffff');
  const slot = 1289 / cols.length;
  cols.forEach((col, i) => {
    const right = 1337 - i * slot - 36;
    ctx.beginPath();
    ctx.arc(right, height - 61, 12, 0, Math.PI * 2);
    ctx.fillStyle = col.color;
    ctx.fill();
    text(ctx, col.legend, right - 24, height - 60, { size: 22, align: 'right', max: slot - 76, ar: true });
  });

  return canvas.toBuffer('image/png');
}

module.exports = { renderBoard };
