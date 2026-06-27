const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { deleteSave, getLeaderboard, loadGame, saveGame, updatePlayerStats, updateGameStats, getPlayerLeaderboard } = require('../user');

const router = express.Router();

router.get('/leaderboard', async (req, res) => {
  try {
    const limit = Number(req.query.limit || 10);
    const rows = await getLeaderboard({ limit: Number.isFinite(limit) ? Math.max(1, Math.min(100, limit)) : 10 });
    return res.json(rows);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

router.post('/save-game', requireAuth, async (req, res) => {
  try {
    const gameState = req.body?.gameState;
    if (!gameState || typeof gameState !== 'object') {
      console.error('❌ /save-game: gameState object is missing or invalid');
      return res.status(400).json({ error: 'gameState object is required' });
    }

    // ─ DEBUG: Log what we received ─
    console.log('━━━ 📥 BACKEND RECEIVED SAVE REQUEST ━━━');
    console.log('User ID:', req.auth.userId);
    console.log('Request Body Keys:', Object.keys(req.body));
    console.log('Game State Keys:', Object.keys(gameState));
    
    if (gameState.players) {
      console.log(`Players received (${gameState.players.length}):`);
      gameState.players.forEach((p, i) => {
        console.log(`  [${i}] ${p.token} ${p.name} - $${p.money} @ Pos ${p.position} | Props: ${p.properties?.length || 0}`);
      });
    } else {
      console.warn('⚠️  WARNING: No players array in gameState!');
    }
    console.log('Current Player:', gameState.currentPlayer);
    console.log('Round:', `${gameState.currentRound}/${gameState.maxRounds}`);
    console.log('Difficulty:', gameState.difficulty);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

    // gameState must include complete players array with all game data
    const result = await saveGame({
      userId: req.auth.userId,
      gameState, // Contains: players[], currentPlayer, currentRound, round, maxRounds, properties, difficulty, etc.
    });

    console.log('✓ Save successful. Result:', result);
    return res.json(result);
  } catch (error) {
    console.error('❌ /save-game error:', error.message);
    return res.status(500).json({ error: error.message });
  }
});

router.get('/load-game', requireAuth, async (req, res) => {
  try {
    console.log('━━━ 📖 LOAD GAME REQUEST ━━━');
    console.log('User ID:', req.auth.userId);
    
    // Returns complete saved game with all players, board state, and progress
    const result = await loadGame({ userId: req.auth.userId });
    
    if (result.savedGame) {
      console.log(`✓ Returning saved game with ${result.playersCount} players`);
    } else {
      console.log('ℹ️  No saved game to return');
    }
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━');
    
    return res.json(result);
  } catch (error) {
    console.error('❌ /load-game error:', error.message);
    return res.status(500).json({ error: error.message });
  }
});

router.delete('/delete-save', requireAuth, async (req, res) => {
  try {
    const result = await deleteSave({ userId: req.auth.userId });
    return res.json(result);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

router.post('/game-result', requireAuth, async (req, res) => {
  try {
    const won = Boolean(req.body?.won);
    const currentMoney = Number(req.body?.currentMoney || 0);

    const user = await updatePlayerStats({
      userId: req.auth.userId,
      won,
      currentMoney,
    });

    return res.json({ success: true, user });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// ─── UPDATE STATS FOR ALL GAME PLAYERS ─────────────────
router.post('/update-stats', async (req, res) => {
  try {
    const { players, winner } = req.body;

    if (!Array.isArray(players)) {
      return res.status(400).json({ error: 'players array is required' });
    }

    if (!winner || typeof winner !== 'string') {
      return res.status(400).json({ error: 'winner name is required' });
    }

    const result = await updateGameStats({
      players,
      winner,
    });

    return res.json({
      success: true,
      updatedPlayers: result,
    });
  } catch (error) {
    console.error('❌ /update-stats error:', error.message);
    return res.status(500).json({ error: error.message });
  }
});

// ─── GET PLAYER LEADERBOARD (All Players, Not Just Users) ───────────────────
router.get('/player-leaderboard', async (req, res) => {
  try {
    const limit = Number(req.query.limit || 10);
    const rows = await getPlayerLeaderboard({ limit: Number.isFinite(limit) ? Math.max(1, Math.min(100, limit)) : 10 });
    
    console.log(`📊 Player leaderboard requested (limit: ${limit})`);
    console.log(`✓ Returning ${rows.length} players`);
    
    return res.json(rows);
  } catch (error) {
    console.error('❌ /player-leaderboard error:', error.message);
    return res.status(500).json({ error: error.message });
  }
});

module.exports = router;
