// ─── GAME STATE ───────────────────────────────────────
const gameState = {
  currentPlayer: 0,
  round: 1,
  currentRound: 1,
  maxRounds: 10,
  players: JSON.parse(JSON.stringify(PLAYERS)),
  properties: {},
  gameOver: false,
  timerInterval: null,
  timerSeconds: 30,
  resultSaved: false,
  lastMiniGame: null,
  saveInFlight: false,
};

// ─── INIT GAME ────────────────────────────────────────
window.addEventListener('DOMContentLoaded', async () => {
  if (!getAuthToken()) {
    window.location.href = 'login.html';
    return;
  }

  applyRegisteredPlayers();
  tryHydrateFromServerSave();
  buildBoard();
  updateTokensOnBoard();
  updatePlayerUI();
  updateRoundDisplay();
  if (typeof updateMinigameBar === 'function') {
    updateMinigameBar(getCurrentDifficulty());
  }
  startTurnTimer();
  addLog('🎮 Game started! Player 1 goes first.');
  if (localStorage.getItem('turnwiseUseSavedGame') === '1') {
    addLog('💾 Resumed saved game from your account.');
  }
  addLog(`📊 Difficulty: ${(localStorage.getItem('difficulty') || 'easy').toUpperCase()}`);

  window.addEventListener('pagehide', () => {
    if (!gameState.gameOver) {
      saveCurrentGameState(true);
    }
  });

  window.addEventListener('beforeunload', () => {
    if (!gameState.gameOver) {
      saveCurrentGameState(true);
    }
  });
});

function getApiBase() {
  return window.location.protocol === 'file:' ? 'http://localhost:3000' : '';
}

function getAuthToken() {
  return localStorage.getItem('token') || localStorage.getItem('turnwiseAuthToken') || '';
}

function authHeaders(withJson = true) {
  const headers = {};
  if (withJson) {
    headers['Content-Type'] = 'application/json';
  }

  const token = getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
}

// ─── RESTORE SAVED GAME FROM SERVER ─────────────────────────────
function tryHydrateFromServerSave() {
  const wantsResume = localStorage.getItem('turnwiseUseSavedGame') === '1';
  if (!wantsResume) {
    return;
  }

  const raw = localStorage.getItem('turnwiseServerSavedGame');
  if (!raw) {
    return;
  }

  try {
    const snapshot = JSON.parse(raw);
    if (!snapshot || typeof snapshot !== 'object') {
      return;
    }

    // Restore all players with complete state
    if (Array.isArray(snapshot.players) && snapshot.players.length >= 2) {
      gameState.players = snapshot.players.map(p => ({
        name: p.name || 'Player',
        money: Number.isFinite(p.money) ? p.money : 500,
        position: Number.isFinite(p.position) ? p.position : 0,
        properties: Array.isArray(p.properties) ? p.properties : [],
        token: p.token || '🔴',
        color: p.color || '#FF6B6B',
      }));
    }

    // Restore game round and turn state
    gameState.currentPlayer = Number.isFinite(snapshot.currentPlayer) ? snapshot.currentPlayer : 0;
    gameState.currentRound = Number.isFinite(snapshot.currentRound) ? snapshot.currentRound : 1;
    gameState.round = Number.isFinite(snapshot.round) ? snapshot.round : 1;
    gameState.maxRounds = Number.isFinite(snapshot.maxRounds) ? snapshot.maxRounds : 10;

    // Restore board properties
    gameState.properties = snapshot.properties && typeof snapshot.properties === 'object' ? snapshot.properties : {};

    // Restore minigame state
    gameState.lastMiniGame = snapshot.lastMiniGame || null;

    console.log(`✓ Restored game with ${gameState.players.length} players at round ${gameState.currentRound}/${gameState.maxRounds}`);
  } catch (error) {
    console.error('Failed to hydrate saved game:', error);
  }
}

/**
 * Creates a serializable snapshot of the complete game state including all players
 * This is called during auto-save and manual save operations
 * 
 * Returns:
 * {
 *   players: [{ name, money, position, properties, token, color }, ...],
 *   currentPlayer: number (0 or 1),
 *   currentRound: number,
 *   round: number,
 *   maxRounds: number,
 *   properties: object (board property ownership),
 *   lastMiniGame: string,
 *   difficulty: string,
 *   updatedAt: ISO timestamp
 * }
 */
function getSerializableGameState() {
  return {
    // ─ All Players ─────────────────────────────────
    players: gameState.players.map(p => ({
      name: p.name || 'Player',
      money: Number.isFinite(p.money) ? p.money : 500,
      position: Number.isFinite(p.position) ? p.position : 0,
      properties: Array.isArray(p.properties) ? [...p.properties] : [],
      token: p.token || '🔴',
      color: p.color || '#FF6B6B',
    })),

    // ─ Game Progress ───────────────────────────────
    currentPlayer: gameState.currentPlayer || 0,
    currentRound: gameState.currentRound || 1,
    round: gameState.round || 1,
    maxRounds: gameState.maxRounds || 10,

    // ─ Board State ─────────────────────────────────
    properties: gameState.properties || {},

    // ─ Minigame State ──────────────────────────────
    lastMiniGame: gameState.lastMiniGame || null,

    // ─ Game Settings ───────────────────────────────
    difficulty: localStorage.getItem('difficulty') || 'easy',
    updatedAt: new Date().toISOString(),
  };
}

async function saveCurrentGameState(useKeepalive = false) {
  const token = getAuthToken();
  if (!token || gameState.saveInFlight) {
    return;
  }

  gameState.saveInFlight = true;

  try {
    // ─ CAPTURE COMPLETE GAME STATE WITH ALL PLAYERS ─
    const gameStateSnapshot = getSerializableGameState();
    
    // ─ DEBUG: Log all players being saved ─
    console.log('━━━ 💾 SAVING GAME STATE ━━━');
    console.log(`Players being saved (${gameStateSnapshot.players.length}):`);
    gameStateSnapshot.players.forEach((p, i) => {
      console.log(`  Player ${i + 1}: ${p.token} ${p.name} - $${p.money} @ Position ${p.position}`);
    });
    console.log(`Current Turn: Player ${gameStateSnapshot.currentPlayer + 1}`);
    console.log(`Round: ${gameStateSnapshot.currentRound}/${gameStateSnapshot.maxRounds}`);
    console.log(`Difficulty: ${gameStateSnapshot.difficulty}`);
    console.log('Complete Snapshot:', gameStateSnapshot);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━');

    const response = await fetch(`${getApiBase()}/api/save-game`, {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        gameState: gameStateSnapshot,
      }),
      keepalive: Boolean(useKeepalive),
    });

    const data = await response.json().catch(() => ({}));
    
    // ─ DEBUG: Log backend response ─
    if (!response.ok) {
      console.error('❌ Save failed:', data.error);
    } else {
      console.log('✓ Save successful:', data);
    }
  } catch (error) {
    console.error('Failed to save game state:', error);
  } finally {
    gameState.saveInFlight = false;
  }
}

function clearSavedGameCache() {
  localStorage.removeItem('turnwiseServerSavedGame');
  localStorage.setItem('turnwiseUseSavedGame', '0');
}

// ─── SAVE GAME (Manual) ────────────────────────────────
/**
 * Manually save the current game including all players
 * Saves complete player states: name, money, position, properties
 * Called by Save button or auto-save during turn end
 */
async function saveGame() {
  if (gameState.gameOver) {
    addLog('⚠️ Cannot save after game ends.');
    return;
  }

  const btn = document.getElementById('saveGameBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '💾 Saving...';
  }

  console.log('🔔 Manual save triggered by player');
  await saveCurrentGameState(false);

  const playersList = gameState.players.map(p => `${p.token} ${p.name} ($${p.money})`).join(', ');
  console.log(`✓ Saved: ${playersList}`);
  addLog(`💾 Game saved! Players: ${playersList}`);
  addLog(`📊 Round ${gameState.currentRound}/${gameState.maxRounds}`);

  if (btn) {
    btn.textContent = '💾 Save Game';
    btn.disabled = false;
  }
}

// ─── LOAD GAME (Manual) ────────────────────────────────
/**
 * Load a saved game session
 * Restores all players, board state, round progress, and properties
 * Confirms with user if game is already in progress
 */
async function loadGame() {
  if (gameState.gameOver === false && gameState.currentRound > 1) {
    showConfirm(
      'Load saved game? Current progress will be lost.',
      async () => {
        await performLoadGame();
      }
    );
    return;
  }

  await performLoadGame();
}

