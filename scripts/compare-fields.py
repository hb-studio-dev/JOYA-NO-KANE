"""Run after field-predictions.cjs. Usage: python scripts/compare-fields.py recordings generated
Needs ffmpeg, NumPy and SciPy. Input clips remain local. Onsets in seconds in
the listed previews, rounded to 10 ms. Check edits if the preview changes.
"""
from pathlib import Path
import sys
import subprocess
import numpy as np
from scipy.signal import find_peaks, resample_poly

FS = 12000
ONSET = {
    'chion': [6.10, 17.91, 41.47],
    'zojoji': [.46],
    'senso': [167.85, 198.43, 228.09, 258.06, 287.71, 317.56, 347.55, 377.95],
    'ueno': [.38, 8.63, 16.93],
    'kongou': [.06],
    'nikko': [15.23, 29.98],
}


def decode(file):
    data = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(file), '-vn',
                                    '-ac', '1', '-ar', str(FS), '-f', 'f32le', '-'])
    return np.frombuffer(data, '<f4').astype(float)


def spectrum(samples, onsets, center):
    # Normalize each strike separately, then take a median in each bin.
    length = round(1.28 * FS)
    rows = []
    for t in onsets:
        start = round((t + center - .64) * FS)
        segment = samples[start:start + length]
        if len(segment) < length:
            continue
        amp = abs(np.fft.rfft(np.hanning(length) * segment, 8 * FS))[30*8:800*8+1]
        if not np.max(amp) > 0:
            raise ValueError('silent input')
        rows.append(amp / np.max(amp))
    if not rows:
        raise ValueError('no complete windows')
    amp = np.median(rows, axis=0)
    peaks = find_peaks(amp, distance=3*8)[0]
    top = peaks[np.argsort(-amp[peaks])[:5]]
    return [(30+i/8, 20*np.log10(amp[i]/amp[top[0]])) for i in top]


def main(clips, synth):
    for name, times in ONSET.items():
        original = decode(clips / (name + ('.mp4' if name == 'chion' else '.mp3')))
        rendered = resample_poly(np.fromfile(synth / (name+'.f32'), '<f4'), 1, 4)
        for t in [.8, 2.8, 4.8]:
            # The Chion-in video cuts to another scene.
            if t > .8 and name == 'chion':
                continue
            a = spectrum(original, times, t)
            b = spectrum(rendered, [0], t)
            print(name, t, 's')
            for label, bins in [('clip', a), ('site', b)]:
                print(label, ' '.join(f'{hz:.3f}({db:.1f})' for hz, db in bins))
            print(f'strongest peak deviation {100*abs(b[0][0]/a[0][0]-1):.2f}%')


if __name__ == '__main__':
    main(*map(Path, sys.argv[1:]))
