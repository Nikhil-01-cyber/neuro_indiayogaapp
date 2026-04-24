const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const SessionModel = require('../models/Session');
const { Sessions: MemSessions } = require('../services/memoryStore');

function db() { return global.dbConnected ? SessionModel : null; }

// POST /api/sessions/start
router.post('/start', authenticate, async (req, res) => {
  try {
    const { type, title, duration } = req.body;
    let session;
    if (db()) {
      session = new SessionModel({ userId: req.userId, type, title, duration, status: 'active' });
      await session.save();
    } else {
      session = await MemSessions.create({ userId: req.userId, type, title, duration });
    }
    res.status(201).json({ session });
  } catch (err) {
    res.status(500).json({ message: 'Failed to start session', error: err.message });
  }
});

// PUT /api/sessions/:id/end
router.put('/:id/end', authenticate, async (req, res) => {
  try {
    let session;
    if (db()) {
      session = await SessionModel.findOne({ _id: req.params.id, userId: req.userId });
    } else {
      session = await MemSessions.findOne({ _id: req.params.id, userId: req.userId });
    }

    if (!session) return res.status(404).json({ message: 'Session not found' });

    session.status = 'completed';
    session.completedAt = new Date();
    session.actualDuration = req.body.actualDuration || session.duration;
    session.notes = req.body.notes;
    if (req.body.sensorDataIds) session.sensorDataIds = req.body.sensorDataIds;

    if (db()) await session.save();

    res.json({ session });
  } catch (err) {
    res.status(500).json({ message: 'Failed to end session', error: err.message });
  }
});

// GET /api/sessions/history/:userId
router.get('/history/:userId', authenticate, async (req, res) => {
  try {
    const userId = req.params.userId === 'me' ? req.userId : req.params.userId;
    const { limit = 20, offset = 0, type } = req.query;
    const query = { userId };
    if (type) query.type = type;

    let sessions, total;
    if (db()) {
      sessions = await SessionModel.find(query).sort({ createdAt: -1 }).skip(+offset).limit(+limit);
      total = await SessionModel.countDocuments(query);
    } else {
      total = await MemSessions.countDocuments(query);
      sessions = await MemSessions.find(query, { skip: +offset, limit: +limit });
    }

    res.json({ sessions, total });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch sessions', error: err.message });
  }
});

module.exports = router;
