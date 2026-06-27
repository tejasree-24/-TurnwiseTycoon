// ─── MINI MAZE DUEL ───────────────────────────────────
const MAZE = {
  active: false,
  size: 8,
  p1pos: { r:0, c:0 },
  p2pos: { r:0, c:0 },
  p1done: false,
  p2done: false,
  timeLeft: 30,
  interval: null,
  reward: 200,
  exit: { r:7, c:7 },
};

const MAZE_LAYOUT = [
  [0,0,1,0,0,0,1,0],
  [1,0,1,0,1,0,1,0],
  [0,0,0,0,1,0,0,0],
  [0,1,1,0,1,1,1,0],
  [0,0,0,0,0,0,1,0],
  [1,1,0,1,1,0,1,0],
  [0,0,0,1,0,0,0,0],
  [0,1,0,0,0,1,1,0],
];

// ─── RESET MAZE STATE ─────────────────────────────────
// ─── RESET MAZE STATE ─────────────────────────────────
function resetMaze() {
  // Clear interval
  if (MAZE.interval) {
    clearInterval(MAZE.interval);
    MAZE.interval = null;
  }

  // Remove ALL keydown listeners by replacing with fresh one
  document.removeEventListener('keydown', mazeKeyHandler);

  // Force reset ALL values
  MAZE.active   = false;
  MAZE.p1pos    = { r:0, c:0 };
  MAZE.p2pos    = { r:0, c:0 };
  MAZE.p1done   = false;
  MAZE.p2done   = false;
  MAZE.timeLeft = getMazeDifficultyTime();
}

// ─── START MAZE ───────────────────────────────────────
// ─── START MAZE ───────────────────────────────────────
function startMaze() {
  // Always fully reset before starting
  resetMaze();

  // Small delay to ensure reset is complete
  setTimeout(() => {
    MAZE.active   = true;
    MAZE.p1pos    = { r:0, c:0 };
    MAZE.p2pos    = { r:0, c:0 };
    MAZE.p1done   = false;
    MAZE.p2done   = false;
    MAZE.timeLeft = getMazeDifficultyTime();

    const overlay = document.getElementById('modalOverlay');
    overlay.style.display        = 'flex';
    overlay.style.alignItems     = 'center';
    overlay.style.justifyContent = 'center';

    document.getElementById('modalBox').innerHTML = `
      <h2>🧩 Maze Duel!</h2>
      <p style="color:#b9a9d6;margin-bottom:8px;font-size:0.85rem;">
        🔴 WASD to move &nbsp;|&nbsp; 🔵 Arrow Keys to move<br>
        Both start top-left → reach 🏁 bottom-right first!
      </p>
      <div style="display:flex;justify-content:space-between;
                  margin-bottom:10px;font-size:0.88rem;">
        <span>🔴 Player 1</span>
        <span id="mz-timer" style="color:#05d9e8;font-weight:700;">
          ${MAZE.timeLeft}s
        </span>
        <span>🔵 Player 2</span>
      </div>
      <div id="mz-grid" style="
        display:grid;
        grid-template-columns:repeat(8,44px);
        grid-template-rows:repeat(8,44px);
        gap:2px;
        margin:0 auto;
        width:fit-content;
      "></div>
      <p style="margin-top:12px;font-size:0.75rem;color:#b9a9d6;">
        Winner earns $${MAZE.reward}!
      </p>
    `;

    renderMaze();

    // Fresh interval
    MAZE.interval = setInterval(() => {
      if (!MAZE.active) {
        clearInterval(MAZE.interval);
        MAZE.interval = null;
        return;
      }
      MAZE.timeLeft--;
      const el = document.getElementById('mz-timer');
      if (el) el.textContent = `${MAZE.timeLeft}s`;
      if (MAZE.timeLeft <= 0) {
        endMaze(-1);
      }
    }, 1000);

    // Fresh key listener
    document.addEventListener('keydown', mazeKeyHandler);

  }, 100); // 100ms delay ensures clean reset
}

