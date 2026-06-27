const jwt = require('jsonwebtoken');
const User = require('./models/user');
const Player = require('./models/player');

function createToken(user) {
  const secret = process.env.JWT_SECRET || 'turnwise-dev-secret';

  return jwt.sign(
    {
      userId: String(user._id),
      username: user.username,
    },
    secret,
    {
      expiresIn: '7d',
    }
  );
}

function normalizeUsername(username) {
  return String(username || '').trim().toLowerCase();
}

async function registerUser({ username, password }) {
  const cleanUsername = normalizeUsername(username);
  const cleanPassword = String(password || '');

  if (!cleanUsername || !cleanPassword) {
    throw new Error('Username and password are required');
  }

  const exists = await User.findOne({ username: cleanUsername });
  if (exists) {
    throw new Error('Username already exists');
  }

  const user = await User.create({
    username: cleanUsername,
    password: cleanPassword,
  });

  const token = createToken(user);

  return {
    token,
    user: user.toSafeObject(),
  };
}

async function loginUser({ username, password }) {
  const cleanUsername = normalizeUsername(username);
  const cleanPassword = String(password || '');

  if (!cleanUsername || !cleanPassword) {
    throw new Error('Username and password are required');
  }

  const user = await User.findOne({ username: cleanUsername });
  if (!user) {
    throw new Error('Invalid username or password');
  }

  const ok = await user.comparePassword(cleanPassword);
  if (!ok) {
    throw new Error('Invalid username or password');
  }

  const token = createToken(user);

  return {
    token,
    user: user.toSafeObject(),
  };
}

async function updatePlayerStats({ userId, won, currentMoney }) {
  const user = await User.findById(userId);
  if (!user) {
    throw new Error('User not found');
  }

  user.gamesPlayed += 1;

  if (won) {
    user.wins += 1;
  }

  const money = Number(currentMoney || 0);
  if (money > user.highestMoney) {
    user.highestMoney = money;
  }

  await user.save();

  return user.toSafeObject();
}

async function saveGame({ userId, gameState }) {
  const user = await User.findById(userId);
  if (!user) {
    throw new Error('User not found');
  }

  if (!gameState) {
    user.savedGame = null;
    await user.save();
    return {
      hasSavedGame: false,
    };
  }

  // ─ VALIDATE PLAYERS ─────────────────────────────
  console.log('📋 Processing saveGame for user:', user.username);
  
  if (!Array.isArray(gameState.players)) {
    throw new Error('gameState.players must be an array');
  }
  
  if (gameState.players.length < 2) {
    throw new Error(`Game must have at least 2 players to save (got ${gameState.players.length})`);
  }

  console.log(`✓ Found ${gameState.players.length} players`);

  // Validate each player has required fields
  gameState.players.forEach((player, index) => {
    console.log(`  Player ${index + 1}: ${player.token} ${player.name} | $${player.money} @ ${player.position}`);
    
    if (!player.name) throw new Error(`Player ${index + 1} missing name`);
    if (!Number.isFinite(player.money)) throw new Error(`Player ${index + 1} missing money (got: ${player.money})`);
    if (!Number.isFinite(player.position)) throw new Error(`Player ${index + 1} missing position (got: ${player.position})`);
    if (!Array.isArray(player.properties)) throw new Error(`Player ${index + 1} missing properties array`);
  });

  // ─ STORE COMPLETE GAME STATE ────────────────────
  console.log('💾 Storing complete game state with all players...');
  
  user.savedGame = {
    players: gameState.players,
    currentPlayer: gameState.currentPlayer || 0,
    currentRound: gameState.currentRound || 1,
    round: gameState.round || 1,
    maxRounds: gameState.maxRounds || 10,
    properties: gameState.properties || {},
    lastMiniGame: gameState.lastMiniGame || null,
    difficulty: gameState.difficulty || 'easy',
    updatedAt: new Date(),
  };

  await user.save();

  console.log('✓ Game saved successfully!');
  console.log(`  Stored: ${gameState.players.length} players, Round ${gameState.currentRound}/${gameState.maxRounds}`);
  console.log(`  User document updated at: ${user.updatedAt}`);

  return {
    hasSavedGame: Boolean(user.savedGame),
    playersCount: gameState.players.length,
    currentRound: gameState.currentRound,
    message: `Game saved with ${gameState.players.length} players`,
  };
}

