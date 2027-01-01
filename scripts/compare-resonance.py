"""python scripts/compare-resonance.py em.wav shin.ogv /tmp/bonsho
Use the waveforms from validate-resonance.cjs. No reference is sent to Web Audio.
"""
from pathlib import Path
import runpy
import sys

import numpy as np

suite = runpy.run_path(str(Path(__file__).with_name("compare-profiles.py")))
fs, energy, decode = suite["fs"], suite["energy"], suite["decode"]


def peaks(x, at, center=.8):
    start, n = round((at+center-.64)*fs), round(1.28*fs)
    if start+n > len(x):
        return None
    mag = np.abs(np.fft.rfft(x[start:start+n]*np.hanning(n), 8*fs))
    strongest = 240 + mag[240:16000].argmax()
    low = 320 + mag[320:720].argmax()
    return strongest/8, low/8, 20*np.log10(mag[low]/mag[strongest])


def show(stage, label, x, at, target):
    d = [np.linalg.norm(np.sqrt(energy(x, at+t, w)[0])-np.sqrt(b))/np.sqrt(2)
         for b, (t, w) in zip(target, suite['windows'])]
    main, low, db = peaks(x, at)
    print(stage, label, 'mean_H windows mainHz lowHz rel_dB',
          *(f'{y:.5f}' for y in [np.mean(d), *d, main, low, db]))
    if label in ('drawing', 'full', 'em.wav'):
        print(stage, label, '0.8, 2.8, 4.8, 8.8, 12.8, 20.8 seconds, dB',
              *(round(peaks(x, at, t)[2], 2) for t in (.8, 2.8, 4.8, 8.8, 12.8, 20.8)))


if __name__ == '__main__':
    em, shin, root = map(Path, sys.argv[1:])
    for clip, onset, japanese in [(em, .57, False), (shin, 11.04, True)]:
        recording = decode(clip)
        target = [energy(recording, onset+t, w)[0] for t, w in suite['windows']]
        show('recording', clip.name, recording, onset, target)
        for stage in ['before', 'after']:
            for f in sorted((root/stage).glob('*.f32')):
                if f.stem.startswith('shin') == japanese:
                    x = suite['resample_poly'](np.fromfile(f, '<f4'), 1, 4)
                    show(stage, f.stem, x, .015, target)

