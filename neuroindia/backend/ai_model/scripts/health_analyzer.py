"""
NeuroIndia AI Health Analysis Engine
Provides ML-based analysis of EEG, ECG, HR, breathing, and GSR sensor data.
"""

import numpy as np
from scipy import signal
from sklearn.ensemble import RandomForestClassifier, IsolationForest
from sklearn.preprocessing import StandardScaler
import json
import sys


class EEGAnalyzer:
    """Analyze EEG data for brain state classification."""

    BAND_RANGES = {
        'delta': (0.5, 4),
        'theta': (4, 8),
        'alpha': (8, 13),
        'beta': (13, 30),
        'gamma': (30, 100),
    }

    def __init__(self, sample_rate=256):
        self.sample_rate = sample_rate

    def compute_band_power(self, eeg_signal):
        """Compute power spectral density for each frequency band using Welch's method."""
        freqs, psd = signal.welch(eeg_signal, fs=self.sample_rate, nperseg=min(256, len(eeg_signal)))
        band_power = {}

        for band, (low, high) in self.BAND_RANGES.items():
            idx = np.logical_and(freqs >= low, freqs <= high)
            band_power[band] = np.trapz(psd[idx], freqs[idx])

        return band_power

    def classify_brain_state(self, band_power):
        """Classify mental state based on band power ratios."""
        alpha = band_power.get('alpha', 0)
        beta = band_power.get('beta', 0)
        theta = band_power.get('theta', 0)
        delta = band_power.get('delta', 0)

        alpha_beta_ratio = alpha / (beta + 1e-10)
        theta_alpha_ratio = theta / (alpha + 1e-10)

        if delta > alpha and delta > beta:
            state = 'deep_sleep'
            relaxation = 90
        elif theta > beta and theta > alpha:
            state = 'light_sleep'
            relaxation = 75
        elif alpha_beta_ratio > 1.5:
            state = 'relaxed'
            relaxation = 70
        elif alpha_beta_ratio > 1.0:
            state = 'calm_focus'
            relaxation = 55
        elif beta > alpha * 1.5:
            state = 'active_thinking'
            relaxation = 30
        else:
            state = 'alert'
            relaxation = 40

        return {
            'state': state,
            'relaxation_index': relaxation,
            'alpha_beta_ratio': round(alpha_beta_ratio, 3),
            'dominant_band': max(band_power, key=band_power.get),
        }


class ECGAnalyzer:
    """Analyze ECG data for heart health metrics."""

    def __init__(self, sample_rate=360):
        self.sample_rate = sample_rate

    def detect_r_peaks(self, ecg_signal):
        """Detect R-peaks using simple threshold-based approach."""
        # Bandpass filter (5-15 Hz for QRS complex)
        if len(ecg_signal) < 30:
            return np.array([])

        nyquist = self.sample_rate / 2
        low = 5 / nyquist
        high = min(15 / nyquist, 0.99)

        try:
            b, a = signal.butter(3, [low, high], btype='band')
            filtered = signal.filtfilt(b, a, ecg_signal)
        except Exception:
            filtered = ecg_signal

        # Squared signal
        squared = filtered ** 2

        # Moving average
        window_size = int(0.15 * self.sample_rate)
        if window_size < 1:
            window_size = 1
        ma = np.convolve(squared, np.ones(window_size) / window_size, mode='same')

        # Threshold
        threshold = np.mean(ma) + 0.5 * np.std(ma)

        # Find peaks
        peaks, _ = signal.find_peaks(ma, height=threshold, distance=int(0.3 * self.sample_rate))

        return peaks

    def compute_hrv(self, r_peaks):
        """Compute heart rate variability metrics from R-peak locations."""
        if len(r_peaks) < 2:
            return {'avg_hr': 0, 'sdnn': 0, 'rmssd': 0, 'avg_rr': 0}

        rr_intervals = np.diff(r_peaks) / self.sample_rate * 1000  # in ms

        avg_rr = np.mean(rr_intervals)
        avg_hr = 60000 / avg_rr if avg_rr > 0 else 0

        # SDNN - Standard deviation of NN intervals
        sdnn = np.std(rr_intervals)

        # RMSSD - Root mean square of successive differences
        successive_diff = np.diff(rr_intervals)
        rmssd = np.sqrt(np.mean(successive_diff ** 2)) if len(successive_diff) > 0 else 0

        return {
            'avg_hr': round(avg_hr, 1),
            'sdnn': round(sdnn, 2),
            'rmssd': round(rmssd, 2),
            'avg_rr': round(avg_rr, 2),
        }

    def detect_anomalies(self, r_peaks):
        """Detect ECG anomalies (arrhythmia indicators)."""
        anomalies = []

        if len(r_peaks) < 3:
            return anomalies

        rr_intervals = np.diff(r_peaks) / self.sample_rate * 1000
        avg_rr = np.mean(rr_intervals)
        std_rr = np.std(rr_intervals)

        for i, rr in enumerate(rr_intervals):
            # Premature beat detection (RR < 80% of average)
            if rr < avg_rr * 0.8:
                anomalies.append({
                    'type': 'premature_beat',
                    'index': i,
                    'rr_interval': round(rr, 2),
                    'severity': 'warning',
                })

            # Missed beat detection (RR > 150% of average)
            if rr > avg_rr * 1.5:
                anomalies.append({
                    'type': 'missed_beat',
                    'index': i,
                    'rr_interval': round(rr, 2),
                    'severity': 'warning',
                })

        # High variability (potential atrial fibrillation indicator)
        if std_rr > avg_rr * 0.2:
            anomalies.append({
                'type': 'high_variability',
                'severity': 'info',
                'description': 'Irregular heart rhythm detected - may indicate AF',
            })

        return anomalies


