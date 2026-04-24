const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const AnalysisModel = require('../models/Analysis');
const SensorModel = require('../models/SensorData');
const { Analysis: MemAnalysis, SensorData: MemSensor } = require('../services/memoryStore');
const { runHealthAnalysis } = require('../services/analysisEngine');

function dbA() { return global.dbConnected ? AnalysisModel : null; }
function dbS() { return global.dbConnected ? SensorModel : null; }

// POST /api/analysis/run/:sessionId
router.post('/run/:sessionId', authenticate, async (req, res) => {
  try {
    const { sessionId } = req.params;

    let sensorData;
    if (dbS()) {
      sensorData = await SensorModel.find({ userId: req.userId });
    } else {
      sensorData = await MemSensor.find({ userId: req.userId });
    }

    if (sensorData.length === 0) {
      return res.status(400).json({ message: 'No sensor data found for analysis' });
    }

    const analysisResult = runHealthAnalysis(sensorData);

    let analysis;
    if (dbA()) {
      analysis = new AnalysisModel({ userId: req.userId, sessionId, ...analysisResult });
      await analysis.save();
      analysis = analysis.toObject();
    } else {
      analysis = await MemAnalysis.create({ userId: req.userId, sessionId, ...analysisResult });
    }

    res.json({ message: 'Analysis completed', analysis });
  } catch (err) {
    res.status(500).json({ message: 'Analysis failed', error: err.message });
  }
});

// GET /api/analysis/results/:userId
router.get('/results/:userId', authenticate, async (req, res) => {
  try {
    const userId = req.params.userId === 'me' ? req.userId : req.params.userId;
    const { limit = 10 } = req.query;

    let results;
    if (dbA()) {
      results = await AnalysisModel.find({ userId }).sort({ createdAt: -1 }).limit(+limit);
    } else {
      results = await MemAnalysis.find({ userId }, { limit: +limit });
    }
    res.json({ results });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch results', error: err.message });
  }
});

// GET /api/analysis/wellness-score/:userId
router.get('/wellness-score/:userId', authenticate, async (req, res) => {
  try {
    const userId = req.params.userId === 'me' ? req.userId : req.params.userId;

    let latest;
    if (dbA()) {
      latest = await AnalysisModel.findOne({ userId }).sort({ createdAt: -1 });
    } else {
      latest = await MemAnalysis.findOne({ userId });
    }

    if (!latest) return res.json({ score: null, message: 'No analysis data available' });

    res.json({
      score: latest.wellnessScore,
      stressLevel: latest.stressLevel,
      sleepStage: latest.sleepStage,
      updatedAt: latest.createdAt,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch score', error: err.message });
  }
});

// GET /api/analysis/history/:userId
router.get('/history/:userId', authenticate, async (req, res) => {
  try {
    const userId = req.params.userId === 'me' ? req.userId : req.params.userId;

    let history;
    if (dbA()) {
      history = await AnalysisModel.find({ userId }).select('wellnessScore stressLevel sleepStage createdAt').sort({ createdAt: 1 });
    } else {
      history = await MemAnalysis.find({ userId }, { sortAsc: true });
    }
    res.json({ history });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch history', error: err.message });
  }
});

module.exports = router;
