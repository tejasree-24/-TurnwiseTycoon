// ─── ADD / REMOVE MONEY ───────────────────────────────
function addMoney(playerIndex, amount) {
  gameState.players[playerIndex].money += amount;

  // Flash effect on money display
  const moneyEl = document.getElementById(`p${playerIndex + 1}Money`);
  if (moneyEl) {
    moneyEl.style.color = amount >= 0 ? '#4CAF84' : '#E84040';
    setTimeout(() => {
      moneyEl.style.color = '#f0c040';
    }, 600);
  }

  updatePlayerUI();
}

// ─── BUY PROPERTY ────────────────────────────────────
function buyProperty(playerIndex, tileId) {
  const player = gameState.players[playerIndex];
  const tile   = BOARD_TILES[tileId];

  if (!tile || tile.type !== 'property') return;
  if (player.money < tile.cost) {
    addLog(`❌ ${player.name} can't afford ${tile.name}!`);
    closeModal();
    endTurn();
    return;
  }

  // Deduct cost
  addMoney(playerIndex, -tile.cost);

  // Add to player properties
  player.properties.push(tileId);

  // Track ownership and upgrade level in gameState
  gameState.properties[tileId] = {
    owner: playerIndex,
    level: 1
  };

  // Update board visuals
  updateOwnership();
  updatePlayerUI();

  addLog(`🏘️ ${player.name} bought ${tile.name} for $${tile.cost}!`);
  closeModal();
  endTurn();
}

// ─── UPGRADE PROPERTY ────────────────────────────────
function upgradeProperty(playerIndex, tileId) {
  const player   = gameState.players[playerIndex];
  const tile     = BOARD_TILES[tileId];
  const propData = gameState.properties[tileId];

  if (!propData || propData.owner !== playerIndex) {
    addLog(`❌ ${player.name} doesn't own ${tile.name}!`);
    return;
  }

  if (propData.level >= 3) {
    addLog(`⚠️ ${tile.name} is already at max level!`);
    closeModal();
    return;
  }

  const upgradeCost = tile.cost * propData.level; // Level 1→2: cost×1, Level 2→3: cost×2

  if (player.money < upgradeCost) {
    addLog(`❌ ${player.name} can't afford upgrade ($${upgradeCost})!`);
    closeModal();
    return;
  }

  addMoney(playerIndex, -upgradeCost);
  propData.level++;

  addLog(`⬆️ ${player.name} upgraded ${tile.name} to Level ${propData.level}! Cost: $${upgradeCost}`);
  closeModal();
  updateOwnership();
  endTurn();
}

// ─── PAY RENT ────────────────────────────────────────
function payRent(landingPlayer, tileId) {
  const propData = gameState.properties[tileId];
  if (!propData) return; // unowned

  const ownerIndex  = propData.owner;
  if (ownerIndex === landingPlayer) return; // own property

  const tile      = BOARD_TILES[tileId];
  const rentLevel = propData.level - 1; // level 1 = index 0
  const rentAmt   = tile.rent[rentLevel];

  // Difficulty multiplier
  const multiplier = getDifficultyMultiplier();
  const finalRent  = Math.round(rentAmt * multiplier);

  addMoney(landingPlayer, -finalRent);
  addMoney(ownerIndex,     finalRent);

  const owner = gameState.players[ownerIndex];
  const payer = gameState.players[landingPlayer];
  addLog(`💸 ${payer.name} paid $${finalRent} rent to ${owner.name} for ${tile.name}!`);
}

