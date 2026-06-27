// ─── HOT ZONE DASH ────────────────────────────────────
const HOTZONE = {
  active: false,
  grid: 6,
  hotZones: [],
  scores: [0, 0],
  timeLeft: 30,
  interval: null,
  zoneInterval: null,
  p1pos: { r:0, c:0 },
  p2pos: { r:5, c:5 },
  reward: 150,
};

// ─── RESET HOTZONE STATE ──────────────────────────────
// ─── RESET HOTZONE STATE ──────────────────────────────
function resetHotZone() {
  if (HOTZONE.interval) {
    clearInterval(HOTZONE.interval);
    HOTZONE.interval = null;
  }
  if (HOTZONE.zoneInterval) {
    clearInterval(HOTZONE.zoneInterval);
    HOTZONE.zoneInterval = null;
  }

  document.removeEventListener('keydown', hzKeyHandler);

  HOTZONE.active   = false;
  HOTZONE.scores   = [0, 0];
  HOTZONE.hotZones = [];
  HOTZONE.p1pos    = { r:0, c:0 };
  HOTZONE.p2pos    = { r:5, c:5 };
  HOTZONE.timeLeft = getDifficultyTime();
}

// ─── START HOT ZONE ───────────────────────────────────
// ─── START HOT ZONE ───────────────────────────────────
function startHotZone() {
  // Always reset first
  resetHotZone();

  // Small delay to ensure reset is complete
  setTimeout(() => {
    HOTZONE.active   = true;
    HOTZONE.scores   = [0, 0];
    HOTZONE.hotZones = [];
    HOTZONE.p1pos    = { r:0, c:0 };
    HOTZONE.p2pos    = { r:5, c:5 };
    HOTZONE.timeLeft = getDifficultyTime();

    const overlay = document.getElementById('modalOverlay');
    overlay.style.display        = 'flex';
    overlay.style.alignItems     = 'center';
    overlay.style.justifyContent = 'center';

    document.getElementById('modalBox').innerHTML = `
      <h2>🔥 Hot Zone Dash!</h2>
      <p style="color:#b9a9d6;margin-bottom:8px;">
        🔴 WASD to move &nbsp;|&nbsp; 🔵 Arrow Keys to move<br>
        Stand on 🔥 zones to score points!
      </p>
      <div style="display:flex;justify-content:space-between;
                  margin-bottom:10px;font-size:0.9rem;">
        <span>🔴 P1: <strong id="hz-s1">0</strong></span>
        <span id="hz-timer" style="color:#05d9e8;font-weight:700;">
          ${HOTZONE.timeLeft}s
        </span>
        <span>🔵 P2: <strong id="hz-s2">0</strong></span>
      </div>
      <div id="hz-grid" style="
        display:grid;
        grid-template-columns:repeat(6,48px);
        grid-template-rows:repeat(6,48px);
        gap:3px;
        margin:0 auto;
        width:fit-content;
      "></div>
      <p style="margin-top:12px;font-size:0.75rem;color:#b9a9d6;">
        Winner earns $${HOTZONE.reward}!
      </p>
    `;

    renderHZGrid();
    spawnHotZones();

    // Fresh interval
    HOTZONE.interval = setInterval(() => {
      if (!HOTZONE.active) {
        clearInterval(HOTZONE.interval);
        HOTZONE.interval = null;
        return;
      }
      HOTZONE.timeLeft--;
      const el = document.getElementById('hz-timer');
      if (el) el.textContent = `${HOTZONE.timeLeft}s`;
      scoreHotZone();
      if (HOTZONE.timeLeft <= 0) endHotZone();
    }, 1000);

    // Fresh zone spawner
    HOTZONE.zoneInterval = setInterval(() => {
      if (!HOTZONE.active) {
        clearInterval(HOTZONE.zoneInterval);
        HOTZONE.zoneInterval = null;
        return;
      }
      spawnHotZones();
    }, 3000);

    // Fresh key listener
    document.addEventListener('keydown', hzKeyHandler);

  }, 100); // 100ms delay ensures clean reset
}

// ─── RENDER GRID ──────────────────────────────────────
function renderHZGrid() {
  const grid = document.getElementById('hz-grid');
  if (!grid) return;
  grid.innerHTML = '';

  for (let r = 0; r < HOTZONE.grid; r++) {
    for (let c = 0; c < HOTZONE.grid; c++) {
      const cell = document.createElement('div');
      cell.id    = `hz-${r}-${c}`;
      cell.style.cssText = `
        width:48px; height:48px;
        border-radius:6px;
        background:#1a0b2e;
        border:1px solid rgba(168,85,247,0.25);
        display:flex; align-items:center;
        justify-content:center;
        font-size:1.3rem;
        transition: background 0.2s;
      `;

      const isZone = HOTZONE.hotZones.some(z => z.r===r && z.c===c);
      const p1Here = HOTZONE.p1pos.r===r && HOTZONE.p1pos.c===c;
      const p2Here = HOTZONE.p2pos.r===r && HOTZONE.p2pos.c===c;

      if (isZone) {
        cell.style.background = 'rgba(255,100,0,0.35)';
        cell.textContent = '🔥';
      }

      if (p1Here && p2Here) {
        cell.style.background = 'rgba(240,192,64,0.2)';
        cell.textContent = '🔴🔵';
      } else if (p1Here) {
        cell.style.background = 'rgba(255,80,80,0.2)';
        cell.textContent = '🔴';
      } else if (p2Here) {
        cell.style.background = 'rgba(80,120,255,0.2)';
        cell.textContent = '🔵';
      }

      grid.appendChild(cell);
    }
  }
}

