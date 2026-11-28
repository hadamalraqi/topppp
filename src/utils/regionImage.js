const path = require('path');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');

/**
 * يرسم صور لوحات الريجن فوق القوالب الجاهزة (مجلد assets):
 *
 *  1) ريجن الفويس   — assets/region-template.png
 *     [ أيقونة ] [ اسم + member + اختصار ] [ قبل الفحص / متفاعلين / بوتات / خاملين ]
 *
 * القالب فيه الخلفية والأرقام 1-6 والعناوين، والكود يعبّي بس الخانات الفارغة.
 * لو تحركت الخانات، عدّل VOICE_ROWS تحت.
 */

const ASSETS_DIR = path.join(__dirname, '..', '..', 'assets');
const TEMPLATE_FILES = {
  voice: path.join(ASSETS_DIR, 'region-template.png'),
};

// ── الخطوط ──
// Arimo Bold (عائلة Arial/Helvetica) = أقرب خط لخط الأرقام والأسماء اللاتينية بالقالب (discord.gg/berlinn).
// Tajawal (رخصة OFL) للحروف العربية: الخط الأول ما فيه عربي، فكل حرف عربي ينتقل تلقائيًا للخط الثاني.
const FONT_LATIN = 'RegionLatin';
const FONT_AR = 'RegionArabic';
for (const [file, alias] of [
  ['Arimo-Bold.ttf', FONT_LATIN],
  ['Tajawal-ExtraBold.ttf', FONT_AR],
]) {
  const ok = GlobalFonts.registerFromPath(path.join(ASSETS_DIR, 'fonts', file), alias);
  if (!ok) console.warn(`⚠️ تعذر تحميل الخط ${file} - راح يستخدم خط النظام.`);
}
const font = (size) => `${size}px ${FONT_LATIN}, ${FONT_AR}, "Noto Sans Arabic", "Segoe UI", sans-serif`;
// خط الأرقام = Tajawal ExtraBold
const fontNumbers = (size) => `${size}px ${FONT_AR}, ${FONT_LATIN}, "Noto Sans Arabic", "Segoe UI", sans-serif`;

// ── ألوان الأرقام (نفس ألوان الدليل بالقالب) ──
const COLORS = {
  before: '#ff3232', // قبل الفحص
  real: '#12d26b',   // العدد بعد الفحص (المتفاعلين)
  idle: '#ddd79f',   // الحسابات الخاملة
  bots: '#5fe4ea',   // البوتات بالرومات الصوتية
  name: '#ffffff',
  sub: '#f0e9ff',
  link: '#bfe0ff', // لون رابط الاختصار
  outline: 'rgba(12, 10, 32, 0.88)',
};

/**
 * إحداثيات كل صف داخل القالب (بكسل، مقاسة من القالبين، وكل صف مرسوم يدويًا فمواقعها تختلف شوي):
 *  x, right : الحد الأيسر والأيمن للصف        y, h : أعلى الصف وارتفاعه
 *  d1 : فاصل (أيقونة | اسم)    d2 : فاصل (اسم | مربعات الأرقام)    d3 : فاصل عمودي بين عمودي الأرقام
 *  d4 : (الكتابي فقط) فاصل (مربعات الأرقام | خانة المعلومات)
 *  midY : الفاصل الأفقي بين صفّي الأرقام
 */
const VOICE_ROWS = [
  { x: 134, y: 7,   h: 140, d1: 269, d2: 461, d3: 615, right: 774, midY: 77 },
  { x: 134, y: 165, h: 139, d1: 269, d2: 461, d3: 615, right: 774, midY: 235 },
  { x: 134, y: 323, h: 140, d1: 269, d2: 461, d3: 615, right: 774, midY: 393 },
  { x: 134, y: 480, h: 140, d1: 269, d2: 461, d3: 615, right: 774, midY: 550 },
  { x: 134, y: 639, h: 139, d1: 269, d2: 461, d3: 615, right: 774, midY: 708 },
  { x: 134, y: 797, h: 138, d1: 269, d2: 461, d3: 615, right: 774, midY: 866 },
];

