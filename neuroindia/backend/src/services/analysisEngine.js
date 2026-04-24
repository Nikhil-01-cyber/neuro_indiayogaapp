// Server-side analysis engine (JavaScript version)
// For production, call the Python ML service via HTTP or child_process

function runHealthAnalysis(sensorDataArray) {
  const dataByType = {};
  sensorDataArray.forEach((sd) => {
    dataByType[sd.type] = sd;
  });

  const result = {
    wellnessScore: 70,
    stressLevel: 'moderate',
    relaxationIndex: 50,
    sleepStage: 'awake',
    brainState: {},
    cardiac: {},
    oxygen: {},
    activity: {},
    sleepAnalysis: {},
    anomalies: [],
    recommendations: [],
    dailyTips: [],
  };

  // ── EEG Analysis ─────────────────────────────────────
  if (dataByType.eeg) {
    const eegData = dataByType.eeg;
    const bandPower = computeBandPower(eegData.data);

    result.brainState = {
      dominantBand: getDominantBand(bandPower),
      ...bandPower,
      alphaBetaRatio: bandPower.alphaPower / (bandPower.betaPower || 1),
    };

    result.relaxationIndex = Math.min(100, Math.round(result.brainState.alphaBetaRatio * 30));

    if (bandPower.deltaPower > bandPower.alphaPower && bandPower.deltaPower > bandPower.betaPower) {
      result.sleepStage = 'deep';
    } else if (bandPower.thetaPower > bandPower.betaPower) {
      result.sleepStage = 'light';
    } else {
      result.sleepStage = 'awake';
    }
  }

  // ── Heart Rate Analysis ──────────────────────────────
  if (dataByType.heartRate) {
    const hrValues = dataByType.heartRate.data
      .map((d) => d.values?.bpm || d.values?.value || 0)
      .filter(Boolean);

    if (hrValues.length > 0) {
      const avgHR = hrValues.reduce((a, b) => a + b, 0) / hrValues.length;
      const hrVariances = hrValues.map((v) => (v - avgHR) ** 2);
      const hrv = Math.sqrt(hrVariances.reduce((a, b) => a + b, 0) / hrVariances.length);

      result.cardiac = {
        avgHeartRate: Math.round(avgHR),
        heartRateVariability: Math.round(hrv * 100) / 100,
        anomaliesDetected: avgHR > 100 || avgHR < 50,
      };

      if (avgHR > 100) {
        result.anomalies.push({
          type: 'heartRate',
          severity: avgHR > 120 ? 'critical' : 'warning',
          description: `Elevated heart rate detected: ${Math.round(avgHR)} BPM`,
          value: Math.round(avgHR),
          threshold: 100,
        });
      }

      if (avgHR < 50) {
        result.anomalies.push({
          type: 'heartRate',
          severity: 'warning',
          description: `Low heart rate detected: ${Math.round(avgHR)} BPM`,
          value: Math.round(avgHR),
          threshold: 50,
        });
      }
    }
  }

  // ── ECG Analysis ─────────────────────────────────────
  if (dataByType.ecg) {
    const ecgValues = dataByType.ecg.data.map((d) => d.values?.value || 0);
    if (ecgValues.length > 0) {
      const threshold = Math.max(...ecgValues) * 0.6;
      let rPeaks = 0;
      for (let i = 1; i < ecgValues.length - 1; i++) {
        if (ecgValues[i] > threshold && ecgValues[i] > ecgValues[i - 1] && ecgValues[i] > ecgValues[i + 1]) {
          rPeaks++;
        }
      }

      if (result.cardiac.avgHeartRate === undefined) {
        const duration = dataByType.ecg.metadata?.duration || 30;
        result.cardiac.avgHeartRate = Math.round((rPeaks / duration) * 60);
      }

      result.cardiac.avgRRInterval = rPeaks > 1
        ? Math.round((dataByType.ecg.metadata?.duration || 30) / rPeaks * 1000)
        : null;
    }
  }

  // ── SpO2 Analysis ────────────────────────────────────
  if (dataByType.spo2) {
    const spo2Values = dataByType.spo2.data
      .map((d) => d.values?.spo2 || d.values?.value || 0)
      .filter(Boolean);

    if (spo2Values.length > 0) {
      const avgSpO2 = Math.round(spo2Values.reduce((a, b) => a + b, 0) / spo2Values.length);
      const minSpO2 = Math.min(...spo2Values);
      const maxSpO2 = Math.max(...spo2Values);

      // Check trend: compare first half vs second half
      const half = Math.floor(spo2Values.length / 2);
      const firstHalfAvg = spo2Values.slice(0, half).reduce((a, b) => a + b, 0) / half;
      const secondHalfAvg = spo2Values.slice(half).reduce((a, b) => a + b, 0) / (spo2Values.length - half);
      let trend = 'stable';
      if (secondHalfAvg - firstHalfAvg > 1) trend = 'improving';
      else if (firstHalfAvg - secondHalfAvg > 1) trend = 'declining';

      result.oxygen = {
        avgSpO2,
        minSpO2: Math.round(minSpO2),
        maxSpO2: Math.round(maxSpO2),
        belowThreshold: minSpO2 < 94,
        trend,
      };

      // Anomaly detection
      if (minSpO2 < 90) {
        result.anomalies.push({
          type: 'spo2',
          severity: 'critical',
          description: `Critically low blood oxygen detected: ${Math.round(minSpO2)}%. Seek medical attention if persistent.`,
          value: Math.round(minSpO2),
          threshold: 90,
        });
      } else if (minSpO2 < 94) {
        result.anomalies.push({
          type: 'spo2',
          severity: 'warning',
          description: `Blood oxygen dropped below normal: ${Math.round(minSpO2)}%. Practice deep breathing.`,
          value: Math.round(minSpO2),
          threshold: 94,
        });
      }
    }
  }

  // ── Steps / Activity Analysis ────────────────────────
  if (dataByType.steps) {
    const stepValues = dataByType.steps.data
      .map((d) => d.values?.stepCount || d.values?.value || 0);
    const totalSteps = stepValues.length > 0 ? Math.max(...stepValues) : 0;
    const dailyGoal = 10000;

    // Rough calorie estimate: 0.04 cal per step (average)
    const caloriesEstimate = Math.round(totalSteps * 0.04);
    // Rough active minutes: ~100 steps per minute of walking
    const activeMinutes = Math.round(totalSteps / 100);

    result.activity = {
      totalSteps,
      dailyGoalMet: totalSteps >= dailyGoal,
      caloriesEstimate,
      activeMinutes,
    };

    if (totalSteps < 3000) {
      result.anomalies.push({
        type: 'activity',
        severity: 'info',
        description: `Low activity today: ${totalSteps} steps. Try a short walk or yoga session.`,
        value: totalSteps,
        threshold: 3000,
      });
    }
  }

  // ── Sleep Analysis ───────────────────────────────────
  if (dataByType.sleep) {
    const sleepData = dataByType.sleep.data;
    let deepMin = 0, lightMin = 0, remMin = 0, awakeMin = 0;

    sleepData.forEach((d) => {
      const stage = d.values?.stage || d.values?.sleepStage;
      const dur = d.values?.durationMin || d.values?.duration || 5; // default 5min segments
      if (stage === 'deep') deepMin += dur;
      else if (stage === 'light') lightMin += dur;
      else if (stage === 'rem') remMin += dur;
      else awakeMin += dur;
    });

    const totalDuration = deepMin + lightMin + remMin + awakeMin;
    const sleepTime = deepMin + lightMin + remMin; // exclude awake

    // Sleep score calculation
    let sleepScore = 50;
    if (sleepTime >= 420) sleepScore += 20; // 7+ hours
    else if (sleepTime >= 360) sleepScore += 10; // 6+ hours
    if (deepMin >= 60) sleepScore += 15; // 1+ hour deep
    else if (deepMin >= 30) sleepScore += 8;
    if (remMin >= 60) sleepScore += 10;
    if (awakeMin < 30) sleepScore += 5;
    sleepScore = Math.min(100, Math.max(0, sleepScore));

    let sleepQuality = 'poor';
    if (sleepScore >= 80) sleepQuality = 'excellent';
    else if (sleepScore >= 60) sleepQuality = 'good';
    else if (sleepScore >= 40) sleepQuality = 'fair';

    result.sleepAnalysis = {
      totalDuration,
      deepSleepMin: deepMin,
      lightSleepMin: lightMin,
      remSleepMin: remMin,
      awakeMin,
      sleepQuality,
      sleepScore,
    };

    if (sleepTime < 300) { // less than 5 hours
      result.anomalies.push({
        type: 'sleep',
        severity: 'warning',
        description: `Insufficient sleep: ${Math.round(sleepTime / 60)}h ${sleepTime % 60}m. Aim for 7-8 hours.`,
        value: sleepTime,
        threshold: 420,
      });
    }
  }

  // ── Temperature Analysis ──────────────────────────────
  if (dataByType.temperature) {
    const tempValues = dataByType.temperature.data
      .map((d) => d.values?.celsius || d.values?.value || 0)
      .filter(Boolean);

    if (tempValues.length > 0) {
      const avgTemp = tempValues.reduce((a, b) => a + b, 0) / tempValues.length;
      const current = tempValues[tempValues.length - 1];

      result.temperature = {
        current: Math.round(current * 10) / 10,
        average: Math.round(avgTemp * 10) / 10,
        elevated: avgTemp > 37.5,
      };

      if (avgTemp > 38.5) {
        result.anomalies.push({
          type: 'temperature',
          severity: 'warning',
          description: `Elevated body temperature: ${Math.round(avgTemp * 10) / 10}°C. Monitor closely.`,
          value: Math.round(avgTemp * 10) / 10,
          threshold: 38.5,
        });
      }
    }
  }

  // ── GSR / Stress Analysis (Multi-modal) ──────────────
  let stressInputs = [];

  if (dataByType.gsr) {
    const gsrValues = dataByType.gsr.data
      .map((d) => d.values?.microSiemens || d.values?.value || 0)
      .filter(Boolean);

    if (gsrValues.length > 0) {
      const avgGSR = gsrValues.reduce((a, b) => a + b, 0) / gsrValues.length;
      const gsrStress = avgGSR > 6 ? 80 : avgGSR > 3.5 ? 55 : 25;
      stressInputs.push(gsrStress);

      if (avgGSR > 8) {
        result.anomalies.push({
          type: 'gsr',
          severity: 'warning',
          description: 'Very high skin conductance indicating acute stress response',
          value: Math.round(avgGSR * 100) / 100,
          threshold: 8,
        });
      }
    }
  }

  // Device-reported stress
  if (dataByType.stress) {
    const stressValues = dataByType.stress.data
      .map((d) => d.values?.stressScore || d.values?.value || 0)
      .filter(Boolean);
    if (stressValues.length > 0) {
      const avgStress = stressValues.reduce((a, b) => a + b, 0) / stressValues.length;
      stressInputs.push(avgStress);
    }
  }

  // HRV-based stress estimation
  if (result.cardiac.heartRateVariability !== undefined) {
    const hrv = result.cardiac.heartRateVariability;
    // Low HRV = high stress, High HRV = low stress
    const hrvStress = hrv < 10 ? 80 : hrv < 30 ? 55 : 25;
    stressInputs.push(hrvStress);
  }

  // Heart rate contribution to stress
  if (result.cardiac.avgHeartRate) {
    const hr = result.cardiac.avgHeartRate;
    const hrStress = hr > 95 ? 75 : hr > 80 ? 50 : 25;
    stressInputs.push(hrStress);
  }

  // Aggregate stress from all inputs
  if (stressInputs.length > 0) {
    const avgStressScore = stressInputs.reduce((a, b) => a + b, 0) / stressInputs.length;
    if (avgStressScore > 70) result.stressLevel = 'high';
    else if (avgStressScore > 45) result.stressLevel = 'moderate';
    else result.stressLevel = 'low';
  }

  // ── Fatigue Detection (Multi-signal) ──────────────────
  {
    const fatigueFactors = [];
    let fatigueScore = 30; // baseline

    // Poor sleep = high fatigue
    if (result.sleepAnalysis?.sleepScore) {
      if (result.sleepAnalysis.sleepScore < 40) { fatigueScore += 30; fatigueFactors.push('Poor sleep quality'); }
      else if (result.sleepAnalysis.sleepScore < 60) { fatigueScore += 15; fatigueFactors.push('Below-average sleep'); }
      else fatigueScore -= 10;
    }

    // High stress = fatigue contributor
    if (result.stressLevel === 'high') { fatigueScore += 20; fatigueFactors.push('High stress levels'); }
    else if (result.stressLevel === 'moderate') { fatigueScore += 10; }

    // Low HRV = fatigue indicator
    if (result.cardiac.heartRateVariability !== undefined && result.cardiac.heartRateVariability < 15) {
      fatigueScore += 15; fatigueFactors.push('Low heart rate variability');
    }

    // Low activity = sedentary fatigue
    if (result.activity?.totalSteps !== undefined && result.activity.totalSteps < 2000) {
      fatigueScore += 10; fatigueFactors.push('Very low physical activity');
    }

    // Elevated temperature = physical strain
    if (result.temperature?.elevated) {
      fatigueScore += 10; fatigueFactors.push('Elevated body temperature');
    }

    // Low SpO2 = oxygen deprivation fatigue
    if (result.oxygen?.avgSpO2 && result.oxygen.avgSpO2 < 95) {
      fatigueScore += 10; fatigueFactors.push('Below-normal blood oxygen');
    }

    fatigueScore = Math.max(0, Math.min(100, fatigueScore));
    let fatigueLevel = 'low';
    if (fatigueScore >= 65) fatigueLevel = 'high';
    else if (fatigueScore >= 40) fatigueLevel = 'moderate';

    result.fatigue = { level: fatigueLevel, score: fatigueScore, factors: fatigueFactors };
  }

  // ── Compute Wellness Score ───────────────────────────
  let scoreComponents = [];
  let totalWeight = 0;

  if (result.relaxationIndex) {
    scoreComponents.push(result.relaxationIndex * 0.20);
    totalWeight += 0.20;
  }

  if (result.cardiac.avgHeartRate) {
    const hrScore = Math.max(0, 100 - Math.abs(result.cardiac.avgHeartRate - 72) * 2);
    scoreComponents.push(hrScore * 0.20);
    totalWeight += 0.20;
  }

  const stressScores = { low: 90, moderate: 60, high: 30, critical: 10 };
  scoreComponents.push((stressScores[result.stressLevel] || 60) * 0.20);
  totalWeight += 0.20;

  if (dataByType.breathing) {
    const breathValues = dataByType.breathing.data.map((d) => d.values?.breathsPerMin || d.values?.value || 0).filter(Boolean);
    if (breathValues.length > 0) {
      const avgBreath = breathValues.reduce((a, b) => a + b, 0) / breathValues.length;
      const breathScore = Math.max(0, 100 - Math.abs(avgBreath - 15) * 5);
      scoreComponents.push(breathScore * 0.10);
      totalWeight += 0.10;
    }
  }

  if (result.oxygen.avgSpO2) {
    const spo2Score = result.oxygen.avgSpO2 >= 96 ? 95 : result.oxygen.avgSpO2 >= 94 ? 75 : 40;
    scoreComponents.push(spo2Score * 0.15);
    totalWeight += 0.15;
  }

  if (result.sleepAnalysis.sleepScore) {
    scoreComponents.push(result.sleepAnalysis.sleepScore * 0.10);
    totalWeight += 0.10;
  }

  if (result.activity.totalSteps !== undefined) {
    const stepScore = Math.min(100, (result.activity.totalSteps / 10000) * 100);
    scoreComponents.push(stepScore * 0.05);
    totalWeight += 0.05;
  }

  if (scoreComponents.length > 0 && totalWeight > 0) {
    result.wellnessScore = Math.round(
      Math.max(0, Math.min(100, scoreComponents.reduce((a, b) => a + b, 0) / totalWeight))
    );
  }

  // ── Generate Recommendations & Daily Tips ────────────
  result.recommendations = generateRecommendations(result);
  result.dailyTips = generateDailyTips(result);

  return result;
}