async function performLoadGame() {
  const btn = document.getElementById('loadGameBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ Loading...';
  }

  try {
    console.log('━━━ 📖 LOADING GAME ━━━');
    
    const response = await fetch(`${getApiBase()}/api/load-game`, {
      method: 'GET',
      headers: authHeaders(false),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `HTTP ${response.status}`);
    }

    console.log('✓ Received response from server');
    console.log('Response data:', data);

    const saved = data.savedGame;
    if (!saved) {
      console.log('ℹ️  No saved game in response');
      addLog('❌ No saved game found.');
      if (btn) {
        btn.textContent = '📂 Load Game';
        btn.disabled = false;
      }
      return;
    }

    // Validate all players are present in saved game
    if (!Array.isArray(saved.players)) {
      console.error('❌ saved.players is not an array:', typeof saved.players);
      addLog('❌ Saved game is corrupted (invalid players format).');
      if (btn) {
        btn.textContent = '📂 Load Game';
        btn.disabled = false;
      }
      return;
    }

    if (saved.players.length < 2) {
      console.error(`❌ Not enough players: ${saved.players.length} (need 2)`);
      addLog(`❌ Saved game is corrupted (only ${saved.players.length} player, need 2).`);
      if (btn) {
        btn.textContent = '📂 Load Game';
        btn.disabled = false;
      }
      return;
    }

    console.log(`✓ Saved game has ${saved.players.length} players:`);
    saved.players.forEach((p, i) => {
      console.log(`  [${i}] ${p.token} ${p.name} | $${p.money} @ ${p.position}`);
    });

    // Store in localStorage and restore state
    localStorage.setItem('turnwiseServerSavedGame', JSON.stringify(saved));
    localStorage.setItem('turnwiseUseSavedGame', '1');

    // ─ RESTORE ALL PLAYERS WITH FULL STATE ─
    console.log('🔄 Restoring player data into gameState...');
    
    gameState.players = saved.players.map((p, i) => {
      const restored = {
        name: p.name || 'Player',
        money: Number.isFinite(p.money) ? p.money : 500,
        position: Number.isFinite(p.position) ? p.position : 0,
        properties: Array.isArray(p.properties) ? p.properties : [],
        token: p.token || '🔴',
        color: p.color || '#FF6B6B',
      };
      console.log(`  Restored Player ${i + 1}: ${restored.token} ${restored.name} - $${restored.money}`);
      return restored;
    });

    // Restore game progress
    gameState.currentPlayer = Number.isFinite(saved.currentPlayer) ? saved.currentPlayer : 0;
    gameState.currentRound = Number.isFinite(saved.currentRound) ? saved.currentRound : 1;
    gameState.round = Number.isFinite(saved.round) ? saved.round : 1;
    gameState.maxRounds = Number.isFinite(saved.maxRounds) ? saved.maxRounds : 10;
    gameState.properties = saved.properties && typeof saved.properties === 'object' ? saved.properties : {};
    gameState.lastMiniGame = saved.lastMiniGame || null;

    console.log(`✓ Restored round: ${gameState.currentRound}/${gameState.maxRounds}`);
    console.log(`✓ Restored current player: ${gameState.currentPlayer + 1}`);

    // Refresh UI with restored state
    updateTokensOnBoard();
    updatePlayerUI();
    updateRoundDisplay();

    const playersList = gameState.players.map(p => `${p.token} ${p.name} ($${p.money})`).join(', ');
    addLog(`📂 Loaded game with ${gameState.players.length} players: ${playersList}`);
    addLog(`📊 Resumed at Round ${gameState.currentRound}/${gameState.maxRounds}`);
    console.log('✓ Game loaded successfully!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━');

    if (btn) {
      btn.textContent = '📂 Load Game';
      btn.disabled = false;
    }
  } catch (error) {
    console.error('❌ Load failed:', error);
    addLog(`❌ Load failed: ${error.message}`);

    if (btn) {
      btn.textContent = '📂 Load Game';
      btn.disabled = false;
    }
  }
}

// ─── START NEW GAME ────────────────────────────────────
/**
 * Start a fresh game, clearing the saved game on the server
 * Resets all players to initial state with their registered names and avatars
 * Confirms with user before proceeding
 */
async function startNewGame() {
  showConfirm(
    'Start a fresh game? Saved game will be deleted.',
    async () => {
      await performStartNewGame();
    }
  );
}

async function performStartNewGame() {
  const btn = document.getElementById('newGameBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '🔄 Starting...';
  }

  try {
    await fetch(`${getApiBase()}/api/delete-save`, {
      method: 'DELETE',
      headers: authHeaders(false),
    });

    clearSavedGameCache();

    // Reset all players to initial state
    gameState.currentPlayer = 0;
    gameState.round = 1;
    gameState.currentRound = 1;
    gameState.maxRounds = 10;
    gameState.players = JSON.parse(JSON.stringify(PLAYERS));
    gameState.properties = {};
    gameState.gameOver = false;
    gameState.lastMiniGame = null;

    // Reapply registered player names and avatars
    applyRegisteredPlayers();
    updateTokensOnBoard();
    updatePlayerUI();
    updateRoundDisplay();

    const actionLog = document.getElementById('actionLog');
    if (actionLog) {
      actionLog.innerHTML = '<p>🎮 Fresh game started! Player 1 goes first.</p>';
    }

    const playersList = gameState.players.map(p => `${p.token} ${p.name}`).join(' vs ');
    addLog(`🆕 New game started: ${playersList}`);

    if (btn) {
      btn.textContent = '🔄 New Game';
      btn.disabled = false;
    }
  } catch (error) {
    addLog(`❌ Failed to start new game: ${error.message}`);
    console.error('Failed to start new game:', error);

    if (btn) {
      btn.textContent = '🔄 New Game';
      btn.disabled = false;
    }
  }
}

function applyRegisteredPlayers() {
  const savedPlayers = localStorage.getItem('turnwisePlayers');

  if (!savedPlayers) {
    return;
  }

  try {
    const players = JSON.parse(savedPlayers);
    if (!Array.isArray(players) || players.length < 2) return;

    players.slice(0, 2).forEach((player, index) => {
      const current = gameState.players[index];
      current.name = player.name || current.name;
      current.token = player.avatar || current.token;
      current.color = player.color || current.color;
    });

    const p1Token = document.getElementById('p1Token');
    const p2Token = document.getElementById('p2Token');
    if (p1Token) p1Token.textContent = gameState.players[0].token;
    if (p2Token) p2Token.textContent = gameState.players[1].token;
  } catch (error) {
    console.error('Failed to apply saved players:', error);
  }
}

// ─── ROLL DICE ────────────────────────────────────────
function rollDice() {
  if (gameState.gameOver) return;

  const btn = document.getElementById('rollBtn');
  if (!btn) return;
  btn.disabled = true;

  // Stop timer
  stopTurnTimer();

  const currentIndex = gameState.currentPlayer;
  const player       = gameState.players[currentIndex];

  // Check jail first
  if (player.inJail) {
    const stayed = handleJailTurn(currentIndex);
    if (stayed) {
      endTurn();
      return;
    }
  }

  // Roll two dice
  const die1Value = Math.floor(Math.random() * 6) + 1;
  const die2Value = Math.floor(Math.random() * 6) + 1;
  const total = die1Value + die2Value;

  // Animate dice
  animateDice(die1Value, die2Value, total);

  addLog(`🎲 ${player.name} rolled ${die1Value} + ${die2Value} = ${total}`);

  // Move after short delay for animation
  // Animate tile by tile movement
  setTimeout(() => {
    animateMovement(currentIndex, total, () => {
      const newPos = gameState.players[currentIndex].position;
      handleTileLanding(currentIndex, newPos);
    });
  }, 800);
}

// ─── ANIMATE DICE ─────────────────────────────────────
function animateDice(die1, die2, total) {
  const dieOne = document.getElementById('die1');
  const dieTwo = document.getElementById('die2');
  const diceDisplay = document.getElementById('diceDisplay');
  const rollResult = document.getElementById('rollResult');

  if (!dieOne || !dieTwo || !diceDisplay || !rollResult) return;

  const setDieFace = (element, value) => {
    element.dataset.value = String(value);
    element.setAttribute('aria-label', `Die showing ${value}`);
  };

  diceDisplay.classList.add('rolling');
  rollResult.textContent = 'Roll: rolling...';

  // Shuffle animation
  let count = 0;
  const interval = setInterval(() => {
    setDieFace(dieOne, Math.floor(Math.random() * 6) + 1);
    setDieFace(dieTwo, Math.floor(Math.random() * 6) + 1);
    count++;
    if (count >= 8) {
      clearInterval(interval);
      setDieFace(dieOne, die1);
      setDieFace(dieTwo, die2);
      diceDisplay.classList.remove('rolling');
      diceDisplay.classList.add('settled');
      rollResult.textContent = `Roll: ${die1} + ${die2} = ${total}`;
      window.setTimeout(() => diceDisplay.classList.remove('settled'), 420);
    }
  }, 80);
}

// ─── HANDLE TILE LANDING ──────────────────────────────
// ─── HANDLE TILE LANDING ──────────────────────────────
function handleTileLanding(playerIndex, tileId) {
  const tile   = BOARD_TILES[tileId];
  
  // Safety check — if tile not found
  if (!tile) {
    addLog(`⚠️ No tile found at position ${tileId}, ending turn.`);
    endTurn();
    return;
  }

  const player = gameState.players[playerIndex];
  addLog(`📍 ${player.name} landed on ${tile.name} (type: ${tile.type})`);
  switch (tile.type) {

    case 'property':
      handlePropertyLanding(playerIndex, tileId);
      break;

    case 'bonus': {
      const bonusAmount = Math.round((tile.amount || 150) * getDifficultyMultiplier());
      addMoney(playerIndex, bonusAmount);
      addLog(`🎁 ${player.name} collected a bonus of $${bonusAmount}!`);
      showModal(
        '🎁 Bonus!',
        `You collected $${bonusAmount}!\nYour new balance: $${gameState.players[playerIndex].money}`,
        [
          {
            label: '🎉 Awesome!',
            style: 'btn-primary',
            action: () => { closeModal(); endTurn(); }
          }
        ]
      );
      break;
    }

    case 'penalty': {
      const penaltyAmount = Math.round(Math.abs(tile.amount || 50) * getDifficultyMultiplier());
      addMoney(playerIndex, -penaltyAmount);
      addLog(`⚠️ ${player.name} paid a penalty of $${penaltyAmount}!`);
      showModal(
        '⚠️ Penalty!',
        `You paid a fine of $${penaltyAmount}!\nYour new balance: $${gameState.players[playerIndex].money}`,
        [
          {
            label: '😤 Okay...',
            style: 'btn-primary',
            action: () => { closeModal(); endTurn(); }
          }
        ]
      );
      break;
    }

    case 'minigame':
      triggerMiniGame(tile.game);
      break;

    case 'jail':
      addLog(`👀 ${player.name} is just visiting jail.`);
      showModal(
        '🚔 Just Visiting!',
        `${player.name} is just visiting jail.\nNothing happens!`,
        [
          {
            label: 'OK',
            style: 'btn-primary',
            action: () => { closeModal(); endTurn(); }
          }
        ]
      );
      break;

    case 'gotojail':
      sendToJail(playerIndex);
      showModal(
        '🚔 Go To Jail!',
        `${player.name} has been sent to jail!\nPay $50 or wait 2 turns.`,
        [
          {
            label: 'OK',
            style: 'btn-primary',
            action: () => { closeModal(); endTurn(); }
          }
        ]
      );
      break;

    case 'start':
      addMoney(playerIndex, 200);
      addLog(`▶️ ${player.name} landed on GO! Collected $200`);
      showModal(
        '▶️ GO!',
        `${player.name} landed on GO!\nCollected $200!`,
        [
          {
            label: '🎉 Nice!',
            style: 'btn-primary',
            action: () => { closeModal(); endTurn(); }
          }
        ]
      );
      break;

    case 'free':
      addLog(`🌿 ${player.name} is on Free Parking. Nothing happens!`);
      showModal(
        '🌿 Free Parking!',
        `${player.name} is on Free Parking.\nTake a rest — nothing happens!`,
        [
          {
            label: 'OK',
            style: 'btn-primary',
            action: () => { closeModal(); endTurn(); }
          }
        ]
      );
      break;

    default:
      endTurn();
  }
}