const LAYOUT_ROWS = VOICE_ROWS; // عدد الصفوف (6)

// مكان الرقم داخل المربع: تحت العنوان المكتوب بالقالب
const NUMBER_OFFSET_FROM_CELL_TOP = 53;

// تقريب الأيقونة/الاسم/الأرقام شوي ليمين (داخل كل خانة)، بناءً على طلب المستخدم
const X_NUDGE = -4.5;

// ── تحميل القوالب والأيقونات (كاش) ──
const templatePromises = {};
function getTemplate(kind) {
  if (!templatePromises[kind]) {
    templatePromises[kind] = loadImage(TEMPLATE_FILES[kind]).then((img) => {
      // تشخيص: لو المقاس طلع أصغر من المتوقع، معناها الملف المرفوع على السيرفر ناقص/قديم
      console.log(`🖼️ قالب ${kind}: ${TEMPLATE_FILES[kind]} — ${img.width}×${img.height}`);
      return img;
    });
  }
  return templatePromises[kind];
}

const iconCache = new Map(); // url -> Image | null
async function loadIcon(url) {
  if (!url) return null;
  if (iconCache.has(url)) return iconCache.get(url);
  let img = null;
  try {
    const res = await fetch(url);
    if (res.ok) img = await loadImage(Buffer.from(await res.arrayBuffer()));
  } catch (err) {
    console.warn('⚠️ تعذر تحميل أيقونة السيرفر:', err.message);
  }
  if (iconCache.size >= 60) iconCache.delete(iconCache.keys().next().value);
  iconCache.set(url, img);
  return img;
}

// ── أدوات نصوص ──
const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LATIN_RE = /[A-Za-z]/;

function baseDirection(text) {
  const a = text.search(ARABIC_RE);
  const l = text.search(LATIN_RE);
  if (a === -1) return 'ltr';
  if (l === -1) return 'rtl';
  return a < l ? 'rtl' : 'ltr';
}

// الخط ما يدعم الإيموجي، فنشيلها من اسم السيرفر بدل ما تطلع مربعات
function cleanName(raw) {
  const cleaned = String(raw || '')
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f\u20e3]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || String(raw || '').trim() || '—';
}

function outlinedText(ctx, text, x, y, fill, lineWidth = 5) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = COLORS.outline;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function plainText(ctx, text, x, y, fill) {
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function ellipsize(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

// يقسم النص لسطر أو سطرين حسب العرض المتاح، ويرجع null إذا ما اكتفى
function wrapWords(ctx, text, maxWidth, maxLines) {
  if (ctx.measureText(text).width <= maxWidth) return [text];
  if (maxLines < 2) return null;
  const words = text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (!current) return null; // كلمة وحدها أعرض من الخانة
      lines.push(current);
      current = word;
      if (ctx.measureText(current).width > maxWidth) return null;
    }
  }
  lines.push(current);
  return lines.length <= maxLines ? lines : null;
}

// آخر حل للأسماء الطويلة جداً: سطرين، والسطر الثاني ينقطع بـ …
function twoLinesWithEllipsis(ctx, text, maxWidth) {
  const words = text.split(' ');
  let first = '';
  let i = 0;
  while (i < words.length) {
    const candidate = first ? `${first} ${words[i]}` : words[i];
    if (ctx.measureText(candidate).width > maxWidth) break;
    first = candidate;
    i += 1;
  }
  if (!first) return [ellipsize(ctx, text, maxWidth)]; // أول كلمة لحالها أطول من الخانة
  const rest = words.slice(i).join(' ');
  return rest ? [first, ellipsize(ctx, rest, maxWidth)] : [first];
}

