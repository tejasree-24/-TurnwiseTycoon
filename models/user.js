const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 3,
      maxlength: 32,
      lowercase: true,
    },
    password: {
      type: String,
      required: true,
      minlength: 6,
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
    savedGame: {
      type: new mongoose.Schema(
        {
          players: [
            {
              name: String,
              money: Number,
              position: Number,
              properties: [String],
              token: String,
              color: String,
            },
          ],
          currentPlayer: Number,
          currentRound: Number,
          round: Number,
          maxRounds: Number,
          properties: mongoose.Schema.Types.Mixed,
          lastMiniGame: String,
          difficulty: String,
          updatedAt: Date,
        },
        { _id: false }
      ),
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) {
    return next();
  }

  try {
    this.password = await bcrypt.hash(this.password, 10);
    return next();
  } catch (error) {
    return next(error);
  }
});

userSchema.methods.comparePassword = async function comparePassword(plainText) {
  return bcrypt.compare(plainText, this.password);
};

userSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id,
    username: this.username,
    gamesPlayed: this.gamesPlayed,
    wins: this.wins,
    highestMoney: this.highestMoney,
    hasSavedGame: Boolean(this.savedGame),
  };
};

module.exports = mongoose.model('User', userSchema);
