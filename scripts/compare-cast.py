"""python scripts/compare-cast.py kawafull.mp4 em.wav /tmp/bonsho
First run scripts/validate-cast.cjs to generate the forward renders.
"""
from pathlib import Path
import runpy
import sys

import numpy as np
from scipy.signal import resample_poly

suite = runpy.run_path(str(Path(__file__).with_name("compare-profiles.py")))
decode, energy, fs = suite['decode'], suite['energy'], suite['fs']


def compare(clip, onset, root, variants):
    x = decode(clip)
    waves = [resample_poly(np.fromfile(root / stage / (name+'.f32'), '<f4'), 1, 4)
             for stage, name in variants]
    print(clip.name, 'start / observed peak Hz / H / predicted peak Hz', variants)
    distances = []
    for t, width in suite['windows']:
        # Kawagoe ends before the final window. Never pad with silence.
        if onset+t+width > len(x)/fs:
            continue
        ref, peak = energy(x, onset+t, width)
        synth = [energy(y, .015+t, width) for y in waves]
        scores = [np.linalg.norm(np.sqrt(ref)-np.sqrt(q))/np.sqrt(2) for q, _ in synth]
        distances.append(scores)
        print(t, peak, *np.round(scores, 6), '/', *(f for _, f in synth))
    print('mean', len(distances), *np.round(np.mean(distances, axis=0), 6))
    return len(distances)


if __name__ == "__main__":
    kawagoe, museum, root = map(Path, sys.argv[1:])
    assert compare(kawagoe, 13.00, root,
                   [(stage, key) for stage in ('before', 'after')
                    for key in ('shape', 'mass')]) == 4
    assert compare(museum, .57, root, [('after', 'gaugedOnly'), ('after', 'gauged')]) == 5

    assert compare(museum, .57, root,
                   [('before', k) for k in ('coarse', 'outer', 'wall', 'both')]) == 5
