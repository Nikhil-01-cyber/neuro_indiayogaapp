const mongoose = require('mongoose');

const sensorDataSchema = new mongoose.Schema({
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
  type: {
    type: String,
    required: true,
    enum: ['eeg', 'ecg', 'heartRate', 'breathing', 'gsr', 'spo2', 'steps', 'sleep', 'stress', 'temperature', 'calories'],
  },
  data: [{
    timestamp: Number,
    values: mongoose.Schema.Types.Mixed,
  }],
  metadata: {
    device: String,
    deviceType: String, // e.g., 'Amazfit', 'Polar', 'ESP32'
    sampleRate: Number,
    duration: Number, // seconds
    channels: [String],
    format: { type: String, enum: ['csv', 'json', 'ble', 'wifi', 'api', 'simulated'], default: 'json' },
    source: { type: String, enum: ['ble', 'wifi', 'api', 'simulated'], default: 'ble' },
  },
  summary: {
    min: Number,
    max: Number,
    mean: Number,
    std: Number,
    total: Number, // for step counts
    latest: mongoose.Schema.Types.Mixed, // latest reading snapshot
  },
}, {
  timestamps: true,
});

sensorDataSchema.index({ userId: 1, createdAt: -1 });
sensorDataSchema.index({ userId: 1, type: 1, createdAt: -1 });

module.exports = mongoose.model('SensorData', sensorDataSchema);
