// node scripts/spectrum/check.cjs [--full]
// Compare against the built-in JS path without requiring a previous release.
// --full also checks every sample and spectrum frame through the final fade.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const page = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');

function section(begin, end) {
  const a = page.indexOf(begin), b = page.indexOf(end, a);
  assert(a >= 0 && b > a, 'Missing source section ' + begin);
  return page.slice(a, b);
}

function engine(accelerate) {
  const preset = section('const temples=[', 'const benchmarks=');
  const dsp = section('<script id="dsp">', '</script>').slice('<script id="dsp">'.length);
  const analyzer = section(' function spectrumAnalyzer(', ' const steps=128,stride=769');
  const loader = section('const spectrumModules=', 'function kernelSource(');
  const make = new Function('accelerate', [
    dsp, preset, loader, analyzer,
    'const fastSpectrum = loadSpectrumKernels(accelerate ? spectrumModules : {});',
    'return {inspect, render, spectrumAnalyzer, temples, templeParams, fastSpectrum};'
  ].join('\n'));
  return make(accelerate);
}

const reference = engine(false), fast = engine(true);
assert.deepEqual(Object.keys(fast.fastSpectrum).sort(), ['fft', 'meter', 'modes', 'shell', 'stereo']);
const bytes = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
const full = process.argv.includes('--full');

function check(id, changes = {}) {
  const temple = reference.temples[id];
  const p = {...reference.templeParams(temple), ...changes};
  const plain = reference.inspect(p);
  const {strike, ...result} = fast.inspect(p, true);
  assert.deepEqual(result, plain);
  const a = reference.render(p, false, {before: plain.before, body: plain.body});
  const b = fast.render(p, false, structuredClone({strike}));
  const expected = [], actual = [];
  const jsFFT = reference.spectrumAnalyzer(m => expected.push(bytes(m.part)));
  const wasmFFT = fast.spectrumAnalyzer(m => actual.push(bytes(m.part)));
  let samples = 0, frames = 0;
  for (const x of a) {
    const y = b.next().value;
    assert.equal(x.n, y.n);
    assert.equal(x.last, y.last);
    for (const channel of ['left', 'right']) {
      assert(bytes(x[channel]).equals(bytes(y[channel])), temple.name + ' ' + channel + ' at ' + samples);
    }
    jsFFT(x);
    wasmFFT({...y, batch: true});
    const block = Buffer.concat(actual);
    assert(block.equals(Buffer.concat(expected)), temple.name + ' FFT at ' + samples);
    frames += block.length / (769 * Float32Array.BYTES_PER_ELEMENT);
    expected.length = actual.length = 0;
    samples += x.left.length;
    if (!full || Object.keys(changes).length) break;
  }
  assert(samples && frames);
  console.log(temple.name, Object.keys(changes).join(', '), samples, 'stereo samples,', frames, 'frames');
}

for (const id of [0, 1, 2, 3, 4, 5, 12, 13, 14, 15]) check(id);
for (const change of [
  {upper: 75.9}, {distance: 5}, {lossPPM: 374}, {angle: 0},
  {mass: 20, span: 238, length: 220, angle: 72, cleave: 12, woodBend: 6, hit: 10}
]) check(3, change);
