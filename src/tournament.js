// Core scoring engine. Pure functions only - no I/O here - so this is easy to
// unit-test and reason about independently of Notion/snapshot plumbing.
//
// Scoring rules (from the boss's announcement email, as amended):
//   Group stage (3 weeks): each week, rank reps within their group by that
//   week's sold-revenue-with-deposits. 1st = 3 pts, 2nd = 1 pt, 3rd/4th/5th =
//   0 pts. A week where EVERY rep in the group sold $0 awards no points to
//   anyone that week (there's no real 1st place if nobody sold anything).
//   After 3 weeks, top 2 per group (by total points, tiebreak = higher
//   cumulative 3-week revenue) advance - but only once they actually have
//   real (non-zero) revenue; reps tied at $0 are never marked "qualified".
//   12 reps move on.
//
//   Round of 12 (1 week, "Knockout 1 Sales"): seeded head-to-head by
//   group-stage rank (seed 1 vs 12, 2 vs 11, ... 6 vs 7), higher revenue that
//   week advances. 6 move on.
//   Quarter-Finals (1 week, "Knockout 2 Sales"): the 6 Round-of-12 winners
//   are re-seeded by their ORIGINAL qualifying seed and paired the same
//   way (best seed vs worst seed among the 6: #1 vs #6, #2 vs #5, #3 vs
//   #4). 3 head-to-head matches. The 3 winners advance, PLUS a Wildcard -
//   whichever of the 3 losers had the highest revenue that week also
//   advances. 4 total move on to the Semi-Finals.
//   Semi-Finals: the 3 Quarter-Final winners + the Wildcard are paired into
//   two matches. The best-seeded Quarter-Final winner plays the Wildcard
//   (the Wildcard fills that "bottom slot"); the other two winners play each
//   other. Decided by that SAME week's revenue (Quarter-Finals and
//   Semi-Finals both fall in the boss's single extra knockout week - there's
//   no separate calendar week for each in the schedule, so this is a
//   bracket-style presentation of that week's results rather than a second
//   week of selling). 2 finalists.
//   The Final (1 week, "Final Sales"): last two, higher revenue wins the
//   Omega Speedmaster.
//
// NOTE: if the tournament actually gets a genuinely separate calendar week
// for the Quarter-Finals, someone will need to add a new "Knockout 3 Sales"-
// style formula field in Notion and a new week entry in phase.js - flag this
// to the boss if the intent was a real extra week rather than a bracket
// restructuring of the existing week.

const { ROSTER, allReps, normalize } = require('./roster');

function matchRepToRow(rep, dataByNormName) {
  const candidates = [rep.name, ...(rep.notionNames || [])];
  for (const c of candidates) {
    const row = dataByNormName.get(normalize(c));
    if (row) return row;
  }
  return null;
}

function buildDataIndex(rows) {
  const map = new Map();
  for (const row of rows) map.set(normalize(row.name), row);
  return map;
}

const VALID_GROUPS = new Set(Object.keys(ROSTER));

// Live mode: builds the rep list PURELY from whatever is actually in the
// Notion database right now - no hardcoded roster involved. Whoever has a
// Name + a Group (A-F) in Notion shows up; whoever doesn't, doesn't. This is
// the source of truth once a NOTION_TOKEN is configured, so renames,
// additions, and removals in Notion take effect on the very next sync.
function buildRepsFromRows(rows, weekRevenueFn) {
  return rows
    .filter((row) => row.name && row.group && VALID_GROUPS.has(row.group))
    .map((row) => ({
      name: row.name,
      group: row.group,
      tbd: false,
      hasData: true,
      newlyAdded: false,
      pageUrl: row.pageUrl || null,
      groupSales: row.groupSales || 0,
      totalSales: row.totalSales || 0,
      knockout1Sales: row.knockout1Sales || 0,
      knockout2Sales: row.knockout2Sales || 0,
      finalSales: row.finalSales || 0,
      weeklyGroupRevenue: weekRevenueFn ? weekRevenueFn(row.name, row.groupSales) : [0, 0, 0],
    }));
}

