"""python scripts/compare-profiles.py local-clips /tmp/bonsho
Use validate-profiles.cjs to render the same physical settings first.
"""
from pathlib import Path
import json
import runpy
import sys

import numpy as np
from scipy.signal import resample_poly

dsp = runpy.run_path(str(Path(__file__).with_name("compare-timbre.py")))
decode, energy, fs = dsp["fields"]["decode"], dsp["energy"], dsp["FS"]
windows = [(0, .12), (.12, .36), (.16, 1.28), (2.16, 1.28), (4.16, 1.28)]


def low_peak(x, at):
    # Dominance of the low mode in the museum clip. The search interval
    # and the recording are never used by the synthesis code.
    start, count = round((at+.16)*fs), round(1.28*fs)
    a = abs(np.fft.rfft(x[start:start+count]*np.hanning(count), 8*fs))
    low = 40*8 + np.argmax(a[40*8:90*8])
    return round(low/8, 3), round(20*np.log10(a[low]/a[30*8:2000*8].max()), 3)


def score(clips, root, model, filename, times):
    y = decode(clips / filename)
    ends = times[1:] + [len(y)/fs]
    renders = [resample_poly(np.fromfile(root / stage / (model + '.f32'), '<f4'), 1, 4)
               for stage in ('before', 'after')]
    if filename == 'em.wav':
        print('low peak Hz, dB at 0.8 s, recording and both renders',
              low_peak(y, times[0]), *(low_peak(z, .015) for z in renders))
    results = []
    for t, width in windows:
        observed = [energy(y, at+t, width) for at, end in zip(times, ends)
                    if at+t+width <= end]
        if not observed:
            continue
        peaks = [np.median([f for _, f in observed])]
        errors = []
        for z in renders:
            bands, peak = energy(z, .015+t, width)
            peaks.append(peak)
            errors.append(np.mean([np.linalg.norm(np.sqrt(p)-np.sqrt(bands))/np.sqrt(2)
                                   for p, _ in observed]))
        print(model, filename, t, len(observed), *(f'{x:.6f}' for x in errors+peaks))
        results.append(errors)
    if len(results) != 5:
        raise ValueError('Check the source version and strike times')
    result = np.mean(results, axis=0)
    print('mean', model, filename, *result.tolist())
    return result


if __name__ == "__main__":
    clips, root = map(Path, sys.argv[1:])
    print('model clip start n H_before H_after observed_Hz before_Hz after_Hz')
    for model in ('basic', 'drawing'):
        score(clips, root, model, 'em.wav', [.57])
    score(clips, root, 'eikan', 'eikan.mp3', [.21])
    html = Path(__file__).resolve().parents[1].joinpath('index.html').read_text()
    trials = json.JSONDecoder().raw_decode(html.split('const fieldTrials=', 1)[1])[0]
    files = {}
    for rec in trials['selection']:
        files.setdefault(rec['id'], []).append(rec['at'])
    assert len(files) == 4 and sum(map(len, files.values())) == 17
    values = [score(clips, root, 'hawaii', f'{i}.mp3', sorted(times))
              for i, times in files.items()]
    print('Hawaii 4 recordings', *np.mean(values, axis=0).tolist())

