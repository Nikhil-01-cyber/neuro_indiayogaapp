const express = require('express');
const router = express.Router();
const multer = require('multer');
const { authenticate } = require('../middleware/auth');
const SensorModel = require('../models/SensorData');
const { SensorData: MemSensor } = require('../services/memoryStore');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

function db() { return global.dbConnected ? SensorModel : null; }

// POST /api/sensors/upload
router.post('/upload', authenticate, upload.single('file'), async (req, res) => {
  try {
    const { type, data, metadata } = req.body;
    let parsedData = [];

    if (req.file) {
      const content = req.file.buffer.toString('utf-8');
      if (req.file.mimetype === 'application/json') {
        parsedData = JSON.parse(content);
        if (!Array.isArray(parsedData)) parsedData = parsedData.data || [];
      } else {
        const lines = content.split('\n').filter(Boolean);
        const headers = lines[0].split(',').map((h) => h.trim());
        parsedData = lines.slice(1).map((line) => {
          const values = line.split(',');
          const point = {};
          headers.forEach((h, i) => { point[h] = parseFloat(values[i]) || values[i]; });
          return { timestamp: point.timestamp || 0, values: point };
        });
      }
    } else if (data) {
      parsedData = Array.isArray(data) ? data : [];
    } else {
      return res.status(400).json({ message: 'No data provided' });
    }

    // Compute summary
    const values = parsedData.map((d) => d.value || d.values?.value || 0).filter(Boolean);
    const summary = {};
    if (values.length > 0) {
      const sum = values.reduce((a, b) => a + b, 0);
      const mean = sum / values.length;
      summary.min = Math.min(...values);
      summary.max = Math.max(...values);
      summary.mean = Math.round(mean * 100) / 100;
      summary.std = Math.round(Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length) * 100) / 100;
    }

    const docData = {
      userId: req.userId,
      type: type || 'eeg',
      data: parsedData,
      metadata: { ...metadata, format: req.file ? (req.file.mimetype === 'application/json' ? 'json' : 'csv') : 'json' },
      summary,
    };

    let doc;
    if (db()) {
      doc = new SensorModel(docData);
      await doc.save();
    } else {
      doc = await MemSensor.create(docData);
    }

    res.status(201).json({
      message: 'Sensor data uploaded successfully',
      sensorDataId: doc._id,
      summary,
      pointCount: parsedData.length,
    });
  } catch (err) {
    res.status(500).json({ message: 'Upload failed', error: err.message });
  }
});

// GET /api/sensors/history/:userId
router.get('/history/:userId', authenticate, async (req, res) => {
  try {
    const userId = req.params.userId === 'me' ? req.userId : req.params.userId;
    const { type, limit = 20, offset = 0 } = req.query;
    const query = { userId };
    if (type) query.type = type;

    let history, total;
    if (db()) {
      history = await SensorModel.find(query).select('-data').sort({ createdAt: -1 }).skip(+offset).limit(+limit);
      total = await SensorModel.countDocuments(query);
    } else {
      total = await MemSensor.countDocuments(query);
      history = await MemSensor.find(query, { skip: +offset, limit: +limit, excludeData: true });
    }

    res.json({ history, total, limit: +limit, offset: +offset });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch history', error: err.message });
  }
});

// GET /api/sensors/latest/:userId
router.get('/latest/:userId', authenticate, async (req, res) => {
  try {
    const userId = req.params.userId === 'me' ? req.userId : req.params.userId;
    const types = ['eeg', 'ecg', 'heartRate', 'breathing', 'gsr'];
    const latest = {};

    await Promise.all(types.map(async (type) => {
      let data;
      if (db()) {
        data = await SensorModel.findOne({ userId, type }).sort({ createdAt: -1 });
      } else {
        data = await MemSensor.findOne({ userId, type });
      }
      if (data) latest[type] = data;
    }));

    res.json({ latest });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch latest data', error: err.message });
  }
});

// GET /api/sensors/:id
router.get('/:id', authenticate, async (req, res) => {
  try {
    let data;
    if (db()) {
      data = await SensorModel.findOne({ _id: req.params.id, userId: req.userId });
    } else {
      data = await MemSensor.findOne({ _id: req.params.id, userId: req.userId });
    }
    if (!data) return res.status(404).json({ message: 'Sensor data not found' });
    res.json({ sensorData: data });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch data', error: err.message });
  }
});

module.exports = router;
