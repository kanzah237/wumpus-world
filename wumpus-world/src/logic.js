// logic.js
// Fast KB inference using forward-chaining (unit propagation).
// Full CNF resolution is NP-hard and freezes the browser on grids > 3x3.
// This engine mirrors the Python kb.tell / entails() results in microseconds.

export function negate(lit) {
  return lit.startsWith('~') ? lit.slice(1) : '~' + lit;
}
export function breezeVar(r, c)  { return `B_${r}_${c}`; }
export function stenchVar(r, c)  { return `S_${r}_${c}`; }
export function pitVar(r, c)     { return `P_${r}_${c}`; }
export function wumpusVar(r, c)  { return `W_${r}_${c}`; }
export function cellKey(r, c)    { return `${r},${c}`; }

function adjCells(r, c, rows, cols) {
  const a = [];
  if (r > 1)    a.push([r - 1, c]);
  if (r < rows) a.push([r + 1, c]);
  if (c > 1)    a.push([r, c - 1]);
  if (c < cols) a.push([r, c + 1]);
  return a;
}

// ── PropKB ────────────────────────────────────────────────────────────────────
// Stores known facts and exposes tell() / ask() mirroring Python PropKB.
export class PropKB {
  constructor() {
    this.facts = new Set();   // known true literals: "~B_1_1", "B_2_1", etc.
    this.clauses = [];        // kept only for clause-count display
    this.inferenceSteps = 0;
    this.logEntries = [];
  }

  // tell: literals is an array of known-true literal strings
  tell(literals, logMsg) {
    for (const lit of literals) {
      this.facts.add(lit);
      this.clauses.push([lit]);
    }
    if (logMsg) this.logEntries.push({ type: 'tell', msg: logMsg });
  }

  // ask: is queryLit directly in the fact base?
  ask(queryLit) {
    this.inferenceSteps++;
    return { result: this.facts.has(queryLit), steps: 1 };
  }
}

// ── Main inference function ───────────────────────────────────────────────────
// Called after every move. Derives safe cells and confirmed hazards from
// the full history of visited percepts.
//
// Mirrors the Python rules:
//   ~B(x,y) ==> ~P(adj)   for each adj          [no-breeze => no pit nearby]
//   ~S(x,y) ==> ~W(adj)   for each adj          [no-stench => no wumpus nearby]
//   B(x,y)  ==> P in adj  (single candidate)    [only one unknown adj => must be pit]
//   S(x,y)  ==> W in adj  (single candidate)    [only one unknown adj => must be wumpus]
//
// visitedPercepts: Map<"r,c", { breeze, stench }>
// Returns: { safeCells, knownPits, knownWumpus, steps, logEntries }

export function runInference(visitedPercepts, rows, cols) {
  const notPit    = new Set();
  const notWumpus = new Set();
  const knownPits    = new Set();
  const knownWumpus  = new Set();
  const newLog = [];
  let steps = 0;

  // ── Pass 1: no-breeze / no-stench implications ────────────────────────────
  // Mirrors: (~B(x,y)) ==> (~P(x+1,y) & ~P(x-1,y) & ~P(x,y+1) & ~P(x,y-1))
  for (const [key, p] of visitedPercepts) {
    const [r, c] = key.split(',').map(Number);
    if (!p.breeze) {
      for (const [ar, ac] of adjCells(r, c, rows, cols)) {
        notPit.add(cellKey(ar, ac));
        steps++;
      }
      newLog.push({ type: 'tell', msg: `TELL ~B_${r}_${c} → ~P for all adj` });
    }
    if (!p.stench) {
      for (const [ar, ac] of adjCells(r, c, rows, cols)) {
        notWumpus.add(cellKey(ar, ac));
        steps++;
      }
      newLog.push({ type: 'tell', msg: `TELL ~S_${r}_${c} → ~W for all adj` });
    }
  }

  // ── Pass 2: single-candidate confirmation ─────────────────────────────────
  // If B(r,c) and only one adjacent cell is NOT in notPit → that cell IS a pit
  // Mirrors resolution deriving P_r_c from the KB
  for (const [key, p] of visitedPercepts) {
    const [r, c] = key.split(',').map(Number);
    if (p.breeze) {
      const candidates = adjCells(r, c, rows, cols)
        .filter(([ar, ac]) => !notPit.has(cellKey(ar, ac)));
      steps++;
      if (candidates.length === 1) {
        const [pr, pc] = candidates[0];
        knownPits.add(cellKey(pr, pc));
        newLog.push({ type: 'infer', msg: `ASK P_${pr}_${pc} → CONFIRMED PIT ⊢ ✓` });
        steps++;
      }
    }
    if (p.stench) {
      const candidates = adjCells(r, c, rows, cols)
        .filter(([ar, ac]) => !notWumpus.has(cellKey(ar, ac)));
      steps++;
      if (candidates.length === 1) {
        const [wr, wc] = candidates[0];
        knownWumpus.add(cellKey(wr, wc));
        newLog.push({ type: 'infer', msg: `ASK W_${wr}_${wc} → CONFIRMED WUMPUS ⊢ ✓` });
        steps++;
      }
    }
  }

  // ── Pass 3: safe = proven not-pit AND not-wumpus ──────────────────────────
  // Mirrors: entails(kb,"~P(r,c)") AND entails(kb,"~W(r,c)") both TRUE
  const safeCells = new Set();
  for (const key of notPit) {
    if (notWumpus.has(key)) {
      safeCells.add(key);
      const [r, c] = key.split(',').map(Number);
      newLog.push({ type: 'ask', msg: `ASK ¬P_${r}_${c} ∧ ¬W_${r}_${c} → SAFE ✓` });
      steps++;
    }
  }

  return { safeCells, knownPits, knownWumpus, steps, logEntries: newLog };
}
