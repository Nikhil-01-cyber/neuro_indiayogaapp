const mongoose = require('mongoose');

const analysisSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  sessionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Session',
  },
  wellnessScore: {
    type: Number,
    min: 0,
    max: 100,
  },
  stressLevel: {
    type: String,
    enum: ['low', 'moderate', 'high', 'critical'],
  },
  relaxationIndex: {
    type: Number,
    min: 0,
    max: 100,
  },
  sleepStage: {
    type: String,
    enum: ['awake', 'light', 'deep', 'rem'],
  },
  brainState: {
    dominantBand: String,
    alphaPower: Number,
    betaPower: Number,
    thetaPower: Number,
    deltaPower: Number,
    gammaPower: Number,
    alphaBetaRatio: Number,
  },
  cardiac: {
    avgHeartRate: Number,
    heartRateVariability: Number,
    avgRRInterval: Number,
    anomaliesDetected: Boolean,
  },
  // SpO2 analysis
  oxygen: {
    avgSpO2: Number,
    minSpO2: Number,
    maxSpO2: Number,
    belowThreshold: Boolean, // true if SpO2 dropped below 94%
    trend: { type: String, enum: ['stable', 'declining', 'improving'] },
  },
  // Activity tracking
  activity: {
    totalSteps: Number,
    dailyGoalMet: Boolean,
    caloriesEstimate: Number,
    activeMinutes: Number,
  },
  // Sleep analysis
  sleepAnalysis: {
    totalDuration: Number, // minutes
    deepSleepMin: Number,
    lightSleepMin: Number,
    remSleepMin: Number,
    awakeMin: Number,
    sleepQuality: { type: String, enum: ['poor', 'fair', 'good', 'excellent'] },
    sleepScore: Number, // 0-100
  },
  // Temperature analysis
  temperature: {
    current: Number,
    average: Number,
    elevated: Boolean,
  },
  // Fatigue detection
  fatigue: {
    level: { type: String, enum: ['low', 'moderate', 'high'] },
    score: Number, // 0-100
    factors: [String],
  },
  anomalies: [{
    type: String,
    severity: { type: String, enum: ['info', 'warning', 'critical'] },
    timestamp: Number,
    description: String,
    value: Number,
    threshold: Number,
  }],
  recommendations: [{
    type: { type: String, enum: ['yogaNidra', 'pranayama', 'meditation', 'lifestyle', 'medical', 'alert'] },
    title: String,
    description: String,
    priority: { type: String, enum: ['low', 'medium', 'high'] },
    duration: Number,
  }],
  // Daily wellness tips
  dailyTips: [String],
}, {
  timestamps: true,
});

analysisSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Analysis', analysisSchema);
