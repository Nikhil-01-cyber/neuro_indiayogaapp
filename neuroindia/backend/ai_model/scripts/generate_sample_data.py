"""
Generate realistic sample biosensor datasets for NeuroIndia testing.
Creates CSV and JSON sample files for EEG, ECG, HR, Breathing, and GSR.
"""

import numpy as np
import json
import csv
import os

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), '..', 'data')


def generate_eeg_data(duration_sec=30, sample_rate=256, state='relaxed'):
    """Generate synthetic EEG data with realistic frequency band characteristics."""
    t = np.linspace(0, duration_sec, duration_sec * sample_rate)
    data = np.zeros_like(t)

    band_configs = {
        'relaxed': {'delta': (2, 20), 'theta': (6, 15), 'alpha': (10, 40), 'beta': (20, 10), 'gamma': (50, 5)},
        'stressed': {'delta': (2, 10), 'theta': (6, 8), 'alpha': (10, 15), 'beta': (20, 35), 'gamma': (50, 15)},
        'sleeping': {'delta': (2, 50), 'theta': (6, 25), 'alpha': (10, 10), 'beta': (20, 5), 'gamma': (50, 2)},
        'meditating': {'delta': (2, 15), 'theta': (6, 35), 'alpha': (10, 45), 'beta': (20, 8), 'gamma': (50, 3)},
    }

    config = band_configs.get(state, band_configs['relaxed'])

    for band, (freq, amplitude) in config.items():
        data += amplitude * np.sin(2 * np.pi * freq * t + np.random.rand() * 2 * np.pi)

    # Add realistic noise
    data += np.random.randn(len(t)) * 5

    # Create per-sample band power estimates (simplified)
    records = []
    for i in range(0, len(t), sample_rate):  # One record per second
        segment = data[i:i + sample_rate]
        if len(segment) < sample_rate:
            break
        records.append({
            'timestamp': round(t[i], 3),
            'delta': round(float(np.std(segment[(t[i:i + sample_rate] if len(t[i:i + sample_rate]) == sample_rate else t[:sample_rate]) < 4])) if False else float(config['delta'][1] + np.random.randn() * 3), 2),
            'theta': round(float(config['theta'][1] + np.random.randn() * 3), 2),
            'alpha': round(float(config['alpha'][1] + np.random.randn() * 5), 2),
            'beta': round(float(config['beta'][1] + np.random.randn() * 3), 2),
            'gamma': round(float(config['gamma'][1] + np.random.randn() * 2), 2),
            'raw': round(float(np.mean(segment)), 4),
        })

    return {
        'type': 'eeg',
        'sample_rate': sample_rate,
        'duration': duration_sec,
        'state': state,
        'data': records,
        'raw_signal': data.tolist(),
    }


def generate_ecg_data(duration_sec=30, heart_rate=72, sample_rate=360):
    """Generate synthetic ECG signal with PQRST morphology."""
    t = np.linspace(0, duration_sec, duration_sec * sample_rate)
    beat_interval = 60 / heart_rate
    data = np.zeros_like(t)

    for beat_start in np.arange(0, duration_sec, beat_interval):
        for i, ti in enumerate(t):
            phase = ti - beat_start
            if 0 <= phase < beat_interval:
                p = phase / beat_interval
                # P wave
                if 0 < p < 0.05:
                    data[i] += 0.15 * np.sin(p / 0.05 * np.pi)
                # QRS complex
                elif 0.08 < p < 0.09:
                    data[i] -= 0.15  # Q
                elif 0.09 < p < 0.11:
                    data[i] += 1.2 * np.sin((p - 0.09) / 0.02 * np.pi)  # R
                elif 0.11 < p < 0.13:
                    data[i] -= 0.2  # S
                # T wave
                elif 0.25 < p < 0.38:
                    data[i] += 0.25 * np.sin((p - 0.25) / 0.13 * np.pi)

    # Add noise
    data += np.random.randn(len(t)) * 0.03

    # Add HR variability
    rr_intervals = []
    current = 0
    while current < duration_sec:
        rr = beat_interval + np.random.randn() * 0.03
        rr_intervals.append(round(rr * 1000, 2))  # in ms
        current += rr

    return {
        'type': 'ecg',
        'sample_rate': sample_rate,
        'duration': duration_sec,
        'heart_rate': heart_rate,
        'rr_intervals': rr_intervals,
        'data': [{'timestamp': round(t[i], 4), 'value': round(float(data[i]), 6)}
                 for i in range(0, len(t), 4)],  # Downsample 4x for storage
        'raw_signal': data.tolist(),
    }


def generate_heart_rate_data(duration_min=10, base_hr=72, scenario='normal'):
    """Generate heart rate time series."""
    points = duration_min * 12  # One reading every 5 seconds
    t = np.linspace(0, duration_min * 60, points)

    if scenario == 'normal':
        hr = base_hr + np.cumsum(np.random.randn(points) * 0.5)
        hr = np.clip(hr, 55, 100)
    elif scenario == 'stress':
        hr = base_hr + 15 + np.cumsum(np.random.randn(points) * 0.8)
        hr = np.clip(hr, 70, 120)
    elif scenario == 'relaxation':
        hr = base_hr - 5 + np.cumsum(np.random.randn(points) * 0.3)
        hr = np.clip(hr, 50, 80)
    elif scenario == 'yoga_nidra':
        # Gradual decrease during practice
        decline = np.linspace(0, -15, points)
        hr = base_hr + decline + np.random.randn(points) * 1.5
        hr = np.clip(hr, 50, 85)
    else:
        hr = base_hr + np.random.randn(points) * 3

    return {
        'type': 'heartRate',
        'duration_min': duration_min,
        'scenario': scenario,
        'data': [{'timestamp': round(float(t[i]), 1), 'bpm': round(float(hr[i]), 1)}
                 for i in range(points)],
        'summary': {
            'mean': round(float(np.mean(hr)), 1),
            'min': round(float(np.min(hr)), 1),
            'max': round(float(np.max(hr)), 1),
            'std': round(float(np.std(hr)), 2),
        },
    }


