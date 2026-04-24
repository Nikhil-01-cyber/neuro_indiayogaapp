const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const UserModel = require('../models/User');
const { Users: MemUsers } = require('../services/memoryStore');
const { generateToken, authenticate } = require('../middleware/auth');

// Helper: use MongoDB model or in-memory store
function getStore() {
  return global.dbConnected ? null : MemUsers;
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }

    const mem = getStore();

    if (mem) {
      const existing = await mem.findOne({ email });
      if (existing) return res.status(409).json({ message: 'Email already registered' });

      const user = await mem.create({ name, email, password, phone });
      const token = generateToken(user._id);
      return res.status(201).json({ token, user: mem.toPublicJSON(user) });
    }

    // MongoDB path
    const existing = await UserModel.findOne({ email });
    if (existing) return res.status(409).json({ message: 'Email already registered' });

    const user = new UserModel({ name, email, password, phone });
    await user.save();
    const token = generateToken(user._id);
    res.status(201).json({ token, user: user.toPublicJSON() });
  } catch (err) {
    res.status(500).json({ message: 'Registration failed', error: err.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const mem = getStore();

    if (mem) {
      const user = await mem.findOne({ email });
      if (!user) return res.status(401).json({ message: 'Invalid credentials' });
      const match = await mem.comparePassword(user, password);
      if (!match) return res.status(401).json({ message: 'Invalid credentials' });
      const token = generateToken(user._id);
      return res.json({ token, user: mem.toPublicJSON(user) });
    }

    const user = await UserModel.findOne({ email });
    if (!user) return res.status(401).json({ message: 'Invalid credentials' });
    const isMatch = await user.comparePassword(password);
    if (!isMatch) return res.status(401).json({ message: 'Invalid credentials' });
    const token = generateToken(user._id);
    res.json({ token, user: user.toPublicJSON() });
  } catch (err) {
    res.status(500).json({ message: 'Login failed', error: err.message });
  }
});

// POST /api/auth/send-otp
router.post('/send-otp', async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) return res.status(400).json({ message: 'Phone number is required' });

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const mem = getStore();

    if (mem) {
      let user = await mem.findOne({ phone });
      if (!user) {
        user = await mem.create({ name: 'Phone User', email: `${phone}@phone.neuroindia.app`, password: otpCode, phone });
      }
      user.otp = { code: otpCode, expiresAt: new Date(Date.now() + 5 * 60 * 1000) };
    } else {
      let user = await UserModel.findOne({ phone });
      if (!user) {
        user = new UserModel({ name: 'Phone User', email: `${phone}@phone.neuroindia.app`, password: otpCode, phone });
      }
      user.otp = { code: otpCode, expiresAt: new Date(Date.now() + 5 * 60 * 1000) };
      await user.save();
    }

    // In production: send via Twilio/MSG91
    console.log(`[OTP] ${phone}: ${otpCode}`);
    res.json({ message: 'OTP sent successfully', expiresIn: 300 });
  } catch (err) {
    res.status(500).json({ message: 'Failed to send OTP', error: err.message });
  }
});

// POST /api/auth/verify-otp
router.post('/verify-otp', async (req, res) => {
  try {
    const { phone, otp } = req.body;
    const mem = getStore();

    const user = mem ? await mem.findOne({ phone }) : await UserModel.findOne({ phone });
    if (!user || !user.otp?.code) return res.status(400).json({ message: 'OTP not found' });
    if (user.otp.expiresAt < new Date()) return res.status(400).json({ message: 'OTP expired' });
    if (user.otp.code !== otp) return res.status(400).json({ message: 'Invalid OTP' });

    user.otp = undefined;
    if (!mem) await user.save();

    const token = generateToken(user._id);
    const publicUser = mem ? mem.toPublicJSON(user) : user.toPublicJSON();
    res.json({ token, user: publicUser });
  } catch (err) {
    res.status(500).json({ message: 'OTP verification failed', error: err.message });
  }
});

// POST /api/auth/google
router.post('/google', async (req, res) => {
  try {
    const { email, name, googleId, photo } = req.body;
    if (!email) return res.status(400).json({ message: 'Email is required' });

    const mem = getStore();
    let user;

    if (mem) {
      user = await mem.findOne({ email });
      if (!user) {
        user = await mem.create({
          name: name || email.split('@')[0],
          email,
          password: `google_${googleId || Date.now()}`,
          phone: null,
        });
      }
      const token = generateToken(user._id);
      return res.json({ token, user: mem.toPublicJSON(user) });
    }

    user = await UserModel.findOne({ email });
    if (!user) {
      user = new UserModel({
        name: name || email.split('@')[0],
        email,
        password: `google_${googleId || Date.now()}`,
      });
      await user.save();
    }
    const token = generateToken(user._id);
    res.json({ token, user: user.toPublicJSON() });
  } catch (err) {
    res.status(500).json({ message: 'Google auth failed', error: err.message });
  }
});

// GET /api/auth/profile
router.get('/profile', authenticate, async (req, res) => {
  const mem = getStore();
  const publicUser = mem ? mem.toPublicJSON(req.user) : req.user.toPublicJSON();
  res.json({ user: publicUser });
});

// PUT /api/auth/profile
router.put('/profile', authenticate, async (req, res) => {
  try {
    const allowedUpdates = ['name', 'phone', 'profile', 'preferences'];
    const updates = {};
    for (const key of allowedUpdates) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    const mem = getStore();
    let user;
    if (mem) {
      user = await mem.findByIdAndUpdate(req.userId, updates);
      return res.json({ user: mem.toPublicJSON(user) });
    }

    user = await UserModel.findByIdAndUpdate(req.userId, updates, { new: true, runValidators: true });
    res.json({ user: user.toPublicJSON() });
  } catch (err) {
    res.status(500).json({ message: 'Profile update failed', error: err.message });
  }
});

module.exports = router;
