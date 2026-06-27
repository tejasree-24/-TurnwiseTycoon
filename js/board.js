// ─── MINI-GAME REGISTRY (SINGLE SOURCE OF TRUTH) ─────────
const MINI_GAMES = Object.freeze([
  {
    id: 'hotzone',
    name: 'Hot Zone Dash',
    icon: '🔥',
    description: 'Race to the hot zones and hold them to score points!'
  },
  {
    id: 'maze',
    name: 'Maze Duel',
    icon: '🧩',
    description: 'Navigate the maze and reach the exit before your opponent!'
  },
  {
    id: 'lightning',
    name: 'Lightning Reaction',
    icon: '⚡',
    description: 'Wait for the flash, then react fast. Slowest player gets penalized.'
  },
  {
    id: 'flashcards',
    name: 'Flash Cards Memory',
    icon: '🧠',
    description: 'Memorize the card sequence. Wrong answer gets penalized.'
  },
]);

const MINI_GAME_BY_ID = Object.fromEntries(MINI_GAMES.map(game => [game.id, game]));

// Guard: duplicate IDs in MINI_GAMES should never happen.
const miniGameIds = MINI_GAMES.map(game => game.id);
const duplicateMiniGameIds = miniGameIds.filter((id, index) => miniGameIds.indexOf(id) !== index);
if (duplicateMiniGameIds.length > 0) {
  throw new Error(`Duplicate mini-games found: ${duplicateMiniGameIds.join(', ')}`);
}

function getMiniGameConfig(gameId) {
  return MINI_GAME_BY_ID[gameId] || null;
}

// ─── BOARD DATA ──────────────────────────────────────────
const BOARD_TILES = [
  { id:0,  name:"COLLECT GO",   type:"start",    icon:"▶️",  color:"start",   cost:0,   rent:[0,0,0],     reward:200 },
  { id:1,  name:"India",        type:"property", icon:"🇮🇳", color:"coral",   cost:100, rent:[20,40,80]  },
  { id:2,  name:"Sri Lanka",    type:"property", icon:"🇱🇰", color:"coral",   cost:120, rent:[25,50,100] },
  { id:3,  name:"PENALTY",      type:"penalty",  icon:"⚠️",  color:"penalty", cost:0,   rent:[0,0,0],     amount:-50  },
  { id:4,  name:"HOT ZONE",     type:"minigame", icon:"🔥",  color:"minigame",cost:0,   rent:[0,0,0],     game:"hotzone" },
  { id:5,  name:"Nepal",        type:"property", icon:"🇳🇵", color:"teal",    cost:100, rent:[20,40,80]  },
  { id:6,  name:"Bangladesh",   type:"property", icon:"🇧🇩", color:"teal",    cost:140, rent:[30,60,120] },
  { id:7,  name:"VISITING JAIL",type:"jail",     icon:"🚔",  color:"jail",    cost:0,   rent:[0,0,0]     },
  { id:8,  name:"Pakistan",     type:"property", icon:"🇵🇰", color:"indigo",  cost:160, rent:[35,70,140] },
  { id:9,  name:"China",        type:"property", icon:"🇨🇳", color:"indigo",  cost:180, rent:[40,80,160] },
  { id:10, name:"BONUS",        type:"bonus",    icon:"🎁",  color:"bonus",   cost:0,   rent:[0,0,0],     amount:180  },
  { id:11, name:"Brazil",       type:"property", icon:"🇧🇷", color:"amber",   cost:200, rent:[45,90,180] },
  { id:12, name:"MAZE DUEL",    type:"minigame", icon:"🧩",  color:"minigame",cost:0,   rent:[0,0,0],     game:"maze" },
  { id:13, name:"Canada",       type:"property", icon:"🇨🇦", color:"amber",   cost:220, rent:[50,100,200]},
  { id:14, name:"USA",          type:"property", icon:"🇺🇸", color:"amber",   cost:240, rent:[55,110,220]},
  { id:15, name:"GO TO JAIL",   type:"gotojail", icon:"🚔",  color:"jail",    cost:0,   rent:[0,0,0]     },
  { id:16, name:"France",       type:"property", icon:"🇫🇷", color:"violet",  cost:260, rent:[60,120,240]},
  { id:17, name:"Germany",      type:"property", icon:"🇩🇪", color:"violet",  cost:280, rent:[65,130,260]},
  { id:18, name:"LIGHTNING",    type:"minigame", icon:"⚡",  color:"minigame",cost:0,   rent:[0,0,0],     game:"lightning" },
  { id:19, name:"London",       type:"property", icon:"🇬🇧", color:"violet",  cost:300, rent:[70,140,280]},
  { id:20, name:"BONUS",        type:"bonus",    icon:"🎁",  color:"bonus",   cost:0,   rent:[0,0,0],     amount:160  },
  { id:21, name:"Vietnam",      type:"property", icon:"🇻🇳", color:"coral",   cost:240, rent:[55,110,220]},
  { id:22, name:"PENALTY",      type:"penalty",  icon:"⚠️",  color:"penalty", cost:0,   rent:[0,0,0],     amount:-75  },
  { id:23, name:"South Korea",  type:"property", icon:"🇰🇷", color:"coral",   cost:220, rent:[50,100,200]},
  { id:24, name:"FREE PARK",    type:"free",     icon:"🌿",  color:"free",    cost:0,   rent:[0,0,0]     },
  { id:25, name:"Japan",        type:"property", icon:"🇯🇵", color:"indigo",  cost:260, rent:[60,120,240]},
  { id:26, name:"FLASH CARDS",  type:"minigame", icon:"🧠",  color:"minigame",cost:0,   rent:[0,0,0],     game:"flashcards"},
  { id:27, name:"Afghanistan",  type:"property", icon:"🇦🇫", color:"amber",   cost:180, rent:[40,80,160] },
  { id:28, name:"BONUS",        type:"bonus",    icon:"🎁",  color:"bonus",   cost:0,   rent:[0,0,0],     amount:140  },
  { id:29, name:"Spain",        type:"property", icon:"🇪🇸", color:"violet",  cost:300, rent:[70,140,280]},
];

