// Optional browser conformance check. Requires Playwright with Chromium.
//   node scripts/spectrum/check-webgpu.cjs [--software]
// Set CHROMIUM_PATH to select an installed browser. The isolated test allows
// a slow device, never changes the HTML, and must not be used for timing.
const {chromium} = require('playwright');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');

const html = readFileSync(join(__dirname, '../../index.html'), 'utf8');
function section(begin, end) {
  const i = html.indexOf(begin), j = html.indexOf(end, i);
  assert(i >= 0 && j > i, begin);
  return html.slice(i, j);
}
const dsp = section('<script id="dsp">', '</script>').slice('<script id="dsp">'.length);
const presets = section('const temples=[', 'const benchmarks=');
const analyzer = section(' function spectrumAnalyzer(', ' const steps=128,stride=769');
const kernels = section('const spectrumModules=', 'function kernelSource(')
  .replace(/if\(!adapter\|\|adapter\.isFallbackAdapter[^;]+return;/, 'if(!adapter)throw Error("WebGPU unavailable");')
  .replace('open().catch(disable)', 'opened.push(open())')
  .replace('elapsed>350', 'elapsed>60000')
  .replace('elapsed>0&&elapsed<ms*.85', 'true')
  .replace('limit=ms;enabled=true', 'stats.complete();limit=60000;enabled=true')
  .replace('const result=await Promise.race', 'if(stats.lost)device.destroy();const result=await Promise.race')
  .replace('if(!result||slow>=2)', 'if(result)hits.push(passes[0][0]);if(!result||slow>=2||passes[0][0]==="rows")');

async function check() {
  const opened = [], hits = [];
  let calibrated = 0, lose = false;
  // Run in a separate scope so that each tested call sees these kernels.
  const accelerated = new Function('opened', 'hits', 'stats', dsp + analyzer + kernels + `
    const fastSpectrum = {
      ...loadSpectrumKernels({field:spectrumModules.field}, spectrumShaders.double+spectrumShaders.field),
      ...loadSpectrumKernels({fft:spectrumModules.fft}, spectrumShaders.double+spectrumShaders.fft)
    };
    return {render, spectrumAnalyzer};`);
  const fast = accelerated(opened, hits, {
    complete(){calibrated++}, get lost(){return lose}
  });
  const plain = new Function(dsp + presets + analyzer +
    'return {render,spectrumAnalyzer,p:templeParams(temples[3])}')();
  const expected = plain.render(plain.p, false);
  const a = expected.next().value, b = expected.next().value;
  const frames = [];
  plain.spectrumAnalyzer(m => frames.push(...m.part))(a);
  let measured = [];
  const fft = fast.spectrumAnalyzer(m => measured.push(...m.part));
  const same = (x,y) => x.length === y.length && x.every((v,i) => Object.is(v,y[i]));
  if (opened.length !== 2) throw Error('WebGPU and WebAssembly SIMD required');
  await Promise.all(opened);
  for (let trial = 0; trial < 3; trial++) {
    const stream = fast.render(plain.p, false);
    let block = stream.next().value;
    if (trial && !block.then) throw Error('GPU synthesis did not start');
    if (block.then) { await block; block = stream.next().value; }
    const next = stream.next().value;
    for (const channel of ['left', 'right']) {
      if (!same(a[channel],block[channel]) || !same(b[channel],next[channel]))
        throw Error('PCM mismatch in ' + channel);
    }
    measured = [];
    await fft(block);
    if (!same(frames,measured)) throw Error('FFT mismatch');
    if (!trial) {
      const deadline = performance.now()+120000;
      while (calibrated < 2 && performance.now() < deadline)
        await new Promise(resolve => setTimeout(resolve,50));
      if (calibrated !== 2) throw Error('Calibration mismatch');
    }
    if (trial === 1) lose = true;
  }
  return hits;
}

(async () => {
  const args = process.argv.includes('--software') ? [
    '--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
    '--enable-features=Vulkan,SkiaGraphite,VulkanFromANGLE', '--use-vulkan=swiftshader'
  ] : [];
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args});
  try {
    const page = await browser.newPage();
    const url = pathToFileURL(join(__dirname, '../../index.html')).href;
    await page.route(url, route => route.fulfill({body:'<!doctype html>',contentType:'text/html'}));
    await page.goto(url);
    const hits = await page.evaluate(({dsp,presets,analyzer,kernels,run}) =>
      new Function('dsp','presets','analyzer','kernels','return ('+run+')()')(dsp,presets,analyzer,kernels),
      {dsp,presets,analyzer,kernels,run:String(check)});
    assert.deepEqual(hits, ['propagate','rows']);
    console.log('Matched stereo, ring state and FFT during calibration, GPU work and device loss');
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1});