// ─── MINI-GAME SELECTION ───────────────────────────────
const HARD_GAME_META = Object.freeze({
  laser: {
    icon: '🔴',
    description: 'Avoid moving laser beams for 20 seconds. Last surviving player wins.'
  },
  colortrap: {
    icon: '🎨',
    description: 'Tap the color of the word, not the word itself. Fastest correct player wins.'
  },
  safezone: {
    icon: '⭕',
    description: 'Stay inside the shrinking safe zone. Last player inside wins.'
  },
  sniper: {
    icon: '🎯',
    description: 'Click only correct targets quickly. Highest score wins.'
  },
});

const HARD_TILE_GAME_MAP = Object.freeze({
  hotzone: 'laser',
  maze: 'colortrap',
  lightning: 'safezone',
  flashcards: 'sniper',
});

const HARD_GAMES = [
  { id: 'laser', name: 'Laser Escape', fn: startLaserEscape },
  { id: 'safezone', name: 'Safe Zone Collapse', fn: startSafeZone },
  { id: 'sniper', name: 'Sniper Tap', fn: startSniperTap },
  { id: 'colortrap', name: 'Color Trap', fn: startColorTrap }
];

const hardIds = HARD_GAMES.map(game => game.id);
const duplicateHardIds = hardIds.filter((id, index) => hardIds.indexOf(id) !== index);
if (duplicateHardIds.length > 0) {
  throw new Error(`Duplicate HARD_GAMES detected: ${duplicateHardIds.join(', ')}`);
}

const HARD_GAME_BY_ID = Object.fromEntries(HARD_GAMES.map(game => [game.id, game]));

function getCurrentDifficulty() {
  const raw = String(localStorage.getItem('difficulty') || 'easy').toLowerCase();
  return raw === 'hard' ? 'hard' : 'easy';
}

function getHardGameForTile(tileGameType) {
  const mappedId = HARD_TILE_GAME_MAP[tileGameType] || HARD_GAMES[0].id;
  return HARD_GAME_BY_ID[mappedId] || HARD_GAMES[0];
}

function getMiniGameMeta(gameType) {
  const easyConfig = typeof getMiniGameConfig === 'function' ? getMiniGameConfig(gameType) : null;
  const hardConfig = HARD_GAME_META[gameType]
    ? {
        id: gameType,
        name: HARD_GAME_BY_ID[gameType]?.name || 'Hard Mini-Game',
        icon: HARD_GAME_META[gameType].icon,
        description: HARD_GAME_META[gameType].description,
      }
    : null;

  const fallbackConfig = {
    id: 'maze',
    name: 'Maze Duel',
    icon: '🧩',
    description: 'Navigate the maze and reach the exit before your opponent!'
  };

  const selected = easyConfig || hardConfig || fallbackConfig;

  const starters = {
    hotzone: () => startHotZone(),
    maze: () => startMaze(),
    lightning: () => startLightningReaction(),
    flashcards: () => startFlashCards(),
    laser: () => startLaserEscape(),
    colortrap: () => startColorTrap(),
    safezone: () => startSafeZone(),
    sniper: () => startSniperTap(),
  };

  return {
    title: `${selected.icon} ${selected.name}!`,
    desc: selected.description,
    button: `▶ Start ${selected.name}`,
    starter: starters[selected.id] || starters.maze,
  };
}

function triggerMiniGame(tileGameType) {
  const difficulty = getCurrentDifficulty();
  const selectedType = difficulty === 'hard'
    ? getHardGameForTile(tileGameType).id
    : tileGameType;
  const meta = getMiniGameMeta(selectedType);
  console.log('Triggered game:', meta.name);

  showModal(
    '🎮 Mini-Game Time!',
    `${meta.title}\n\n${meta.desc}\n\nBoth players get ready...`,
    [
      {
        label: meta.button,
        style: 'btn-primary',
        action: () => {
          closeModal();
          meta.starter();
        }
      }
    ]
  );
}

// Backward compatibility with existing calls.
function handleMinigame(gameType) {
  triggerMiniGame(gameType);
}

// ─── NEW EASY MINI-GAME: LIGHTNING REACTION ───────────
function startLightningReaction() {
  const overlay = document.getElementById('modalOverlay');
  const box = document.getElementById('modalBox');
  if (!overlay || !box) {
    endTurn();
    return;
  }

  const PENALTY = Math.round(120 * getDifficultyMultiplier());
  let flashed = false;
  let flashAt = 0;
  let ended = false;
  const results = [null, null];

  const cleanup = () => {
    document.removeEventListener('keydown', onKeyDown);
    if (flashTimeout) clearTimeout(flashTimeout);
    if (endTimeout) clearTimeout(endTimeout);
  };

  const finish = () => {
    if (ended) return;
    ended = true;
    cleanup();

    const p1Time = Number.isFinite(results[0]) ? results[0] : Infinity;
    const p2Time = Number.isFinite(results[1]) ? results[1] : Infinity;

    let resultText = '';
    if (!Number.isFinite(results[0]) && !Number.isFinite(results[1])) {
      resultText = 'No one reacted in time. No penalty applied.';
    } else if (p1Time === p2Time) {
      resultText = `Tie reaction! P1: ${Math.round(p1Time)}ms, P2: ${Math.round(p2Time)}ms.`;
    } else {
      const slowerIndex = p1Time > p2Time ? 0 : 1;
      addMoney(slowerIndex, -PENALTY);
      const slower = gameState.players[slowerIndex];
      resultText = `${slower.name} reacted slower and loses $${PENALTY}.`;
    }

    addLog(`⚡ Lightning Reaction: ${resultText}`);

    box.innerHTML = `
      <h2>⚡ Lightning Reaction Result</h2>
      <p style="margin:12px 0;color:#9a97a8;line-height:1.7;">${resultText}</p>
      <p style="margin:10px 0;color:#9a97a8;">
        ${gameState.players[0].name}: ${Number.isFinite(results[0]) ? Math.round(results[0]) + 'ms' : 'miss'}<br>
        ${gameState.players[1].name}: ${Number.isFinite(results[1]) ? Math.round(results[1]) + 'ms' : 'miss'}
      </p>
      <div class="modal-buttons" style="margin-top:20px;">
        <button class="btn-primary" onclick="finishMinigame();">Continue ▶</button>
      </div>
    `;
  };

  const onKeyDown = event => {
    if (!flashed) return;
    if (gameState.gameOver) return;

    const key = event.key.toLowerCase();
    const now = performance.now();

    // P1 key: F, P2 key: J
    if (key === 'f' && results[0] === null) {
      results[0] = now - flashAt;
    }
    if (key === 'j' && results[1] === null) {
      results[1] = now - flashAt;
    }

    if (results[0] !== null && results[1] !== null) {
      finish();
    }
  };

  overlay.style.display = 'flex';
  overlay.style.alignItems = 'center';
  overlay.style.justifyContent = 'center';

  box.innerHTML = `
    <h2>⚡ Lightning Reaction</h2>
    <p style="color:#9a97a8;margin:8px 0 14px;line-height:1.6;">
      Wait for the flash. Then press keys as fast as possible.<br>
      🔴 ${gameState.players[0].name}: <strong>F</strong> &nbsp; | &nbsp; 🔵 ${gameState.players[1].name}: <strong>J</strong>
    </p>
    <div id="lr-flash" style="
      height:140px;
      border-radius:12px;
      border:1px solid rgba(255,255,255,0.12);
      background:#1a1d2e;
      display:flex;
      align-items:center;
      justify-content:center;
      font-weight:700;
      color:#f0c040;
    ">Get ready...</div>
  `;

  document.addEventListener('keydown', onKeyDown);

  const waitMs = 1000 + Math.floor(Math.random() * 2200);
  let flashTimeout = setTimeout(() => {
    const flashEl = document.getElementById('lr-flash');
    if (!flashEl) {
      finish();
      return;
    }

    flashEl.style.background = '#fff8c6';
    flashEl.style.color = '#111';
    flashEl.textContent = 'FLASH! PRESS NOW!';

    flashed = true;
    flashAt = performance.now();

    setTimeout(() => {
      if (flashEl) {
        flashEl.style.background = '#1a1d2e';
        flashEl.style.color = '#f0c040';
        flashEl.textContent = 'Waiting for reactions...';
      }
    }, 180);
  }, waitMs);

  let endTimeout = setTimeout(() => {
    finish();
  }, waitMs + 2600);
}