function syncMiniGameTilesWithRegistry() {
  const difficulty = localStorage.getItem('difficulty') || 'easy';

  BOARD_TILES.forEach(tile => {
    if (tile.type !== 'minigame') return;

    if (difficulty === 'hard') {
      // For hard difficulty, map easy game IDs to hard game names
      const hardGameMap = {
        'hotzone': { name: 'Laser Escape', icon: '🔴' },
        'maze': { name: 'Color Trap', icon: '🎨' },
        'lightning': { name: 'Safe Zone Collapse', icon: '⭕' },
        'flashcards': { name: 'Sniper Tap', icon: '🎯' }
      };

      const hardConfig = hardGameMap[tile.game];
      if (hardConfig) {
        tile.name = hardConfig.name;
        tile.icon = hardConfig.icon;
        return;
      }
    }

    // For easy difficulty, use the original logic
    const config = getMiniGameConfig(tile.game);
    if (!config) {
      console.error(`Mini-game tile ${tile.id} has unknown game id: ${tile.game}`);
      return;
    }

    tile.name = config.name;
    tile.icon = config.icon;
  });
}

function updateMinigameBar(difficulty) {
  const labels = difficulty === 'hard'
    ? [
        { icon: '🔴', text: 'Laser Escape' },
        { icon: '🎨', text: 'Color Trap' },
        { icon: '⭕', text: 'Safe Zone Collapse' },
        { icon: '🎯', text: 'Sniper Tap' },
      ]
    : [
        { icon: '🔥', text: 'Hot Zone Dash' },
        { icon: '🧩', text: 'Maze Duel' },
        { icon: '⚡', text: 'Lightning Reaction' },
        { icon: '🧠', text: 'Flash Cards Memory' },
      ];

  document.querySelectorAll('.minigame-bar .mg-tag').forEach((button, index) => {
    const item = labels[index];
    if (!item) return;
    button.textContent = `${item.icon} ${item.text}`;
  });
}

syncMiniGameTilesWithRegistry();

// ─── GRID POSITIONS ──────────────────────────────────────
// 30 tiles laid out on the perimeter of a 9-row × 8-column grid.
// Perimeter cells = 2*9 + 2*8 - 4 = 30, so every tile gets a unique square
// and the path is a continuous ring (id 29 wraps back to id 0 / GO).
const TILE_GRID = [
  // Bottom row (right to left) — row 9
  { id:0,  row:9, col:8 },
  { id:1,  row:9, col:7 },
  { id:2,  row:9, col:6 },
  { id:3,  row:9, col:5 },
  { id:4,  row:9, col:4 },
  { id:5,  row:9, col:3 },
  { id:6,  row:9, col:2 },
  { id:7,  row:9, col:1 },

  // Left column (bottom to top) — col 1, rows 8→2
  { id:8,  row:8, col:1 },
  { id:9,  row:7, col:1 },
  { id:10, row:6, col:1 },
  { id:11, row:5, col:1 },
  { id:12, row:4, col:1 },
  { id:13, row:3, col:1 },
  { id:14, row:2, col:1 },

  // Top-left corner
  { id:15, row:1, col:1 },

  // Top row (left to right) — row 1, cols 2→7
  { id:16, row:1, col:2 },
  { id:17, row:1, col:3 },
  { id:18, row:1, col:4 },
  { id:19, row:1, col:5 },
  { id:20, row:1, col:6 },
  { id:21, row:1, col:7 },

  // Top-right corner
  { id:22, row:1, col:8 },

  // Right column (top to bottom) — col 8, rows 2→8
  { id:23, row:2, col:8 },
  { id:24, row:3, col:8 },
  { id:25, row:4, col:8 },
  { id:26, row:5, col:8 },
  { id:27, row:6, col:8 },
  { id:28, row:7, col:8 },
  { id:29, row:8, col:8 },
];

