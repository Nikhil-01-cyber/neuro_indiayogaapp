const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const Analysis = require('../models/Analysis');

const YOGA_NIDRA_LIBRARY = [
  {
    id: 'yn-stress-relief',
    title: 'Stress Relief Yoga Nidra',
    description: 'A guided practice to dissolve mental and physical tension through systematic relaxation.',
    duration: 20,
    level: 'beginner',
    targetStress: ['moderate', 'high'],
    benefits: ['Cortisol reduction', 'Parasympathetic activation', 'Mental clarity'],
  },
  {
    id: 'yn-deep-sleep',
    title: 'Deep Sleep Preparation',
    description: 'Transition smoothly from waking to deep sleep with theta wave entrainment.',
    duration: 25,
    level: 'beginner',
    targetStress: ['low', 'moderate'],
    benefits: ['Sleep onset improvement', 'Delta wave enhancement', 'Sleep architecture optimization'],
  },
  {
    id: 'yn-brain-optimize',
    title: 'Neural Optimization',
    description: 'Advanced practice targeting alpha-theta crossover for peak brain performance.',
    duration: 30,
    level: 'intermediate',
    targetStress: ['low'],
    benefits: ['Neuroplasticity boost', 'Alpha-theta balance', 'Creative flow state'],
  },
  {
    id: 'yn-heart-coherence',
    title: 'Heart-Brain Coherence',
    description: 'Synchronize heart rhythm with breathing for cardiovascular and emotional balance.',
    duration: 15,
    level: 'all',
    targetStress: ['moderate', 'high'],
    benefits: ['HRV improvement', 'Vagal tone enhancement', 'Emotional regulation'],
  },
  {
    id: 'yn-oxygen-recovery',
    title: 'Oxygen Recovery Nidra',
    description: 'Focused breathing sequences to improve blood oxygen saturation and lung capacity.',
    duration: 15,
    level: 'beginner',
    targetStress: ['moderate', 'high'],
    benefits: ['SpO2 improvement', 'Deep breathing patterns', 'Respiratory efficiency'],
  },
];

const PRANAYAMA_LIBRARY = [
  { id: 'pr-nadi-shodhana', title: 'Nadi Shodhana', description: 'Alternate nostril breathing for nervous system balance.', duration: 10, level: 'beginner' },
  { id: 'pr-bhramari', title: 'Bhramari Pranayama', description: 'Humming bee breath for calming the mind and reducing anxiety.', duration: 8, level: 'beginner' },
  { id: 'pr-anulom-vilom', title: 'Anulom Vilom', description: 'Channel purification breathing for energy balance.', duration: 12, level: 'intermediate' },
  { id: 'pr-ujjayi', title: 'Ujjayi Pranayama', description: 'Ocean breath for internal heat generation and focus.', duration: 10, level: 'beginner' },
  { id: 'pr-kapalabhati', title: 'Kapalabhati', description: 'Skull-shining breath for energy, detoxification and oxygen boost.', duration: 5, level: 'intermediate' },
  { id: 'pr-box-breathing', title: 'Box Breathing (Sama Vritti)', description: 'Equal-ratio breathing (4-4-4-4) for instant calm and focus. Used by Navy SEALs.', duration: 5, level: 'beginner' },
];

