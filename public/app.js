const GROUP_COLORS = { A: 'var(--group-a)', B: 'var(--group-b)', C: 'var(--group-c)', D: 'var(--group-d)', E: 'var(--group-e)', F: 'var(--group-f)' };

// Mirrors src/phase.js PHASE_ORDER - keep in sync if that ever changes.
const PHASE_ORDER = { pre: 0, group: 1, ro12: 2, semis: 3, final: 4, post: 5 };
function phaseReached(current, target) {
  return (PHASE_ORDER[current] ?? 0) >= (PHASE_ORDER[target] ?? 0);
}

function fmtMoney(n) {
  return new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(n || 0);
}

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.class) node.className = opts.class;
  if (opts.html !== undefined) node.innerHTML = opts.html;
  if (opts.text !== undefined) node.textContent = opts.text;
  if (opts.style) node.style.cssText = opts.style;
  for (const c of children) node.appendChild(c);
  return node;
}

function renderGroups(state) {
  const grid = document.getElementById('groups-grid');
  grid.innerHTML = '';
  const groups = Object.entries(state.tournament.byGroup);
  for (const [groupKey, data] of groups) {
    const card = el('div', {
      class: 'group-card',
      style: `border-color:${GROUP_COLORS[groupKey]}`,
    });
    const head = el('div', {
      class: 'group-card-head',
      style: `background:${GROUP_COLORS[groupKey]}`,
    }, [el('span', { text: `Group ${groupKey}` })]);
    card.appendChild(head);

    const table = el('table', { class: 'rep-table' });
    const thead = el('thead', {}, [
      el('tr', {}, [
        el('th', { text: 'Pos' }),
        el('th', { text: 'Rep' }),
        el('th', { text: 'Wk 1' }),
        el('th', { text: 'Wk 2' }),
        el('th', { text: 'Wk 3' }),
        el('th', { text: 'Revenue' }),
        el('th', { text: 'Pts' }),
      ]),
    ]);
    table.appendChild(thead);

    const tbody = el('tbody');
    for (const s of data.standings) {
      const rep = state.reps.find((r) => r.name === s.name);
      const tr = el('tr', { class: s.qualified ? 'qualified' : s.tbd ? 'tbd-row' : '' });
      const posBadge = el('span', {
        class: `pos-badge ${s.position === 1 ? 'p1' : s.position === 2 ? 'p2' : ''}`,
        text: s.position ? String(s.position) : '—',
      });
      const posTd = el('td');
      posTd.appendChild(posBadge);
      tr.appendChild(posTd);
      const nameTd = el('td', { text: s.name });
      if (rep && rep.newlyAdded) {
        nameTd.appendChild(el('span', { class: 'new-badge', text: 'NEW' }));
      }
      tr.appendChild(nameTd);
      const weekly = rep ? rep.weeklyGroupRevenue : [0, 0, 0];
      tr.appendChild(el('td', { text: fmtMoney(weekly[0]) }));
      tr.appendChild(el('td', { text: fmtMoney(weekly[1]) }));
      tr.appendChild(el('td', { text: fmtMoney(weekly[2]) }));
      tr.appendChild(el('td', { text: fmtMoney(s.cumulativeRevenue) }));
      tr.appendChild(el('td', { text: String(s.points), style: 'font-weight:800' }));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);

    const scrollWrap = el('div', { class: 'table-scroll' }, [table]);
    card.appendChild(scrollWrap);
    grid.appendChild(card);
  }
}

function matchRow(seed, name, revenue, isWinner, isWildcard) {
  return el('div', { class: `match-row ${isWinner ? 'winner' : ''}` }, [
    el('span', {}, [
      seed !== '' && seed != null ? el('span', { class: 'seed', text: `#${seed}` }) : document.createTextNode(''),
      document.createTextNode(name),
      isWildcard ? el('span', { class: 'wc-badge', text: 'WC' }) : document.createTextNode(''),
    ]),
    el('span', { text: fmtMoney(revenue) }),
  ]);
}

function tbdMatchCard() {
  const card = el('div', { class: 'match-card tbd-card' });
  card.appendChild(matchRow('', 'TBD', null, false));
  card.appendChild(el('div', { class: 'match-vs', text: 'VS' }));
  card.appendChild(matchRow('', 'TBD', null, false));
  return card;
}

// Every round column shares the same shape: a header block (heading + an
// optional note, reserved to a fixed height so headers line up across
// columns regardless of note length) and a matches block that gets
// vertically centered - so the whole thing reads like a real bracket
// funneling down to the Final, instead of everything hugging the top.
function bracketColumn(title, note, matchNodes) {
  const header = el('div', { class: 'round-header' }, [el('h3', { text: title })]);
  if (note) header.appendChild(el('div', { class: 'empty-note', text: note }));
  const matches = el('div', { class: 'round-matches' }, matchNodes);
  return el('div', { class: 'bracket-round' }, [header, matches]);
}