class StressClassifier:
    """ML-based stress level classification using multiple sensor inputs."""

    def __init__(self):
        self.scaler = StandardScaler()
        self.classifier = RandomForestClassifier(n_estimators=100, random_state=42)
        self.anomaly_detector = IsolationForest(contamination=0.1, random_state=42)
        self.is_trained = False

    def extract_features(self, sensor_data):
        """Extract features from multi-modal sensor data."""
        features = {}

        if 'heart_rate' in sensor_data:
            hr = np.array(sensor_data['heart_rate'])
            features['hr_mean'] = np.mean(hr)
            features['hr_std'] = np.std(hr)
            features['hr_max'] = np.max(hr)
            features['hr_min'] = np.min(hr)
            features['hr_range'] = np.max(hr) - np.min(hr)

        if 'gsr' in sensor_data:
            gsr = np.array(sensor_data['gsr'])
            features['gsr_mean'] = np.mean(gsr)
            features['gsr_std'] = np.std(gsr)
            features['gsr_max'] = np.max(gsr)
            features['gsr_trend'] = np.polyfit(range(len(gsr)), gsr, 1)[0] if len(gsr) > 1 else 0

        if 'breathing_rate' in sensor_data:
            br = np.array(sensor_data['breathing_rate'])
            features['br_mean'] = np.mean(br)
            features['br_std'] = np.std(br)

        if 'eeg_alpha_beta' in sensor_data:
            ab = sensor_data['eeg_alpha_beta']
            features['alpha_beta_ratio'] = ab

        return features

    def classify_stress(self, features):
        """Rule-based stress classification (used when model is not trained)."""
        score = 50  # baseline

        if 'hr_mean' in features:
            if features['hr_mean'] > 90:
                score += 20
            elif features['hr_mean'] > 80:
                score += 10
            elif features['hr_mean'] < 65:
                score -= 10

        if 'gsr_mean' in features:
            if features['gsr_mean'] > 6:
                score += 25
            elif features['gsr_mean'] > 4:
                score += 10
            elif features['gsr_mean'] < 2:
                score -= 15

        if 'br_mean' in features:
            if features['br_mean'] > 20:
                score += 15
            elif features['br_mean'] < 12:
                score -= 10

        if 'alpha_beta_ratio' in features:
            if features['alpha_beta_ratio'] > 1.5:
                score -= 20
            elif features['alpha_beta_ratio'] < 0.8:
                score += 15

        score = max(0, min(100, score))

        if score >= 75:
            level = 'critical'
        elif score >= 55:
            level = 'high'
        elif score >= 35:
            level = 'moderate'
        else:
            level = 'low'

        return {
            'stress_score': score,
            'stress_level': level,
        }

    def train(self, training_data, labels):
        """Train the stress classifier with labeled data."""
        feature_matrix = []
        for sample in training_data:
            features = self.extract_features(sample)
            feature_matrix.append(list(features.values()))

        X = np.array(feature_matrix)
        X_scaled = self.scaler.fit_transform(X)

        self.classifier.fit(X_scaled, labels)
        self.anomaly_detector.fit(X_scaled)
        self.is_trained = True

    def detect_anomalies_ml(self, features):
        """Detect anomalous patterns using Isolation Forest."""
        if not self.is_trained:
            return []

        feature_vector = np.array(list(features.values())).reshape(1, -1)
        scaled = self.scaler.transform(feature_vector)
        prediction = self.anomaly_detector.predict(scaled)

        if prediction[0] == -1:
            return [{'type': 'anomalous_pattern', 'severity': 'warning',
                     'description': 'Unusual combination of sensor readings detected'}]
        return []


