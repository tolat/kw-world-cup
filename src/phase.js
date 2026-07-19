// Fixed tournament schedule, per the boss's announcement email.
// All weeks run Saturday -> Friday. Dates are inclusive.

const SCHEDULE = [
  { key: 'week1', phase: 'group', label: 'Week 1 - Group Stage', start: '2026-07-19', end: '2026-07-25' },
  { key: 'week2', phase: 'group', label: 'Week 2 - Group Stage', start: '2026-07-26', end: '2026-08-01' },
  { key: 'week3', phase: 'group', label: 'Week 3 - Group Stage', start: '2026-08-02', end: '2026-08-08' },
  { key: 'week4', phase: 'ro12', label: 'Week 4 - Round of 12', start: '2026-08-09', end: '2026-08-15' },
  { key: 'week5', phase: 'semis', label: 'Week 5 - Quarter-Finals / Semi-Finals', start: '2026-08-16', end: '2026-08-22' },
  { key: 'week6', phase: 'final', label: 'Week 6 - The Final', start: '2026-08-23', end: '2026-08-29' },
];

// Ordering used to gate the bracket UI: a round's real results should only
// ever be revealed once we've actually reached that point on the calendar,
// regardless of what the (possibly all-zero, pre-season) data looks like.
const PHASE_ORDER = { pre: 0, group: 1, ro12: 2, semis: 3, final: 4, post: 5 };

function phaseReached(currentPhaseKey, targetPhaseKey) {
  return (PHASE_ORDER[currentPhaseKey] ?? 0) >= (PHASE_ORDER[targetPhaseKey] ?? 0);
}

function toDate(s, time = '00:00:00') {
  return new Date(`${s}T${time}-04:00`); // Eastern time (Kitchener-Waterloo)
}

function currentWeek(now = new Date()) {
  for (const w of SCHEDULE) {
    if (now >= toDate(w.start) && now <= toDate(w.end, '23:59:59')) return w;
  }
  if (now < toDate(SCHEDULE[0].start)) return { key: 'pre', phase: 'pre', label: 'Not started yet' };
  return { key: 'post', phase: 'post', label: 'Tournament complete' };
}

function weeksForPhase(phase) {
  return SCHEDULE.filter((w) => w.phase === phase);
}

module.exports = { SCHEDULE, currentWeek, weeksForPhase, toDate, PHASE_ORDER, phaseReached };
