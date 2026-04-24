# NeuroIndia - Step-by-Step Implementation Guide

## Prerequisites

- Node.js 18+ and npm
- Python 3.10+
- MongoDB (local or Atlas)
- Expo CLI (`npm install -g expo-cli`)
- Android Studio / Xcode (for emulators)

---

## Step 1: Frontend Setup

```bash
cd neuroindia/frontend

# Install dependencies
npm install

# Start the Expo dev server
npx expo start
```

### Testing on Device
- **Android**: Download "Expo Go" from Play Store, scan QR code
- **iOS**: Download "Expo Go" from App Store, scan QR code
- **Emulator**: Press `a` for Android, `i` for iOS in terminal

### Configuring API URL
Edit `src/services/api.js` and set the `BASE_URL`:
- Local development: `http://YOUR_LOCAL_IP:5000/api`
- Production: Your deployed backend URL

---

## Step 2: Backend Setup

```bash
cd neuroindia/backend

# Install dependencies
npm install

# Create .env file from template
cp .env.example .env
# Edit .env with your MongoDB URI and JWT secret

# Start development server
npm run dev
```

The server starts on port 5000 with:
- REST API: `http://localhost:5000/api/`
- WebSocket: `ws://localhost:5000/ws/sensors`
- Health check: `http://localhost:5000/api/health`

### MongoDB Setup
**Option A: Local MongoDB**
```bash
# Install MongoDB Community Edition
# Start mongod service
mongod --dbpath /data/db
```

**Option B: MongoDB Atlas (Cloud)**
1. Create free cluster at mongodb.com/atlas
2. Get connection string
3. Set `MONGODB_URI` in `.env`

---

## Step 3: AI/ML Engine Setup

```bash
cd neuroindia/backend/ai_model

# Create virtual environment
python -m venv venv
source venv/bin/activate  # Linux/Mac
# OR: venv\Scripts\activate  # Windows

# Install dependencies
pip install -r requirements.txt

# Generate sample datasets
python scripts/generate_sample_data.py

# Test the analyzer
python scripts/health_analyzer.py
```

---

## Step 4: Testing the Full Flow

### 1. Start Backend
```bash
cd backend && npm run dev
```

### 2. Start Frontend
```bash
cd frontend && npx expo start
```

### 3. Test Features
1. **Register** a new account
2. **Load sample data** from Data Input screen
3. **View Dashboard** - see real-time metrics and charts
4. **AI Analysis** - run analysis on sample data
5. **Yoga Nidra** - browse personalized sessions
6. **Profile** - manage health profile

---

## Project Structure

```
neuroindia/
├── frontend/                    # React Native + Expo
│   ├── App.js                   # Root component
│   ├── app.json                 # Expo config
│   ├── package.json
│   └── src/
│       ├── context/
│       │   ├── AuthContext.js    # Authentication state
│       │   └── SensorContext.js  # Sensor data state
│       ├── navigation/
│       │   └── RootNavigator.js # Auth + Tab navigation
│       ├── screens/
│       │   ├── LandingScreen.js # 3D animated landing
│       │   ├── LoginScreen.js   # Email + OTP login
│       │   ├── RegisterScreen.js# 2-step registration
│       │   ├── DashboardScreen.js# Real-time metrics
│       │   ├── DataInputScreen.js# Upload/IoT/stream
│       │   ├── AnalysisScreen.js # AI health analysis
│       │   ├── YogaNidraScreen.js# Session library
│       │   ├── HistoryScreen.js  # Progress tracking
│       │   └── ProfileScreen.js  # User settings
│       ├── services/
│       │   └── api.js           # Axios HTTP client
│       └── utils/
│           ├── theme.js         # Design system
│           └── sampleData.js    # Demo data generator
│
├── backend/                     # Node.js + Express
│   ├── package.json
│   ├── .env.example
│   └── src/
│       ├── server.js            # Express + WebSocket
│       ├── middleware/
│       │   └── auth.js          # JWT authentication
│       ├── models/
│       │   ├── User.js          # User schema
│       │   ├── SensorData.js    # Sensor data schema
│       │   ├── Analysis.js      # Analysis results
│       │   └── Session.js       # Yoga sessions
│       ├── routes/
│       │   ├── auth.js          # Auth endpoints
│       │   ├── sensors.js       # Sensor CRUD
│       │   ├── analysis.js      # AI analysis
│       │   ├── recommendations.js# Yoga suggestions
│       │   └── sessions.js      # Session tracking
│       └── services/
│           └── analysisEngine.js# JS analysis engine
│
├── backend/ai_model/            # Python ML Engine
│   ├── requirements.txt
│   └── scripts/
│       ├── health_analyzer.py   # Full ML pipeline
│       └── generate_sample_data.py # Dataset generator
│
└── docs/
    ├── ARCHITECTURE.md          # System architecture
    └── IMPLEMENTATION_GUIDE.md  # This file
```