class WellnessScoreComputer:
    """Compute overall wellness score from all analysis results."""

    WEIGHTS = {
        'relaxation': 0.25,
        'heart_health': 0.25,
        'stress': 0.25,
        'breathing': 0.15,
        'sleep_quality': 0.10,
    }

    def compute(self, analysis_results):
        components = {}

        # Relaxation component
        if 'relaxation_index' in analysis_results:
            components['relaxation'] = analysis_results['relaxation_index']

        # Heart health component
        if 'cardiac' in analysis_results:
            cardiac = analysis_results['cardiac']
            hr = cardiac.get('avg_hr', 72)
            hr_score = max(0, 100 - abs(hr - 72) * 2)
            hrv_bonus = min(20, cardiac.get('rmssd', 0) / 2)
            components['heart_health'] = min(100, hr_score + hrv_bonus)

        # Stress component (inverted - lower stress = higher score)
        if 'stress' in analysis_results:
            stress_scores = {'low': 90, 'moderate': 60, 'high': 30, 'critical': 10}
            components['stress'] = stress_scores.get(analysis_results['stress']['stress_level'], 50)

        # Breathing component
        if 'breathing_rate' in analysis_results:
            br = analysis_results['breathing_rate']
            components['breathing'] = max(0, 100 - abs(br - 15) * 5)

        # Sleep quality component
        sleep_scores = {'deep': 95, 'light': 70, 'rem': 80, 'awake': 40}
        if 'sleep_stage' in analysis_results:
            components['sleep_quality'] = sleep_scores.get(analysis_results['sleep_stage'], 50)

        # Weighted average
        total_weight = sum(self.WEIGHTS[k] for k in components if k in self.WEIGHTS)
        if total_weight == 0:
            return 50

        score = sum(components[k] * self.WEIGHTS[k] for k in components if k in self.WEIGHTS) / total_weight
        return round(max(0, min(100, score)))


def generate_recommendations(analysis):
    """Generate personalized recommendations based on analysis results."""
    recs = []

    stress_level = analysis.get('stress', {}).get('stress_level', 'moderate')
    relaxation = analysis.get('relaxation_index', 50)
    hr = analysis.get('cardiac', {}).get('avg_hr', 72)

    if stress_level in ('high', 'critical'):
        recs.append({
            'type': 'yogaNidra',
            'title': 'Immediate Stress Relief - Yoga Nidra',
            'description': 'Your biosensors indicate elevated stress. A 20-min Yoga Nidra session targets the HPA axis, reducing cortisol production and shifting brain activity from beta to alpha-theta range.',
            'priority': 'high',
            'duration': 20,
            'evidence': 'Studies show Yoga Nidra reduces cortisol by 22% and increases GABA by 27%',
        })

    if relaxation < 40:
        recs.append({
            'type': 'pranayama',
            'title': 'Nadi Shodhana - Neural Balance',
            'description': 'Your EEG shows low alpha activity. Alternate nostril breathing activates both brain hemispheres and increases alpha wave production.',
            'priority': 'high',
            'duration': 10,
        })

    if hr > 85:
        recs.append({
            'type': 'meditation',
            'title': 'Heart Rate Reduction Protocol',
            'description': f'Your heart rate ({hr} BPM) is above optimal resting range. Slow coherent breathing at 5.5 breaths/min activates the vagus nerve for natural HR reduction.',
            'priority': 'high',
            'duration': 15,
        })

    if stress_level == 'moderate':
        recs.append({
            'type': 'yogaNidra',
            'title': 'Preventive Yoga Nidra Session',
            'description': 'Maintain your current balance and prevent stress escalation with a regular Yoga Nidra practice.',
            'priority': 'medium',
            'duration': 20,
        })

    recs.append({
        'type': 'yogaNidra',
        'title': 'Sleep Optimization Yoga Nidra',
        'description': 'Evening session designed to increase delta wave activity and improve sleep architecture.',
        'priority': 'low',
        'duration': 25,
    })

    return recs


