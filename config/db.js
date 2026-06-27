const mongoose = require('mongoose');

async function connectMongo() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/turnwise';

  try {
    await mongoose.connect(mongoUri);
    console.log(`✅ MongoDB connected: ${mongoUri}`);
  } catch (error) {
    console.error('❌ MongoDB connection failed:', error.message);
    process.exit(1);
  }
}

module.exports = {
  connectMongo,
};