function fitName(ctx, text, maxWidth, compact = false) {
  // compact = لما يكون تحت الاسم 3 أسطر (القالب الكتابي) فنصغّر الاسم شوي
  const attempts = compact
    ? [
        { size: 26, maxLines: 1 },
        { size: 22, maxLines: 1 },
        { size: 19, maxLines: 2 },
        { size: 17, maxLines: 2 },
      ]
    : [
        { size: 30, maxLines: 1 },
        { size: 26, maxLines: 1 },
        { size: 23, maxLines: 2 },
        { size: 20, maxLines: 2 },
        { size: 18, maxLines: 2 },
      ];
  for (const a of attempts) {
    ctx.font = font(a.size);
    const lines = wrapWords(ctx, text, maxWidth, a.maxLines);
    if (lines) return { size: a.size, lines };
  }
  ctx.font = font(18);
  return { size: 18, lines: twoLinesWithEllipsis(ctx, text, maxWidth) };
}

// ── رسم الأجزاء ──
function drawIcon(ctx, img, name, cx, cy, radius) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (img) {
    // تغطية كاملة للدائرة مع الحفاظ على النسبة
    const side = Math.min(img.width, img.height);
    const sx = (img.width - side) / 2;
    const sy = (img.height - side) / 2;
    ctx.drawImage(img, sx, sy, side, side, cx - radius, cy - radius, radius * 2, radius * 2);
  } else {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();
    ctx.save();
    ctx.font = font(46);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'ltr';
    outlinedText(ctx, [...cleanName(name)][0]?.toUpperCase() || '?', cx, cy + 2, COLORS.name, 5);
  }
  ctx.restore();
}

// أسطر تحت الاسم: member: 1900  +  discord.gg/اختصار (إذا السيرفر عنده اختصار فقط)
function buildSubLines(entry) {
  const lines = [];
  const members = Math.max(0, Math.round(Number(entry.members) || 0));
  lines.push({ text: `member: ${members}`, size: 18, color: COLORS.sub });

  const vanity = String(entry.vanity || '').trim();
  if (/^[A-Za-z0-9-]{2,32}$/.test(vanity)) {
    lines.push({ text: `discord.gg/${vanity}`, size: 15, color: COLORS.link, shrink: true });
  }
  return lines;
}

const SUB_GAP = 7;

function subsHeight(subs) {
  if (subs.length === 0) return 0;
  return subs.reduce((sum, l) => sum + l.size * 1.2, 0) + SUB_GAP * (subs.length - 1);
}

// يرسم الأسطر الصغيرة (نصوص لاتينية/أرقام فنرسمها LTR) من الأعلى top نازلين
function drawSubLines(ctx, subs, cx, top, maxWidth) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'ltr';
  let y = top;
  for (const sub of subs) {
    let fontSize = sub.size;
    ctx.font = font(fontSize);
    // الاختصار الطويل: نصغّر الخط لين يتسع، وإذا ما كفى نقطعه بـ …
    while (sub.shrink && fontSize > 13 && ctx.measureText(sub.text).width > maxWidth) {
      fontSize -= 1;
      ctx.font = font(fontSize);
    }
    const text = sub.shrink ? ellipsize(ctx, sub.text, maxWidth) : sub.text;
    y += (sub.size * 1.2) / 2;
    plainText(ctx, text, cx, y, sub.color); // عدد الأعضاء ورابط السيرفر: بدون خط أسود
    y += (sub.size * 1.2) / 2 + SUB_GAP;
  }
}

// خانة الاسم: الاسم (سطر أو سطرين) + (اختياريًا) أسطر صغيرة تحته
function drawNameBlock(ctx, row, entry, subs = [], compact = false) {
  const cellCx = (row.d1 + row.d2) / 2 + X_NUDGE;
  const maxWidth = row.d2 - row.d1 - 26;
  const name = cleanName(entry.name);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = baseDirection(name);
  const { size, lines } = fitName(ctx, name, maxWidth, compact);

  const lineH = size * 1.22;
  const nameToSubGap = subs.length ? 8 : 0;
  const blockH = lines.length * lineH + nameToSubGap + subsHeight(subs);
  const top = row.y + row.h / 2 - blockH / 2;

  ctx.font = font(size);
  let y = top + lineH / 2;
  for (const line of lines) {
    plainText(ctx, line, cellCx, y, COLORS.name);
    y += lineH;
  }

  if (subs.length) drawSubLines(ctx, subs, cellCx, top + lines.length * lineH + nameToSubGap, maxWidth);
  ctx.textAlign = 'center';
}

