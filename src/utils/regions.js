const { stmts } = require('../database');
const { E, icon } = require('./theme');

/** الريجنات المتاحة. المفتاح هو القيمة المخزنة بالداتابيس. */
const REGIONS = {
  // emoji = للنصوص، icon = للأزرار وخيارات القوائم
  gulf: { key: 'gulf', label: 'خليجي', emoji: E('gulf'), icon: icon('gulf') },
  iraq: { key: 'iraq', label: 'عراقي', emoji: E('iraq'), icon: icon('iraq') },
};

const isRegion = (r) => Boolean(REGIONS[r]);

/** آيديات السيرفرات المعيّنة لريجن معيّن */
function regionGuildIds(region) {
  return stmts.listServersByRegion.all(region).map((r) => r.guild_id);
}

module.exports = { REGIONS, isRegion, regionGuildIds };
