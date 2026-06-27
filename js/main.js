// ─── DIFFICULTY SYSTEM ───────────────────────────────

const diffDescriptions = {
  easy:   "Relaxed speed, lower rewards. Great for learning the game.",
  hard:   "Fast pace, high risk — but massive rewards await! 🔥"
};

let selectedDifficulty = 'easy';

function getAuthToken() {
  return localStorage.getItem('token') || localStorage.getItem('turnwiseAuthToken') || '';
}

function getAuthUser() {
  return localStorage.getItem('username') || localStorage.getItem('turnwiseAuthUser') || '';
}

function ensureAuthOrRedirect() {
  if (!getAuthToken()) {
    window.location.href = 'login.html';
    return false;
  }
  return true;
}

function attachSessionBadge() {
  const hero = document.querySelector('.hero');
  if (!hero || document.getElementById('sessionTools')) {
    return;
  }

  const tools = document.createElement('div');
  tools.id = 'sessionTools';
  tools.style.cssText = 'display:flex;gap:10px;align-items:center;justify-content:center;margin-top:10px;flex-wrap:wrap;';

  const userTag = document.createElement('span');
  userTag.textContent = `Logged in: ${getAuthUser() || 'Player'}`;
  userTag.style.cssText = 'padding:8px 12px;border-radius:999px;border:1px solid rgba(232,220,200,0.2);background:rgba(18,42,23,0.65);color:#e8dcc8;font-size:0.86rem;';

  const logoutBtn = document.createElement('button');
  logoutBtn.type = 'button';
  logoutBtn.textContent = 'Logout';
  logoutBtn.style.cssText = 'padding:8px 14px;border-radius:999px;border:1px solid rgba(232,220,200,0.2);background:linear-gradient(145deg,#214227,#17351d);color:#e8dcc8;cursor:pointer;font-weight:700;';
  logoutBtn.addEventListener('click', () => {
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    localStorage.removeItem('turnwiseAuthToken');
    localStorage.removeItem('turnwiseAuthUser');
    window.location.href = 'login.html';
  });

  tools.appendChild(userTag);
  tools.appendChild(logoutBtn);
  hero.appendChild(tools);
}

function setDifficulty(level) {
  selectedDifficulty = level === 'hard' ? 'hard' : 'easy';

  // Update button styles
  document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.classList.remove('active');
  });

  const activeBtn = document.querySelector(`.diff-btn.${selectedDifficulty}`);
  if (activeBtn) {
    activeBtn.classList.add('active');
  }

  // Update description
  document.getElementById('diffDesc').textContent = diffDescriptions[selectedDifficulty];

  // Update mini-games section based on difficulty
  updateMiniGamesSection(selectedDifficulty);

  // Save to localStorage so game.html can read it
  localStorage.setItem('difficulty', selectedDifficulty);
}

function updateMiniGamesSection(difficulty) {
  // Update the detailed mini-games cards
  const mgCards = document.querySelector('.mg-cards');
  if (mgCards) {
    if (difficulty === 'hard') {
      mgCards.innerHTML = `
        <div class="mg-card">
          <div class="mg-icon">🔴</div>
          <h4>Laser Escape</h4>
          <p>Avoid moving laser beams for 20 seconds. Last surviving player wins.</p>
        </div>
        <div class="mg-card">
          <div class="mg-icon">🎨</div>
          <h4>Color Trap</h4>
          <p>Tap the color of the word, not the word itself. Fastest correct player wins.</p>
        </div>
        <div class="mg-card">
          <div class="mg-icon">⭕</div>
          <h4>Safe Zone Collapse</h4>
          <p>Stay inside the shrinking safe zone. Last player inside wins.</p>
        </div>
        <div class="mg-card">
          <div class="mg-icon">🎯</div>
          <h4>Sniper Tap</h4>
          <p>Click only correct targets quickly. Highest score wins.</p>
        </div>
      `;
    } else {
      // Easy games
      mgCards.innerHTML = `
        <div class="mg-card">
          <div class="mg-icon">🔥</div>
          <h4>Hot Zone Dash</h4>
          <p>Random glowing hot zones appear on a grid. Race to reach and hold them. Points = speed + control!</p>
        </div>
        <div class="mg-card">
          <div class="mg-icon">🧩</div>
          <h4>Maze Duel</h4>
          <p>Both players navigate identical mazes. First to reach the exit wins. Obstacles increase with difficulty!</p>
        </div>
        <div class="mg-card">
          <div class="mg-icon">⚡</div>
          <h4>Lightning Reaction</h4>
          <p>Tap the key as fast as possible when the screen flashes. The slowest player loses money.</p>
        </div>
        <div class="mg-card">
          <div class="mg-icon">🧠</div>
          <h4>Flash Cards Memory</h4>
          <p>Memorize the sequence of flash cards and recall it correctly. Wrong answers get penalized.</p>
        </div>
      `;
    }
  }

  // Update the mini-games list in the rules section
  const mgList = document.querySelector('.rules-grid .rule-card ul');
  if (mgList) {
    const listItems = mgList.querySelectorAll('li');
    if (listItems.length >= 5) { // First item is "Both players compete...", then 4 game items
      if (difficulty === 'hard') {
        listItems[1].innerHTML = '<strong>Laser Escape</strong> — avoid moving lasers';
        listItems[2].innerHTML = '<strong>Color Trap</strong> — tap the color of the word, not the text';
        listItems[3].innerHTML = '<strong>Safe Zone Collapse ⭕</strong> — stay in shrinking safe zone';
        listItems[4].innerHTML = '<strong>Sniper Tap 🎯</strong> — hit correct targets quickly';
      } else {
        listItems[1].innerHTML = '<strong>Hot Zone Dash</strong> — race to hot zones';
        listItems[2].innerHTML = '<strong>Maze Duel</strong> — navigate the maze first';
        listItems[3].innerHTML = '<strong>Lightning Reaction ⚡</strong> — press fast after the flash, slowest player loses money';
        listItems[4].innerHTML = '<strong>Flash Cards 🧠</strong> — memorize and recall sequence, wrong answer gets penalized';
      }
    }
  }
}

// ─── START GAME ──────────────────────────────────────

function startGame() {
  // Save difficulty before navigating
  localStorage.setItem('difficulty', selectedDifficulty);

  // Flash effect on button
  const btn = document.querySelector('.start-btn');
  btn.textContent = '🎲 Loading...';
  btn.style.opacity = '0.7';

  setTimeout(() => {
    window.location.href = 'register.html';
  }, 600);
}

// ─── ON PAGE LOAD ────────────────────────────────────

window.addEventListener('DOMContentLoaded', () => {
  if (!ensureAuthOrRedirect()) {
    return;
  }

  attachSessionBadge();

  // Restore difficulty if user comes back
  const saved = localStorage.getItem('difficulty');
  if (saved) {
    setDifficulty(saved);
  } else {
    setDifficulty('easy');
  }

  const playersRaw = localStorage.getItem('turnwisePlayers');
  if (playersRaw) {
    try {
      const players = JSON.parse(playersRaw);
      const startNote = document.querySelector('.start-note');
      if (startNote && Array.isArray(players) && players.length >= 2) {
        startNote.textContent = `Ready: ${players[0].name} vs ${players[1].name}. Continue to registration to update or start.`;
      }
    } catch (error) {
      console.error('Could not read saved player data:', error);
    }
  }
});