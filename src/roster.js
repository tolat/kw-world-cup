// Official Apex Cup roster & group draw, per the July 17 2026 announcement email.
//
// NOTE ON NAME MISMATCHES: while cross-checking this roster against the live
// "Apex Cup" Notion database, a few names didn't match exactly. We kept the
// email's spelling as the source of truth for the group draw, but you should
// confirm these with the boss before the tournament starts:
//   - Group B: Notion has a "Britain Young" who is NOT on the boss's roster
//     email at all. Email lists "Brittany Carey" and "Tony Stark" for Group B,
//     neither of whom currently has a row in the Notion database.
//   - Group D: email says "Rob Ley" - no matching Notion row found yet.
//   - Group C: email says "Rey Aquino" - no matching Notion row found yet
//     (there is a blank placeholder row in Group C in Notion, possibly this rep).
//   - Group E: email says "Noah Hoffman" / Notion has "Noah Falk".
//   - Group E: email says "Brian Johnson" / Notion has "Brian Johnston".
//   - Group F: email says "Grayden Ooms" / Notion has "Graydon Ooms".
//   - Group A: "Rep 27 [TBD]" has no Notion row yet.
//
// `notionNames` lists alternate spellings to try when matching this rep to a
// row in the Notion database, so the app keeps working automatically once
// these people are added / corrected in Notion.

const ROSTER = {
  A: [
    { name: 'Omar Tubeishat', notionNames: ['Omar Tubeishat'] },
    { name: 'Horrasias Balabyekkubo', notionNames: ['Horrasias Balabyekkubo'] },
    { name: 'Tyler McCormick', notionNames: ['Tyler McCormick'] },
    { name: 'Joel Dyer', notionNames: ['Joel Dyer'] },
    { name: 'Rep 27 (TBD)', notionNames: [], tbd: true },
  ],
  B: [
    { name: 'Jordan White', notionNames: ['Jordan White'] },
    { name: 'Brittany Carey', notionNames: ['Brittany Carey', 'Britain Young'] },
    { name: 'Brandon Brar', notionNames: ['Brandon Brar', 'Brandon Hodge Brar'] },
    { name: 'Tony Stark', notionNames: ['Tony Stark'], tbd: true },
    { name: 'Vinayak Pal', notionNames: ['Vinayak Pal'] },
  ],
  C: [
    { name: 'Robert Hicks', notionNames: ['Robert Hicks'] },
    { name: 'Caleb Siu', notionNames: ['Caleb Siu'] },
    { name: 'Brian Robb', notionNames: ['Brian Robb'] },
    { name: 'Rey Aquino', notionNames: ['Rey Aquino'], tbd: true },
    { name: 'Aaron Curran', notionNames: ['Aaron Curran'] },
  ],
  D: [
    { name: 'Rob Ley', notionNames: ['Rob Ley'], tbd: true },
    { name: 'Bryn Hokanson', notionNames: ['Bryn Hokanson'] },
    { name: 'Dana Cowen', notionNames: ['Dana Cowen', 'Dana Cowan'] },
    { name: 'Alex Haines', notionNames: ['Alex Haines'] },
  ],
  E: [
    { name: 'Nolan Wilkinson', notionNames: ['Nolan Wilkinson'] },
    { name: 'Noah Hoffman', notionNames: ['Noah Hoffman', 'Noah Falk'] },
    { name: 'Brian Johnson', notionNames: ['Brian Johnson', 'Brian Johnston'] },
    { name: 'Steve Ramzan', notionNames: ['Steve Ramzan'] },
  ],
  F: [
    { name: 'Owen Wise', notionNames: ['Owen Wise'] },
    { name: 'Hamzah Tubeishat', notionNames: ['Hamzah Tubeishat'] },
    { name: 'Matthew Hammontree', notionNames: ['Matthew Hammontree'] },
    { name: 'Grayden Ooms', notionNames: ['Grayden Ooms', 'Graydon Ooms'] },
  ],
};

function allReps() {
  const out = [];
  for (const [group, reps] of Object.entries(ROSTER)) {
    for (const rep of reps) {
      out.push({ group, ...rep });
    }
  }
  return out;
}

function normalize(name) {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

module.exports = { ROSTER, allReps, normalize };
