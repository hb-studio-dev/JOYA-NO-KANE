"""python scripts/plot-ringing.py rendered/ clips/ > ringing.svg"""
import json
from pathlib import Path
import runpy
import sys

import numpy as np
from scipy.signal import resample_poly

methods = runpy.run_path(str(Path(__file__).with_name('compare-ringing.py')))
directory = Path(sys.argv[1])
results = json.loads((directory/'ringing.json').read_text())
clips = Path(sys.argv[2])
series = {}
for tag in ['recorded', 'before', 'after']:
    if tag == 'recorded':
        y = methods['decode'](clips/'zojoji.mp3')
    else:
        y = resample_poly(np.fromfile(directory/f'zojoji-{tag}.f32', '<f4'), 1, 4)
    y = y[round(methods['fs']*results[tag]['onset']):]
    def levels(t):
        v = methods['power'](y, t-.14, .28)
        return [v[l:h].sum() for l, h in methods['bands']]
    ref = np.mean([levels(t)[0] for t in [.18, .38, .59, .8, 1.02, 1.22, 1.42]])
    times = np.arange(14, 151)/100
    series[tag] = 10*np.log10(np.array([levels(t) for t in times])/ref+1e-10)

print('''<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="450" viewBox="0 0 1000 450">
<title>増上寺の打撃後の音圧変化</title>
<desc>左は307 Hz付近、右は442 Hz付近。改修後は、録音と同様に右の帯域が打撃直後からいったん強くなる。</desc>
<rect width="1000" height="450" rx="14" fill="#f7f8fa"/>
<g fill="#233549" font-family="sans-serif" font-size="15">
<text x="31" y="41" font-size="22" font-weight="bold">増上寺　打撃後の音圧変化</text>''')
styles = [('before', '改善前', '#737d8a', '6 5'), ('recorded', '実録音', '#12667a', 'none'),
          ('after', '改善後', '#bd501d', 'none')]
for i, (tag, label, color, dash) in enumerate(styles):
    x = 580+133*i
    print(f'<path d="M{x} 34 h38" stroke="{color}" stroke-width="3" stroke-dasharray="{dash}"/>')
    print(f'<text x="{x+46}" y="39">{label}</text>')
for j, (band, title) in enumerate([(2,'301〜314 Hz'), (5,'435〜452 Hz')]):
    x = 65+497*j
    print(f'<text x="{x}" y="85" font-size="19" font-weight="bold">{title}</text>')
    for db in range(0, -36, -5):
        y = 123-db*6.5
        print(f'<path d="M{x} {y} h408" stroke="#d4dce4"/>')
        print(f'<text text-anchor="end" x="{x-10}" y="{y+5}">{db}</text>')
    for t in [.2,.4,.6,.8,1,1.2,1.4]:
        u = x+(t-.14)*300
        print(f'<text x="{u:.1f}" y="378" text-anchor="middle">{t:.1f}</text>')
    for tag, _, color, dash in styles:
        points = ' '.join(f'{x+(t-.14)*300:.1f},{123-v*6.5:.1f}'
                          for t,v in zip(times, series[tag][:,band]))
        print(f'<polyline points="{points}" fill="none" stroke="{color}" stroke-linejoin="round" stroke-width="3.2" stroke-dasharray="{dash}"/>')
print('''<text x="500" y="422" text-anchor="middle">横軸　打撃音が届いてからの秒数　　縦軸　87 Hz 付近の初期平均を基準にした相対レベル（dB）</text>
</g></svg>''')