async function loadGame({ userId }) {
  const user = await User.findById(userId).select('savedGame');
  if (!user) {
    throw new Error('User not found');
  }

  console.log('📖 Loading saved game for user:', user.username);

  const savedGame = user.savedGame;
  if (!savedGame) {
    console.log('ℹ️  No saved game found');
    return {
      savedGame: null,
    };
  }

  // Validate loaded game has all required players and data
  if (!Array.isArray(savedGame.players)) {
    console.warn('⚠️  Saved game invalid: players is not an array');
    return {
      savedGame: null,
    };
  }

  if (savedGame.players.length < 2) {
    console.warn(`⚠️  Saved game invalid: only ${savedGame.players.length} player(s), need at least 2`);
    return {
      savedGame: null,
    };
  }

  // ─ DEBUG: Log loaded players ─
  console.log(`✓ Found saved game with ${savedGame.players.length} players:`);
  savedGame.players.forEach((p, i) => {
    console.log(`  [${i}] ${p.token} ${p.name} | $${p.money} @ Position ${p.position} | Props: ${p.properties?.length || 0}`);
  });
  console.log(`  Round: ${savedGame.currentRound}/${savedGame.maxRounds}`);
  console.log(`  Current Turn: Player ${savedGame.currentPlayer + 1}`);
  console.log(`  Difficulty: ${savedGame.difficulty}`);

  return {
    savedGame: {
      players: savedGame.players,
      currentPlayer: savedGame.currentPlayer || 0,
      currentRound: savedGame.currentRound || 1,
      round: savedGame.round || 1,
      maxRounds: savedGame.maxRounds || 10,
      properties: savedGame.properties || {},
      lastMiniGame: savedGame.lastMiniGame || null,
      difficulty: savedGame.difficulty || 'easy',
      updatedAt: savedGame.updatedAt,
    },
    playersCount: savedGame.players.length,
  };
}

async function deleteSave({ userId }) {
  const user = await User.findById(userId);
  if (!user) {
    throw new Error('User not found');
  }

  user.savedGame = null;
  await user.save();

  return {
    success: true,
  };
}

async function getLeaderboard({ limit = 10 } = {}) {
  const rows = await User.find({})
    .sort({ highestMoney: -1, wins: -1, gamesPlayed: -1, username: 1 })
    .limit(limit)
    .select('username gamesPlayed wins highestMoney');

  return rows.map((row, index) => ({
    rank: index + 1,
    name: row.username,
    username: row.username,
    wins: row.wins,
    losses: Math.max(0, row.gamesPlayed - row.wins),
    gamesPlayed: row.gamesPlayed,
    highestMoney: row.highestMoney,
    totalMoney: row.highestMoney,
  }));
}

// ─── UPDATE GAME STATISTICS ────────────────────────────
/**
 * Update statistics for all players in a completed game
 * Called after game ends to record each player's performance
 * 
 * @param {Array} players - Array of players with name and money
 * @param {String} winner - Name of the winning player
 */
async function updateGameStats({ players, winner }) {
  if (!Array.isArray(players) || players.length < 2) {
    throw new Error('Game must have at least 2 players');
  }

  if (!winner || typeof winner !== 'string') {
    throw new Error('Winner name is required');
  }

  console.log('━━━ 📊 UPDATING GAME STATISTICS ━━━');
  console.log(`Processing ${players.length} players | Winner: ${winner}`);

  const updatedPlayers = [];

  for (const player of players) {
    if (!player.name || typeof player.name !== 'string') {
      console.warn(`⚠️  Skipping player with invalid name:`, player);
      continue;
    }

    const playerName = player.name.trim();
    const finalMoney = Number.isFinite(player.money) ? player.money : 0;
    const isWinner = playerName.toLowerCase() === winner.toLowerCase();

    try {
      // Find or create player record
      let playerRecord = await Player.findOne({ name: playerName });

      if (!playerRecord) {
        console.log(`  📝 Creating new player: ${playerName}`);
        playerRecord = await Player.create({
          name: playerName,
          gamesPlayed: 1,
          wins: isWinner ? 1 : 0,
          highestMoney: finalMoney,
        });
      } else {
        console.log(`  📈 Updating player: ${playerName}`);
        
        // Update statistics
        playerRecord.gamesPlayed += 1;
        
        if (isWinner) {
          playerRecord.wins += 1;
          console.log(`    🏆 ${playerName} won!`);
        }

        // Update highest money if current game had more
        if (finalMoney > playerRecord.highestMoney) {
          playerRecord.highestMoney = finalMoney;
          console.log(`    💰 New high: $${finalMoney}`);
        }

        await playerRecord.save();
      }

      updatedPlayers.push({
        name: playerRecord.name,
        gamesPlayed: playerRecord.gamesPlayed,
        wins: playerRecord.wins,
        highestMoney: playerRecord.highestMoney,
        finalMoney,
        winner: isWinner,
      });
    } catch (error) {
      console.error(`❌ Error updating player ${playerName}:`, error.message);
    }
  }

  console.log(`✓ Updated ${updatedPlayers.length} players`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  return updatedPlayers;
}

// ─── GET PLAYER LEADERBOARD ────────────────────────────
/**
 * Get leaderboard of all players (not just logged-in users)
 * Includes both users who created accounts and guest players
 */
async function getPlayerLeaderboard({ limit = 10 } = {}) {
  const players = await Player.find({})
    .sort({ highestMoney: -1, wins: -1, gamesPlayed: -1, name: 1 })
    .limit(limit);

  return players.map((player, index) => player.toLeaderboardObject(index + 1));
}

module.exports = {
  registerUser,
  loginUser,
  updatePlayerStats,
  saveGame,
  loadGame,
  deleteSave,
  getLeaderboard,
  updateGameStats,
  getPlayerLeaderboard,
};
