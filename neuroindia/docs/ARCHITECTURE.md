# NeuroIndia - Complete Application Architecture

## System Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    NEUROINDIA MOBILE APP                      │
│              (React Native + Expo + Three.js)                │
├─────────────────────────────────────────────────────────────┤
│  3D Landing  │  Dashboard  │  Analysis  │  Yoga Nidra       │
│  Page        │  + Charts   │  Results   │  Sessions          │
│  (Three.js)  │  (Victory)  │  (AI)      │  (Guided)          │
└──────────────────────┬──────────────────────────────────────┘
                       │ REST API / WebSocket
┌──────────────────────┴──────────────────────────────────────┐
│                    BACKEND (Node.js/Express)                  │
├─────────────────────────────────────────────────────────────┤
│  Auth     │  Sensor    │  Analysis  │  Recommendations       │
│  Service  │  Ingestion │  Engine    │  Engine                │
│  (JWT)    │  (CSV/IoT) │  (Python)  │  (Rule + ML)           │
└──────┬──────────┬──────────┬────────────────────────────────┘
       │          │          │
┌──────┴───┐ ┌───┴────┐ ┌──┴──────────────────────────────┐
│ MongoDB  │ │Firebase│ │  AI/ML Engine (Python)            │
│ (Data)   │ │(Auth/  │ │  - TensorFlow (EEG/ECG classify) │
│          │ │Storage)│ │  - Scikit-learn (Anomaly detect)  │
└──────────┘ └────────┘ │  - Custom models (Stress/Sleep)  │
                        └─────────────────────────────────┘
```

## Data Flow

```
Biosensors (EEG/ECG/HR/GSR/Respiration)
    │
    ├─► ESP32 / BLE Wearable ──► App (Real-time via BLE/WebSocket)
    │
    └─► CSV/JSON Upload ──► App (Manual upload)
    │
    ▼
App Frontend (Visualization + Charts)
    │
    ▼
Backend API (Data Processing + Storage)
    │
    ▼
AI/ML Pipeline
    ├─► Stress Classification (EEG Alpha/Beta ratio)
    ├─► Sleep Stage Detection (EEG Delta/Theta)
    ├─► Heart Anomaly Detection (ECG R-R interval)
    ├─► Wellness Score Computation
    └─► Recommendation Generation
    │
    ▼
Results → Dashboard + Alerts + Yoga Nidra Suggestions
```

## Database Schema

### Users Collection
- _id, email, phone, passwordHash
- profile: { name, age, gender, weight, height, conditions[] }
- preferences: { yogaLevel, sessionDuration, alertsEnabled }
- createdAt, updatedAt

### SensorData Collection
- _id, userId, sessionId
- type: "eeg" | "ecg" | "heartRate" | "breathing" | "gsr"
- data: [{ timestamp, values: {} }]
- metadata: { device, sampleRate, duration }
- createdAt

### AnalysisResults Collection
- _id, userId, sessionId
- wellnessScore: 0-100
- stressLevel: "low" | "moderate" | "high" | "critical"
- sleepStage: "awake" | "light" | "deep" | "rem"
- anomalies: [{ type, severity, timestamp, description }]
- recommendations: [{ type, title, description, priority }]
- createdAt

### Sessions Collection
- _id, userId
- type: "yogaNidra" | "meditation" | "pranayama"
- duration, completedAt
- sensorDataIds: []
- preAnalysis, postAnalysis
- createdAt

## API Endpoints

### Auth
- POST /api/auth/register
- POST /api/auth/login
- POST /api/auth/send-otp
- POST /api/auth/verify-otp
- GET  /api/auth/profile
- PUT  /api/auth/profile

### Sensor Data
- POST /api/sensors/upload (CSV/JSON)
- POST /api/sensors/stream (WebSocket init)
- GET  /api/sensors/history/:userId
- GET  /api/sensors/latest/:userId

### Analysis
- POST /api/analysis/run/:sessionId
- GET  /api/analysis/results/:userId
- GET  /api/analysis/wellness-score/:userId
- GET  /api/analysis/history/:userId

### Recommendations
- GET  /api/recommendations/:userId
- GET  /api/recommendations/yoga-nidra/:userId
- GET  /api/recommendations/pranayama/:userId

### Sessions
- POST /api/sessions/start
- PUT  /api/sessions/:id/end
- GET  /api/sessions/history/:userId

## Security
- JWT tokens with refresh mechanism
- bcrypt password hashing
- HTTPS/TLS for all API calls
- AES-256 encryption for stored sensor data
- HIPAA-aware data handling practices
