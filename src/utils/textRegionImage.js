/** لوحة الكتابي — الرسم الفعلي بـ boardCanvas.js */
const { renderBoard } = require('./boardCanvas');

const LAYOUT_ROWS = Array(6).fill(null);

const COLS = [
  { key: 'month', label: 'رسائل الشهر', color: '#d91e45', legend: 'رسائل الشهر' },
  { key: 'today', label: 'رسائل اليوم', color: '#078a5b', legend: 'رسائل اليوم' },
  { key: 'week', label: 'رسائل الأسبوع', color: '#9a6a00', legend: 'رسائل الأسبوع' },
  { key: 'talkers', label: 'المحادثين', color: '#08759a', legend: 'المحادثين' },
];

const renderTextRegionImage = (entries, region = null) =>
  renderBoard(entries, { title: 'لوحة متصدرين الكتابي', region, cols: COLS });

module.exports = { renderTextRegionImage, LAYOUT_ROWS };
