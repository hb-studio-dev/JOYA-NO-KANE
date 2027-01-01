"""python scripts/compare-holdout.py clips /tmp/crown
Use after validate-crown.cjs. The recording identities and onset times are
not part of the synthesis. CROWN.md describes the sources and limitations.
"""
from pathlib import Path
import runpy
import sys

import numpy as np
from scipy.signal import resample_poly

dsp = runpy.run_path(str(Path(__file__).with_name("compare-timbre.py")))
decode, energy, fs = dsp["fields"]["decode"], dsp["energy"], dsp["FS"]
recordings = [
    ("peace", "peace.mp3", [.83, 3.45]),
    ("peace", "peace2.mp3", [.01]),
    ("hondoji", "hon.wav", [.02]),
]
windows = [(0, .12), (.12, .36), (.16, 1.28), (2.16, 1.28), (4.16, 1.28)]


def compare(clips, root):
    print("file start duration n H_old H_new recorded_Hz old_Hz new_Hz")
    for bell, filename, times in recordings:
        wave = decode(clips / filename)
        renders = [resample_poly(np.fromfile(root / stage / (bell + ".f32"), "<f4"), 1, 4)
                   for stage in ("before", "after")]
        ends = times[1:] + [len(wave) / fs]
        rows = []
        for t, width in windows:
            # Discard windows that cross the next impact or end of recording.
            reference = [energy(wave, at + t, width) for at, end in zip(times, ends)
                         if at + t + width <= end]
            if not reference:
                continue
            peaks = [np.median([f for _, f in reference])]
            errors = []
            for sim in renders:
                bins, peak = energy(sim, t + .015, width)
                errors.append(np.mean([np.linalg.norm(np.sqrt(bins) - np.sqrt(ref)) / np.sqrt(2)
                                       for ref, _ in reference]))
                peaks.append(peak)
            rows.append(errors)
            print(filename, t, width, len(reference), *(f"{v:.6f}" for v in errors),
                  *(f"{v:.1f}" for v in peaks))
        if not rows:
            raise ValueError(filename)
        print("mean", filename, *np.mean(rows, axis=0))


if __name__ == "__main__":
    compare(*map(Path, sys.argv[1:]))