function computeBandPower(data) {
  const values = data.map((d) => {
    if (d.values?.alpha !== undefined) {
      return { delta: d.values.delta, theta: d.values.theta, alpha: d.values.alpha, beta: d.values.beta, gamma: d.values.gamma };
    }
    return null;
  }).filter(Boolean);

  if (values.length === 0) {
    return { deltaPower: 30, thetaPower: 20, alphaPower: 35, betaPower: 25, gammaPower: 10 };
  }

  const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;

  return {
    deltaPower: Math.round(avg(values.map((v) => Math.abs(v.delta || 0)))),
    thetaPower: Math.round(avg(values.map((v) => Math.abs(v.theta || 0)))),
    alphaPower: Math.round(avg(values.map((v) => Math.abs(v.alpha || 0)))),
    betaPower: Math.round(avg(values.map((v) => Math.abs(v.beta || 0)))),
    gammaPower: Math.round(avg(values.map((v) => Math.abs(v.gamma || 0)))),
  };
}

function getDominantBand(bandPower) {
  const bands = { delta: bandPower.deltaPower, theta: bandPower.thetaPower, alpha: bandPower.alphaPower, beta: bandPower.betaPower, gamma: bandPower.gammaPower };
  return Object.entries(bands).sort((a, b) => b[1] - a[1])[0][0];
}

