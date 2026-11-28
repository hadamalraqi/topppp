/**
 * يرسم صور تجريبية ببيانات وهمية بدون ما تحتاج تشغل البوت أو تحط توكن.
 *   npm run preview   →  يطلع preview.png بمجلد المشروع
 * مفيد لما تعدّل القالب أو الإحداثيات بـ src/utils/regionImage.js
 */
const fs = require('fs');
const path = require('path');
const { createCanvas } = require('@napi-rs/canvas');
const { renderRegionImage } = require('../src/utils/regionImage');

// أيقونة وهمية ملوّنة (data URL) عشان نشوف شكل الأيقونة الدائرية
function fakeIcon(color1, color2) {
  const c = createCanvas(256, 256);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, color1);
  g.addColorStop(1, color2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return `data:image/png;base64,${c.toBuffer('image/png').toString('base64')}`;
}

const sample = [
  { name: 'Berlin Region 🔥', iconURL: fakeIcon('#ff6b1a', '#ffb347'), members: 12840, vanity: 'berlinn', before: 143, real: 96, bots: 12, idle: 35 },
  { name: 'سيرفر بغداد العظيم', iconURL: fakeIcon('#5865f2', '#9fa8ff'), members: 9762, vanity: 'baghdad', before: 88, real: 61, bots: 7, idle: 20 },
  { name: 'Very Long Server Name For Testing Wrapping', iconURL: fakeIcon('#12d26b', '#0a7a3d'), members: 512, before: 1204, real: 830, bots: 74, idle: 300 },
  { name: 'البصرة | Basra Community Voice', iconURL: null, members: 241, vanity: 'a-very-long-vanity-url-testing', before: 31, real: 19, bots: 2, idle: 10 },
  { name: 'Mini', iconURL: null, members: 12, before: 0, real: 0, bots: 0, idle: 0 },
];

(async () => {
  const voiceOut = path.join(__dirname, '..', 'preview.png');
  fs.writeFileSync(voiceOut, await renderRegionImage(sample));
  console.log(`✅ ريجن الفويس:  ${voiceOut}`);
})();
