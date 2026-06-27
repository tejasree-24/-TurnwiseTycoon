const mongoose = require('mongoose');

const playerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 2,
      maxlength: 64,
    },
    gamesPlayed: {
      type: Number,
      default: 0,
      min: 0,
    },
    wins: {
      type: Number,
      default: 0,
      min: 0,
    },
    highestMoney: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Ensure proper indexing for leaderboard queries
playerSchema.index({ highestMoney: -1, wins: -1, gamesPlayed: -1, name: 1 });

playerSchema.methods.toLeaderboardObject = function toLeaderboardObject(rank = 0) {
  return {
    rank,
    name: this.name,
    wins: this.wins,
    losses: Math.max(0, this.gamesPlayed - this.wins),
    gamesPlayed: this.gamesPlayed,
    highestMoney: this.highestMoney,
  };
};

module.exports = mongoose.model('Player', playerSchema);
