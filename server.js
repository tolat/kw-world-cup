require('dotenv').config();
const path = require('path');
const express = require('express');
const cron = require('node-cron');

const notion = require('./src/notion');
const { buildDemoRows } = require('./src/demoData');
const snapshots = require('./src/snapshots');
const { buildRepsFromRows, mergeRosterWithData, computeTournament } = require('./src/tournament');
const { currentWeek, SCHEDULE, weeksForPhase } = require('./src/phase');

const app = express();
const PORT = process.env.PORT || 3000;

let lastSyncedAt = null;
let lastError = null;

async function getRows() {
  if (notion.isConfigured()) {
    return { rows: await notion.fetchApexCupRows(), demo: false };
  }
  return { rows: buildDemoRows(), demo: true };
}

async function syncAndCompute() {
  const { rows, demo } = await getRows();

  if (!demo) {
    snapshots.recordSnapshot(rows);
  }

  const [week1, week2, week3] = weeksForPhase('group');
  const weekRevenueFn = demo
    ? null
    : (repName, liveGroupSales) => [
        snapshots.weekRevenue(repName, week1.start, week1.end, liveGroupSales).revenue,
        snapshots.weekRevenue(repName, week2.start, week2.end, liveGroupSales).revenue,
        snapshots.weekRevenue(repName, week3.start, week3.end, liveGroupSales).revenue,
      ];

  // Live mode trusts Notion completely for who's actually in the
  // competition (no hardcoded roster fallback - see src/tournament.js).
  // Demo mode still uses the static sample roster since there's no real
  // database to read from.
  const reps = demo ? mergeRosterWithData(rows, weekRevenueFn) : buildRepsFromRows(rows, weekRevenueFn);
  const tournament = computeTournament(reps);

  lastSyncedAt = new Date().toISOString();
  return {
    demoMode: demo,
    lastSyncedAt,
    now: new Date().toISOString(),
    currentWeek: currentWeek(),
    schedule: SCHEDULE,
    reps,
    tournament,
  };
}

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

app.get('/api/state', async (req, res) => {
  try {
    const state = await syncAndCompute();
    lastError = null;
    res.json(state);
  } catch (err) {
    lastError = err.message;
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sync', async (req, res) => {
  try {
    const state = await syncAndCompute();
    lastError = null;
    res.json(state);
  } catch (err) {
    lastError = err.message;
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    notionConfigured: notion.isConfigured(),
    lastSyncedAt,
    lastError,
  });
});

app.listen(PORT, () => {
  console.log(`KW World Cup tracker running on http://localhost:${PORT}`);
  console.log(notion.isConfigured() ? 'Notion: connected (live data)' : 'Notion: not configured (demo data)');
});

// Daily snapshot at 6am Eastern - keeps weekly deltas accurate even if nobody
// opens the site that day. Harmless to run in demo mode too.
cron.schedule(
  '0 6 * * *',
  () => {
    syncAndCompute().catch((err) => console.error('Scheduled sync failed:', err.message));
  },
  { timezone: 'America/Toronto' }
);
