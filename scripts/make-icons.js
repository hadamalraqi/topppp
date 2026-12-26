const fs = require('fs');
const path = require('path');
const { createCanvas, Path2D, GlobalFonts } = require('@napi-rs/canvas');
const root = path.join(__dirname, '..', 'assets');
GlobalFonts.registerFromPath(path.join(root, 'fonts', 'Arimo-Bold.ttf'), 'IconNum');

const c = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
// كل أيقونة على شبكة 24×24
const I = {
  voice: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0z M5 11a7 7 0 0 0 14 0 M12 18v3 M8 21h8',
  text: 'M4 5h16v11H10l-5 4v-4H4z M8 9h8 M8 12h5',
  gulf: 'M12 21c0-5 0-8 2-11 M14 10c-2-4-6-4-9-1 M14 10c0-4 3-6 6-5 M14 10c3-2 6-1 7 3 M14 10c-4 0-6 2-7 5 M7 21h11',
  iraq: 'M5 21V3 M5 4h15v11H5 M9 9.5h2 M12.5 9.5h1 M15 9.5h2',
  globe: `${c(12, 12, 9)} M3 12h18 M12 3c-6 5-6 13 0 18 M12 3c6 5 6 13 0 18`,
  refresh: 'M20 11a8 8 0 0 0-14-4L4 9 M4 4v5h5 M4 13a8 8 0 0 0 14 4l2-2 M20 20v-5h-5',
  search: `${c(10.5, 10.5, 6.5)} M15.5 15.5L21 21`,
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0z M7 6H4c0 4 2 5 3 5 M17 6h3c0 4-2 5-3 5 M12 14v5 M8 20h8',
  star: 'M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9l-5.4 2.9 1.1-6.1-4.5-4.3 6.1-.8z',
  crown: 'M4 17L3 7l5 4 4-7 4 7 5-4-1 10z M5 21h14',
  hourglass: 'M6 3h12 M6 21h12 M8 3c0 5 8 7 8 9s-8 4-8 9 M16 3c0 5-8 7-8 9s8 4 8 9',
  ok: `${c(12, 12, 9)} M8 12.5l3 3 5-6`,
  err: `${c(12, 12, 9)} M9 9l6 6 M15 9l-6 6`,
  warn: 'M12 3.5L22 20H2z M12 10v4 M12 17v.2',
  info: `${c(12, 12, 9)} M12 11v6 M12 7.5v.2`,
  stats: 'M4 20h16 M7 20v-6 M12 20V5 M17 20v-10',
  block: `${c(12, 12, 9)} M6 6l12 12`,
  trash: 'M4 6h16 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  list: 'M9 6h11 M9 12h11 M9 18h11 M4 6h.2 M4 12h.2 M4 18h.2',
  pin: 'M12 21v-6 M8 3h8l-1 6 3 4v2H6v-2l3-4z',
  note: 'M5 3h10l4 4v14H5z M15 3v4h4 M8 12h8 M8 16h6',
  calendar: 'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4',
  alert: 'M6 17v-6a6 6 0 0 1 12 0v6z M4 20h16 M12 2v1 M3 6l1.5 1 M21 6l-1.5 1',
  user: `${c(12, 8, 4)} M4 21c0-5 4-7 8-7s8 2 8 7`,
  home: 'M3 11l9-8 9 8 M5 10v11h14V10 M10 21v-6h4v6',
  timer: `${c(12, 13.5, 7.5)} M12 9.5v4l3 2 M9 2.5h6 M12 2.5V6`,
  settings: 'M4 7h10 M18 7h2 M4 17h2 M10 17h10 M14 4.5v5 M18 4.5v5 M6 14.5v5 M10 14.5v5',
  move: 'M4 8h15 M15 4l4 4-4 4 M20 16H5 M9 12l-4 4 4 4',
};

const out = path.join(root, 'emojis');
const draw = (name, fn) => {
  const cv = createCanvas(128, 128);
  const ctx = cv.getContext('2d');
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  fn(ctx);
  fs.writeFileSync(path.join(out, `${name}.png`), cv.toBuffer('image/png'));
};
for (const [name, d] of Object.entries(I)) {
  draw(name, (ctx) => { ctx.scale(128 / 24, 128 / 24); ctx.lineWidth = 1.7; ctx.stroke(new Path2D(d)); });
}
for (let n = 1; n <= 10; n++) {
  draw(`r${n}`, (ctx) => {
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(64, 64, 56, 0, Math.PI * 2); ctx.stroke();
    ctx.font = `${n === 10 ? 54 : 66}px IconNum`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(n), 64, 68);
  });
}
console.log('done');
