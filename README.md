# Apex Cup — KW World Cup Bracket Tracker

A live bracket site for the Solve Energy "Apex Cup" sales tournament, pulling
revenue straight from the **Apex Cup** Notion database.

## What it does

- Reads the Apex Cup Notion database (Name, Group, and the Group Sales /
  Total Sales / Knockout 1 & 2 Sales / Final Sales formula fields).
- Computes group-stage weekly points (3 / 1 / 0 / 0 / 0), standings, and the
  top-2-per-group qualifiers.
- Seeds and scores the Round of 12, Semi-Finals, and Final automatically.
- Shows it all on a World-Cup-broadcast-styled site with a live bracket.
- Falls back to clearly-labeled **demo data** if no Notion credentials are set,
  so you can preview the whole site immediately.

## Run it locally

```bash
cd kw-world-cup
npm install
npm start
```

Open http://localhost:3000. Without any setup this runs in **demo mode**
(sample numbers, labeled "DEMO DATA" in the header) so you can see the whole
site working right away.

## Connect the real Notion database

1. Go to https://www.notion.so/my-integrations and create a new internal
   integration (e.g. "Apex Cup Tracker"). Copy its **Internal Integration
   Secret**.
2. Open the **Apex Cup** database in Notion → **···** menu (top right) →
   **Connections** → add your new integration. This is required — Notion
   integrations only see databases you've explicitly shared with them.
3. Copy `.env.example` to `.env` and paste your secret into `NOTION_TOKEN`.
4. Restart the app (`npm start`). The header's "DEMO DATA" badge disappears
   once real data loads.

The database ID is already pre-filled from the link you shared
(`274b73d8-b43a-8320-be20-01f008f9c89d`). You only need to set
`NOTION_DATABASE_ID` if the boss later duplicates or moves the database.

## Why weekly numbers need a day or two to "warm up"

Notion's `Group Sales` field is a running total for the whole 3-week group
stage, not a per-week number. This app snapshots that running total once a
day (`data/snapshots.json`) and works out each week's revenue as the
difference between snapshots — so weekly rankings become fully accurate once
the app has been running since the start of that week. The Round of 12,
Semi-Final, and Final numbers don't have this issue, since Notion already has
a dedicated field for each of those (each covers exactly one week).

**Deploy this before July 19** (Week 1 kickoff) so the first week's snapshot
baseline gets captured on day one.

## Deploy to Railway

1. Push this folder to a GitHub repo (or use `railway up` from this
   directory with the Railway CLI).
2. In Railway: **New Project → Deploy from GitHub repo** (or `railway init`
   locally).
3. Set environment variables in Railway's dashboard: `NOTION_TOKEN`,
   `NOTION_DATABASE_ID` (optional).
4. **Attach a volume** mounted at `/app/data` (Railway → your service →
   Volumes) so `snapshots.json` survives redeploys. Without this, a redeploy
   mid-tournament will reset the weekly-delta history and that week's numbers
   will need a day to "warm up" again.
5. Railway auto-detects the Node app and runs `node server.js` (see
   `railway.json` / `Procfile`). No build step needed.

## Things to double check with the boss before the tournament starts

- **Roster gaps**: a few names in the announcement email don't have a
  matching row in Notion yet — Rep 27 (Group A, TBD), Brittany Carey & Tony
  Stark (Group B), Rob Ley (Group D), Rey Aquino (Group C). There's also a
  "Britain Young" in Notion's Group B that isn't on the roster email at all.
  See the comments at the top of `src/roster.js` for the full list — the app
  will pick these reps up automatically once their Notion rows exist with a
  matching name.
- **Semi-Final → Final cutoff**: the email says "Semi-Finals: all 6 compete,
  top 4 advance" but then describes the Final as "last two standing, one
  match." This app takes the **top 2** of the semifinal week's revenue as the
  actual finalists (3rd/4th shown as an informational "Final Four"). Confirm
  this matches what the boss actually intends.
- **Round of 12 seeding**: not specified in the email, so this app seeds it
  1v12, 2v11 … 6v7 by group-stage points (tiebreak: cumulative revenue).

## Project structure

```
server.js          Express app, routes, daily cron sync
src/notion.js       Notion REST API client (no SDK dependency)
src/roster.js       Official 27-rep roster & group draw
src/phase.js        Fixed weekly schedule (Jul 19 – Aug 29)
src/snapshots.js    Daily snapshot store + weekly delta calculation
src/tournament.js   Scoring engine: points, standings, bracket seeding/results
src/demoData.js     Deterministic sample data for demo mode
public/             Frontend (static HTML/CSS/JS)
data/snapshots.json Daily snapshot history (gitignored; back this up on Railway with a volume)
```
