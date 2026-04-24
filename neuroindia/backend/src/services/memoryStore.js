/**
 * In-memory data store for running NeuroIndia without MongoDB.
 * All data persists only while the server is running.
 * Replace with real MongoDB calls once DB connection is available.
 */

const bcrypt = require('bcryptjs');
const crypto = require('crypto');

// In-memory collections
const store = {
  users: [],
  sensorData: [],
  analyses: [],
  sessions: [],
};

function generateId() {
  return crypto.randomBytes(12).toString('hex');
}

// ── Users ──────────────────────────────────────────────
const Users = {
  async findOne(query) {
    return store.users.find((u) => {
      if (query.email) return u.email === query.email;
      if (query.phone) return u.phone === query.phone;
      if (query._id) return u._id === query._id;
      return false;
    }) || null;
  },

  async findById(id) {
    return store.users.find((u) => u._id === id) || null;
  },

  async create(data) {
    const hashedPassword = await bcrypt.hash(data.password, 12);
    const user = {
      _id: generateId(),
      name: data.name,
      email: data.email,
      phone: data.phone || null,
      password: hashedPassword,
      profile: data.profile || {},
      preferences: {
        yogaLevel: 'beginner',
        sessionDuration: 20,
        alertsEnabled: true,
        ...(data.preferences || {}),
      },
      otp: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    store.users.push(user);
    return user;
  },

  async findByIdAndUpdate(id, updates) {
    const user = store.users.find((u) => u._id === id);
    if (!user) return null;
    Object.assign(user, updates, { updatedAt: new Date() });
    return user;
  },

  toPublicJSON(user) {
    const { password, otp, ...publicUser } = user;
    return publicUser;
  },

  async comparePassword(user, candidatePassword) {
    return bcrypt.compare(candidatePassword, user.password);
  },
};

// ── SensorData ─────────────────────────────────────────
const SensorData = {
  async create(data) {
    const doc = {
      _id: generateId(),
      ...data,
      createdAt: new Date(),
    };
    store.sensorData.push(doc);
    return doc;
  },

  async find(query, options = {}) {
    let results = store.sensorData.filter((d) => {
      if (query.userId && d.userId !== query.userId) return false;
      if (query.type && d.type !== query.type) return false;
      return true;
    });
    results.sort((a, b) => b.createdAt - a.createdAt);
    if (options.skip) results = results.slice(options.skip);
    if (options.limit) results = results.slice(0, options.limit);
    if (options.excludeData) {
      results = results.map(({ data, ...rest }) => rest);
    }
    return results;
  },

  async findOne(query) {
    return store.sensorData.find((d) => {
      if (query._id && d._id !== query._id) return false;
      if (query.userId && d.userId !== query.userId) return false;
      if (query.type && d.type !== query.type) return false;
      return true;
    }) || null;
  },

  async countDocuments(query) {
    return (await this.find(query)).length;
  },
};

// ── Analysis ───────────────────────────────────────────
const Analysis = {
  async create(data) {
    const doc = {
      _id: generateId(),
      ...data,
      createdAt: new Date(),
    };
    store.analyses.push(doc);
    return doc;
  },

  async find(query, options = {}) {
    let results = store.analyses.filter((a) => {
      if (query.userId && a.userId !== query.userId) return false;
      return true;
    });
    if (options.sortAsc) results.sort((a, b) => a.createdAt - b.createdAt);
    else results.sort((a, b) => b.createdAt - a.createdAt);
    if (options.limit) results = results.slice(0, options.limit);
    return results;
  },

  async findOne(query) {
    const results = await this.find(query);
    return results[0] || null;
  },
};

// ── Sessions ───────────────────────────────────────────
const Sessions = {
  async create(data) {
    const doc = {
      _id: generateId(),
      ...data,
      status: 'active',
      createdAt: new Date(),
    };
    store.sessions.push(doc);
    return doc;
  },

  async findOne(query) {
    return store.sessions.find((s) => {
      if (query._id && s._id !== query._id) return false;
      if (query.userId && s.userId !== query.userId) return false;
      return true;
    }) || null;
  },

  async find(query, options = {}) {
    let results = store.sessions.filter((s) => {
      if (query.userId && s.userId !== query.userId) return false;
      if (query.type && s.type !== query.type) return false;
      return true;
    });
    results.sort((a, b) => b.createdAt - a.createdAt);
    if (options.skip) results = results.slice(options.skip);
    if (options.limit) results = results.slice(0, options.limit);
    return results;
  },

  async countDocuments(query) {
    return (await this.find(query)).length;
  },
};

module.exports = { Users, SensorData, Analysis, Sessions, store };
