// Deterministic sample data so the site is fully browsable before a real
// NOTION_TOKEN is configured, and before the tournament actually starts.
// Numbers are stable across restarts (seeded from the rep's name) and are
// clearly labeled "DEMO DATA" in the UI - they are not real sales figures.

const { allReps } = require('./roster');

function seedFromString(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function demoRevenue(seed, min, max) {
  const rnd = mulberry32(seed);
  return Math.round((min + rnd() * (max - min)) / 100) * 100;
}

function buildDemoRows() {
  return allReps()
    .filter((r) => !r.tbd)
    .map((rep) => {
      const seed = seedFromString(rep.name);
      const week1 = demoRevenue(seed + 1, 8000, 45000);
      const week2 = demoRevenue(seed + 2, 8000, 45000);
      const week3 = demoRevenue(seed + 3, 8000, 45000);
      return {
        name: rep.name,
        group: rep.group,
        groupSales: week1 + week2 + week3,
        totalSales: week1 + week2 + week3,
        knockout1Sales: demoRevenue(seed + 4, 8000, 45000),
        knockout2Sales: demoRevenue(seed + 5, 8000, 45000),
        finalSales: demoRevenue(seed + 6, 8000, 45000),
        pageUrl: null,
        _demoWeeklyBreakdown: [week1, week2, week3],
      };
    });
}

module.exports = { buildDemoRows };
