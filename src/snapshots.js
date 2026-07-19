// Notion's "Group Sales" formula gives a cumulative total across the whole
// 3-week group stage (Jul 19 - Aug 8), not a per-week breakdown. But the
// tournament rules need a *weekly* winner each week for points. So this app
// takes a daily snapshot of each rep's cumulative Group Sales figure and
// derives each week's revenue as the delta between the snapshot closest to
// that week's start and the snapshot closest to its end. Knockout rounds
// (Round of 12 / Semis / Final) don't need this, since Notion already has a
// dedicated, single-week formula field for each of those rounds.

const fs = require('fs');
const path = require('path');
const { toDate } = require('./phase');

const DATA_FILE = path.join(__dirname, '..', 'data', 'snapshots.json');

function easternDateString(d = new Date()) {
  // YYYY-MM-DD in US/Eastern (Kitchener-Waterloo), independent of server TZ.
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function load() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return { days: {} };
  }
}

function save(data) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// rows: array from notion.fetchApexCupRows() - only groupSales is persisted.
function recordSnapshot(rows, when = new Date()) {
  const data = load();
  const day = easternDateString(when);
  data.days[day] = {};
  for (const row of rows) {
    data.days[day][row.name] = row.groupSales || 0;
  }
  save(data);
  return day;
}

function sortedDays(data) {
  return Object.keys(data.days).sort();
}

// Finds the last recorded snapshot value on or before the given date string,
// for a given rep. Returns null if nothing is recorded yet at/before that day.
function valueOnOrBefore(data, repName, dayStr) {
  const days = sortedDays(data).filter((d) => d <= dayStr);
  for (let i = days.length - 1; i >= 0; i--) {
    const v = data.days[days[i]][repName];
    if (typeof v === 'number') return v;
  }
  return null;
}

// Finds the first recorded snapshot value on or after the given date string.
function valueOnOrAfter(data, repName, dayStr) {
  const days = sortedDays(data).filter((d) => d >= dayStr);
  for (const d of days) {
    const v = data.days[d][repName];
    if (typeof v === 'number') return v;
  }
  return null;
}

// Returns { revenue, complete } for a rep across a given week window.
// `complete` is false when we don't yet have enough snapshot history to be
// fully confident (e.g. app was only just deployed mid-week) - the UI should
// flag this rather than silently showing a possibly-low number.
function weekRevenue(repName, weekStart, weekEnd, liveGroupSales) {
  const data = load();
  const dayBefore = easternDateString(new Date(toDate(weekStart).getTime() - 86400000));
  const baseline = valueOnOrBefore(data, repName, dayBefore);
  const endDay = easternDateString(new Date());
  const usingLive = endDay <= weekEnd;
  const endValue = usingLive ? liveGroupSales : (valueOnOrBefore(data, repName, weekEnd) ?? liveGroupSales);

  if (baseline === null) {
    // No history before this week started - best effort: assume baseline 0
    // if this is the very first tracked week, otherwise flag as incomplete.
    return { revenue: Math.max(0, endValue), complete: false };
  }
  return { revenue: Math.max(0, endValue - baseline), complete: true };
}

module.exports = { recordSnapshot, weekRevenue, easternDateString };
