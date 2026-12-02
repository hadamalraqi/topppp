const { stmts } = require('../database');

/** الريجنات المتاحة. المفتاح هو القيمة المخزنة بالداتابيس. */
const REGIONS = {
  gulf: { key: 'gulf', label: 'خليجي', emoji: '🌴' },
  iraq: { key: 'iraq', label: 'عراقي', emoji: '🇮🇶' },
};

const isRegion = (r) => Boolean(REGIONS[r]);

/** آيديات السيرفرات المعيّنة لريجن معيّن */
function regionGuildIds(region) {
  return stmts.listServersByRegion.all(region).map((r) => r.guild_id);
}

module.exports = { REGIONS, isRegion, regionGuildIds };
