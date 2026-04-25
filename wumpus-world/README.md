# Wumpus World — Knowledge-Based Logic Agent

A fully interactive web app implementing a **Knowledge-Based Agent** that navigates a Wumpus World grid using **Propositional Logic** and **Resolution Refutation**.

---

## Live Demo

> Deploy to Vercel — see [Deployment](#deployment) below.

---

## Overview

The agent starts at cell `(1,1)` with no knowledge of the grid. As it moves, it:

1. **Perceives** Breeze (adjacent pit) and Stench (adjacent Wumpus)
2. **TELLs** its Propositional Logic KB the new percept facts
3. **ASKs** the KB (via Resolution Refutation) whether each unvisited neighbor is safe

This mirrors the Python AIMA `logic.py` interface exactly:

```python
from logic import PropKB, expr, dpll_satisfiable

kb = PropKB()

# Breeze biconditional
kb.tell(expr("B(x,y) <=> (P(x+1,y) | P(x-1,y) | P(x,y+1) | P(x,y-1))"))

# Stench biconditional
kb.tell(expr("S(x,y) <=> (W(x+1,y) | W(x-1,y) | W(x,y+1) | W(x,y-1))"))

# No breeze ==> no adjacent pits
kb.tell(expr("(~B(x,y)) ==> ((~P(x+1,y)) & (~P(x-1,y)) & (~P(x,y+1)) & (~P(x,y-1)))"))

# No stench ==> no adjacent wumpus
kb.tell(expr("(~S(x,y)) ==> ((~W(x+1,y)) & (~W(x-1,y)) & (~W(x,y+1)) & (~W(x,y-1)))"))

kb.tell(expr("~B(1,1)"))
kb.tell(expr("~S(1,1)"))

def entails(kb, query):
    statement = "&".join([str(c) for c in kb.clauses]) + f"&~{query}"
    return not dpll_satisfiable(expr(statement))

print("Pit at (1,2)? ", entails(kb, "P(1,2)"))
print("Pit at (2,1)? ", entails(kb, "P(2,1)"))
print("Wumpus at (1,2)? ", entails(kb, "W(1,2)"))
print("Wumpus at (2,1)? ", entails(kb, "W(2,1)"))
```

---

## Features

| Feature | Detail |
|---|---|
| Dynamic grid | User-configurable rows × cols (3–8) |
| Dynamic hazards | Pits + Wumpus placed randomly each episode |
| KB with CNF | Biconditionals encoded as CNF clauses |
| Resolution Refutation | Resolution loop proves ¬P ∧ ¬W per cell |
| Real-time metrics | Inference steps, KB clause count, safe cells |
| Grid visualization | Color-coded: Safe (green), Agent (blue), Pit (red), Wumpus (orange) |
| Keyboard control | Arrow keys to move the agent |
| Auto-step | Agent picks safest unvisited neighbor automatically |

---

## CNF Encoding

### Breeze Biconditional: `B(r,c) ⟺ (P(adj1) ∨ P(adj2) ∨ ...)`

Split into:
- **Forward** `B → P_adj`:  `¬B(r,c) ∨ P(adj1) ∨ P(adj2) ∨ ...`
- **Backward** `P_adji → B`:  `¬P(adji) ∨ B(r,c)`  for each adjacent cell

### No-Breeze Implication: `¬B(r,c) → ¬P(adji)`

CNF:  `B(r,c) ∨ ¬P(adji)`  for each adjacent cell

### Resolution Refutation

To prove `Query`:
1. Add `¬Query` to the KB
2. Resolve clause pairs until the **empty clause** is derived (contradiction → Query is entailed) or no new clauses can be added (Query is not entailed)

---

## Project Structure

```
wumpus-world/
├── public/
│   └── index.html
├── src/
│   ├── index.js       — React entry point
│   ├── App.js         — Main UI, agent loop, game state
│   ├── App.css        — Styling
│   ├── logic.js       — PropKB class, CNF encoder, Resolution engine
│   └── wumpus.js      — Hidden world: pit/wumpus placement, percept generation
├── package.json
├── vercel.json
└── README.md
```

---

## Deployment

### Local Development

```bash
npm install
npm start
```

### Deploy to Vercel

**Option 1 — Vercel CLI (recommended)**

```bash
npm install -g vercel
vercel
```

Follow prompts. Vercel auto-detects Create React App.

**Option 2 — GitHub + Vercel Dashboard**

1. Push this repo to GitHub
2. Go to [vercel.com](https://vercel.com) → New Project
3. Import your GitHub repo
4. Framework: **Create React App** (auto-detected)
5. Click **Deploy**

Your live URL will be: `https://wumpus-world-<your-name>.vercel.app`

---

## Commit History Guidelines

For iterative commit history:

```bash
git init
git add src/logic.js && git commit -m "feat: PropKB class with CNF clause storage"
git add src/wumpus.js && git commit -m "feat: world generator — random pit/wumpus placement"
git add src/App.js src/App.css && git commit -m "feat: grid UI with agent movement and percept display"
git add . && git commit -m "feat: resolution refutation engine + metrics dashboard"
git commit -m "feat: auto-step, reveal-all, keyboard controls"
git commit -m "chore: vercel.json deployment config + README"
```

---

## Report Notes (for PDF)

### CNF Conversion
All rules are manually encoded as CNF clauses:
- Biconditionals `A ⟺ (B1 ∨ B2)` → `{¬A ∨ B1 ∨ B2}` + `{¬B1 ∨ A}` + `{¬B2 ∨ A}`
- Implications `A → B` → `{¬A ∨ B}`

### Resolution Loop
```
repeat:
  for each pair (Ci, Cj) in KB ∪ {¬Query}:
    resolve(Ci, Cj) → R
    if R = {} → ENTAILED (return true)
    if R not in seen → add to KB
until no new clauses added → NOT ENTAILED (return false)
```

---

## Tech Stack

- **React 18** — UI
- **Vanilla JS** — Logic engine (no external logic library needed)
- **Vercel** — Deployment
- **Google Fonts** — Syne + JetBrains Mono