// ─── NEW EASY MINI-GAME: FLASH CARDS MEMORY ──────────
function startFlashCards() {
  const overlay = document.getElementById('modalOverlay');
  const box = document.getElementById('modalBox');
  if (!overlay || !box) {
    endTurn();
    return;
  }

  const CARD_SET = ['1', '2', '3', '4'];
  const PENALTY = Math.round(100 * getDifficultyMultiplier());

  const sequence = Array.from({ length: 4 }, () => {
    return CARD_SET[Math.floor(Math.random() * CARD_SET.length)];
  });

  const normalizeInput = value => String(value || '').replace(/[^1-4]/g, '');
  const target = sequence.join('');

  overlay.style.display = 'flex';
  overlay.style.alignItems = 'center';
  overlay.style.justifyContent = 'center';

  box.innerHTML = `
    <h2>🧠 Flash Cards Memory</h2>
    <p style="color:#9a97a8;margin:8px 0 14px;line-height:1.6;">
      Memorize the sequence, then type 4 digits using 1-4.<br>
      Example input: <strong>1324</strong>
    </p>
    <div id="fc-seq" style="display:flex;gap:10px;justify-content:center;margin:12px 0;"></div>
    <p id="fc-status" style="color:#f0c040;">Memorize now...</p>
  `;

  const seqEl = document.getElementById('fc-seq');
  if (seqEl) {
    sequence.forEach(value => {
      const card = document.createElement('div');
      card.textContent = value;
      card.style.cssText = `
        width:56px;
        height:74px;
        border-radius:10px;
        background:linear-gradient(160deg,#f0c040,#b8871f);
        color:#1f1307;
        display:flex;
        align-items:center;
        justify-content:center;
        font-weight:900;
        font-size:1.4rem;
      `;
      seqEl.appendChild(card);
    });
  }

  setTimeout(() => {
    if (gameState.gameOver) return;
    if (!seqEl) return;

    seqEl.innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const hidden = document.createElement('div');
      hidden.textContent = '?';
      hidden.style.cssText = `
        width:56px;
        height:74px;
        border-radius:10px;
        background:#1a1d2e;
        border:1px solid rgba(255,255,255,0.15);
        color:#9a97a8;
        display:flex;
        align-items:center;
        justify-content:center;
        font-weight:900;
        font-size:1.4rem;
      `;
      seqEl.appendChild(hidden);
    }

    const statusEl = document.getElementById('fc-status');
    if (statusEl) statusEl.textContent = 'Enter each player sequence:';

    const inputsWrap = document.createElement('div');
    inputsWrap.style.cssText = 'display:grid;gap:10px;max-width:320px;margin:14px auto 0;';
    inputsWrap.innerHTML = `
      <input id="fc-p1" maxlength="4" placeholder="${gameState.players[0].name} (e.g. 1324)" style="padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.15);background:#12152a;color:#e8dcc8;" />
      <input id="fc-p2" maxlength="4" placeholder="${gameState.players[1].name} (e.g. 1324)" style="padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.15);background:#12152a;color:#e8dcc8;" />
      <button id="fc-submit" class="btn-primary" style="margin-top:6px;">Check Answers</button>
    `;
    box.appendChild(inputsWrap);

    const submitBtn = document.getElementById('fc-submit');
    if (!submitBtn) return;

    submitBtn.onclick = () => {
      const p1Input = normalizeInput(document.getElementById('fc-p1')?.value);
      const p2Input = normalizeInput(document.getElementById('fc-p2')?.value);

      const p1Correct = p1Input === target;
      const p2Correct = p2Input === target;

      if (!p1Correct) addMoney(0, -PENALTY);
      if (!p2Correct) addMoney(1, -PENALTY);

      const lines = [];
      lines.push(`${gameState.players[0].name}: ${p1Correct ? 'correct' : 'wrong (-$' + PENALTY + ')'}`);
      lines.push(`${gameState.players[1].name}: ${p2Correct ? 'correct' : 'wrong (-$' + PENALTY + ')'}`);
      lines.push(`Answer was: ${target}`);

      addLog(`🧠 Flash Cards: ${lines.join(' | ')}`);

      box.innerHTML = `
        <h2>🧠 Flash Cards Result</h2>
        <p style="margin:12px 0;color:#9a97a8;line-height:1.8;">${lines.join('<br>')}</p>
        <div class="modal-buttons" style="margin-top:20px;">
          <button class="btn-primary" onclick="finishMinigame();">Continue ▶</button>
        </div>
      `;
    };
  }, 2200);
}

const COLOR_TRAP = {
  active: false,
  correctColor: '',
  correctWord: '',
  timeLeft: 10,
  interval: null,
  reward: 220,
  winner: null,
};

const COLOR_KEY_MAP = {
  w: 'red',
  a: 'blue',
  s: 'green',
  d: 'yellow',
  ArrowUp: 'red',
  ArrowLeft: 'blue',
  ArrowDown: 'green',
  ArrowRight: 'yellow',
};

function startColorTrap() {
  resetColorTrap();

  setTimeout(() => {
    COLOR_TRAP.active = true;
    COLOR_TRAP.timeLeft = 10;
    COLOR_TRAP.winner = null;

    const colors = ['RED', 'BLUE', 'GREEN', 'YELLOW'];
    const correctColor = colors[Math.floor(Math.random() * colors.length)];
    const wordOptions = colors.filter(c => c !== correctColor);
    const displayWord = wordOptions[Math.floor(Math.random() * wordOptions.length)];

    COLOR_TRAP.correctColor = correctColor.toLowerCase();
    COLOR_TRAP.correctWord = displayWord;

    const overlay = document.getElementById('modalOverlay');
    const box = document.getElementById('modalBox');
    if (!overlay || !box) {
      endTurn();
      return;
    }

    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';

    box.innerHTML = `
      <h2>🎨 Color Trap</h2>
      <p style="color:#9a97a8;margin-bottom:12px;line-height:1.6;">
        Tap the COLOR of the word, not the word itself.<br>
        Fastest correct player wins!
      </p>
      <div style="
        display:grid;
        gap:10px;
        align-items:center;
        justify-items:center;
        margin:0 auto 18px;
      ">
        <div style="font-size:3rem;font-weight:900;color:${COLOR_TRAP.correctColor};text-transform:uppercase;">
          ${COLOR_TRAP.correctWord}
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:18px;">
        <div style="padding:14px;border:1px solid rgba(255,255,255,0.12);border-radius:14px;background:#151728;text-align:left;">
          <div style="font-size:1rem;font-weight:700;margin-bottom:10px;">Player 1 Controls</div>
          <div>W = Red</div>
          <div>A = Blue</div>
          <div>S = Green</div>
          <div>D = Yellow</div>
          <div style="margin-top:10px;font-size:0.85rem;color:#9a97a8;">Status: <span id="ct-p1-status">Waiting</span></div>
        </div>
        <div style="padding:14px;border:1px solid rgba(255,255,255,0.12);border-radius:14px;background:#151728;text-align:left;">
          <div style="font-size:1rem;font-weight:700;margin-bottom:10px;">Player 2 Controls</div>
          <div>↑ = Red</div>
          <div>← = Blue</div>
          <div>↓ = Green</div>
          <div>→ = Yellow</div>
          <div style="margin-top:10px;font-size:0.85rem;color:#9a97a8;">Status: <span id="ct-p2-status">Waiting</span></div>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.95rem;">
        <span id="ct-timer" style="font-weight:700;">${COLOR_TRAP.timeLeft}s</span>
        <span style="color:#9a97a8;">First correct press wins</span>
      </div>
      <p style="margin-top:12px;font-size:0.75rem;color:#9a97a8;">
        Winner earns $${COLOR_TRAP.reward}!
      </p>
    `;

    COLOR_TRAP.interval = setInterval(() => {
      if (!COLOR_TRAP.active) {
        clearInterval(COLOR_TRAP.interval);
        COLOR_TRAP.interval = null;
        return;
      }

      COLOR_TRAP.timeLeft--;
      const timerEl = document.getElementById('ct-timer');
      if (timerEl) timerEl.textContent = `${COLOR_TRAP.timeLeft}s`;

      if (COLOR_TRAP.timeLeft <= 0) {
        endColorTrap();
      }
    }, 1000);

    document.addEventListener('keydown', colorTrapKeyHandler);
  }, 100);
}

function resetColorTrap() {
  if (COLOR_TRAP.interval) {
    clearInterval(COLOR_TRAP.interval);
    COLOR_TRAP.interval = null;
  }
  document.removeEventListener('keydown', colorTrapKeyHandler);
  COLOR_TRAP.active = false;
  COLOR_TRAP.winner = null;
}

function colorTrapKeyHandler(e) {
  if (!COLOR_TRAP.active) return;

  const inputColor = COLOR_KEY_MAP[e.key];
  if (!inputColor) return;

  const playerIndex = ['w', 'a', 's', 'd'].includes(e.key) ? 0 : 1;
  const statusEl = document.getElementById(`ct-p${playerIndex + 1}-status`);
  if (!statusEl) return;

  const isCorrect = inputColor === COLOR_TRAP.correctColor;
  statusEl.textContent = isCorrect ? 'Correct!' : 'Wrong';
  statusEl.style.color = isCorrect ? '#4caf50' : '#ff6b6b';

  if (!isCorrect) {
    return;
  }

  COLOR_TRAP.winner = playerIndex;
  endColorTrap();
}

function endColorTrap() {
  if (!COLOR_TRAP.active) return;

  COLOR_TRAP.active = false;
  if (COLOR_TRAP.interval) {
    clearInterval(COLOR_TRAP.interval);
    COLOR_TRAP.interval = null;
  }
  document.removeEventListener('keydown', colorTrapKeyHandler);

  const reward = Math.round(COLOR_TRAP.reward * getDifficultyMultiplier());
  let resultText = '';
  let logText = '';

  if (COLOR_TRAP.winner === 0) {
    addMoney(0, reward);
    resultText = '🔴 Player 1 answered correctly first!';
    logText = `🎨 Color Trap: Player 1 wins $${reward}`;
  } else if (COLOR_TRAP.winner === 1) {
    addMoney(1, reward);
    resultText = '🔵 Player 2 answered correctly first!';
    logText = `🎨 Color Trap: Player 2 wins $${reward}`;
  } else {
    const half = Math.round(reward / 2);
    addMoney(0, half);
    addMoney(1, half);
    resultText = `⏱️ Time ran out! Both players earn $${half}.`;
    logText = `🎨 Color Trap: Tie, both earn $${half}`;
  }

  addLog(logText);

  const box = document.getElementById('modalBox');
  if (box) {
    box.innerHTML = `
      <h2>🎨 Color Trap Result</h2>
      <p style="margin:12px 0;color:#9a97a8;line-height:1.7;">${resultText}</p>
      <div class="modal-buttons" style="margin-top:20px;">
        <button class="btn-primary" onclick="finishMinigame();">Continue ▶</button>
      </div>
    `;
  }
}

// ─── HARD MINI-GAME: LASER ESCAPE ────────────────────
const LASER_ESCAPE = {
  active: false,
  grid: 7,
  lasers: [],
  p1pos: { r: 3, c: 0 },
  p2pos: { r: 3, c: 6 },
  p1alive: true,
  p2alive: true,
  timeLeft: 20,
  interval: null,
  laserInterval: null,
  reward: 250,
};

function resetLaserEscape() {
  if (LASER_ESCAPE.interval) {
    clearInterval(LASER_ESCAPE.interval);
    LASER_ESCAPE.interval = null;
  }
  if (LASER_ESCAPE.laserInterval) {
    clearInterval(LASER_ESCAPE.laserInterval);
    LASER_ESCAPE.laserInterval = null;
  }
  document.removeEventListener('keydown', laserKeyHandler);
  LASER_ESCAPE.active = false;
  LASER_ESCAPE.lasers = [];
  LASER_ESCAPE.p1pos = { r: 3, c: 0 };
  LASER_ESCAPE.p2pos = { r: 3, c: 6 };
  LASER_ESCAPE.p1alive = true;
  LASER_ESCAPE.p2alive = true;
  LASER_ESCAPE.timeLeft = 20;
}