// 1234 → 1,234 ، وإذا وصل المليون → 1.2M
function formatCount(value) {
  const n = Math.max(0, Math.round(Number(value) || 0));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`;
  return n.toLocaleString('en-US');
}

function drawNumber(ctx, value, cx, cellTop, color) {
  const text = formatCount(value);
  let size = 25;
  ctx.font = fontNumbers(size);
  while (size > 22 && ctx.measureText(text).width > 128) { // لا يطلع الرقم من المربع
    size -= 1;
    ctx.font = fontNumbers(size);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.direction = 'ltr';
  ctx.fillStyle = color;

  // نوسّط الرقم على ارتفاعه الفعلي المرسوم (ink box) بدل baseline='middle':
  // خط Tajawal معدّل لحروف عربية لها "ذيول" تحت السطر (مثل ي، ج)، فـ 'middle' يحسب
  // مركز الرقم بالاعتماد على أبعاد الخط الكاملة فيطلع الرقم لفوق ويخلي فراغ تحته.
  // القياس هنا يعتمد بس على شكل الرقم المرسوم فعليًا، فيصير بالنص تمامًا.
  const targetCenterY = cellTop + NUMBER_OFFSET_FROM_CELL_TOP;
  const m = ctx.measureText(text);
  const asc = m.actualBoundingBoxAscent || 0;
  const desc = m.actualBoundingBoxDescent || 0;
  const baselineY = (asc || desc) ? targetCenterY + (asc - desc) / 2 : targetCenterY;

  ctx.fillText(text, cx, baselineY);
}

async function renderBoard(kind, rows, entries, drawRow) {
  const template = await getTemplate(kind);
  const canvas = createCanvas(template.width, template.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(template, 0, 0);

  const shown = entries.slice(0, rows.length);
  const icons = await Promise.all(shown.map((e) => loadIcon(e.iconURL)));

  shown.forEach((entry, i) => {
    const row = rows[i];
    drawIcon(ctx, icons[i], entry.name, (row.x + row.d1) / 2 + X_NUDGE, row.y + row.h / 2, 50);
    drawRow(ctx, row, entry, i);
  });

  return canvas.toBuffer('image/png');
}

/**
 * صورة ريجن الفويس.
 * @param {Array<{name:string, iconURL?:string|null, members:number, vanity?:string|null,
 *                before:number, real:number, bots:number, idle:number}>} entries  حتى 5 سيرفرات، مرتبة من الأول
 * @returns {Promise<Buffer>} PNG
 */
function renderRegionImage(entries) {
  return renderBoard('voice', VOICE_ROWS, entries, (ctx, row, entry) => {
    drawNameBlock(ctx, row, entry, buildSubLines(entry)); // الاسم + member + الاختصار

    drawNumber(ctx, entry.real,   (row.d2 + row.d3) / 2 + X_NUDGE,    row.y,    COLORS.real);   // أعلى يسار: عدد المتفاعلين
    drawNumber(ctx, entry.before, (row.d3 + row.right) / 2 + X_NUDGE, row.y,    COLORS.before); // أعلى يمين: العدد قبل الفحص
    drawNumber(ctx, entry.idle,   (row.d2 + row.d3) / 2 + X_NUDGE,    row.midY, COLORS.idle);   // أسفل يسار: عدد الخاملين
    drawNumber(ctx, entry.bots,   (row.d3 + row.right) / 2 + X_NUDGE, row.midY, COLORS.bots);   // أسفل يمين: عدد البوتات
  });
}

module.exports = { renderRegionImage, LAYOUT_ROWS, VOICE_ROWS };