// ─── RENDER MAZE ──────────────────────────────────────
function renderMaze() {
  const grid = document.getElementById('mz-grid');
  if (!grid) return;
  grid.innerHTML = '';

  for (let r = 0; r < MAZE.size; r++) {
    for (let c = 0; c < MAZE.size; c++) {
      const cell    = document.createElement('div');
      const isWall  = MAZE_LAYOUT[r][c] === 1;
      const isExit  = r === MAZE.exit.r && c === MAZE.exit.c;
      const p1Here  = MAZE.p1pos.r === r && MAZE.p1pos.c === c;
      const p2Here  = MAZE.p2pos.r === r && MAZE.p2pos.c === c;

      cell.style.cssText = `
        width:44px; height:44px;
        border-radius:4px;
        display:flex; align-items:center;
        justify-content:center;
        font-size:1.1rem;
        transition: background 0.1s;
      `;

      if (isWall) {
        cell.style.background = '#3d1f66';
        cell.style.border     = '1px solid rgba(168,85,247,0.6)';
      } else if (isExit) {
        cell.style.background = 'rgba(61,245,192,0.25)';
        cell.style.border     = '1px solid #3df5c0';
        cell.textContent      = '🏁';
      } else {
        cell.style.background = '#120526';
        cell.style.border     = '1px solid rgba(5,217,232,0.15)';
      }

      if (p1Here && p2Here) {
        cell.textContent      = '🔴🔵';
        cell.style.background = 'rgba(240,192,64,0.15)';
      } else if (p1Here) {
        cell.textContent      = '🔴';
        cell.style.background = 'rgba(255,80,80,0.2)';
      } else if (p2Here) {
        cell.textContent      = '🔵';
        cell.style.background = 'rgba(80,120,255,0.2)';
      }

      grid.appendChild(cell);
    }
  }
}

// ─── KEY HANDLER ──────────────────────────────────────
function mazeKeyHandler(e) {
  if (!MAZE.active) return;

  if (!MAZE.p1done) {
    let nr = MAZE.p1pos.r;
    let nc = MAZE.p1pos.c;
    switch(e.key.toLowerCase()) {
      case 'w': nr--; break;
      case 's': nr++; break;
      case 'a': nc--; break;
      case 'd': nc++; break;
    }
    if (isValidMazeMove(nr, nc)) {
      MAZE.p1pos = { r:nr, c:nc };
      if (nr === MAZE.exit.r && nc === MAZE.exit.c) {
        MAZE.p1done = true;
        if (!MAZE.p2done) { endMaze(0); return; }
      }
    }
  }

  if (!MAZE.p2done) {
    let nr = MAZE.p2pos.r;
    let nc = MAZE.p2pos.c;
    switch(e.key) {
      case 'ArrowUp':    nr--; break;
      case 'ArrowDown':  nr++; break;
      case 'ArrowLeft':  nc--; break;
      case 'ArrowRight': nc++; break;
    }
    if (isValidMazeMove(nr, nc)) {
      MAZE.p2pos = { r:nr, c:nc };
      if (nr === MAZE.exit.r && nc === MAZE.exit.c) {
        MAZE.p2done = true;
        if (!MAZE.p1done) { endMaze(1); return; }
      }
    }
  }

  e.preventDefault();
  renderMaze();
}

// ─── VALID MOVE ───────────────────────────────────────
function isValidMazeMove(r, c) {
  if (r < 0 || r >= MAZE.size) return false;
  if (c < 0 || c >= MAZE.size) return false;
  if (MAZE_LAYOUT[r][c] === 1)  return false;
  return true;
}

// ─── END MAZE ─────────────────────────────────────────
function endMaze(winnerIndex) {
  if (!MAZE.active) return; // prevent double trigger
  MAZE.active = false;

  if (MAZE.interval) {
    clearInterval(MAZE.interval);
    MAZE.interval = null;
  }
  document.removeEventListener('keydown', mazeKeyHandler);

  const reward = Math.round(MAZE.reward * getDifficultyMultiplier());
  let resultText;

  if (winnerIndex === 0) {
    resultText = '🔴 Player 1 reached the exit first!';
    addMoney(0, reward);
    addLog(`🧩 Maze Duel: Player 1 wins! Earned $${reward}`);
  } else if (winnerIndex === 1) {
    resultText = '🔵 Player 2 reached the exit first!';
    addMoney(1, reward);
    addLog(`🧩 Maze Duel: Player 2 wins! Earned $${reward}`);
  } else {
    resultText = `🤝 Time's up — it's a tie!`;
    addMoney(0, Math.round(reward / 2));
    addMoney(1, Math.round(reward / 2));
    addLog(`🧩 Maze Duel: Tie! Both earn $${Math.round(reward/2)}`);
  }

  document.getElementById('modalBox').innerHTML = `
    <h2>🧩 Maze Results!</h2>
    <p style="font-size:1.1rem;margin:12px 0;">${resultText}</p>
    <p style="color:#b9a9d6;">
      ${winnerIndex >= 0
        ? `${gameState.players[winnerIndex].name} earns $${reward}!`
        : `Both players earn $${Math.round(reward/2)}!`}
    </p>
    <div class="modal-buttons" style="margin-top:20px;">
      <button class="btn-primary" onclick="finishMinigame();">
        Continue ▶
      </button>
    </div>
  `;
}

// ─── DIFFICULTY TIME ──────────────────────────────────
function getMazeDifficultyTime() {
  const diff = localStorage.getItem('difficulty') || 'easy';
  if (diff === 'easy')   return 45;
  if (diff === 'hard')   return 20;
  return 45;
}