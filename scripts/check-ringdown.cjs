// node scripts/check-ringdown.cjs /tmp/ringdown [previous-index.html]
// Writes mono float32 at the actual synthesis rate, outside the repository.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const [dir, previous] = process.argv.slice(2);
assert(dir, 'Specify a scratch directory for the audio');
fs.mkdirSync(dir, {recursive:true});

function load(file) {
  const html = fs.readFileSync(file, 'utf8');
  const dsp = html.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
  const presets = html.slice(html.indexOf('const temples=['), html.indexOf('const benchmarks='));
  const mix = html.slice(html.indexOf('function interpolateCast('), html.indexOf('const pathColors='));
  const options = html.slice(html.indexOf('const ranges='), html.indexOf('function randPick(')) +
    html.slice(html.indexOf('function woodName('), html.indexOf('function editMixture('));
  return new Function(dsp + presets + options + mix +
    'return {SR,temples,templeParams,inspect,render,calibration,interpolateCast,pathBands}')();
}
const now = load(path.join(__dirname,'..','index.html'));
const old = previous && load(previous);
const params = (app,i) => app.templeParams(app.temples[i]);

function render(app,p,filename) {
  assert.equal(app.SR,48000);
  const mono = new Float32Array(6*app.SR);
  let written = 0, peak = 0;
  for (const {base,left,right} of app.render(p,false)) {
    assert.equal(base,written);
    for (let j=0;j<left.length && written<mono.length;j++) {
      peak = Math.max(peak,Math.abs(left[j]),Math.abs(right[j]));
      mono[written++] = .5*(left[j]+right[j]);
    }
    if (written===mono.length) break;
  }
  assert.equal(written,mono.length);
  assert(peak>1e-4 && peak<=1,filename);
  fs.writeFileSync(path.join(dir,filename+'.f32'),mono);
}

for (let i=0;i<now.temples.length;i++) {
  const p = params(now,i);
  if (old) assert.deepEqual(p,params(old,i),'preset changed at '+i);
  const x = now.inspect(p);
  assert(!x.snap && !x.changed && !x.woodBroken && !x.woodAdded, now.temples[i].name);
  assert(x.spectrum.every(q=>q.freq>0 && q.life>0 &&
    [q.freq,q.life,q.amplitude].every(Number.isFinite)));
  const bands = now.pathBands(x);
  assert(bands.every(q=>q.f>0 && q.amp>0));
  console.log(now.temples[i].name, bands.map(q=>q.f.toFixed(2)).join(' '));
}
const a = params(now,13), b = params(now,15);
let last;
for (let k=0;k<=1000;k++) {
  const p = now.interpolateCast(a,b,k/1000);
  const {scale,receiver} = now.calibration(p);
  const values = [...scale,...receiver];
  assert(values.every(v=>Number.isFinite(v) && v>0));
  if (last) assert(values.every((v,j)=>Math.abs(Math.log(v/last[j]))<.025));
  last = values;
  if (k%100===0) {
    const d = now.inspect(p);
    assert(d.spectrum.every(q=>Number.isFinite(q.amplitude) && q.life>0 && q.freq>0));
  }
}
for (const [name,p] of [['eikan',a],['soji',b]]) {
  render(now,p,name+'-after');
  if (old) render(old,p,name+'-before');
}