// GET /api/recommendations/:userId
router.get('/:userId', authenticate, async (req, res) => {
  try {
    const userId = req.params.userId === 'me' ? req.userId : req.params.userId;
    const latestAnalysis = await Analysis.findOne({ userId }).sort({ createdAt: -1 });

    if (!latestAnalysis) {
      return res.json({
        recommendations: [
          { type: 'yogaNidra', ...YOGA_NIDRA_LIBRARY[0], priority: 'medium' },
          { type: 'pranayama', ...PRANAYAMA_LIBRARY[0], priority: 'low' },
        ],
        alerts: [],
        dailyTips: ['Start your day with 5 minutes of deep breathing for better focus and energy.'],
        basedOn: 'default',
      });
    }

    const recommendations = [];
    const alerts = [];

    // ── Health Alerts ────────────────────────────────────
    if (latestAnalysis.anomalies?.length > 0) {
      latestAnalysis.anomalies.forEach((a) => {
        alerts.push({
          type: a.type,
          severity: a.severity,
          message: a.description,
          value: a.value,
          threshold: a.threshold,
          timestamp: a.timestamp || latestAnalysis.createdAt,
        });
      });
    }

    // ── Yoga Nidra recommendations based on analysis ────
    const matchingYN = YOGA_NIDRA_LIBRARY.filter(
      (yn) => yn.targetStress.includes(latestAnalysis.stressLevel)
    );
    matchingYN.forEach((yn) => {
      recommendations.push({
        type: 'yogaNidra',
        ...yn,
        priority: latestAnalysis.stressLevel === 'high' ? 'high' : 'medium',
      });
    });

    // SpO2-specific session
    if (latestAnalysis.oxygen?.belowThreshold) {
      const oxygenSession = YOGA_NIDRA_LIBRARY.find((y) => y.id === 'yn-oxygen-recovery');
      if (oxygenSession && !matchingYN.find((y) => y.id === 'yn-oxygen-recovery')) {
        recommendations.unshift({ type: 'yogaNidra', ...oxygenSession, priority: 'high' });
      }
    }

    // ── Pranayama recommendations ───────────────────────
    PRANAYAMA_LIBRARY.slice(0, 3).forEach((pr) => {
      recommendations.push({ type: 'pranayama', ...pr, priority: 'medium' });
    });

    // ── Heart-specific ──────────────────────────────────
    if (latestAnalysis.anomalies?.some((a) => a.type === 'heartRate')) {
      recommendations.unshift({
        type: 'lifestyle',
        title: 'Heart Rate Attention',
        description: 'Your heart rate shows unusual patterns. Consider consulting a healthcare provider if symptoms persist.',
        priority: 'high',
        duration: 0,
      });
    }

    // ── Sleep-specific ──────────────────────────────────
    if (latestAnalysis.sleepAnalysis?.sleepQuality === 'poor') {
      recommendations.unshift({
        type: 'lifestyle',
        title: 'Sleep Improvement Needed',
        description: `Sleep score: ${latestAnalysis.sleepAnalysis.sleepScore}/100. Reduce screen time before bed and try the Deep Sleep Yoga Nidra session.`,
        priority: 'high',
        duration: 0,
      });
    }

    // ── Activity-specific ───────────────────────────────
    if (latestAnalysis.activity?.totalSteps < 5000) {
      recommendations.push({
        type: 'lifestyle',
        title: 'Move More Today',
        description: `${latestAnalysis.activity.totalSteps} steps so far. A 20-minute walk can boost your mood and wellness score.`,
        priority: 'medium',
        duration: 20,
      });
    }

    res.json({
      recommendations,
      alerts,
      dailyTips: latestAnalysis.dailyTips || [],
      basedOn: {
        stressLevel: latestAnalysis.stressLevel,
        wellnessScore: latestAnalysis.wellnessScore,
        spo2: latestAnalysis.oxygen?.avgSpO2,
        sleepQuality: latestAnalysis.sleepAnalysis?.sleepQuality,
        steps: latestAnalysis.activity?.totalSteps,
        analyzedAt: latestAnalysis.createdAt,
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to get recommendations', error: err.message });
  }
});

// GET /api/recommendations/yoga-nidra/:userId
router.get('/yoga-nidra/:userId', authenticate, async (req, res) => {
  try {
    const userId = req.params.userId === 'me' ? req.userId : req.params.userId;
    const latestAnalysis = await Analysis.findOne({ userId }).sort({ createdAt: -1 });

    let sessions = YOGA_NIDRA_LIBRARY;

    if (latestAnalysis) {
      sessions = sessions.map((s) => ({
        ...s,
        relevanceScore: s.targetStress.includes(latestAnalysis.stressLevel) ? 10 : 5,
        recommended: s.targetStress.includes(latestAnalysis.stressLevel),
      })).sort((a, b) => b.relevanceScore - a.relevanceScore);
    }

    res.json({ sessions });
  } catch (err) {
    res.status(500).json({ message: 'Failed to get sessions', error: err.message });
  }
});

// GET /api/recommendations/pranayama/:userId
router.get('/pranayama/:userId', authenticate, async (req, res) => {
  res.json({ exercises: PRANAYAMA_LIBRARY });
});

// GET /api/recommendations/alerts/:userId — Active health alerts
router.get('/alerts/:userId', authenticate, async (req, res) => {
  try {
    const userId = req.params.userId === 'me' ? req.userId : req.params.userId;
    // Get alerts from last 24 hours
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentAnalyses = await Analysis.find({ userId, createdAt: { $gte: since } })
      .sort({ createdAt: -1 })
      .limit(10);

    const alerts = [];
    recentAnalyses.forEach((analysis) => {
      if (analysis.anomalies?.length > 0) {
        analysis.anomalies.forEach((a) => {
          alerts.push({
            type: a.type,
            severity: a.severity,
            message: a.description,
            value: a.value,
            threshold: a.threshold,
            analyzedAt: analysis.createdAt,
          });
        });
      }
    });

    // Deduplicate by type+severity (keep most recent)
    const seen = new Set();
    const uniqueAlerts = alerts.filter((a) => {
      const key = `${a.type}-${a.severity}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    res.json({ alerts: uniqueAlerts, period: '24h' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to get alerts', error: err.message });
  }
});

module.exports = router;