// Demo-mode only: merges the static sample roster (src/roster.js) with the
// deterministic demo rows so the site has something to show before a real
// NOTION_TOKEN is set. Not used once Notion is connected - see
// buildRepsFromRows above for the live path.
function mergeRosterWithData(rows, weekRevenueFn) {
  const index = buildDataIndex(rows);
  const usedNormNames = new Set();

  const weeklyFor = (row) => {
    if (!row) return [0, 0, 0];
    if (row._demoWeeklyBreakdown) return row._demoWeeklyBreakdown;
    if (weekRevenueFn) return weekRevenueFn(row.name, row.groupSales);
    return [0, 0, 0];
  };

  const known = allReps().map((rep) => {
    const row = matchRepToRow(rep, index);
    if (row) usedNormNames.add(normalize(row.name));
    const hasData = Boolean(row);
    return {
      name: rep.name,
      group: rep.group,
      tbd: Boolean(rep.tbd) && !hasData,
      hasData,
      newlyAdded: false,
      pageUrl: row?.pageUrl || null,
      groupSales: row?.groupSales || 0,
      totalSales: row?.totalSales || 0,
      knockout1Sales: row?.knockout1Sales || 0,
      knockout2Sales: row?.knockout2Sales || 0,
      finalSales: row?.finalSales || 0,
      weeklyGroupRevenue: weeklyFor(row),
    };
  });

  const extras = [];
  for (const row of rows) {
    const norm = normalize(row.name);
    if (usedNormNames.has(norm)) continue;
    if (!row.group || !VALID_GROUPS.has(row.group)) continue; // no group assigned yet in Notion
    extras.push({
      name: row.name,
      group: row.group,
      tbd: false,
      hasData: true,
      newlyAdded: true,
      pageUrl: row.pageUrl || null,
      groupSales: row.groupSales || 0,
      totalSales: row.totalSales || 0,
      knockout1Sales: row.knockout1Sales || 0,
      knockout2Sales: row.knockout2Sales || 0,
      finalSales: row.finalSales || 0,
      weeklyGroupRevenue: weeklyFor(row),
    });
  }

  return [...known, ...extras];
}

function pointsForRank(rank, revenue) {
  if (revenue <= 0) return 0; // nobody "wins" a week where nothing sold
  if (rank === 0) return 3;
  if (rank === 1) return 1;
  return 0;
}

// Computes group-stage standings for a single group's reps.
function computeGroupStandings(groupReps) {
  const weeklyResults = [0, 1, 2].map((weekIdx) => {
    const ranked = [...groupReps].sort(
      (a, b) => (b.weeklyGroupRevenue[weekIdx] || 0) - (a.weeklyGroupRevenue[weekIdx] || 0)
    );
    return ranked.map((rep, rank) => {
      const revenue = rep.weeklyGroupRevenue[weekIdx] || 0;
      return {
        name: rep.name,
        revenue,
        rank: rank + 1,
        points: pointsForRank(rank, revenue),
      };
    });
  });

  const standings = groupReps.map((rep) => {
    const pts = weeklyResults.reduce((sum, week) => {
      const entry = week.find((w) => w.name === rep.name);
      return sum + (entry ? entry.points : 0);
    }, 0);
    const cumulativeRevenue = rep.weeklyGroupRevenue.reduce((a, b) => a + b, 0);
    return { name: rep.name, group: rep.group, points: pts, cumulativeRevenue, tbd: rep.tbd };
  });

  // Only reps with real (non-zero) cumulative revenue get a numbered
  // position / can be marked "qualified" - a group where nobody has sold
  // anything yet should show no ranking at all, not an arbitrary tie-break
  // order.
  standings.sort((a, b) => b.points - a.points || b.cumulativeRevenue - a.cumulativeRevenue);
  let rankCounter = 0;
  standings.forEach((s) => {
    if (s.cumulativeRevenue > 0) {
      rankCounter += 1;
      s.position = rankCounter;
      s.qualified = rankCounter <= 2;
    } else {
      s.position = null;
      s.qualified = false;
    }
  });

  return { weeklyResults, standings };
}

function computeAllGroups(reps) {
  const byGroup = {};
  for (const groupKey of Object.keys(ROSTER)) {
    const groupReps = reps.filter((r) => r.group === groupKey);
    byGroup[groupKey] = computeGroupStandings(groupReps);
  }
  return byGroup;
}

// Ranks the 12 group-stage qualifiers globally, then seeds 1v12, 2v11, ... 6v7.
// Returns null matches/incomplete qualifiers if fewer than 12 reps have
// actually qualified yet (group stage still in progress).
function seedRoundOf12(byGroup) {
  const qualifiers = [];
  for (const [group, data] of Object.entries(byGroup)) {
    data.standings
      .filter((s) => s.qualified)
      .forEach((s) => qualifiers.push({ ...s, group }));
  }
  qualifiers.sort((a, b) => b.points - a.points || b.cumulativeRevenue - a.cumulativeRevenue);
  qualifiers.forEach((q, i) => (q.seed = i + 1));

  if (qualifiers.length < 12) {
    return { qualifiers, matches: [], ready: false };
  }

  const matches = [];
  for (let i = 0; i < 6; i++) {
    matches.push({ a: qualifiers[i], b: qualifiers[11 - i] });
  }
  return { qualifiers, matches, ready: true };
}

function computeRoundOf12(matches, reps) {
  const repByName = new Map(reps.map((r) => [r.name, r]));
  return matches.map((m) => {
    const repA = repByName.get(m.a.name);
    const repB = repByName.get(m.b.name);
    const revA = repA?.knockout1Sales || 0;
    const revB = repB?.knockout1Sales || 0;
    const winner = revA >= revB ? m.a.name : m.b.name;
    return {
      seedA: m.a.seed,
      seedB: m.b.seed,
      repA: m.a.name,
      repB: m.b.name,
      revenueA: revA,
      revenueB: revB,
      winner,
    };
  });
}