function startLaserEscape() {
  resetLaserEscape();

  setTimeout(() => {
    LASER_ESCAPE.active = true;
    LASER_ESCAPE.p1pos = { r: 3, c: 0 };
    LASER_ESCAPE.p2pos = { r: 3, c: 6 };
    LASER_ESCAPE.p1alive = true;
    LASER_ESCAPE.p2alive = true;
    LASER_ESCAPE.timeLeft = 20;

    const overlay = document.getElementById('modalOverlay');
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';

    document.getElementById('modalBox').innerHTML = `
      <h2>🔴 Laser Escape!</h2>
      <p style="color:#9a97a8;margin-bottom:8px;">
        🔴 WASD to move &nbsp;|&nbsp; 🔵 Arrow Keys to move<br>
        Avoid the moving laser beams! Last survivor wins.
      </p>
      <div style="display:flex;justify-content:space-between;margin-bottom:10px;font-size:0.9rem;">
        <span>🔴 P1: <strong id="le-s1">Alive</strong></span>
        <span id="le-timer" style="color:#f0c040;font-weight:700;">20s</span>
        <span>🔵 P2: <strong id="le-s2">Alive</strong></span>
      </div>
      <div id="le-grid" style="
        display:grid;
        grid-template-columns:repeat(7,40px);
        grid-template-rows:repeat(7,40px);
        gap:2px;
        margin:0 auto;
        width:fit-content;
      "></div>
      <p style="margin-top:12px;font-size:0.75rem;color:#9a97a8;">
        Winner earns $${LASER_ESCAPE.reward}!
      </p>
    `;

    renderLaserGrid();
    spawnLasers();

    LASER_ESCAPE.interval = setInterval(() => {
      if (!LASER_ESCAPE.active) {
        clearInterval(LASER_ESCAPE.interval);
        LASER_ESCAPE.interval = null;
        return;
      }
      LASER_ESCAPE.timeLeft--;
      const el = document.getElementById('le-timer');
      if (el) el.textContent = `${LASER_ESCAPE.timeLeft}s`;
      moveLasers();
      checkLaserHits();
      if (LASER_ESCAPE.timeLeft <= 0 || (!LASER_ESCAPE.p1alive && !LASER_ESCAPE.p2alive)) {
        endLaserEscape();
      }
    }, 1000);

    LASER_ESCAPE.laserInterval = setInterval(() => {
      if (!LASER_ESCAPE.active) {
        clearInterval(LASER_ESCAPE.laserInterval);
        LASER_ESCAPE.laserInterval = null;
        return;
      }
      spawnLasers();
    }, 2500);

    document.addEventListener('keydown', laserKeyHandler);
  }, 100);
}

