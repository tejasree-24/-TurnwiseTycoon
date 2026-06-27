require('dotenv').config();
const express = require('express');
const { MongoClient } = require('mongodb');
const cors = require('cors');
const { connectMongo } = require('./config/db');
const authRoutes = require('./routes/auth');
const gameRoutes = require('./routes/game');

const app = express();
app.use(cors());
app.use(express.json());

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/turnwise';
const PORT = process.env.PORT || 3000;

const client = new MongoClient(MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

let db;

async function connectDb() {
  try {
    await client.connect();
    db = client.db();
    console.log('✅ Legacy MongoDB client connected');
  } catch (error) {
    console.error('❌ Legacy MongoDB client connection failed:', error.message);
    process.exit(1);
  }
}

// Routes BEFORE static middleware
app.use('/api', authRoutes);
app.use('/api', gameRoutes);

// Static files AFTER routes
app.use(express.static(__dirname));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.post('/api/register-game', async (req, res) => {
  try {
    const payload = req.body;
    if (!payload || Object.keys(payload).length === 0) {
      return res.status(400).json({ error: 'Empty payload' });
    }

    const collection = db.collection('registrations');
    const result = await collection.insertOne({
      ...payload,
      createdAt: new Date(),
    });

    return res.json({ success: true, id: result.insertedId });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/match-leaderboard', async (req, res) => {
  try {
    const rows = await db
      .collection('leaderboard')
      .find({})
      .sort({ gameMoney: -1, winnerMoney: -1, createdAt: -1 })
      .limit(10)
      .toArray();

    const playerMap = new Map();

    const addPlayerResult = (name, money, won) => {
      const playerName = String(name || '').trim();
      if (!playerName) {
        return;
      }

      const current = playerMap.get(playerName) || {
        name: playerName,
        wins: 0,
        losses: 0,
        gamesPlayed: 0,
        highestMoney: 0,
        totalMoney: 0,
      };

      const finalMoney = Number.isFinite(Number(money)) ? Number(money) : 0;
      current.gamesPlayed += 1;
      current.totalMoney = Math.max(current.totalMoney, finalMoney);
      current.highestMoney = Math.max(current.highestMoney, finalMoney);

      if (won) {
        current.wins += 1;
      } else {
        current.losses += 1;
      }

      playerMap.set(playerName, current);
    };

    for (const row of rows) {
      addPlayerResult(row.winnerName || row.name, row.winnerMoney || row.gameMoney, true);
      addPlayerResult(row.loserName, row.loserMoney, false);
    }

    const mapped = [...playerMap.values()]
      .sort((left, right) => (
        right.wins - left.wins ||
        right.gamesPlayed - left.gamesPlayed ||
        right.highestMoney - left.highestMoney ||
        left.name.localeCompare(right.name)
      ))
      .map((row, index) => ({
        rank: index + 1,
        name: row.name,
        wins: row.wins,
        losses: row.losses,
        gamesPlayed: row.gamesPlayed,
        highestMoney: row.highestMoney,
        totalMoney: row.totalMoney,
      }));

    res.json(mapped);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/save-result', async (req, res) => {
  try {
    const payload = req.body;
    if (!payload || Object.keys(payload).length === 0) {
      return res.status(400).json({ error: 'Empty payload' });
    }
    const collection = db.collection('leaderboard');
    const result = await collection.insertOne({ ...payload, createdAt: new Date() });
    res.json({ success: true, id: result.insertedId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

connectDb().then(() => {
  connectMongo().then(() => {
    app.listen(PORT, () => {
      console.log(`🚀 Server listening on http://localhost:${PORT}`);
      console.log('➡️  Try /api/health to verify connectivity');
    });
  });
});
