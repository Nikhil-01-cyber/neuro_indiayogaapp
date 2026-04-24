require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const { WebSocketServer } = require('ws');
const http = require('http');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws/sensors' });

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  message: { error: 'Too many requests, please try again later' },
});
app.use('/api/', limiter);

// Track DB connection status globally
global.dbConnected = false;

// Routes (loaded after DB status is known)
app.use('/api/auth', require('./routes/auth'));
app.use('/api/sensors', require('./routes/sensors'));
app.use('/api/analysis', require('./routes/analysis'));
app.use('/api/recommendations', require('./routes/recommendations'));
app.use('/api/sessions', require('./routes/sessions'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'NeuroIndia API',
    database: global.dbConnected ? 'mongodb' : 'in-memory',
    timestamp: new Date().toISOString(),
  });
});

// WebSocket — real-time sensor data hub
wss.on('connection', (ws) => {
  console.log('WebSocket client connected');

  ws.on('message', async (rawData) => {
    try {
      const message = JSON.parse(rawData);

      if (message.type === 'sensor_data') {
        const { sensorType, value, timestamp, deviceId, deviceName } = message;

        // Store sensor data in DB if connected
        if (global.dbConnected) {
          try {
            const SensorData = require('./models/SensorData');
            await SensorData.create({
              type: sensorType,
              data: [{ timestamp: timestamp || Date.now(), values: typeof value === 'object' ? value : { value } }],
              metadata: { device: deviceName || deviceId || 'BLE', format: 'ble', sampleRate: 1 },
            });
          } catch (dbErr) {
            console.warn('DB store error:', dbErr.message);
          }
        }

        // Broadcast to all other connected clients
        const broadcast = JSON.stringify({
          type: 'sensor_update',
          payload: { sensorType, value, timestamp: timestamp || Date.now(), deviceId, deviceName },
        });
        wss.clients.forEach((client) => {
          if (client !== ws && client.readyState === 1) {
            client.send(broadcast);
          }
        });

        // Acknowledge
        ws.send(JSON.stringify({ type: 'ack', timestamp: Date.now(), processed: true }));
      } else {
        // Generic message — just acknowledge
        ws.send(JSON.stringify({ type: 'ack', timestamp: Date.now(), processed: true }));
      }
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid data format. Send JSON with { type, sensorType, value }' }));
    }
  });

  ws.on('close', () => console.log('WebSocket client disconnected'));
});

// Error handling
app.use((err, req, res, _next) => {
  console.error('Server Error:', err.message);
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error',
  });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Start server
const PORT = process.env.PORT || 5001;
const MONGODB_URI = process.env.MONGODB_URI;

async function start() {
  // Try MongoDB connection
  if (MONGODB_URI && MONGODB_URI.startsWith('mongodb')) {
    try {
      await mongoose.connect(MONGODB_URI, {
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
      });
      global.dbConnected = true;
      console.log('Connected to MongoDB Atlas');
    } catch (err) {
      console.log('MongoDB unavailable:', err.message);
      console.log('Using in-memory store (data resets on restart)');
    }
  } else {
    console.log('No MongoDB URI configured, using in-memory store');
  }

  server.listen(PORT, () => {
    console.log(`\n  NeuroIndia API running on http://localhost:${PORT}`);
    console.log(`  WebSocket: ws://localhost:${PORT}/ws/sensors`);
    console.log(`  Database: ${global.dbConnected ? 'MongoDB Atlas' : 'In-Memory'}\n`);
  });
}

start();

module.exports = app;