function generateRecommendations(analysis) {
  const recs = [];

  // ── Stress-based recommendations ─────────────────────
  if (analysis.stressLevel === 'high' || analysis.stressLevel === 'critical') {
    recs.push({
      type: 'alert',
      title: 'High Stress Detected',
      description: 'Your stress indicators are elevated across multiple signals. Immediate relaxation recommended.',
      priority: 'high',
      duration: 0,
    });
    recs.push({
      type: 'yogaNidra',
      title: 'Urgent: Stress Relief Yoga Nidra',
      description: 'A 20-minute Yoga Nidra session can reduce cortisol by up to 50% and activate your rest-and-digest system.',
      priority: 'high',
      duration: 20,
    });
    recs.push({
      type: 'pranayama',
      title: 'Bhramari Pranayama (Humming Bee)',
      description: 'Stimulates the vagus nerve and produces nitric oxide in the nasal sinuses, promoting calm.',
      priority: 'high',
      duration: 8,
    });
  }

  if (analysis.stressLevel === 'moderate') {
    recs.push({
      type: 'yogaNidra',
      title: 'Balancing Yoga Nidra',
      description: 'A gentle session to maintain your current state and prevent stress escalation.',
      priority: 'medium',
      duration: 20,
    });
  }

  // ── SpO2-based recommendations ───────────────────────
  if (analysis.oxygen?.belowThreshold) {
    recs.push({
      type: 'alert',
      title: 'Low Blood Oxygen Alert',
      description: `Your SpO2 dropped to ${analysis.oxygen.minSpO2}%. Practice deep diaphragmatic breathing. Consult a doctor if persistent.`,
      priority: 'high',
      duration: 0,
    });
    recs.push({
      type: 'pranayama',
      title: 'Kapalabhati for Oxygen Boost',
      description: 'Skull-shining breath rapidly increases blood oxygen levels and clears stale air from lungs.',
      priority: 'high',
      duration: 5,
    });
  }

  // ── Heart-based recommendations ──────────────────────
  if (analysis.cardiac?.avgHeartRate > 85) {
    recs.push({
      type: 'meditation',
      title: 'Heart Coherence Meditation',
      description: 'Focus breathing at 5-6 breaths per minute to activate the vagus nerve and naturally reduce heart rate.',
      priority: 'high',
      duration: 15,
    });
  }

  // ── Relaxation recommendations ───────────────────────
  if (analysis.relaxationIndex < 50) {
    recs.push({
      type: 'pranayama',
      title: 'Nadi Shodhana for Brain Balance',
      description: 'Alternate nostril breathing to balance left and right brain hemispheres and increase alpha waves.',
      priority: 'medium',
      duration: 10,
    });
  }

  // ── Sleep-based recommendations ──────────────────────
  if (analysis.sleepAnalysis?.sleepQuality === 'poor' || analysis.sleepAnalysis?.sleepQuality === 'fair') {
    recs.push({
      type: 'yogaNidra',
      title: 'Deep Sleep Preparation',
      description: 'Your sleep quality needs improvement. This theta-wave entrainment session helps transition into deep restorative sleep.',
      priority: 'high',
      duration: 25,
    });
  }

  // ── Activity-based recommendations ───────────────────
  if (analysis.activity?.totalSteps !== undefined && analysis.activity.totalSteps < 5000) {
    recs.push({
      type: 'lifestyle',
      title: 'Increase Daily Movement',
      description: `You've taken ${analysis.activity.totalSteps} steps today. Try a 20-minute walk or gentle yoga flow to reach your goal.`,
      priority: 'medium',
      duration: 20,
    });
  }

  // ── Fatigue-based recommendations ─────────────────────
  if (analysis.fatigue?.level === 'high') {
    recs.push({
      type: 'alert',
      title: 'High Fatigue Detected',
      description: `Fatigue score: ${analysis.fatigue.score}/100. ${analysis.fatigue.factors.join(', ')}. Rest is recommended.`,
      priority: 'high',
      duration: 0,
    });
    recs.push({
      type: 'yogaNidra',
      title: 'Restorative Yoga Nidra',
      description: 'A deep relaxation session to combat fatigue and restore energy levels.',
      priority: 'high',
      duration: 20,
    });
  }

  // ── Temperature-based recommendations ────────────────
  if (analysis.temperature?.elevated) {
    recs.push({
      type: 'lifestyle',
      title: 'Body Temperature Elevated',
      description: `Temperature: ${analysis.temperature.current}°C. Stay hydrated and rest. Consult a doctor if symptoms persist.`,
      priority: 'high',
      duration: 0,
    });
  }

  // Always suggest evening practice
  recs.push({
    type: 'yogaNidra',
    title: 'Evening Wind-Down',
    description: 'Prepare for deep restorative sleep with theta wave entrainment and body scan relaxation.',
    priority: 'low',
    duration: 25,
  });

  return recs;
}

