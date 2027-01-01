"""python scripts/compare-timbre.py clips/ old-f32/ new-f32/
Use the same source files and strike times as compare-fields.py.
"""
import runpy
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, resample_poly, sosfiltfilt

fields = runpy.run_path(str(Path(__file__).with_name('compare-fields.py')))
FS = fields['FS']
# Project power onto overlapping log-frequency bands (three per octave).
# Eight seconds of zero padding fixes the grid, not the actual resolution.
FREQ = np.arange(30*8, 2000*8) / 8
POS = 3 * np.log2(FREQ / 30)
BAND = POS.astype(int)
FRAC = POS - BAND


def energy(wave, start, duration):
    offset, size = round(start * FS), round(duration * FS)
    segment = wave[offset:offset+size]
    if len(segment) != size:
        raise ValueError(f'Incomplete window at {start} s')
    power = abs(np.fft.rfft(segment * np.hanning(size), 8*FS))[30*8:2000*8]**2
    bins = (np.bincount(BAND, weights=power*(1-FRAC), minlength=BAND[-1]+2)
            + np.bincount(BAND+1, weights=power*FRAC))
    if not (bins.sum() > 0 and np.isfinite(bins.sum())):
        raise ValueError(f'Invalid or silent window at {start} s')
    return bins / bins.sum(), FREQ[power.argmax()]


def attack(wave, guess):
    # Same onset criterion for all three recorded strikes and both simulations.
    # Look for the leading 6% crossing locally, then retain 2 ms of pre-roll.
    left = max(0, round((guess-.025)*FS))
    y = sosfiltfilt(butter(3, [40, 2000], fs=FS, btype='bandpass', output='sos'),
                    wave[left:round((guess+.22)*FS)])
    at = max(0, np.argmax(abs(y) > .06*np.max(abs(y))) - round(.002*FS))
    rms = np.sqrt(np.mean(y[at:at+round(.12*FS)].reshape(60,-1)**2, axis=1))
    return np.maximum(-36, 20*np.log10(1e-12 + rms/rms.max()))


def main(clips, before, after):
    print('clip start duration n old_H new_H recorded_Hz old_Hz new_Hz')
    for name, times in fields['ONSET'].items():
        source = fields['decode'](clips / (name + ('.mp4' if name == 'chion' else '.mp3')))
        renders = [resample_poly(np.fromfile(folder / (name+'.f32'), '<f4'), 1, 4)
                   for folder in (before, after)]
        if name == 'chion':
            ref = [attack(source,t) for t in times]
            for version, wave in zip(('before','after'),renders):
                sim = attack(wave,.015)
                print('# Chion-in attack envelope MAE dB', version,
                      f'{np.mean([abs(sim-r) for r in ref]):.3f}')
        for start, width in [(0, .12), (.12, .36), (.16, 1.28), (2.16, 1.28), (4.16, 1.28)]:
            if start > 2 and name == 'chion':  # edited video
                continue
            observed = [energy(source, t+start, width) for t in times
                        if round((t+start)*FS)+round(width*FS) <= len(source)]
            if not observed:
                raise ValueError(f'No complete {name} window')
            peaks = [np.median([f for _, f in observed])]
            errors = []
            for wave in renders:
                # Same 3 m listener and render lead-in in both versions.
                bins, peak = energy(wave, start+.015, width)
                errors.append(np.mean([np.linalg.norm(np.sqrt(bins)-np.sqrt(ref))/np.sqrt(2)
                                       for ref, _ in observed]))
                peaks.append(peak)
            print(name, start, width, len(observed), *(f'{v:.9f}' for v in errors),
                  *(f'{v:.1f}' for v in peaks))


if __name__ == '__main__':
    main(*map(Path, sys.argv[1:]))