// ─── HANDLE LANDING ON PROPERTY ──────────────────────
// ─── HANDLE LANDING ON PROPERTY ──────────────────────
function handlePropertyLanding(playerIndex, tileId) {
  const tile     = BOARD_TILES[tileId];
  const propData = gameState.properties[tileId];
  const player   = gameState.players[playerIndex];

  // ── Unowned — offer to buy ──
  if (!propData) {
    if (player.money >= tile.cost) {
      showModal(
        `🏘️ ${tile.name}`,
        `This property is available!\n\nCost: $${tile.cost}\nRent Lv1: $${tile.rent[0]}\nRent Lv2: $${tile.rent[1]}\nRent Lv3: $${tile.rent[2]}\n\nYour balance: $${player.money}`,
        [
          {
            label: `✅ Buy for $${tile.cost}`,
            style: 'btn-primary',
            action: () => buyProperty(playerIndex, tileId)
          },
          {
            label: '❌ Skip',
            style: 'btn-secondary',
            action: () => {
              closeModal();
              endTurn();
            }
          }
        ]
      );
    } else {
      addLog(`⚠️ ${player.name} can't afford ${tile.name} ($${tile.cost})`);
      showModal(
        `🏘️ ${tile.name}`,
        `You can't afford this property!\n\nCost: $${tile.cost}\nYour balance: $${player.money}`,
        [
          {
            label: 'OK',
            style: 'btn-primary',
            action: () => {
              closeModal();
              endTurn();
            }
          }
        ]
      );
    }
    return;
  }

  // ── Owned by self — offer upgrade ──
  if (propData.owner === playerIndex) {
    if (propData.level < 3) {
      const upgradeCost = tile.cost * propData.level;
      if (player.money >= upgradeCost) {
        showModal(
          `🏘️ ${tile.name} (Yours — Lv.${propData.level})`,
          `Upgrade to Level ${propData.level + 1}?\n\nUpgrade cost: $${upgradeCost}\nNew rent: $${tile.rent[propData.level]}\nYour balance: $${player.money}`,
          [
            {
              label: `⬆️ Upgrade — $${upgradeCost}`,
              style: 'btn-primary',
              action: () => upgradeProperty(playerIndex, tileId)
            },
            {
              label: 'Leave it',
              style: 'btn-secondary',
              action: () => {
                closeModal();
                endTurn();
              }
            }
          ]
        );
      } else {
        addLog(`🏠 ${player.name} owns ${tile.name} but can't afford upgrade!`);
        showModal(
          `🏘️ ${tile.name} (Yours — Lv.${propData.level})`,
          `You own this property!\n\nUpgrade cost: $${upgradeCost}\nYour balance: $${player.money}\n\nNot enough money to upgrade.`,
          [
            {
              label: 'OK',
              style: 'btn-primary',
              action: () => {
                closeModal();
                endTurn();
              }
            }
          ]
        );
      }
    } else {
      addLog(`🏠 ${player.name} owns ${tile.name} — already max level!`);
      showModal(
        `🏘️ ${tile.name} (Yours — Max Level ⭐⭐⭐)`,
        `This property is fully upgraded!\nRent is at maximum: $${tile.rent[2]}`,
        [
          {
            label: 'Nice!',
            style: 'btn-primary',
            action: () => {
              closeModal();
              endTurn();
            }
          }
        ]
      );
    }
    return;
  }

  // ── Owned by opponent — pay rent ──
  payRent(playerIndex, tileId);
  showModal(
    `💸 Rent Due!`,
    `${tile.name} is owned by ${gameState.players[propData.owner].name}!\n\nRent Level ${propData.level}: $${tile.rent[propData.level - 1]}\nYour balance: $${player.money}`,
    [
      {
        label: 'Pay Rent',
        style: 'btn-primary',
        action: () => {
          closeModal();
          endTurn();
        }
      }
    ]
  );
}

// ─── HANDLE PENALTY TILE ──────────────────────────────
// ─── HANDLE PENALTY TILE ──────────────────────────────
function handlePenalty(playerIndex, tileId) {
  const tile   = BOARD_TILES[tileId];
  const amount = Math.round(Math.abs(tile.amount || 50) * getDifficultyMultiplier());
  addMoney(playerIndex, -amount);
  addLog(`⚠️ ${gameState.players[playerIndex].name} paid a penalty of $${amount}!`);
  showModal(
    '⚠️ Penalty!',
    `You paid a fine of $${amount}!\nYour new balance: $${gameState.players[playerIndex].money}`,
    [
      {
        label: '😤 Okay...',
        style: 'btn-primary',
        action: () => {
          closeModal();
          endTurn();
        }
      }
    ]
  );
}



// ─── HANDLE BONUS TILE ────────────────────────────────
function handleBonus(playerIndex, tileId) {
  const tile   = BOARD_TILES[tileId];
  const amount = Math.round((tile.amount || 150) * getDifficultyMultiplier());
  addMoney(playerIndex, amount);
  addLog(`🎁 ${gameState.players[playerIndex].name} collected a bonus of $${amount}!`);
  showModal(
    '🎁 Bonus!',
    `You collected $${amount}!\nYour new balance: $${gameState.players[playerIndex].money}`,
    [
      {
        label: '🎉 Awesome!',
        style: 'btn-primary',
        action: () => {
          closeModal();
          endTurn();
        }
      }
    ]
  );
}

// ─── DIFFICULTY MULTIPLIER ────────────────────────────
function getDifficultyMultiplier() {
  const diff = localStorage.getItem('difficulty') || 'easy';
  if (diff === 'easy')   return 0.8;
  if (diff === 'hard')   return 1.4;
  return 0.8;
}