function renderLaserGrid() {
  const grid = document.getElementById('le-grid');
  if (!grid) return;
  grid.innerHTML = '';

  for (let r = 0; r < LASER_ESCAPE.grid; r++) {
    for (let c = 0; c < LASER_ESCAPE.grid; c++) {
      const cell = document.createElement('div');
      cell.id = `le-${r}-${c}`;
      cell.style.cssText = `
        width:40px; height:40px;
        border-radius:4px;
        background:#1a1d2e;
        border:1px solid rgba(255,255,255,0.08);
        display:flex; align-items:center;
        justify-content:center;
        font-size:1.1rem;
        transition: background 0.2s;
      `;

      const isLaser = LASER_ESCAPE.lasers.some(l => l.r === r && l.c === c);
      const p1Here = LASER_ESCAPE.p1alive && LASER_ESCAPE.p1pos.r === r && LASER_ESCAPE.p1pos.c === c;
      const p2Here = LASER_ESCAPE.p2alive && LASER_ESCAPE.p2pos.r === r && LASER_ESCAPE.p2pos.c === c;

      if (isLaser) {
        cell.style.background = 'rgba(255,0,0,0.6)';
        cell.textContent = '⚡';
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

function spawnLasers() {
  if (!LASER_ESCAPE.active) return;
  const count = Math.floor(Math.random() * 3) + 1;
  for (let i = 0; i < count; i++) {
    LASER_ESCAPE.lasers.push({
      r: Math.floor(Math.random() * LASER_ESCAPE.grid),
      c: Math.floor(Math.random() * LASER_ESCAPE.grid),
      dir: Math.random() < 0.5 ? 'horizontal' : 'vertical',
      speed: Math.random() < 0.5 ? 1 : -1,
    });
  }
}

function moveLasers() {
  LASER_ESCAPE.lasers.forEach(laser => {
    if (laser.dir === 'horizontal') {
      laser.c = (laser.c + laser.speed + LASER_ESCAPE.grid) % LASER_ESCAPE.grid;
    } else {
      laser.r = (laser.r + laser.speed + LASER_ESCAPE.grid) % LASER_ESCAPE.grid;
    }
  });
  renderLaserGrid();
}

function checkLaserHits() {
  const p1Hit = LASER_ESCAPE.lasers.some(l => l.r === LASER_ESCAPE.p1pos.r && l.c === LASER_ESCAPE.p1pos.c);
  const p2Hit = LASER_ESCAPE.lasers.some(l => l.r === LASER_ESCAPE.p2pos.r && l.c === LASER_ESCAPE.p2pos.c);

  if (p1Hit && LASER_ESCAPE.p1alive) {
    LASER_ESCAPE.p1alive = false;
    const el = document.getElementById('le-s1');
    if (el) el.textContent = 'Dead';
    addLog(`🔴 Player 1 hit by laser!`);
  }
  if (p2Hit && LASER_ESCAPE.p2alive) {
    LASER_ESCAPE.p2alive = false;
    const el = document.getElementById('le-s2');
    if (el) el.textContent = 'Dead';
    addLog(`🔵 Player 2 hit by laser!`);
  }
}

function laserKeyHandler(e) {
  if (!LASER_ESCAPE.active) return;

  const max = LASER_ESCAPE.grid - 1;

  if (LASER_ESCAPE.p1alive) {
    switch(e.key.toLowerCase()) {
      case 'w': LASER_ESCAPE.p1pos.r = Math.max(0, LASER_ESCAPE.p1pos.r - 1); break;
      case 's': LASER_ESCAPE.p1pos.r = Math.min(max, LASER_ESCAPE.p1pos.r + 1); break;
      case 'a': LASER_ESCAPE.p1pos.c = Math.max(0, LASER_ESCAPE.p1pos.c - 1); break;
      case 'd': LASER_ESCAPE.p1pos.c = Math.min(max, LASER_ESCAPE.p1pos.c + 1); break;
    }
  }

  if (LASER_ESCAPE.p2alive) {
    switch(e.key) {
      case 'ArrowUp': LASER_ESCAPE.p2pos.r = Math.max(0, LASER_ESCAPE.p2pos.r - 1); break;
      case 'ArrowDown': LASER_ESCAPE.p2pos.r = Math.min(max, LASER_ESCAPE.p2pos.r + 1); break;
      case 'ArrowLeft': LASER_ESCAPE.p2pos.c = Math.max(0, LASER_ESCAPE.p2pos.c - 1); break;
      case 'ArrowRight': LASER_ESCAPE.p2pos.c = Math.min(max, LASER_ESCAPE.p2pos.c + 1); break;
    }
  }

  e.preventDefault();
  renderLaserGrid();
}

function endLaserEscape() {
  if (!LASER_ESCAPE.active) return;
  LASER_ESCAPE.active = false;

  if (LASER_ESCAPE.interval) {
    clearInterval(LASER_ESCAPE.interval);
    LASER_ESCAPE.interval = null;
  }
  if (LASER_ESCAPE.laserInterval) {
    clearInterval(LASER_ESCAPE.laserInterval);
    LASER_ESCAPE.laserInterval = null;
  }
  document.removeEventListener('keydown', laserKeyHandler);

  const reward = Math.round(LASER_ESCAPE.reward * getDifficultyMultiplier());
  let resultText, winnerIndex;

  if (LASER_ESCAPE.p1alive && LASER_ESCAPE.p2alive) {
    winnerIndex = -1;
    resultText = 'Both survived! It\'s a tie!';
    addMoney(0, Math.round(reward / 2));
    addMoney(1, Math.round(reward / 2));
    addLog(`🔴 Laser Escape: Tie! Both earn $${Math.round(reward/2)}`);
  } else if (LASER_ESCAPE.p1alive) {
    winnerIndex = 0;
    resultText = '🔴 Player 1 survived!';
    addMoney(0, reward);
    addLog(`🔴 Laser Escape: Player 1 wins! Earned $${reward}`);
  } else if (LASER_ESCAPE.p2alive) {
    winnerIndex = 1;
    resultText = '🔵 Player 2 survived!';
    addMoney(1, reward);
    addLog(`🔴 Laser Escape: Player 2 wins! Earned $${reward}`);
  } else {
    winnerIndex = -1;
    resultText = 'Both eliminated! It\'s a tie!';
    addMoney(0, Math.round(reward / 2));
    addMoney(1, Math.round(reward / 2));
    addLog(`🔴 Laser Escape: Tie! Both earn $${Math.round(reward/2)}`);
  }

  document.getElementById('modalBox').innerHTML = `
    <h2>🔴 Laser Escape Results!</h2>
    <p style="font-size:1.1rem;margin:12px 0;">${resultText}</p>
    <p style="color:#9a97a8;">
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

// ─── HARD MINI-GAME: SAFE ZONE COLLAPSE ──────────────
const SAFE_ZONE = {
  active: false,
  grid: 8,
  safeZone: { center: { r: 4, c: 4 }, radius: 4 },
  p1pos: { r: 0, c: 0 },
  p2pos: { r: 7, c: 7 },
  p1safe: true,
  p2safe: true,
  timeLeft: 30,
  interval: null,
  shrinkInterval: null,
  reward: 180,
};

function resetSafeZone() {
  if (SAFE_ZONE.interval) {
    clearInterval(SAFE_ZONE.interval);
    SAFE_ZONE.interval = null;
  }
  if (SAFE_ZONE.shrinkInterval) {
    clearInterval(SAFE_ZONE.shrinkInterval);
    SAFE_ZONE.shrinkInterval = null;
  }
  document.removeEventListener('keydown', safeKeyHandler);
  SAFE_ZONE.active = false;
  SAFE_ZONE.safeZone = { center: { r: 4, c: 4 }, radius: 4 };
  SAFE_ZONE.p1pos = { r: 0, c: 0 };
  SAFE_ZONE.p2pos = { r: 7, c: 7 };
  SAFE_ZONE.p1safe = true;
  SAFE_ZONE.p2safe = true;
  SAFE_ZONE.timeLeft = 30;
}

function startSafeZone() {
  resetSafeZone();

  setTimeout(() => {
    SAFE_ZONE.active = true;
    SAFE_ZONE.safeZone = { center: { r: 4, c: 4 }, radius: 4 };
    SAFE_ZONE.p1pos = { r: 0, c: 0 };
    SAFE_ZONE.p2pos = { r: 7, c: 7 };
    SAFE_ZONE.p1safe = true;
    SAFE_ZONE.p2safe = true;
    SAFE_ZONE.timeLeft = 30;

    const overlay = document.getElementById('modalOverlay');
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';

    document.getElementById('modalBox').innerHTML = `
      <h2>⭕ Safe Zone Collapse!</h2>
      <p style="color:#9a97a8;margin-bottom:8px;">
        🔴 WASD to move &nbsp;|&nbsp; 🔵 Arrow Keys to move<br>
        Stay inside the shrinking safe zone! Last player inside wins.
      </p>
      <div style="display:flex;justify-content:space-between;margin-bottom:10px;font-size:0.9rem;">
        <span>🔴 P1: <strong id="sz-s1">Safe</strong></span>
        <span id="sz-timer" style="color:#f0c040;font-weight:700;">20s</span>
        <span>🔵 P2: <strong id="sz-s2">Safe</strong></span>
      </div>
      <div id="sz-grid" style="
        display:grid;
        grid-template-columns:repeat(8,42px);
        grid-template-rows:repeat(8,42px);
        gap:2px;
        margin:0 auto;
        width:fit-content;
      "></div>
      <p style="margin-top:12px;font-size:0.75rem;color:#9a97a8;">
        Winner earns $${SAFE_ZONE.reward}!
      </p>
    `;

    renderSafeGrid();

    SAFE_ZONE.interval = setInterval(() => {
      if (!SAFE_ZONE.active) {
        clearInterval(SAFE_ZONE.interval);
        SAFE_ZONE.interval = null;
        return;
      }
      SAFE_ZONE.timeLeft--;
      const el = document.getElementById('sz-timer');
      if (el) el.textContent = `${SAFE_ZONE.timeLeft}s`;
      checkSafeZone();
      if (SAFE_ZONE.timeLeft <= 0 || (!SAFE_ZONE.p1safe && !SAFE_ZONE.p2safe)) {
        endSafeZone();
      }
    }, 1000);

    SAFE_ZONE.shrinkInterval = setInterval(() => {
      if (!SAFE_ZONE.active) {
        clearInterval(SAFE_ZONE.shrinkInterval);
        SAFE_ZONE.shrinkInterval = null;
        return;
      }
      SAFE_ZONE.safeZone.radius = Math.max(1, SAFE_ZONE.safeZone.radius - 1);
      renderSafeGrid();
    }, 4000);

    document.addEventListener('keydown', safeKeyHandler);
  }, 100);
}

function renderSafeGrid() {
  const grid = document.getElementById('sz-grid');
  if (!grid) return;
  grid.innerHTML = '';

  for (let r = 0; r < SAFE_ZONE.grid; r++) {
    for (let c = 0; c < SAFE_ZONE.grid; c++) {
      const cell = document.createElement('div');
      cell.style.cssText = `
        width:42px; height:42px;
        border-radius:6px;
        background:#1a1d2e;
        border:1px solid rgba(255,255,255,0.08);
        display:flex; align-items:center;
        justify-content:center;
        font-size:1.2rem;
        transition: background 0.2s;
      `;

      const distance = Math.sqrt(
        Math.pow(r - SAFE_ZONE.safeZone.center.r, 2) +
        Math.pow(c - SAFE_ZONE.safeZone.center.c, 2)
      );
      const isSafe = distance <= SAFE_ZONE.safeZone.radius;
      const p1Here = SAFE_ZONE.p1pos.r === r && SAFE_ZONE.p1pos.c === c;
      const p2Here = SAFE_ZONE.p2pos.r === r && SAFE_ZONE.p2pos.c === c;

      if (isSafe) {
        cell.style.background = 'rgba(76,175,132,0.25)';
        cell.style.border = '1px solid #4CAF84';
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

function checkSafeZone() {
  const p1Distance = Math.sqrt(
    Math.pow(SAFE_ZONE.p1pos.r - SAFE_ZONE.safeZone.center.r, 2) +
    Math.pow(SAFE_ZONE.p1pos.c - SAFE_ZONE.safeZone.center.c, 2)
  );
  const p2Distance = Math.sqrt(
    Math.pow(SAFE_ZONE.p2pos.r - SAFE_ZONE.safeZone.center.r, 2) +
    Math.pow(SAFE_ZONE.p2pos.c - SAFE_ZONE.safeZone.center.c, 2)
  );

  const p1InSafe = p1Distance <= SAFE_ZONE.safeZone.radius;
  const p2InSafe = p2Distance <= SAFE_ZONE.safeZone.radius;

  if (!p1InSafe && SAFE_ZONE.p1safe) {
    SAFE_ZONE.p1safe = false;
    const el = document.getElementById('sz-s1');
    if (el) el.textContent = 'Out';
    addLog(`🔴 Player 1 left the safe zone!`);
  }
  if (!p2InSafe && SAFE_ZONE.p2safe) {
    SAFE_ZONE.p2safe = false;
    const el = document.getElementById('sz-s2');
    if (el) el.textContent = 'Out';
    addLog(`🔵 Player 2 left the safe zone!`);
  }
}

function safeKeyHandler(e) {
  if (!SAFE_ZONE.active) return;

  const max = SAFE_ZONE.grid - 1;

  switch(e.key.toLowerCase()) {
    case 'w': SAFE_ZONE.p1pos.r = Math.max(0, SAFE_ZONE.p1pos.r - 1); break;
    case 's': SAFE_ZONE.p1pos.r = Math.min(max, SAFE_ZONE.p1pos.r + 1); break;
    case 'a': SAFE_ZONE.p1pos.c = Math.max(0, SAFE_ZONE.p1pos.c - 1); break;
    case 'd': SAFE_ZONE.p1pos.c = Math.min(max, SAFE_ZONE.p1pos.c + 1); break;
  }

  switch(e.key) {
    case 'ArrowUp': SAFE_ZONE.p2pos.r = Math.max(0, SAFE_ZONE.p2pos.r - 1); break;
    case 'ArrowDown': SAFE_ZONE.p2pos.r = Math.min(max, SAFE_ZONE.p2pos.r + 1); break;
    case 'ArrowLeft': SAFE_ZONE.p2pos.c = Math.max(0, SAFE_ZONE.p2pos.c - 1); break;
    case 'ArrowRight': SAFE_ZONE.p2pos.c = Math.min(max, SAFE_ZONE.p2pos.c + 1); break;
  }

  e.preventDefault();
  renderSafeGrid();
}

function endSafeZone() {
  if (!SAFE_ZONE.active) return;
  SAFE_ZONE.active = false;

  if (SAFE_ZONE.interval) {
    clearInterval(SAFE_ZONE.interval);
    SAFE_ZONE.interval = null;
  }
  if (SAFE_ZONE.shrinkInterval) {
    clearInterval(SAFE_ZONE.shrinkInterval);
    SAFE_ZONE.shrinkInterval = null;
  }
  document.removeEventListener('keydown', safeKeyHandler);

  const reward = Math.round(SAFE_ZONE.reward * getDifficultyMultiplier());
  let resultText, winnerIndex;

  if (SAFE_ZONE.p1safe && SAFE_ZONE.p2safe) {
    winnerIndex = -1;
    resultText = 'Both survived! It\'s a tie!';
    addMoney(0, Math.round(reward / 2));
    addMoney(1, Math.round(reward / 2));
    addLog(`⭕ Safe Zone: Tie! Both earn $${Math.round(reward/2)}`);
  } else if (SAFE_ZONE.p1safe) {
    winnerIndex = 0;
    resultText = '🔴 Player 1 stayed safe!';
    addMoney(0, reward);
    addLog(`⭕ Safe Zone: Player 1 wins! Earned $${reward}`);
  } else if (SAFE_ZONE.p2safe) {
    winnerIndex = 1;
    resultText = '🔵 Player 2 stayed safe!';
    addMoney(1, reward);
    addLog(`⭕ Safe Zone: Player 2 wins! Earned $${reward}`);
  } else {
    winnerIndex = -1;
    resultText = 'Both eliminated! It\'s a tie!';
    addMoney(0, Math.round(reward / 2));
    addMoney(1, Math.round(reward / 2));
    addLog(`⭕ Safe Zone: Tie! Both earn $${Math.round(reward/2)}`);
  }

  document.getElementById('modalBox').innerHTML = `
    <h2>⭕ Safe Zone Results!</h2>
    <p style="font-size:1.1rem;margin:12px 0;">${resultText}</p>
    <p style="color:#9a97a8;">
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

// ─── HARD MINI-GAME: SNIPER TAP ──────────────────────
const SNIPER_TAP = {
  active: false,
  targets: [],
  scores: [0, 0],
  timeLeft: 15,
  interval: null,
  targetInterval: null,
  reward: 150,
};

function resetSniperTap() {
  if (SNIPER_TAP.interval) {
    clearInterval(SNIPER_TAP.interval);
    SNIPER_TAP.interval = null;
  }
  if (SNIPER_TAP.targetInterval) {
    clearInterval(SNIPER_TAP.targetInterval);
    SNIPER_TAP.targetInterval = null;
  }
  document.removeEventListener('keydown', sniperKeyHandler);
  SNIPER_TAP.active = false;
  SNIPER_TAP.targets = [];
  SNIPER_TAP.scores = [0, 0];
  SNIPER_TAP.timeLeft = 15;
}

function startSniperTap() {
  resetSniperTap();

  setTimeout(() => {
    SNIPER_TAP.active = true;
    SNIPER_TAP.targets = [];
    SNIPER_TAP.scores = [0, 0];
    SNIPER_TAP.timeLeft = 15;

    const overlay = document.getElementById('modalOverlay');
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';

    document.getElementById('modalBox').innerHTML = `
      <h2>🎯 Sniper Tap!</h2>
      <p style="color:#9a97a8;margin-bottom:8px;">
        🔴 Press F for red targets &nbsp;|&nbsp; 🔵 Press J for blue targets<br>
        Hit correct targets quickly! Avoid decoys.
      </p>
      <div style="display:flex;justify-content:space-between;margin-bottom:10px;font-size:0.9rem;">
        <span>🔴 P1: <strong id="st-s1">0</strong></span>
        <span id="st-timer" style="color:#f0c040;font-weight:700;">15s</span>
        <span>🔵 P2: <strong id="st-s2">0</strong></span>
      </div>
      <div id="st-targets" style="
        height:200px;
        border-radius:12px;
        border:1px solid rgba(255,255,255,0.12);
        background:#1a1d2e;
        display:flex;
        align-items:center;
        justify-content:center;
        font-size:4rem;
        position:relative;
        overflow:hidden;
      "></div>
      <p style="margin-top:12px;font-size:0.75rem;color:#9a97a8;">
        Winner earns $${SNIPER_TAP.reward}!
      </p>
    `;

    spawnSniperTarget();

    SNIPER_TAP.interval = setInterval(() => {
      if (!SNIPER_TAP.active) {
        clearInterval(SNIPER_TAP.interval);
        SNIPER_TAP.interval = null;
        return;
      }
      SNIPER_TAP.timeLeft--;
      const el = document.getElementById('st-timer');
      if (el) el.textContent = `${SNIPER_TAP.timeLeft}s`;
      if (SNIPER_TAP.timeLeft <= 0) {
        endSniperTap();
      }
    }, 1000);

    SNIPER_TAP.targetInterval = setInterval(() => {
      if (!SNIPER_TAP.active) {
        clearInterval(SNIPER_TAP.targetInterval);
        SNIPER_TAP.targetInterval = null;
        return;
      }
      spawnSniperTarget();
    }, 1200);

    document.addEventListener('keydown', sniperKeyHandler);
  }, 100);
}

function spawnSniperTarget() {
  if (!SNIPER_TAP.active) return;

  const targetsDiv = document.getElementById('st-targets');
  if (!targetsDiv) return;

  // Clear existing targets
  targetsDiv.innerHTML = '';

  // Create 3-5 targets
  const count = Math.floor(Math.random() * 3) + 3;
  const newTargets = [];

  for (let i = 0; i < count; i++) {
    const isCorrect = Math.random() < 0.4; // 40% correct targets
    const color = Math.random() < 0.5 ? 'red' : 'blue';
    const target = {
      id: `target-${Date.now()}-${i}`,
      color,
      correct: isCorrect,
      x: Math.random() * 300 + 50,
      y: Math.random() * 150 + 25,
    };

    newTargets.push(target);

    const targetEl = document.createElement('div');
    targetEl.id = target.id;
    targetEl.style.cssText = `
      position:absolute;
      left:${target.x}px;
      top:${target.y}px;
      width:40px;
      height:40px;
      border-radius:50%;
      background:${target.color === 'red' ? 'rgba(255,100,100,0.8)' : 'rgba(100,100,255,0.8)'};
      border:2px solid ${target.color === 'red' ? '#ff4444' : '#4444ff'};
      display:flex;
      align-items:center;
      justify-content:center;
      font-size:1.5rem;
      cursor:pointer;
      transition: transform 0.1s;
    `;
    targetEl.textContent = target.correct ? '🎯' : '❌';
    targetEl.onclick = () => hitSniperTarget(target);

    targetsDiv.appendChild(targetEl);
  }

  SNIPER_TAP.targets = newTargets;

  // Auto-remove targets after 2 seconds
  setTimeout(() => {
    if (SNIPER_TAP.active) {
      SNIPER_TAP.targets = [];
      if (targetsDiv) targetsDiv.innerHTML = '';
    }
  }, 2000);
}

function hitSniperTarget(target) {
  if (!SNIPER_TAP.active) return;

  const targetEl = document.getElementById(target.id);
  if (!targetEl) return;

  // Remove the target
  targetEl.remove();

  // Update scores
  if (target.correct) {
    if (target.color === 'red') {
      SNIPER_TAP.scores[0]++;
      const el = document.getElementById('st-s1');
      if (el) el.textContent = SNIPER_TAP.scores[0];
    } else {
      SNIPER_TAP.scores[1]++;
      const el = document.getElementById('st-s2');
      if (el) el.textContent = SNIPER_TAP.scores[1];
    }
  } else {
    // Penalty for hitting decoy
    if (target.color === 'red') {
      SNIPER_TAP.scores[0] = Math.max(0, SNIPER_TAP.scores[0] - 1);
      const el = document.getElementById('st-s1');
      if (el) el.textContent = SNIPER_TAP.scores[0];
    } else {
      SNIPER_TAP.scores[1] = Math.max(0, SNIPER_TAP.scores[1] - 1);
      const el = document.getElementById('st-s2');
      if (el) el.textContent = SNIPER_TAP.scores[1];
    }
  }
}

function sniperKeyHandler(e) {
  if (!SNIPER_TAP.active) return;

  const key = e.key.toLowerCase();
  if (key === 'f') {
    // P1 hits red targets
    const redTargets = SNIPER_TAP.targets.filter(t => t.color === 'red');
    redTargets.forEach(target => hitSniperTarget(target));
  } else if (key === 'j') {
    // P2 hits blue targets
    const blueTargets = SNIPER_TAP.targets.filter(t => t.color === 'blue');
    blueTargets.forEach(target => hitSniperTarget(target));
  }
}

function endSniperTap() {
  if (!SNIPER_TAP.active) return;
  SNIPER_TAP.active = false;

  if (SNIPER_TAP.interval) {
    clearInterval(SNIPER_TAP.interval);
    SNIPER_TAP.interval = null;
  }
  if (SNIPER_TAP.targetInterval) {
    clearInterval(SNIPER_TAP.targetInterval);
    SNIPER_TAP.targetInterval = null;
  }
  document.removeEventListener('keydown', sniperKeyHandler);

  const s1 = SNIPER_TAP.scores[0];
  const s2 = SNIPER_TAP.scores[1];
  const reward = Math.round(SNIPER_TAP.reward * getDifficultyMultiplier());

  let winnerIndex, resultText;

  if (s1 > s2) {
    winnerIndex = 0;
    resultText = `🔴 Player 1 wins! (${s1} vs ${s2})`;
    addMoney(0, reward);
    addLog(`🎯 Sniper Tap: Player 1 wins! Earned $${reward}`);
  } else if (s2 > s1) {
    winnerIndex = 1;
    resultText = `🔵 Player 2 wins! (${s2} vs ${s1})`;
    addMoney(1, reward);
    addLog(`🎯 Sniper Tap: Player 2 wins! Earned $${reward}`);
  } else {
    winnerIndex = -1;
    resultText = `🤝 It's a tie! (${s1} vs ${s2})`;
    addMoney(0, Math.round(reward / 2));
    addMoney(1, Math.round(reward / 2));
    addLog(`🎯 Sniper Tap: Tie! Both earn $${Math.round(reward/2)}`);
  }

  document.getElementById('modalBox').innerHTML = `
    <h2>🎯 Sniper Tap Results!</h2>
    <p style="font-size:1.1rem;margin:12px 0;">${resultText}</p>
    <p style="color:#9a97a8;">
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

// ─── END TURN ─────────────────────────────────────────
function endTurn() {
  if (gameState.gameOver) return;
  proceedToNextTurn();
}

function proceedToNextTurn() {
  if (gameState.gameOver) return;

  // Switch player. A round only advances when turn cycles back to Player 1.
  gameState.currentPlayer = gameState.currentPlayer === 0 ? 1 : 0;

  if (gameState.currentPlayer === 0) {
    gameState.currentRound += 1;
    gameState.round = gameState.currentRound;
    updateRoundDisplay();

    // Stop immediately once max rounds are exceeded.
    if (gameState.currentRound > gameState.maxRounds) {
      endGameByRounds();
      return;
    }
  }

  const btn = document.getElementById('rollBtn');
  if (btn) {
    btn.disabled = false;
    btn.textContent = '🎲 Roll Dice';
  }

  updatePlayerUI();
  startTurnTimer();
  saveCurrentGameState(false);

  const current = gameState.players[gameState.currentPlayer];
  addLog(`─────────────────────`);
  addLog(`⏭️ ${current.name}'s turn!`);
}

// ─── ROUND DISPLAY ────────────────────────────────────
function updateRoundDisplay() {
  const currentRoundEl = document.getElementById('currentRound');
  if (!currentRoundEl) return;
  currentRoundEl.textContent = gameState.currentRound;
}

// ─── TURN TIMER ───────────────────────────────────────
function startTurnTimer() {
  if (gameState.gameOver) return;
  stopTurnTimer();

  let seconds = gameState.timerSeconds;
  const bar   = document.getElementById('timerBar');
  const label = document.getElementById('timerLabel');

  bar.style.width = '100%';
  label.textContent = `${seconds}s`;

  gameState.timerInterval = setInterval(() => {
    seconds--;
    const pct = (seconds / gameState.timerSeconds) * 100;
    bar.style.width = `${pct}%`;
    label.textContent = `${seconds}s`;

    if (seconds <= 0) {
      stopTurnTimer();
      addLog(`⏰ Time's up! Turn skipped.`);
      endTurn();
    }
  }, 1000);
}

function stopTurnTimer() {
  if (gameState.timerInterval) {
    clearInterval(gameState.timerInterval);
    gameState.timerInterval = null;
  }
}

// ─── END GAME ─────────────────────────────────────────
function endGameByRounds() {
  if (gameState.gameOver) return;

  const p1Money = gameState.players[0].money;
  const p2Money = gameState.players[1].money;

  // Round-end winner logic must compare only player money.
  let winnerIndex = null;
  if (p1Money > p2Money) winnerIndex = 0;
  if (p2Money > p1Money) winnerIndex = 1;

  finalizeGame({
    winnerIndex,
    p1Score: p1Money,
    p2Score: p2Money,
    reason: 'max-rounds',
  });
}

function endGameByBankruptcy(bankruptPlayerIndex) {
  if (gameState.gameOver) return;

  const winnerIndex = bankruptPlayerIndex === 0 ? 1 : 0;
  const p1Money = gameState.players[0].money;
  const p2Money = gameState.players[1].money;

  finalizeGame({
    winnerIndex,
    p1Score: p1Money,
    p2Score: p2Money,
    reason: 'bankruptcy',
  });
}

function getPropertyValue(playerIndex) {
  return gameState.players[playerIndex].properties.reduce((sum, id) => {
    return sum + BOARD_TILES[id].cost;
  }, 0);
}

function endGame(winner, loser, p1Total, p2Total) {
  const p1 = gameState.players[0];
  const p2 = gameState.players[1];
  const p1Score = Number.isFinite(p1Total) ? p1Total : (p1.money + getPropertyValue(0));
  const p2Score = Number.isFinite(p2Total) ? p2Total : (p2.money + getPropertyValue(1));

  let winnerIndex = null;
  if (winner === p1) winnerIndex = 0;
  if (winner === p2) winnerIndex = 1;

  finalizeGame({
    winnerIndex,
    p1Score,
    p2Score,
    reason: 'manual',
  });
}

function disableGameActions() {
  const actionButtons = document.querySelectorAll('button');
  actionButtons.forEach(button => {
    if (button.closest('#modalButtons')) return;
    button.disabled = true;
  });
}

function finalizeGame({ winnerIndex, p1Score, p2Score, reason }) {
  if (gameState.gameOver) return;

  gameState.gameOver = true;
  stopTurnTimer();
  disableGameActions();

  const p1 = gameState.players[0];
  const p2 = gameState.players[1];

  const isDraw = winnerIndex === null;
  const winner = isDraw ? null : gameState.players[winnerIndex];
  const loser = isDraw ? null : gameState.players[winnerIndex === 0 ? 1 : 0];

  if (!isDraw && winner && loser) {
    saveGameResult(winner, loser, p1Score, p2Score);
  }

  clearSavedGameCache();

  const token = getAuthToken();
  if (token) {
    fetch(`${getApiBase()}/api/delete-save`, {
      method: 'DELETE',
      headers: authHeaders(false),
    }).catch(error => {
      console.error('Failed to clear saved game on game end:', error);
    });
  }

  const title = isDraw ? '🤝 Game Over - Draw!' : '🏆 Game Over!';
  const winnerText = isDraw
    ? 'It is a draw!'
    : `${winner.name} wins!`;
  const reasonText = reason === 'bankruptcy'
    ? '\nA player went bankrupt.'
    : reason === 'max-rounds'
      ? '\nMaximum rounds reached.'
      : '';

  showModal(
    title,
    `${winnerText}${reasonText}\n\n` +
    `${p1.name}: $${p1Score}\n` +
    `${p2.name}: $${p2Score}\n\n` +
    `Thanks for playing Turnwise Tycoon!`,
    [
      {
        label: '🔄 Play Again',
        style: 'btn-primary',
        action: () => window.location.href = 'index.html'
      },
      {
        label: '🏆 View Leaderboard',
        style: 'btn-secondary',
        action: () => window.location.href = 'leaderboard.html'
      }
    ]
  );
}

function saveGameResult(winner, loser, p1Score, p2Score) {
  if (gameState.resultSaved) return;
  gameState.resultSaved = true;

  const winnerIndex = gameState.players.indexOf(winner);
  const loserIndex = gameState.players.indexOf(loser);

  const winnerMoney = winnerIndex === 0 ? p1Score : p2Score;
  const loserMoney = loserIndex === 0 ? p1Score : p2Score;

  updateLocalLeaderboard(winner.name, loser.name, winnerMoney, loserMoney);

  const apiBase = getApiBase();

  const authUser = String(localStorage.getItem('turnwiseAuthUser') || '').toLowerCase();
  const winnerWon = authUser && authUser === String(winner.name || '').toLowerCase();
  const winnerIsAuthUser = winnerWon;
  const authMoney = winnerIsAuthUser
    ? winnerMoney
    : (authUser && authUser === String(loser.name || '').toLowerCase() ? loserMoney : Math.max(p1Score, p2Score));

  const token = getAuthToken();
  if (token) {
    fetch(`${apiBase}/api/game-result`, {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        won: Boolean(winnerWon),
        currentMoney: Number(authMoney || 0),
      }),
    }).catch(error => {
      console.error('Failed to update user game stats:', error);
    });
  }

  // ─── UPDATE STATS FOR ALL PLAYERS ─────────────────
  // This endpoint saves ALL players to the leaderboard, not just logged-in users
  console.log('📊 Sending game results for all players to leaderboard...');
  
  fetch(`${apiBase}/api/update-stats`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      players: gameState.players.map(p => ({
        name: p.name,
        money: p.money,
      })),
      winner: winner.name,
    }),
  })
    .then(res => res.json())
    .then(data => {
      console.log('✓ Player stats updated:', data);
    })
    .catch(error => {
      console.error('❌ Failed to update player stats:', error);
    });

  fetch(`${apiBase}/api/save-result`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      winnerName: winner.name,
      loserName: loser.name,
      winnerMoney,
      loserMoney,
      gameMoney: Math.max(p1Score, p2Score)
    })
  }).catch(error => {
    console.error('Failed to save game result:', error);
  });
}