function renderBracket(state) {
  const root = document.getElementById('bracket');
  root.innerHTML = '';
  const { tournament, currentWeek } = state;

  const ro12Reached = phaseReached(currentWeek.phase, 'ro12');
  const qfReached = phaseReached(currentWeek.phase, 'semis');
  const finalReached = phaseReached(currentWeek.phase, 'final');

  // --- Round of 12 ---
  let ro12Nodes = [];
  let ro12Note = null;
  if (!ro12Reached || !tournament.ro12Results.length) {
    ro12Note = 'Group stage in progress — matchups are set once qualifiers are confirmed.';
    ro12Nodes = Array.from({ length: 6 }, tbdMatchCard);
  } else {
    ro12Nodes = tournament.ro12Results.map((m) => {
      const card = el('div', { class: 'match-card' });
      card.appendChild(matchRow(m.seedA, m.repA, m.revenueA, m.winner === m.repA));
      card.appendChild(el('div', { class: 'match-vs', text: 'VS' }));
      card.appendChild(matchRow(m.seedB, m.repB, m.revenueB, m.winner === m.repB));
      return card;
    });
  }
  root.appendChild(bracketColumn('Round of 12', ro12Note, ro12Nodes));

  // --- Quarter-Finals (3 matchups + Wildcard) ---
  let qfNodes = [];
  let qfNote = 'Winners advance, plus a Wildcard (highest revenue among the 3 losers).';
  if (!qfReached || !tournament.qf.matches.length) {
    qfNote = 'TBD — determined once the Round of 12 closes.';
    qfNodes = [tbdMatchCard(), tbdMatchCard(), tbdMatchCard()];
  } else {
    qfNodes = tournament.qf.matches.map((m) => {
      const card = el('div', { class: 'match-card' });
      card.appendChild(matchRow(m.seedA, m.repA, m.revenueA, m.winner === m.repA));
      card.appendChild(el('div', { class: 'match-vs', text: 'VS' }));
      card.appendChild(matchRow(m.seedB, m.repB, m.revenueB, m.winner === m.repB));
      return card;
    });
    const wc = tournament.qf.wildcard;
    qfNodes.push(
      el('div', { class: 'match-card wildcard-card' }, [
        el('div', { class: 'wildcard-label', text: '🃏 Wildcard advances' }),
        matchRow(wc.seed, wc.name, wc.revenue, true, true),
      ])
    );
  }
  root.appendChild(bracketColumn('Quarter-Finals', qfNote, qfNodes));

  // --- Semi-Finals ---
  let semiNodes = [];
  let semiNote = null;
  if (!qfReached || !tournament.semis.matches.length) {
    semiNote = 'TBD — the 3 Quarter-Final winners + the Wildcard are paired here.';
    semiNodes = [tbdMatchCard(), tbdMatchCard()];
  } else {
    semiNodes = tournament.semis.matches.map((m) => {
      const card = el('div', { class: 'match-card' });
      card.appendChild(matchRow(m.seedA, m.repA, m.revenueA, m.winner === m.repA, m.wildcardA));
      card.appendChild(el('div', { class: 'match-vs', text: 'VS' }));
      card.appendChild(matchRow(m.seedB, m.repB, m.revenueB, m.winner === m.repB, m.wildcardB));
      return card;
    });
  }
  root.appendChild(bracketColumn('Semi-Finals', semiNote, semiNodes));

  // --- Final ---
  let finalNodes = [];
  let finalNote = null;
  if (!finalReached || !tournament.final) {
    finalNote = 'TBD — awaiting the Semi-Final result.';
    finalNodes = [tbdMatchCard()];
  } else {
    const f = tournament.final;
    const card = el('div', { class: 'match-card' });
    card.appendChild(matchRow('', f.repA, f.revenueA, f.champion === f.repA));
    card.appendChild(el('div', { class: 'match-vs', text: 'VS' }));
    card.appendChild(matchRow('', f.repB, f.revenueB, f.champion === f.repB));
    finalNodes.push(card);
    finalNodes.push(
      el('div', { class: 'champion-card' }, [
        el('div', { class: 'trophy', text: '🏆' }),
        el('div', { class: 'champ-name', text: f.champion }),
        el('div', { class: 'champ-sub', text: 'Apex Cup Champion — Omega Speedmaster' }),
      ])
    );
  }
  root.appendChild(bracketColumn('The Final', finalNote, finalNodes));
}

function renderStatus(state) {
  document.getElementById('phase-label').textContent = state.currentWeek.label;
  document.getElementById('demo-pill').classList.toggle('hidden', !state.demoMode);
  const syncedDate = new Date(state.lastSyncedAt);
  document.getElementById('synced-label').textContent = `Last synced ${syncedDate.toLocaleString('en-CA', { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })}`;
}

async function loadState() {
  const res = await fetch('/api/state');
  const state = await res.json();
  renderStatus(state);
  renderGroups(state);
  renderBracket(state);
}

async function sync() {
  const btn = document.getElementById('sync-btn');
  btn.disabled = true;
  btn.textContent = 'Syncing…';
  try {
    const res = await fetch('/api/sync', { method: 'POST' });
    const state = await res.json();
    renderStatus(state);
    renderGroups(state);
    renderBracket(state);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Sync now';
  }
}

document.getElementById('sync-btn').addEventListener('click', sync);

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

loadState();
