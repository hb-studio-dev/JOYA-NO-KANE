"""python scripts/compare-ringing.py clips/ rendered/
Run validate-ringing.cjs first. The numerical bands below are diagnostics only.
"""
import json
from pathlib import Path
import runpy
import sys

import numpy as np
from scipy.signal import butter, resample_poly, sosfiltfilt

legacy = runpy.run_path(str(Path(__file__).with_name("compare-listening.py")))
fs, decode, energy = (legacy[k] for k in ("fs", "decode", "energy"))
times = [.18, .28, .38, .59, .8, 1.02, 1.22, 1.42, 1.85, 2.4, 2.8, 3.65, 4.8]
bands = [(78,100), (204,225), (301,314), (315,329), (372,391), (435,452)]
high = [(500,600), (600,950), (950,1900), (1900,3900)]


def align(y, guess):
    i = max(0, round(fs*(guess-.03)))
    part = y[i:round(fs*(guess+.23))]
    loud = abs(sosfiltfilt(butter(3, [40, 2000], fs=fs, btype="bandpass", output="sos"), part))
    start = max(0, i+np.argmax(loud > .06*loud.max())-round(.002*fs))
    return start/fs, y[start:]


def power(y, start, duration):
    n = round(fs*duration)
    a = y[round(fs*start):][:n]
    assert len(a) == n and n <= fs
    return abs(np.fft.rfft(np.hanning(n)*a, fs))**2


def detail(y):
    def narrow(t):
        v = power(y, t-.14, .28)
        return [v[l:h].sum() for l, h in bands]
    a = np.array([narrow(t) for t in times])
    # Fixed per recording, never renormalize a time slice to its own low peak.
    norm = np.mean(a[[0,2,3,4,5,6,7], 0])
    levels = 10*np.log10(a/norm+1e-10)
    top = []
    for t, w in [(0, .12), (.12, .36), (.48, .88)]:
        v = power(y, t, w)
        top.append([10*np.log10(v[l:h].sum()/v[65:500].sum()) for l,h in high])
    grid = np.arange(.14,1.151,.01)
    swell = np.array([narrow(t)[5] for t in grid])
    peaks = []
    n = round(fs*5.3)
    spectrum = abs(np.fft.rfft(np.hanning(n)*y[:n], fs*40))
    for l,h in [(78,100), (204,225), (289,314), (315,329), (372,391), (435,452), (446,450)]:
        j = l*40+np.argmax(spectrum[l*40:h*40])
        peaks.append([j/40, 20*np.log10(spectrum[j]/spectrum[78*40:100*40].max())])
    data = dict(levels=levels.tolist(), high=top, peaks=peaks, peakTime=grid[swell.argmax()],
                rise=levels[4,5]-levels[0,5], riseFrom28=levels[4,5]-levels[1,5])
    if len(y) > 16*fs:
        # Apparent slopes contain beating, recording noise and reflections.
        data["decay"] = [legacy["field_decay"](y, 0, f, t)
                         for f, t in [(87.375, 16), (213.5, 8)]]
    return data


def main(clips, root):
    legacy["compare"](clips, root)
    row = dict(times=times, bands=bands, highBands=high)
    start, ref = align(decode(clips/"zojoji.mp3"), .46)
    row["recorded"] = dict(detail(ref), onset=start)
    print("recorded", start, row["recorded"]["rise"], row["recorded"]["peakTime"])
    for file in sorted(root.glob("zojoji-*.f32")):
        name = file.stem.split("-")[1]
        t, y = align(resample_poly(np.fromfile(file, "<f4"), 1, 4), .015)
        m = detail(y)
        m["onset"] = t
        h = []
        for at, width in legacy["windows"]:
            left, right = [np.sqrt(energy(z, at, width)[0]) for z in (ref, y)]
            h.append(np.linalg.norm(left-right)/np.sqrt(2))
        m["alignedH"] = h
        m["meanH"] = np.mean(h)
        m["bandMAE"] = abs(np.array(m["levels"])-row["recorded"]["levels"]).mean(axis=0).tolist()
        row[name] = m
        print(name, round(m["meanH"], 4), round(m["rise"], 2), round(m["peakTime"], 2),
              np.round(m["bandMAE"], 2))
    (root/"ringing.json").write_text(json.dumps(row, indent=2, allow_nan=False))


if __name__ == "__main__":
    main(*map(Path, sys.argv[1:]))