function updateLocalLeaderboard(winnerName, loserName, winnerMoney, loserMoney) {
  const key = 'turnwiseLocalLeaderboard';

  let rows = [];
  try {
    rows = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(rows)) rows = [];
  } catch (error) {
    rows = [];
  }

  const now = new Date().toISOString();

  const upsert = (name, won, money) => {
    const idx = rows.findIndex(row => String(row.name || '').toLowerCase() === String(name).toLowerCase());
    if (idx >= 0) {
      rows[idx].wins = Number(rows[idx].wins || 0) + (won ? 1 : 0);
      rows[idx].losses = Number(rows[idx].losses || 0) + (won ? 0 : 1);
      rows[idx].gamesPlayed = Number(rows[idx].gamesPlayed || 0) + 1;
      rows[idx].totalMoney = Math.max(Number(rows[idx].totalMoney || 0), Number(money || 0));
      rows[idx].lastPlayed = now;
    } else {
      rows.push({
        name,
        wins: won ? 1 : 0,
        losses: won ? 0 : 1,
        gamesPlayed: 1,
        totalMoney: Number(money || 0),
        lastPlayed: now,
      });
    }
  };

  upsert(winnerName, true, winnerMoney);
  upsert(loserName, false, loserMoney);

  rows.sort((a, b) => {
    const winDiff = Number(b.wins || 0) - Number(a.wins || 0);
    if (winDiff !== 0) return winDiff;
    return Number(b.totalMoney || 0) - Number(a.totalMoney || 0);
  });

  localStorage.setItem(key, JSON.stringify(rows.slice(0, 50)));
}

