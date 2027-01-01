"""python scripts/compare-ringdown.py /tmp/ringdown Bonsho.mp3 soji.wav

Run check-ringdown.cjs first. Only this offline comparison reads recordings.
"""
import runpy
import sys
from pathlib import Path

import numpy as np
from scipy.signal import find_peaks, resample_poly

dsp = runpy.run_path(str(Path(__file__).with_name('compare-timbre.py')))
fs = dsp['FS']
decode = dsp['fields']['decode']
windows = [(0, .12), (.12, .36), (.16, 1.28), (2.16, 1.28), (4.16, 1.28)]


def spectrum(wave, onset, window):
    offset, width = window
    start, n = round((onset+offset)*fs), round(width*fs)
    x = wave[start:start+n]
    if len(x) != n or not np.isfinite(x).all() or not np.any(x):
        raise ValueError(f'Invalid segment at {onset+offset} s')
    # 0.1 Hz bin spacing for reporting peaks. Resolution still depends
    # on window length. As in compare-timbre.py, exclude wind below 30 Hz.
    return np.abs(np.fft.rfft(x*np.hanning(n), 10*fs))[300:20000]


def distribution(amp, resolution):
    pos = resolution*np.log2(np.arange(300, 20000)/300)
    i = pos.astype(int)
    u = pos-i
    power = amp**2
    bands = (np.bincount(i, power*(1-u), minlength=i[-1]+2)
             + np.bincount(i+1, power*u))
    return np.sqrt(bands/bands.sum())


def report(label, wave, onset, ref):
    spectra = [spectrum(wave, onset, window) for window in windows]
    means = []
    for resolution in (3, 24):
        distances = [np.linalg.norm(distribution(x, resolution)-distribution(y, resolution))
                     / np.sqrt(2) for x, y in zip(spectra, ref)]
        print(label, f'1/{resolution}', *(f'{v:.4f}' for v in distances),
              f'mean {np.mean(distances):.4f}')
        means.append(np.mean(distances))
    for t, amp in zip((.8, 2.8, 4.8), spectra[2:]):
        peaks = find_peaks(amp, distance=25)[0]
        dominant = peaks[np.argsort(-amp[peaks])[:6]]
        print(label, t, 's Hz/dB', *(f'{30+j/10:.1f}/{20*np.log10(amp[j]/amp.max()):.1f}'
                                      for j in dominant))
    return np.array(means), spectra


def check_peaks(name, measured, generated):
    # Compare the requested mid band and the dominant low partials at
    # successive times. A low broadband distance alone can miss a pitch shift.
    lo, hi = (400, 490) if name == 'eikan' else (30, 500)
    left, right = (lo-30)*10, (hi-30)*10
    for i in (2, 3, 4):
        a = measured[i][left:right]
        b = generated[i][left:right]
        error_hz = abs(a.argmax()-b.argmax())/10
        assert error_hz < 2, (name, windows[i], error_hz)
        level_delta = 20*np.log10((b.max()/generated[i].max()) / (a.max()/measured[i].max()))
        assert abs(level_delta) < 3, (name, windows[i], level_delta)


if __name__ == '__main__':
    folder, eikan, soji = map(Path, sys.argv[1:])
    for name, file, onset in [('eikan', eikan, .21), ('soji', soji, 28.215)]:
        print(name, 'attack / early / 0.8 / 2.8 / 4.8 s')
        ref_wave = decode(file)
        reference = [spectrum(ref_wave, onset, window) for window in windows]
        report('recorded', ref_wave, onset, reference)
        previous = None
        for key in ['before', 'after']:
            source = folder / f'{name}-{key}.f32'
            if key == 'before' and not source.exists():
                continue
            audio = resample_poly(np.fromfile(source, '<f4'), 1, 4)
            means, spectra = report(key, audio, .015, reference)
            if key == 'before':
                previous = means
            else:
                check_peaks(name, reference, spectra)
                if previous is not None:
                    assert (means < previous).all(), (name, means, previous)
