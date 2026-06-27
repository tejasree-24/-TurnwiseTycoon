// ─── PLAYER DEFINITIONS ──────────────────────────────
const PLAYERS = [
  {
    id: 0,
    name: "Player 1",
    token: "🔴",
    money: 500,
    position: 0,
    properties: [],
    inJail: false,
    jailTurns: 0,
    skippedTurns: 0,
  },
  {
    id: 1,
    name: "Player 2",
    token: "🔵",
    money: 500,
    position: 0,
    properties: [],
    inJail: false,
    jailTurns: 0,
    skippedTurns: 0,
  }
];

// ─── MOVE PLAYER ─────────────────────────────────────
function movePlayer(playerIndex, steps) {
  const player   = gameState.players[playerIndex];
  const oldPos   = player.position;
  const total    = BOARD_TILES.length; // 25 tiles (0–24)

  player.position = (oldPos + steps) % total;

  // Passed GO — collect $200
  if (player.position < oldPos && oldPos !== 0) {
    addMoney(playerIndex, 200);
    addLog(`🎉 ${player.name} passed GO! Collected $200`);
  }

  // Animate token
  animateToken(playerIndex);

  // Update board visuals
  updateTokensOnBoard();
  highlightTile(player.position);
  updatePlayerUI();

  return player.position;
}

// ─── SEND TO JAIL ─────────────────────────────────────
function sendToJail(playerIndex) {
  const player     = gameState.players[playerIndex];
  player.position  = 7; // Jail tile id
  player.inJail    = true;
  player.jailTurns = 0;

  updateTokensOnBoard();
  highlightTile(7);
  updatePlayerUI();

  addLog(`🚔 ${player.name} was sent to Jail!`);
}

// ─── JAIL TURN HANDLER ────────────────────────────────
function handleJailTurn(playerIndex) {
  const player = gameState.players[playerIndex];

  if (!player.inJail) return false;

  player.jailTurns++;

  // After 2 turns in jail — force pay or skip
  if (player.jailTurns >= 2) {
    if (player.money >= 50) {
      addMoney(playerIndex, -50);
      player.inJail    = false;
      player.jailTurns = 0;
      addLog(`🔓 ${player.name} paid $50 to escape jail!`);
    } else {
      player.skippedTurns++;
      addLog(`⛓️ ${player.name} can't afford bail — skipping turn!`);
      return true; // still in jail, skip turn
    }
    return false;
  }

  // First turn in jail — show modal
  showModal(
    '🚔 You\'re in Jail!',
    `Pay $50 to escape now, or wait one more turn.`,
    [
      {
        label: 'Pay $50 to Escape',
        style: 'btn-primary',
        action: () => {
          if (player.money >= 50) {
            addMoney(playerIndex, -50);
            player.inJail    = false;
            player.jailTurns = 0;
            addLog(`🔓 ${player.name} paid $50 to escape jail!`);
            closeModal();
            continueAfterJail(playerIndex);
          } else {
            addLog(`❌ ${player.name} can't afford bail!`);
            closeModal();
            endTurn();
          }
        }
      },
      {
        label: 'Wait (Skip Turn)',
        style: 'btn-secondary',
        action: () => {
          addLog(`⛓️ ${player.name} chose to wait in jail.`);
          closeModal();
          endTurn();
        }
      }
    ]
  );

  return true; // in jail
}

// ─── CONTINUE AFTER JAIL ESCAPE ───────────────────────
function continueAfterJail(playerIndex) {
  // Let player roll normally after escaping jail
  document.getElementById('rollBtn').disabled = false;
}

// ─── ANIMATE TOKEN ────────────────────────────────────
function animateToken(playerIndex) {
  const tileId  = gameState.players[playerIndex].position;
  const tokenEl = document.querySelector(`#tokens-${tileId} span:last-child`);
  if (tokenEl) {
    tokenEl.classList.add('token-bounce');
    setTimeout(() => tokenEl.classList.remove('token-bounce'), 400);
  }
}

// ─── UPDATE PLAYER UI ─────────────────────────────────
function updatePlayerUI() {
  const p1 = gameState.players[0];
  const p2 = gameState.players[1];

  const p1Label = document.querySelector('.player-panel.p1 .player-label');
  const p2Label = document.querySelector('.player-panel.p2 .player-label');

  if (p1Label) p1Label.textContent = p1.name;
  if (p2Label) p2Label.textContent = p2.name;

  // Money
  document.getElementById('p1Money').textContent = `$${p1.money}`;
  document.getElementById('p2Money').textContent = `$${p2.money}`;

  // Properties count
  document.getElementById('p1Props').textContent = `Props: ${p1.properties.length}`;
  document.getElementById('p2Props').textContent = `Props: ${p2.properties.length}`;

  // Turn indicators
  const p1Panel = document.querySelector('.player-panel.p1');
  const p2Panel = document.querySelector('.player-panel.p2');
  const p1Turn  = document.getElementById('p1Turn');
  const p2Turn  = document.getElementById('p2Turn');

  if (gameState.currentPlayer === 0) {
    p1Panel.classList.add('active');
    p2Panel.classList.remove('active');
    p1Turn.textContent = 'YOUR TURN';
    p2Turn.textContent = 'Waiting...';
  } else {
    p2Panel.classList.add('active');
    p1Panel.classList.remove('active');
    p2Turn.textContent = 'YOUR TURN';
    p1Turn.textContent = 'Waiting...';
  }

  // Bankruptcy check
  checkBankruptcy();
}

// ─── BANKRUPTCY CHECK ─────────────────────────────────
function checkBankruptcy() {
  gameState.players.forEach((player, index) => {
    if (player.money <= 0 && !player.bankrupt) {
      player.bankrupt = true;
      addLog(`💀 ${player.name} is bankrupt!`);
      setTimeout(() => {
        if (typeof endGameByBankruptcy === 'function') {
          endGameByBankruptcy(index);
        } else {
          const winner = gameState.players[1 - index];
          endGame(winner);
        }
      }, 200);
    }
  });
}

// ─── ADD LOG MESSAGE ──────────────────────────────────
function addLog(message) {
  const log = document.getElementById('actionLog');
  const p   = document.createElement('p');
  p.textContent = message;
  log.appendChild(p);
  log.scrollTop = log.scrollHeight;
}