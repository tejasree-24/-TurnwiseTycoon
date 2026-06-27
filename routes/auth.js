const express = require('express');
const { loginUser, registerUser } = require('../user');
const { requireAuth } = require('../middleware/auth');
const User = require('../models/user');

const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const payload = await registerUser(req.body || {});
    return res.status(201).json(payload);
  } catch (error) {
    const status = error.message === 'Username already exists' ? 409 : 400;
    return res.status(status).json({ error: error.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const payload = await loginUser(req.body || {});
    return res.json(payload);
  } catch (error) {
    return res.status(401).json({ error: error.message });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.auth.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.json({ user: user.toSafeObject() });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

module.exports = router;
