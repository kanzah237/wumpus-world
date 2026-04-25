import React, { useState, useCallback, useEffect, useRef } from 'react';
import { PropKB, breezeVar, stenchVar, cellKey, runInference } from './logic';
import { createWorld, getPercepts, isDeath } from './wumpus';
import './App.css';

function adjCells(r, c, rows, cols) {
  const a = [];
  if (r > 1)    a.push([r - 1, c]);
  if (r < rows) a.push([r + 1, c]);
  if (c > 1)    a.push([r, c - 1]);
  if (c < cols) a.push([r, c + 1]);
  return a;
}

export default function App() {
  const [rows, setRows]       = useState(4);
  const [cols, setCols]       = useState(4);
  const [numPits, setNumPits] = useState(3);

  const [world, setWorld]             = useState(null);
  const [agent, setAgent]             = useState({ r: 1, c: 1 });
  const [kb, setKb]                   = useState(null);
  const [visited, setVisited]         = useState(new Set());
  const [visitedPercepts, setVisitedPercepts] = useState(new Map());
  const [safeCells, setSafeCells]     = useState(new Set());
  const [knownPits, setKnownPits]     = useState(new Set());
  const [knownWumpus, setKnownWumpus] = useState(new Set());
  const [percepts, setPercepts]       = useState(null);
  const [gameOver, setGameOver]       = useState(null);
  const [revealed, setRevealed]       = useState(false);
  const [totalSteps, setTotalSteps]   = useState(0);
  const [logEntries, setLogEntries]   = useState([]);
  const logRef = useRef(null);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [logEntries]);

  // ── New Episode ─────────────────────────────────────────────────────────────
  const initGame = useCallback(() => {
    const r = Math.max(3, Math.min(8, rows));
    const c = Math.max(3, Math.min(8, cols));
    const p = Math.max(1, Math.min(numPits, r * c - 3));

    const w = createWorld(r, c, p);
    const newKb = new PropKB();

    const startPercepts = getPercepts(w, 1, 1);
    const newVisited = new Set(['1,1']);
    const newVP = new Map([['1,1', startPercepts]]);

    // TELL KB start facts
    newKb.tell([startPercepts.breeze ? breezeVar(1,1) : `~${breezeVar(1,1)}`],
      `TELL ${startPercepts.breeze ? '' : '~'}B_1_1 (start)`);
    newKb.tell([startPercepts.stench ? stenchVar(1,1) : `~${stenchVar(1,1)}`],
      `TELL ${startPercepts.stench ? '' : '~'}S_1_1 (start)`);

    const inf = runInference(newVP, r, c);
    inf.safeCells.add('1,1');

    const initLog = [
      { type: 'tell', msg: `KB initialised — grid ${r}×${c}` },
      { type: 'tell', msg: `TELL ~B_1_1, ~S_1_1 (agent at (1,1))` },
      ...inf.logEntries,
    ];

    setWorld({ ...w, rows: r, cols: c });
    setKb(newKb);
    setAgent({ r: 1, c: 1 });
    setVisited(newVisited);
    setVisitedPercepts(newVP);
    setSafeCells(inf.safeCells);
    setKnownPits(inf.knownPits);
    setKnownWumpus(inf.knownWumpus);
    setPercepts(startPercepts);
    setGameOver(null);
    setRevealed(false);
    setTotalSteps(inf.steps);
    setLogEntries(initLog);
  }, [rows, cols, numPits]);

  // ── Move ─────────────────────────────────────────────────────────────────────
  const moveAgent = useCallback((dr, dc) => {
    if (!world || gameOver) return;
    const nr = agent.r + dr;
    const nc = agent.c + dc;
    if (nr < 1 || nr > world.rows || nc < 1 || nc > world.cols) return;

    const death = isDeath(world, nr, nc);
    if (death) {
      setAgent({ r: nr, c: nc });
      setGameOver(death === 'pit' ? 'dead-pit' : 'dead-wumpus');
      setRevealed(true);
      setLogEntries(prev => [...prev,
        { type: 'infer', msg: `Agent moved to (${nr},${nc}) — ${death === 'pit' ? 'FELL IN PIT 💀' : 'EATEN BY WUMPUS 💀'}` }
      ]);
      return;
    }

    const p = getPercepts(world, nr, nc);
    const newVisited = new Set([...visited, cellKey(nr, nc)]);
    const newVP = new Map([...visitedPercepts, [cellKey(nr, nc), p]]);

    // TELL KB new percepts
    kb.tell([p.breeze ? breezeVar(nr, nc) : `~${breezeVar(nr, nc)}`],
      `TELL ${p.breeze ? '' : '~'}B_${nr}_${nc}`);
    kb.tell([p.stench ? stenchVar(nr, nc) : `~${stenchVar(nr, nc)}`],
      `TELL ${p.stench ? '' : '~'}S_${nr}_${nc}`);

    // Run full forward-chain inference over all visited percepts
    const inf = runInference(newVP, world.rows, world.cols);
    inf.safeCells.add('1,1');

    const moveLog = [
      { type: 'tell', msg: `Agent moved to (${nr},${nc})` },
      { type: 'tell', msg: `TELL ${p.breeze ? '' : '~'}B_${nr}_${nc}, ${p.stench ? '' : '~'}S_${nr}_${nc}` },
      ...inf.logEntries,
    ];

    if (p.glitter) {
      setGameOver('gold');
      setRevealed(true);
      moveLog.push({ type: 'ask', msg: `GLITTER at (${nr},${nc}) — Gold found! 🏆` });
    }

    setAgent({ r: nr, c: nc });
    setVisited(newVisited);
    setVisitedPercepts(newVP);
    setPercepts(p);
    setSafeCells(inf.safeCells);
    setKnownPits(inf.knownPits);
    setKnownWumpus(inf.knownWumpus);
    setTotalSteps(prev => prev + inf.steps);
    setLogEntries(prev => [...prev, ...moveLog]);
  }, [world, agent, gameOver, kb, visited, visitedPercepts]);

  // ── Auto-step ────────────────────────────────────────────────────────────────
  const autoStep = useCallback(() => {
    if (!world || gameOver) return;
    const { r, c } = agent;
    const candidates = adjCells(r, c, world.rows, world.cols);
    const safeUnvisited = candidates.filter(([ar, ac]) =>
      safeCells.has(cellKey(ar, ac)) && !visited.has(cellKey(ar, ac))
    );
    if (safeUnvisited.length > 0) {
      const [nr, nc] = safeUnvisited[0];
      moveAgent(nr - r, nc - c);
    } else {
      const unvisited = candidates.filter(([ar, ac]) => !visited.has(cellKey(ar, ac)));
      if (unvisited.length > 0) {
        const [nr, nc] = unvisited[0];
        moveAgent(nr - r, nc - c);
      }
    }
  }, [world, agent, gameOver, safeCells, visited, moveAgent]);

  // ── Keyboard ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      if (!world || gameOver) return;
      if (e.key === 'ArrowUp')    { e.preventDefault(); moveAgent(-1, 0); }
      if (e.key === 'ArrowDown')  { e.preventDefault(); moveAgent(1, 0); }
      if (e.key === 'ArrowLeft')  { e.preventDefault(); moveAgent(0, -1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); moveAgent(0, 1); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [world, gameOver, moveAgent]);

  // ── Cell helpers ──────────────────────────────────────────────────────────────
  function getCellClass(r, c) {
    const key = cellKey(r, c);
    if (agent.r === r && agent.c === c) return 'cell agent';
    if (revealed) {
      if (world.pits.has(key)) return 'cell pit';
      if (world.wumpus && world.wumpus[0] === r && world.wumpus[1] === c) return 'cell wumpus';
      if (world.gold  && world.gold[0]  === r && world.gold[1]  === c) return 'cell gold';
    }
    if (knownPits.has(key))    return 'cell pit';
    if (knownWumpus.has(key))  return 'cell wumpus';
    if (visited.has(key))      return 'cell visited';
    if (safeCells.has(key))    return 'cell safe';
    return 'cell unknown';
  }

  function getCellIcon(r, c) {
    const key = cellKey(r, c);
    if (agent.r === r && agent.c === c) {
      if (gameOver === 'dead-pit' || gameOver === 'dead-wumpus') return '💀';
      if (gameOver === 'gold') return '🏆';
      return '🤖';
    }
    if (revealed) {
      if (world.pits.has(key)) return '🕳';
      if (world.wumpus && world.wumpus[0] === r && world.wumpus[1] === c) return '👾';
      if (world.gold  && world.gold[0]  === r && world.gold[1]  === c) return '💰';
    }
    if (knownPits.has(key))   return '🕳';
    if (knownWumpus.has(key)) return '👾';
    return '';
  }

  function getPerceptTag(r, c) {
    if (agent.r === r && agent.c === c && percepts) {
      const t = [];
      if (percepts.breeze)  t.push('B');
      if (percepts.stench)  t.push('S');
      if (percepts.glitter) t.push('G');
      return t.join(' ') || null;
    }
    return null;
  }

  function statusText() {
    if (!world) return 'Configure the grid and press ▶ New Episode to begin.';
    if (gameOver === 'dead-pit')    return '💀 Agent fell into a pit! Game over.';
    if (gameOver === 'dead-wumpus') return '💀 The Wumpus got the agent! Game over.';
    if (gameOver === 'gold')        return '🏆 Agent found the gold! Episode complete!';
    return `Agent at (${agent.r},${agent.c}). Use arrow buttons or keyboard to move.`;
  }

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <div className="app">
      <header className="header">
        <h1>Wumpus World <span className="accent">KB Agent</span></h1>
        <p>Knowledge-Based Agent · Propositional Logic · Forward-Chain Inference</p>
      </header>

      <div className="controls">
        <div className="ctrl-group">
          <label>Rows</label>
          <input type="number" value={rows} min={3} max={8} onChange={e => setRows(+e.target.value)} />
        </div>
        <div className="ctrl-group">
          <label>Cols</label>
          <input type="number" value={cols} min={3} max={8} onChange={e => setCols(+e.target.value)} />
        </div>
        <div className="ctrl-group">
          <label>Pits</label>
          <input type="number" value={numPits} min={1} max={10} onChange={e => setNumPits(+e.target.value)} />
        </div>
        <button className="btn primary" onClick={initGame}>▶ New Episode</button>
        <button className="btn" onClick={autoStep} disabled={!world || !!gameOver}>Auto-Step</button>
        <button className="btn danger" onClick={() => setRevealed(true)} disabled={!world}>Reveal All</button>
      </div>

      <div className={`status-bar ${gameOver ? 'gameover' : ''}`}>{statusText()}</div>

      <div className="main">
        {/* Grid + controls */}
        <div className="grid-section">
          <div className="grid-wrap">
            {world ? (
              <table className="grid-table">
                <tbody>
                  {Array.from({ length: world.rows }, (_, ri) => {
                    const r = world.rows - ri;
                    return (
                      <tr key={r}>
                        {Array.from({ length: world.cols }, (_, ci) => {
                          const c = ci + 1;
                          const tag = getPerceptTag(r, c);
                          return (
                            <td key={c} className={getCellClass(r, c)}>
                              <div className="cell-inner">
                                {tag && <span className="percept-tag">{tag}</span>}
                                <span className="cell-icon">{getCellIcon(r, c)}</span>
                                <span className="cell-pos">({r},{c})</span>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="grid-placeholder">
                <p>No episode running.</p>
                <p>Configure above and press <b>▶ New Episode</b>.</p>
              </div>
            )}
          </div>

          <div className="legend">
            <div className="leg-item"><div className="swatch unknown"></div>Unknown</div>
            <div className="leg-item"><div className="swatch safe"></div>Safe (KB inferred)</div>
            <div className="leg-item"><div className="swatch visited"></div>Visited</div>
            <div className="leg-item"><div className="swatch agent"></div>Agent 🤖</div>
            <div className="leg-item"><div className="swatch pit"></div>Pit 🕳</div>
            <div className="leg-item"><div className="swatch wumpus"></div>Wumpus 👾</div>
            <div className="leg-item"><div className="swatch gold"></div>Gold 💰</div>
          </div>

          <div className="move-pad">
            <button className="mbtn" onClick={() => moveAgent(-1, 0)} disabled={!world || !!gameOver}>↑</button>
            <div className="move-row">
              <button className="mbtn" onClick={() => moveAgent(0, -1)} disabled={!world || !!gameOver}>←</button>
              <div className="mbtn center">●</div>
              <button className="mbtn" onClick={() => moveAgent(0, 1)} disabled={!world || !!gameOver}>→</button>
            </div>
            <button className="mbtn" onClick={() => moveAgent(1, 0)} disabled={!world || !!gameOver}>↓</button>
          </div>
          <p className="kbd-hint">or use keyboard arrow keys</p>
        </div>

        {/* Sidebar */}
        <div className="sidebar">
          <div className="panel">
            <h3>Metrics Dashboard</h3>
            <div className="metric-grid">
              <div className="metric-card">
                <div className="metric-label">Inference Steps</div>
                <div className="metric-val blue">{totalSteps}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">KB Facts</div>
                <div className="metric-val">{kb ? kb.clauses.length : 0}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Cells Explored</div>
                <div className="metric-val">{visited.size}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Safe Found</div>
                <div className="metric-val green">{safeCells.size}</div>
              </div>
            </div>
          </div>

          <div className="panel">
            <h3>Current Percepts at ({agent.r},{agent.c})</h3>
            <div className="percept-list">
              {percepts ? (
                <>
                  {percepts.breeze  && <span className="tag breeze">💨 Breeze</span>}
                  {percepts.stench  && <span className="tag stench">🦨 Stench</span>}
                  {percepts.glitter && <span className="tag glitter">✨ Glitter</span>}
                  {!percepts.breeze && !percepts.stench && !percepts.glitter &&
                    <span className="tag none">None — cell is clear</span>}
                </>
              ) : <span className="tag none">No episode running</span>}
            </div>
          </div>

          <div className="panel">
            <h3>KB Entailment Results</h3>
            <p className="panel-hint">
              Mirrors: <code>entails(kb, "P(r,c)")</code> and <code>entails(kb, "W(r,c)")</code>
            </p>
            <div className="entail-grid">
              {world && Array.from({ length: world.rows }, (_, ri) =>
                Array.from({ length: world.cols }, (_, ci) => {
                  const r = ri + 1, c = ci + 1;
                  const key = cellKey(r, c);
                  const iP = knownPits.has(key);
                  const iW = knownWumpus.has(key);
                  const iS = safeCells.has(key);
                  if (!iP && !iW && !iS) return null;
                  return (
                    <div key={key} className={`eq-item ${iP ? 'pit' : iW ? 'wumpus' : 'safe'}`}>
                      <span className="eq-pos">({r},{c})</span>
                      <span className="eq-val">{iP ? '⊢P' : iW ? '⊢W' : '⊢safe'}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="panel">
            <h3>KB Log</h3>
            <div className="kb-log" ref={logRef}>
              {logEntries.length === 0
                ? <div className="log-entry">Waiting for episode...</div>
                : logEntries.map((e, i) => (
                    <div key={i} className={`log-entry ${e.type}`}>{e.msg}</div>
                  ))
              }
            </div>
          </div>
        </div>
      </div>

      <footer className="footer">
        <p>React · Propositional Logic KB · Forward-Chain Inference · Vercel</p>
        <p>Mirrors: <code>from logic import PropKB, expr, dpll_satisfiable</code></p>
      </footer>
    </div>
  );
}