def analyze_full(data):
    """
    Main analysis pipeline. Accepts sensor data dict, returns complete analysis.

    Input format:
    {
        "eeg": [float array],
        "ecg": [float array],
        "heart_rate": [float array],
        "breathing_rate": [float array],
        "gsr": [float array],
        "sample_rates": {"eeg": 256, "ecg": 360}
    }
    """
    results = {}

    # EEG Analysis
    if 'eeg' in data and len(data['eeg']) > 0:
        eeg_analyzer = EEGAnalyzer(data.get('sample_rates', {}).get('eeg', 256))
        band_power = eeg_analyzer.compute_band_power(np.array(data['eeg']))
        brain_state = eeg_analyzer.classify_brain_state(band_power)
        results['band_power'] = {k: round(v, 4) for k, v in band_power.items()}
        results['brain_state'] = brain_state
        results['relaxation_index'] = brain_state['relaxation_index']
        results['sleep_stage'] = {
            'deep_sleep': 'deep', 'light_sleep': 'light', 'relaxed': 'awake',
            'calm_focus': 'awake', 'active_thinking': 'awake', 'alert': 'awake',
        }.get(brain_state['state'], 'awake')

    # ECG Analysis
    ecg_anomalies = []
    if 'ecg' in data and len(data['ecg']) > 0:
        ecg_analyzer = ECGAnalyzer(data.get('sample_rates', {}).get('ecg', 360))
        r_peaks = ecg_analyzer.detect_r_peaks(np.array(data['ecg']))
        hrv_metrics = ecg_analyzer.compute_hrv(r_peaks)
        ecg_anomalies = ecg_analyzer.detect_anomalies(r_peaks)
        results['cardiac'] = hrv_metrics
        results['ecg_anomalies'] = ecg_anomalies

    # Stress Classification
    stress_classifier = StressClassifier()
    sensor_features = {}
    if 'heart_rate' in data:
        sensor_features['heart_rate'] = data['heart_rate']
    if 'gsr' in data:
        sensor_features['gsr'] = data['gsr']
    if 'breathing_rate' in data:
        sensor_features['breathing_rate'] = data['breathing_rate']
    if 'band_power' in results:
        alpha = results['band_power'].get('alpha', 0)
        beta = results['band_power'].get('beta', 0)
        sensor_features['eeg_alpha_beta'] = alpha / (beta + 1e-10)

    features = stress_classifier.extract_features(sensor_features)
    results['stress'] = stress_classifier.classify_stress(features)

    # Breathing rate average
    if 'breathing_rate' in data and len(data['breathing_rate']) > 0:
        results['breathing_rate'] = round(np.mean(data['breathing_rate']), 1)

    # Wellness Score
    wellness_computer = WellnessScoreComputer()
    results['wellness_score'] = wellness_computer.compute(results)

    # Anomalies
    all_anomalies = ecg_anomalies
    if results.get('cardiac', {}).get('avg_hr', 0) > 100:
        all_anomalies.append({'type': 'tachycardia', 'severity': 'warning',
                              'description': f"Heart rate {results['cardiac']['avg_hr']} BPM exceeds normal range"})
    results['anomalies'] = all_anomalies

    # Recommendations
    results['recommendations'] = generate_recommendations(results)

    return results


# CLI interface for integration with Node.js backend
if __name__ == '__main__':
    if len(sys.argv) > 1:
        input_file = sys.argv[1]
        with open(input_file, 'r') as f:
            data = json.load(f)
        results = analyze_full(data)
        print(json.dumps(results, indent=2))
    else:
        # Demo with sample data
        sample = {
            'eeg': (np.sin(np.linspace(0, 10 * np.pi, 2560)) * 30 +
                    np.sin(np.linspace(0, 80 * np.pi, 2560)) * 10).tolist(),
            'ecg': (np.sin(np.linspace(0, 24 * np.pi, 10800)) * 0.5).tolist(),
            'heart_rate': (70 + np.random.randn(120) * 5).tolist(),
            'breathing_rate': (15 + np.random.randn(120) * 2).tolist(),
            'gsr': (3.5 + np.random.randn(120) * 1).tolist(),
            'sample_rates': {'eeg': 256, 'ecg': 360},
        }

        results = analyze_full(sample)
        print(json.dumps(results, indent=2))