// ─── MODAL SYSTEM ─────────────────────────────────────
// ─── MODAL SYSTEM ─────────────────────────────────────
// ─── MODAL SYSTEM ─────────────────────────────────────
function showModal(title, message, buttons) {
  ensureModalShell();

  const modalTitle   = document.getElementById('modalTitle');
  const modalMessage = document.getElementById('modalMessage');
  const btnContainer = document.getElementById('modalButtons');
  const overlay      = document.getElementById('modalOverlay');

  if (!modalTitle || !modalMessage || !btnContainer || !overlay) {
    console.error('Modal elements not found!');
    endTurn();
    return;
  }

  modalTitle.innerHTML   = title;
  modalMessage.innerHTML = message.replace(/\n/g, '<br>');
  btnContainer.innerHTML = '';

  buttons.forEach(btn => {
    const el     = document.createElement('button');
    el.innerHTML = btn.label;
    el.className = btn.style;
    el.onclick   = btn.action;
    btnContainer.appendChild(el);
  });

  overlay.style.display        = 'flex';
  overlay.style.alignItems     = 'center';
  overlay.style.justifyContent = 'center';
}

function ensureModalShell() {
  const modalBox = document.getElementById('modalBox');
  if (!modalBox) return;

  const hasStandardShell =
    !!document.getElementById('modalTitle') &&
    !!document.getElementById('modalMessage') &&
    !!document.getElementById('modalButtons');

  if (hasStandardShell) return;

  modalBox.innerHTML = `
    <h2 id="modalTitle" style="
      font-family:'Playfair Display',serif;
      font-size:1.6rem;
      color:#f0c040;
      margin-bottom:12px;
    "></h2>
    <p id="modalMessage" style="
      font-size:0.95rem;
      color:#9a97a8;
      line-height:1.7;
      margin-bottom:20px;
      white-space:pre-line;
    "></p>
    <div id="modalButtons" style="
      display:flex;
      gap:12px;
      justify-content:center;
      flex-wrap:wrap;
    "></div>
  `;
}

function closeModal() {
  const overlay = document.getElementById('modalOverlay');
  if (overlay) overlay.style.display = 'none';
}

// ─── CUSTOM MODAL DIALOGS ─────────────────────────────
/**
 * Show a confirmation modal with Confirm and Cancel buttons
 * @param {string} message - The confirmation message
 * @param {function} onConfirm - Callback when Confirm is clicked
 * @param {function} onCancel - Optional callback when Cancel is clicked
 */
function showConfirm(message, onConfirm, onCancel = null) {
  showModal('⚠️ Confirm', message, [
    {
      label: '✓ Confirm',
      style: 'btn-primary',
      action: () => {
        closeModal();
        if (onConfirm) onConfirm();
      }
    },
    {
      label: '✕ Cancel',
      style: 'btn-secondary',
      action: () => {
        closeModal();
        if (onCancel) onCancel();
      }
    }
  ]);
}

/**
 * Show an alert modal with OK button
 * @param {string} message - The alert message
 * @param {function} onClose - Optional callback when OK is clicked
 */
function showAlert(message, onClose = null) {
  showModal('ℹ️ Notice', message, [
    {
      label: 'OK',
      style: 'btn-primary',
      action: () => {
        closeModal();
        if (onClose) onClose();
      }
    }
  ]);
}

// ─── ANIMATED MOVEMENT ───────────────────────────────
function animateMovement(playerIndex, steps, callback) {
  if (steps <= 0) {
    if (callback) callback();
    return;
  }

  const total   = BOARD_TILES.length;
  let moved     = 0;

  const stepDelay = 520;
  const moveNextStep = () => {
    const player  = gameState.players[playerIndex];
    const oldPos  = player.position;
    player.position = (oldPos + 1) % total;

    // Passed GO
    if (player.position === 0 && oldPos !== 0) {
      addMoney(playerIndex, 200);
      addLog(`🎉 ${player.name} passed GO! Collected $200`);
    }

    updateTokensOnBoard();
    highlightTile(player.position);
    if (typeof animateToken === 'function') {
      animateToken(playerIndex);
    }
    updatePlayerUI();

    moved++;
    if (moved >= steps) {
      if (callback) callback();
      return;
    }

    setTimeout(moveNextStep, stepDelay);
  };

  moveNextStep();
}

// ─── FINISH MINIGAME ─────────────────────────────────
function finishMinigame() {
  if (gameState.gameOver) return;
  closeModal();
  endTurn();
}