// ─── SPAWN HOT ZONES ──────────────────────────────────
function spawnHotZones() {
  if (!HOTZONE.active) return;
  HOTZONE.hotZones = [];
  const count = Math.floor(Math.random() * 3) + 2;
  for (let i = 0; i < count; i++) {
    HOTZONE.hotZones.push({
      r: Math.floor(Math.random() * HOTZONE.grid),
      c: Math.floor(Math.random() * HOTZONE.grid),
    });
  }
  renderHZGrid();
}

// ─── SCORE HOT ZONE ───────────────────────────────────
function scoreHotZone() {
  if (!HOTZONE.active) return;

  const p1OnZone = HOTZONE.hotZones.some(
    z => z.r === HOTZONE.p1pos.r && z.c === HOTZONE.p1pos.c
  );
  const p2OnZone = HOTZONE.hotZones.some(
    z => z.r === HOTZONE.p2pos.r && z.c === HOTZONE.p2pos.c
  );

  if (p1OnZone) HOTZONE.scores[0]++;
  if (p2OnZone) HOTZONE.scores[1]++;

  const s1 = document.getElementById('hz-s1');
  const s2 = document.getElementById('hz-s2');
  if (s1) s1.textContent = HOTZONE.scores[0];
  if (s2) s2.textContent = HOTZONE.scores[1];
}

// ─── KEY HANDLER ──────────────────────────────────────
function hzKeyHandler(e) {
  if (!HOTZONE.active) return;

  const max = HOTZONE.grid - 1;

  switch(e.key.toLowerCase()) {
    case 'w': HOTZONE.p1pos.r = Math.max(0,   HOTZONE.p1pos.r - 1); break;
    case 's': HOTZONE.p1pos.r = Math.min(max, HOTZONE.p1pos.r + 1); break;
    case 'a': HOTZONE.p1pos.c = Math.max(0,   HOTZONE.p1pos.c - 1); break;
    case 'd': HOTZONE.p1pos.c = Math.min(max, HOTZONE.p1pos.c + 1); break;
  }

  switch(e.key) {
    case 'ArrowUp':    HOTZONE.p2pos.r = Math.max(0,   HOTZONE.p2pos.r - 1); break;
    case 'ArrowDown':  HOTZONE.p2pos.r = Math.min(max, HOTZONE.p2pos.r + 1); break;
    case 'ArrowLeft':  HOTZONE.p2pos.c = Math.max(0,   HOTZONE.p2pos.c - 1); break;
    case 'ArrowRight': HOTZONE.p2pos.c = Math.min(max, HOTZONE.p2pos.c + 1); break;
  }

  e.preventDefault();
  renderHZGrid();
}

// ─── END HOT ZONE ─────────────────────────────────────
// ─── END HOT ZONE ─────────────────────────────────────
function endHotZone() {
  if (!HOTZONE.active) return; // prevent double trigger
  HOTZONE.active = false;

  // Clear everything immediately
  if (HOTZONE.interval) {
    clearInterval(HOTZONE.interval);
    HOTZONE.interval = null;
  }
  if (HOTZONE.zoneInterval) {
    clearInterval(HOTZONE.zoneInterval);
    HOTZONE.zoneInterval = null;
  }
  document.removeEventListener('keydown', hzKeyHandler);

  const s1 = HOTZONE.scores[0];
  const s2 = HOTZONE.scores[1];

  let winnerIndex, resultText;

  if (s1 > s2) {
    winnerIndex = 0;
    resultText  = `🔴 Player 1 wins! (${s1} vs ${s2})`;
  } else if (s2 > s1) {
    winnerIndex = 1;
    resultText  = `🔵 Player 2 wins! (${s2} vs ${s1})`;
  } else {
    winnerIndex = -1;
    resultText  = `🤝 It's a tie! (${s1} vs ${s2})`;
  }

  const reward = Math.round(HOTZONE.reward * getDifficultyMultiplier());

  if (winnerIndex >= 0) {
    addMoney(winnerIndex, reward);
    addLog(`🔥 Hot Zone Dash: ${resultText} — Won $${reward}!`);
  } else {
    addMoney(0, Math.round(reward / 2));
    addMoney(1, Math.round(reward / 2));
    addLog(`🔥 Hot Zone Dash: Tie! Both earn $${Math.round(reward/2)}`);
  }

  document.getElementById('modalBox').innerHTML = `
    <h2>🔥 Hot Zone Results!</h2>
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
function getDifficultyTime() {
  const diff = localStorage.getItem('difficulty') || 'easy';
  if (diff === 'easy')   return 40;
  if (diff === 'hard')   return 20;
  return 40;
}