// Quarter-Finals: the 6 Round-of-12 winners are re-seeded by their original
// qualifying seed and paired best-vs-worst (#1 vs #6, #2 vs #5, #3 vs #4),
// same shape as the Round of 12 seeding. The 3 winners advance; the highest-
// revenue loser becomes the Wildcard and also advances.
function computeQuarterFinals(ro12Results, reps) {
  if (ro12Results.length < 6) return { matches: [], wildcard: null };
  const repByName = new Map(reps.map((r) => [r.name, r]));

  const contenders = ro12Results
    .map((m) => ({ name: m.winner, seed: m.winner === m.repA ? m.seedA : m.seedB }))
    .sort((a, b) => a.seed - b.seed);

  const pairs = [
    [contenders[0], contenders[5]],
    [contenders[1], contenders[4]],
    [contenders[2], contenders[3]],
  ];

  const matches = pairs.map(([a, b]) => {
    const revA = repByName.get(a.name)?.knockout2Sales || 0;
    const revB = repByName.get(b.name)?.knockout2Sales || 0;
    const winnerIsA = revA >= revB;
    return {
      seedA: a.seed,
      seedB: b.seed,
      repA: a.name,
      repB: b.name,
      revenueA: revA,
      revenueB: revB,
      winner: winnerIsA ? a.name : b.name,
      winnerSeed: winnerIsA ? a.seed : b.seed,
      loser: winnerIsA ? b.name : a.name,
      loserSeed: winnerIsA ? b.seed : a.seed,
      loserRevenue: winnerIsA ? revB : revA,
    };
  });

  const wildcard = matches
    .map((m) => ({ name: m.loser, seed: m.loserSeed, revenue: m.loserRevenue }))
    .sort((a, b) => b.revenue - a.revenue)[0];

  return { matches, wildcard };
}

// Semi-Finals: the best-seeded Quarter-Final winner plays the Wildcard (who
// fills that bottom slot); the other two Quarter-Final winners play each
// other. Decided by that same week's revenue.
function computeSemifinalMatches(qf, reps) {
  if (qf.matches.length < 3 || !qf.wildcard) return { matches: [], finalists: [] };
  const repByName = new Map(reps.map((r) => [r.name, r]));

  const winners = qf.matches
    .map((m) => ({ name: m.winner, seed: m.winnerSeed }))
    .sort((a, b) => a.seed - b.seed);

  const pairs = [
    [winners[0], { name: qf.wildcard.name, seed: qf.wildcard.seed, isWildcard: true }],
    [winners[1], winners[2]],
  ];

  const matches = pairs.map(([a, b]) => {
    const revA = repByName.get(a.name)?.knockout2Sales || 0;
    const revB = repByName.get(b.name)?.knockout2Sales || 0;
    const winnerIsA = revA >= revB;
    return {
      repA: a.name,
      repB: b.name,
      seedA: a.seed,
      seedB: b.seed,
      wildcardA: Boolean(a.isWildcard),
      wildcardB: Boolean(b.isWildcard),
      revenueA: revA,
      revenueB: revB,
      winner: winnerIsA ? a.name : b.name,
    };
  });

  return { matches, finalists: matches.map((m) => m.winner) };
}

function computeFinal(finalists, reps) {
  if (finalists.length < 2) return null;
  const repByName = new Map(reps.map((r) => [r.name, r]));
  const [a, b] = finalists;
  const revA = repByName.get(a)?.finalSales || 0;
  const revB = repByName.get(b)?.finalSales || 0;
  return {
    repA: a,
    repB: b,
    revenueA: revA,
    revenueB: revB,
    champion: revA >= revB ? a : b,
  };
}

function computeTournament(reps) {
  const byGroup = computeAllGroups(reps);
  const { qualifiers, matches, ready } = seedRoundOf12(byGroup);
  const ro12Results = ready ? computeRoundOf12(matches, reps) : [];
  const qf = ro12Results.length === 6 ? computeQuarterFinals(ro12Results, reps) : { matches: [], wildcard: null };
  const semis = qf.matches.length === 3 ? computeSemifinalMatches(qf, reps) : { matches: [], finalists: [] };
  const final = semis.finalists.length === 2 ? computeFinal(semis.finalists, reps) : null;
  return { byGroup, qualifiers, ro12Results, qf, semis, final };
}

module.exports = {
  buildRepsFromRows,
  mergeRosterWithData,
  computeAllGroups,
  computeGroupStandings,
  seedRoundOf12,
  computeRoundOf12,
  computeQuarterFinals,
  computeSemifinalMatches,
  computeFinal,
  computeTournament,
};
