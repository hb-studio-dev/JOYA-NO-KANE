"""python scripts/compare-listening.py /tmp/clips /tmp/listening
Use validate-listening.cjs first. Analysis only. See LISTENING.md for sources.
"""
from pathlib import Path
import json
import runpy
import sys

import numpy as np
from scipy.signal import resample_poly

legacy = runpy.run_path(str(Path(__file__).with_name('compare-profiles.py')))
energy, fs, decode = legacy['energy'], legacy['fs'], legacy['decode']
windows, attack = legacy['windows'], legacy['dsp']['attack']


def sources():
    items = dict(legacy['dsp']['fields']['ONSET'], eikan=[.21], shin=[11.04],
                 kawagoe=[13.0], peace=[.83, 3.45], peace2=[.01], hondoji=[.02], em=[.57])
    html = (Path(__file__).resolve().parents[1]/'index.html').read_text()
    trials = json.JSONDecoder().raw_decode(html.split('const fieldTrials=', 1)[1])[0]
    for rec in trials['selection']:
        items.setdefault(str(rec['id']), []).append(rec['at'])
    for key, times in items.items():
        file = dict(chion='chion.mp4', shin='shin.ogv', em='em.wav', hondoji='hon.wav',
                    kawagoe='kawafull.mp4').get(key, key+'.mp3')
        model = 'hawaii' if key.isdigit() else 'peace' if key == 'peace2' else key
        yield key, model, file, sorted(times)


def partials(wave, onset):
    rows = []
    for t, width in windows[2:]:
        start, n = round((t+onset)*fs), round(width*fs)
        amp = abs(np.fft.rfft(wave[start:start+n]*np.hanning(n), 8*fs))
        # Fixed bands for diagnosing the two Zojoji tones. Also measure
        # the former model's dominant frequency and two weaker partials.
        def peak(center, half):
            low = round(8*(center-half))
            return int(low + np.argmax(amp[low:round(8*(center+half))]))
        bins = [peak(f, r) for f, r in [(87.375, 3), (213.4, 4), (243.5, 4),
                                        (307.25, 4), (321, 4), (442.5, 6)]]
        rows.append([[b/8, 20*np.log10(amp[b]/amp[bins[0]])] for b in bins])
    return rows


def field_decay(x, onset, center, stop):
    # Extrapolation from the early energy slope, including beats and noise.
    t = np.arange(.65, stop, .1)
    level = []
    n, b = round(1.28*fs), round(center*8)
    for at in t:
        j = round((onset+at-.64)*fs)
        a = abs(np.fft.rfft(x[j:j+n]*np.hanning(n), 8*fs))
        level.append(10*np.log10((a[b-20:b+21]**2).sum()))
    return -60/np.polyfit(t, level, 1)[0]


def compare(clips, directory, models=None):
    report = {}
    for key, model, file, times in sources():
        if models is not None and model not in models:
            continue
        x = decode(clips/file)
        ends = times[1:]+[len(x)/fs]
        observed = []
        for t, w in windows[:3 if key == 'chion' else 5]:
            rows = [energy(x, at+t, w) for at, end in zip(times, ends) if at+t+w <= end]
            if rows:
                observed.append((t, w, np.sqrt([b for b, _ in rows]),
                                 float(np.median([f for _, f in rows]))))
        envelope = [attack(x, at) for at, end in zip(times, ends) if at+.25 < end]
        entry = dict(n=len(times), peaks=[z[-1] for z in observed],
                     counts=[len(z[2]) for z in observed])
        if key == 'zojoji':
            entry['partials'] = partials(x, times[0])
            entry['decay'] = [field_decay(x, times[0], f, end)
                              for f, end in [(87.375, 16), (213.5, 8)]]
        for path in sorted(directory.glob(model+'-*.f32')):
            tag = path.stem.split('-')[1]
            y = resample_poly(np.fromfile(path, '<f4'), 1, 4)
            errors, peaks, first, later = [], [], [], []
            for t, w, z, _ in observed:
                b, f = energy(y, .015+t, w)
                distance = np.linalg.norm(z-np.sqrt(b), axis=1)/np.sqrt(2)
                errors.append(distance.mean())
                first.append(distance[0])
                if len(distance) > 1:
                    later.append(distance[1:].mean())
                peaks.append(f)
            assert np.isfinite(errors).all()
            env = float(np.mean(np.abs(envelope-attack(y, .015))))
            entry[tag] = dict(H=np.mean(errors), windows=errors, peaks=peaks, envelope=env,
                              first=np.mean(first), later=np.mean(later) if later else None)
            if key == 'zojoji':
                entry[tag]['partials'] = partials(y, .015)
        report[key] = entry
        print(key, len(times), *(f"{entry[tag]['H']:.5f}" for tag in ('before', 'after')))
    (directory/'recordings.json').write_text(json.dumps(report, indent=2))


if __name__ == '__main__':
    models = None
    if '--photos' in sys.argv[3:]:
        models = {'chion', 'zojoji', 'eikan', 'hawaii', 'senso', 'kongou',
                  'shin', 'kawagoe', 'peace', 'hondoji'}
        for model in models:
            for stage in ('before', 'fixed', 'after'):
                if not (Path(sys.argv[2]) / f'{model}-{stage}.f32').is_file():
                    raise FileNotFoundError(f'{model}-{stage}.f32')
    compare(Path(sys.argv[1]), Path(sys.argv[2]), models)