def generate_breathing_data(duration_min=10, base_rate=15):
    """Generate breathing rate time series."""
    points = duration_min * 12
    t = np.linspace(0, duration_min * 60, points)

    rate = base_rate + np.cumsum(np.random.randn(points) * 0.2)
    rate = np.clip(rate, 8, 25)

    return {
        'type': 'breathing',
        'duration_min': duration_min,
        'data': [{'timestamp': round(float(t[i]), 1), 'breathsPerMin': round(float(rate[i]), 1)}
                 for i in range(points)],
        'summary': {
            'mean': round(float(np.mean(rate)), 1),
            'min': round(float(np.min(rate)), 1),
            'max': round(float(np.max(rate)), 1),
        },
    }


def generate_gsr_data(duration_min=10, base_level=3.5, stress='moderate'):
    """Generate Galvanic Skin Response data."""
    points = duration_min * 12
    t = np.linspace(0, duration_min * 60, points)

    stress_offsets = {'low': -1.5, 'moderate': 0, 'high': 3, 'critical': 5}
    offset = stress_offsets.get(stress, 0)

    gsr = base_level + offset + np.cumsum(np.random.randn(points) * 0.1)
    gsr = np.clip(gsr, 0.5, 15)

    # Add occasional spikes (stress events)
    spike_count = {'low': 1, 'moderate': 3, 'high': 6, 'critical': 10}.get(stress, 3)
    for _ in range(spike_count):
        idx = np.random.randint(0, points)
        spike_len = min(10, points - idx)
        gsr[idx:idx + spike_len] += np.random.rand() * 3

    return {
        'type': 'gsr',
        'duration_min': duration_min,
        'stress_scenario': stress,
        'data': [{'timestamp': round(float(t[i]), 1), 'microSiemens': round(float(gsr[i]), 3)}
                 for i in range(points)],
        'summary': {
            'mean': round(float(np.mean(gsr)), 3),
            'min': round(float(np.min(gsr)), 3),
            'max': round(float(np.max(gsr)), 3),
        },
    }


def save_dataset(name, data_dict):
    """Save dataset as both JSON and CSV."""
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    # JSON
    json_path = os.path.join(OUTPUT_DIR, f'{name}.json')
    with open(json_path, 'w') as f:
        json.dump(data_dict, f, indent=2)
    print(f'  Saved: {json_path}')

    # CSV (just the data array)
    csv_path = os.path.join(OUTPUT_DIR, f'{name}.csv')
    if 'data' in data_dict and len(data_dict['data']) > 0:
        headers = list(data_dict['data'][0].keys())
        with open(csv_path, 'w', newline='') as f:
            writer = csv.DictWriter(f, fieldnames=headers)
            writer.writeheader()
            writer.writerows(data_dict['data'])
        print(f'  Saved: {csv_path}')


def main():
    print('Generating NeuroIndia sample datasets...\n')

    # Normal state dataset
    print('1. Relaxed state:')
    save_dataset('eeg_relaxed', generate_eeg_data(state='relaxed'))
    save_dataset('ecg_normal', generate_ecg_data(heart_rate=72))
    save_dataset('hr_normal', generate_heart_rate_data(scenario='normal'))
    save_dataset('breathing_normal', generate_breathing_data())
    save_dataset('gsr_low', generate_gsr_data(stress='low'))

    # Stressed state dataset
    print('\n2. Stressed state:')
    save_dataset('eeg_stressed', generate_eeg_data(state='stressed'))
    save_dataset('ecg_stressed', generate_ecg_data(heart_rate=95))
    save_dataset('hr_stressed', generate_heart_rate_data(scenario='stress'))
    save_dataset('gsr_high', generate_gsr_data(stress='high'))

    # Yoga Nidra session
    print('\n3. Yoga Nidra session:')
    save_dataset('eeg_meditating', generate_eeg_data(state='meditating'))
    save_dataset('hr_yoga_nidra', generate_heart_rate_data(scenario='yoga_nidra'))
    save_dataset('gsr_relaxing', generate_gsr_data(stress='low'))

    # Sleep dataset
    print('\n4. Sleep state:')
    save_dataset('eeg_sleeping', generate_eeg_data(state='sleeping'))
    save_dataset('hr_sleeping', generate_heart_rate_data(base_hr=60, scenario='relaxation'))

    # Combined dataset for full analysis
    print('\n5. Combined analysis dataset:')
    combined = {
        'eeg': generate_eeg_data(state='relaxed')['raw_signal'][:2560],
        'ecg': generate_ecg_data()['raw_signal'][:3600],
        'heart_rate': [d['bpm'] for d in generate_heart_rate_data()['data']],
        'breathing_rate': [d['breathsPerMin'] for d in generate_breathing_data()['data']],
        'gsr': [d['microSiemens'] for d in generate_gsr_data()['data']],
        'sample_rates': {'eeg': 256, 'ecg': 360},
    }
    save_dataset('combined_analysis_input', combined)

    print('\nAll sample datasets generated successfully!')
    print(f'Output directory: {os.path.abspath(OUTPUT_DIR)}')


if __name__ == '__main__':
    main()
