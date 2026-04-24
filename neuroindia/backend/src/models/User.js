const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  phone: {
    type: String,
    trim: true,
  },
  password: {
    type: String,
    required: true,
    minlength: 6,
  },
  profile: {
    age: Number,
    gender: { type: String, enum: ['Male', 'Female', 'Other'] },
    weight: Number, // kg
    height: Number, // cm
    conditions: [String], // existing health conditions
  },
  preferences: {
    yogaLevel: { type: String, enum: ['beginner', 'intermediate', 'advanced'], default: 'beginner' },
    sessionDuration: { type: Number, default: 20 }, // preferred minutes
    alertsEnabled: { type: Boolean, default: true },
    notificationTime: { type: String, default: '08:00' },
  },
  otp: {
    code: String,
    expiresAt: Date,
  },
}, {
  timestamps: true,
});

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toPublicJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.otp;
  return obj;
};

module.exports = mongoose.model('User', userSchema);
