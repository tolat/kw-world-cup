// Thin wrapper around the official Notion REST API (no SDK dependency needed -
// Node 18+ ships a global fetch). Reads the "Apex Cup" database directly:
// Name, Group, and the pre-built revenue formula fields (Group Sales, Total
// Sales, Knockout 1/2 Sales, Final Sales). We deliberately trust Notion's own
// formulas for "what counts as sold revenue with deposits collected" rather
// than re-deriving it from the underlying deals database, since that logic
// (deposit status, cancellations, saves, etc.) is already encoded there.

const NOTION_VERSION = '2022-06-28';
const API_BASE = 'https://api.notion.com/v1';

// Default database id resolved from the KW World Cup Notion link you shared.
// Override with NOTION_DATABASE_ID if the boss moves/duplicates the database.
const DEFAULT_DATABASE_ID = '274b73d8-b43a-8320-be20-01f008f9c89d';

function getConfig() {
  const token = process.env.NOTION_TOKEN || '';
  const databaseId = process.env.NOTION_DATABASE_ID || DEFAULT_DATABASE_ID;
  return { token, databaseId };
}

function isConfigured() {
  return Boolean(getConfig().token);
}

function extractTitle(prop) {
  if (!prop || !Array.isArray(prop.title)) return '';
  return prop.title.map((t) => t.plain_text).join('').trim();
}

function extractSelect(prop) {
  return prop && prop.select ? prop.select.name : null;
}

function extractFormulaNumber(prop) {
  if (!prop || !prop.formula) return 0;
  const f = prop.formula;
  if (f.type === 'number') return typeof f.number === 'number' ? f.number : 0;
  if (f.type === 'string') {
    const n = parseFloat((f.string || '').replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

async function notionFetch(path, body) {
  const { token } = getConfig();
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': NOTION_VERSION,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body || {}),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Notion API ${res.status}: ${text}`);
  }
  return res.json();
}

// Fetches every row of the Apex Cup database, resolving the revenue formula
// fields to plain numbers. Returns an array of:
// { name, group, groupSales, totalSales, knockout1Sales, knockout2Sales, finalSales, pageUrl }
async function fetchApexCupRows() {
  const { databaseId } = getConfig();
  const rows = [];
  let cursor;
  do {
    const page = await notionFetch(`/databases/${databaseId}/query`, {
      start_cursor: cursor,
      page_size: 100,
    });
    for (const result of page.results) {
      const props = result.properties;
      const name = extractTitle(props['Name']);
      if (!name) continue; // skip blank/placeholder rows
      rows.push({
        name,
        group: extractSelect(props['Group']),
        groupSales: extractFormulaNumber(props['Group Sales']),
        totalSales: extractFormulaNumber(props['Total Sales']),
        knockout1Sales: extractFormulaNumber(props['Knockout 1 Sales']),
        knockout2Sales: extractFormulaNumber(props['Knockout 2 Sales']),
        finalSales: extractFormulaNumber(props['Final Sales']),
        pageUrl: result.url,
      });
    }
    cursor = page.has_more ? page.next_cursor : undefined;
  } while (cursor);
  return rows;
}

module.exports = { fetchApexCupRows, isConfigured, getConfig };