---

## API Reference

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Email/password login |
| POST | `/api/auth/send-otp` | Send phone OTP |
| POST | `/api/auth/verify-otp` | Verify OTP |
| GET | `/api/auth/profile` | Get user profile |
| PUT | `/api/auth/profile` | Update profile |

### Sensor Data
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/sensors/upload` | Upload CSV/JSON data |
| GET | `/api/sensors/history/me` | Get upload history |
| GET | `/api/sensors/latest/me` | Get latest readings |

### Analysis
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/analysis/run/:sessionId` | Run AI analysis |
| GET | `/api/analysis/results/me` | Get past results |
| GET | `/api/analysis/wellness-score/me` | Current score |

### Recommendations
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/recommendations/me` | Personalized recs |
| GET | `/api/recommendations/yoga-nidra/me` | Yoga sessions |

---

## AI/ML Model Details

### EEG Analysis
- **Method**: Welch's power spectral density estimation
- **Bands**: Delta (0.5-4Hz), Theta (4-8Hz), Alpha (8-13Hz), Beta (13-30Hz), Gamma (30+Hz)
- **Classification**: Alpha/Beta ratio for relaxation, Delta dominance for sleep

### ECG Analysis
- **R-Peak Detection**: Bandpass filter + threshold method
- **HRV Metrics**: SDNN, RMSSD, average RR interval
- **Anomaly Detection**: Premature beats, missed beats, irregular rhythm

### Stress Classification
- **Features**: HR mean/std, GSR mean/trend, breathing rate, alpha/beta ratio
- **Method**: Rule-based (default) + Random Forest (when trained)
- **Anomaly Detection**: Isolation Forest for unusual patterns

### Wellness Score
Weighted composite of:
- Relaxation Index (25%)
- Heart Health (25%)
- Stress Level (25%)
- Breathing Quality (15%)
- Sleep Quality (10%)

---

## Innovation Ideas

1. **Binaural Beat Integration**: Generate personalized binaural beats during Yoga Nidra based on real-time EEG to guide brain into desired frequency state

2. **Predictive Health Alerts**: Use time-series forecasting (LSTM) to predict stress episodes before they happen

3. **Social Wellness**: Anonymous community wellness scores - see how your area/city is doing collectively

4. **AR Yoga Guide**: Use phone camera + ARCore/ARKit to overlay yoga pose corrections

5. **Sleep Architecture Optimization**: Track full night sleep stages and optimize Yoga Nidra timing for maximum delta wave enhancement

6. **Ayurvedic Integration**: Correlate biosensor profiles with Ayurvedic doshas (Vata/Pitta/Kapha) for personalized holistic recommendations

7. **Gamification**: Streak tracking, wellness challenges, badges for consistent practice

8. **Voice-Guided Sessions**: AI-generated Yoga Nidra scripts personalized to user's current neural state

---

## Deployment

### Frontend (Mobile)
```bash
# Build for Android
npx expo build:android

# Build for iOS
npx expo build:ios

# Or use EAS Build (recommended)
npx eas build --platform android
npx eas build --platform ios
```

### Backend
```bash
# Using Docker
docker build -t neuroindia-api .
docker run -p 5000:5000 neuroindia-api

# Or deploy to:
# - AWS EC2 / ECS
# - Google Cloud Run
# - Heroku
# - Railway.app
```

### Database
- **Production**: MongoDB Atlas (free tier available)
- **Backup**: Enable automated backups in Atlas
