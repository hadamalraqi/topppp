/** لوحة الفويس — الرسم الفعلي بـ boardCanvas.js */
const { renderBoard } = require('./boardCanvas');

const { getOpt } = require('./botSettings');

const ROW_CHOICES = [6, 8, 10, 12, 15];
/** عدد السيرفرات بلوحة الفويس (يتغير من /panel، الافتراضي 6) */
const voiceRows = () => Number(getOpt('voice_rows')) || 6;

const COLS = [
  { key: 'before', label: 'العدد قبل الفحص', color: '#d91e45', legend: 'قبل الفحص' },
  { key: 'real', label: 'العدد بعد الفحص', color: '#078a5b', legend: 'المجموع بعد الفحص' },
  { key: 'idle', label: 'عدد الخاملين', color: '#9a6a00', legend: 'الحسابات الخاملة' },
  { key: 'bots', label: 'عدد البوتات', color: '#08759a', legend: 'البوتات بالرومات الصوتية' },
];

const renderRegionImage = (entries, region = null) =>
  renderBoard(entries, { title: 'لوحة متصدرين الريجن', region, cols: COLS });

module.exports = { renderRegionImage, voiceRows, ROW_CHOICES };
