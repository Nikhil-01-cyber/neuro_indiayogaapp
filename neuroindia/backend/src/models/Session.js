const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  type: {
    type: String,
    required: true,
    enum: ['yogaNidra', 'meditation', 'pranayama', 'monitoring'],
  },
  title: String,
  duration: Number, // planned duration in minutes
  actualDuration: Number, // actual duration
  status: {
    type: String,
    enum: ['active', 'completed', 'cancelled'],
    default: 'active',
  },
  sensorDataIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SensorData',
  }],
  preAnalysisId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Analysis',
  },
  postAnalysisId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Analysis',
  },
  notes: String,
  completedAt: Date,
}, {
  timestamps: true,
});

sessionSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Session', sessionSchema);