// ─── BUILD BOARD ─────────────────────────────────────────
function buildBoard() {
  const board = document.getElementById('gameBoard');

  TILE_GRID.forEach(pos => {
    const tile = BOARD_TILES[pos.id];
    const div  = document.createElement('div');

    let sideClass = '';
    if (pos.col === 1 && pos.row !== 1 && pos.row !== 9) sideClass = 'left-side';
    if (pos.col === 8 && pos.row !== 1 && pos.row !== 9) sideClass = 'right-side';

    div.className = `tile ${tile.color} ${sideClass}`;
    div.id        = `tile-${tile.id}`;
    div.style.gridRow    = pos.row;
    div.style.gridColumn = pos.col;

    div.innerHTML = `
      <div class="tile-icon">${tile.icon}</div>
      <div class="tile-name">${tile.name}</div>
      ${tile.cost > 0 ? `<div class="tile-price">$${tile.cost}</div>` : ''}
      <div class="tile-owner" id="owner-${tile.id}"></div>
      <div class="tile-tokens" id="tokens-${tile.id}"></div>
    `;

    div.title = getTileTooltip(tile);
    board.appendChild(div);
  });
}

// ─── TOOLTIP ─────────────────────────────────────────────
function getTileTooltip(tile) {
  if (tile.type === 'property')
    return `${tile.name} | Cost: $${tile.cost} | Rent: $${tile.rent[0]}/$${tile.rent[1]}/$${tile.rent[2]}`;
  if (tile.type === 'bonus')   return `Collect $${tile.amount}`;
  if (tile.type === 'penalty') return `Pay $${Math.abs(tile.amount)}`;
  if (tile.type === 'minigame') {
    const difficulty = localStorage.getItem('difficulty') || 'easy';
    if (difficulty === 'hard') {
      const hardTooltips = {
        hotzone: {
          name: 'Laser Escape',
          description: 'Avoid moving lasers and survive the longest.'
        },
        maze: {
          name: 'Color Trap',
          description: 'Tap the color of the word, not the word itself. Fastest correct player wins!'
        },
        lightning: {
          name: 'Safe Zone Collapse',
          description: 'Stay inside the shrinking safe zone. Last player inside wins.'
        },
        flashcards: {
          name: 'Sniper Tap',
          description: 'Click only correct targets quickly. Highest score wins.'
        }
      };
      const info = hardTooltips[tile.game];
      if (info) {
        return `${info.name} — ${info.description}`;
      }
    }

    const config = getMiniGameConfig(tile.game);
    if (config) {
      return `${config.name} — ${config.description}`;
    }
    return 'Mini-Game! Both players compete!';
  }
  return tile.name;
}

// ─── UPDATE TOKENS ────────────────────────────────────────
function updateTokensOnBoard() {
  document.querySelectorAll('.tile-tokens').forEach(el => el.innerHTML = '');
  const p1El = document.getElementById(`tokens-${gameState.players[0].position}`);
  if (p1El) p1El.innerHTML += `<span class="token-step token-enter">🔴</span>`;
  const p2El = document.getElementById(`tokens-${gameState.players[1].position}`);
  if (p2El) p2El.innerHTML += `<span class="token-step token-enter">🔵</span>`;

  requestAnimationFrame(() => {
    document.querySelectorAll('.token-enter').forEach(token => {
      token.classList.remove('token-enter');
      token.classList.add('token-visible');
    });
  });
}

// ─── HIGHLIGHT TILE ───────────────────────────────────────
function highlightTile(tileId) {
  document.querySelectorAll('.tile').forEach(t => t.classList.remove('active-tile'));
  const el = document.getElementById(`tile-${tileId}`);
  if (el) el.classList.add('active-tile');
}

// ─── UPDATE OWNERSHIP MARKS ───────────────────────────────
function updateOwnership() {
  // Reset all ownership marks
  document.querySelectorAll('.tile-owner').forEach(el => el.innerHTML = '');
  document.querySelectorAll('.tile').forEach(t => {
    t.classList.remove('owned-p1','owned-p2');
  });

  // Loop through all properties in gameState
  Object.entries(gameState.properties).forEach(([tileId, data]) => {
    const el    = document.getElementById(`owner-${tileId}`);
    const tile  = document.getElementById(`tile-${tileId}`);
    if (!el || !tile) return;

    const token = data.owner === 0 ? '🔴' : '🔵';
    const level = data.level;
    const stars = '⭐'.repeat(level);

    // Show owner token + upgrade stars
    el.innerHTML = `<span class="owner-badge">${token}${stars}</span>`;

    // Border glow
    tile.classList.add(data.owner === 0 ? 'owned-p1' : 'owned-p2');
  });
}