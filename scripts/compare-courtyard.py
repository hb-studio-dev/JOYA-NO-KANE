"""python scripts/compare-courtyard.py clips/ rendered/
Use validate-ringing.cjs in comparison mode first. Keep strike identity even
when there is not enough time for a late window before the following strike.
"""
import json
import runpy
import sys
from pathlib import Path

import numpy as np
from scipy.signal import resample_poly

ring = runpy.run_path(str(Path(__file__).with_name('compare-ringing.py')))
legacy = ring['legacy']
fs, energy, align = ring['fs'], ring['energy'], ring['align']
tags = ['before', 'fixed', 'after']


def distance(a, b):
    return float(np.linalg.norm(np.sqrt(a)-np.sqrt(b))/np.sqrt(2))


def evaluate(x, times, sound, windows):
    # Recompute the original score with the existing time marks. In parallel,
    # repeat with an onset detector so propagation time does not bias attacks.
    strikes = [[] for _ in times]
    synced = [[] for _ in times]
    ends = times[1:] + [len(x)/fs]
    onsets = [align(x, at)[0] for at in times]
    onset = align(sound, .015)[0]
    for t, width in windows:
        ref = energy(sound, .015+t, width)[0]
        at_ear = energy(sound, onset+t, width)[0]
        for i, (start, end) in enumerate(zip(times, ends)):
            if start+t+width <= end:
                strikes[i].append(distance(energy(x, start+t, width)[0], ref))
            if onsets[i]+t+width <= end:
                synced[i].append(distance(energy(x, onsets[i]+t, width)[0], at_ear))

    def average(rows):
        if not rows:
            return None
        return float(np.mean([np.mean([v[j] for v in rows if len(v) > j])
                              for j in range(max(map(len, rows)))]))

    return dict(H=average(strikes), aligned=average(synced), first=average(strikes[:1]),
                later=average(strikes[1:]), strikes=[float(np.mean(s)) for s in strikes],
                alignedStrikes=[float(np.mean(s)) for s in synced])


def main(clips, directory):
    ring['main'](clips, directory)
    rows = json.loads((directory/'recordings.json').read_text())
    for key, model, file, times in legacy['sources']():
        x = ring['decode'](clips/file)
        windows = legacy['windows'][:3 if key == 'chion' else 5]
        for tag in tags:
            y = resample_poly(np.fromfile(directory/(model+'-'+tag+'.f32'), '<f4'), 1, 4)
            result = evaluate(x, times, y, windows)
            assert abs(result['H']-rows[key][tag]['H']) < 1e-9
            rows[key][tag].update(result)
    (directory/'comparison.json').write_text(json.dumps(rows, indent=2, allow_nan=False))
    for metric in ['H', 'aligned', 'first', 'later', 'envelope', 'strikes', 'alignedStrikes']:
        values = np.array([[row[tag][metric] for tag in tags]
                           for row in rows.values() if row['before'][metric] is not None],
                          dtype=object)
        if metric.endswith(('strikes', 'Strikes')):
            values = np.concatenate([np.array(v.tolist()).T for v in values])
        values = values.astype(float)
        print(metric, 'n', len(values), 'means', np.round(values.mean(axis=0), 5),
              'lower vs before', (values[:, 1:] < values[:, :1]).sum(axis=0))


if __name__ == '__main__':
    main(*map(Path, sys.argv[1:]))

