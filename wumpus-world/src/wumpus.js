// wumpus.js — Game world logic (hidden state, percept generation)

export function createWorld(rows, cols, numPits) {
  // Agent always starts at (1,1) — never place hazard there
  const forbidden = new Set(['1,1']);

  // Place Wumpus
  let wumpus = null;
  while (!wumpus) {
    const r = Math.floor(Math.random() * rows) + 1;
    const c = Math.floor(Math.random() * cols) + 1;
    const key = `${r},${c}`;
    if (!forbidden.has(key)) { wumpus = [r, c]; forbidden.add(key); }
  }

  // Place Pits
  const pits = new Set();
  let attempts = 0;
  while (pits.size < numPits && attempts < 1000) {
    attempts++;
    const r = Math.floor(Math.random() * rows) + 1;
    const c = Math.floor(Math.random() * cols) + 1;
    const key = `${r},${c}`;
    if (!forbidden.has(key)) { pits.add(key); forbidden.add(key); }
  }

  // Place Gold — not at (1,1), not on hazards
  let gold = null;
  while (!gold) {
    const r = Math.floor(Math.random() * rows) + 1;
    const c = Math.floor(Math.random() * cols) + 1;
    const key = `${r},${c}`;
    if (!forbidden.has(key)) { gold = [r, c]; }
  }

  return { rows, cols, wumpus, pits, gold, wumpusAlive: true };
}

function adjCells(r, c, rows, cols) {
  const adj = [];
  if (r > 1) adj.push([r - 1, c]);
  if (r < rows) adj.push([r + 1, c]);
  if (c > 1) adj.push([r, c - 1]);
  if (c < cols) adj.push([r, c + 1]);
  return adj;
}

export function getPercepts(world, r, c) {
  const { rows, cols, wumpus, pits, gold, wumpusAlive } = world;
  const percepts = { breeze: false, stench: false, glitter: false, bump: false, scream: false };

  // Glitter
  if (gold && gold[0] === r && gold[1] === c) percepts.glitter = true;

  // Breeze — adjacent to a pit
  for (const [ar, ac] of adjCells(r, c, rows, cols)) {
    if (pits.has(`${ar},${ac}`)) percepts.breeze = true;
  }

  // Stench — adjacent to living wumpus
  if (wumpusAlive && wumpus) {
    for (const [ar, ac] of adjCells(r, c, rows, cols)) {
      if (wumpus[0] === ar && wumpus[1] === ac) percepts.stench = true;
    }
  }

  return percepts;
}

export function isDeath(world, r, c) {
  const { wumpus, pits, wumpusAlive } = world;
  if (pits.has(`${r},${c}`)) return 'pit';
  if (wumpusAlive && wumpus && wumpus[0] === r && wumpus[1] === c) return 'wumpus';
  return null;
}

export function cellKey(r, c) { return `${r},${c}`; }