function generateDailyTips(analysis) {
  const tips = [];

  // Contextual tips based on current health state
  if (analysis.stressLevel === 'high') {
    tips.push('Take 5 deep breaths every hour to reduce cortisol and calm your nervous system.');
    tips.push('Avoid caffeine after 2 PM — it amplifies stress hormones and disrupts sleep.');
  }

  if (analysis.oxygen?.avgSpO2 && analysis.oxygen.avgSpO2 < 96) {
    tips.push('Practice belly breathing: inhale for 4s, hold 4s, exhale for 6s. This maximizes oxygen absorption.');
  }

  if (analysis.cardiac?.avgHeartRate > 80) {
    tips.push('Splash cold water on your face to trigger the dive reflex and instantly lower heart rate.');
  }

  if (analysis.activity?.totalSteps < 5000) {
    tips.push('A 10-minute walk after meals improves digestion and blood sugar regulation.');
  }

  if (analysis.sleepAnalysis?.deepSleepMin < 45) {
    tips.push('Avoid screens 1 hour before bed. Blue light suppresses melatonin and reduces deep sleep.');
  }

  if (analysis.fatigue?.level === 'high') {
    tips.push('Take a 20-minute power nap between 1-3 PM to restore alertness without disrupting night sleep.');
  }

  if (analysis.temperature?.elevated) {
    tips.push('Drink plenty of fluids and avoid strenuous activity. Monitor your temperature every few hours.');
  }

  // General wellness tips
  tips.push('Drink warm water with lemon in the morning to kickstart metabolism and hydration.');
  tips.push('Practice gratitude for 2 minutes before sleep — it activates the parasympathetic system.');

  return tips.slice(0, 5); // Max 5 tips per analysis
}

module.exports = { runHealthAnalysis };
