// node scripts/validate-modes.cjs [old-index.html]
// Local app code only. Reference values enter the comparison after synthesis.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function load(file) {
  const html = fs.readFileSync(file, 'utf8');
  const dsp = html.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
  const presets = html.slice(html.indexOf('const temples=['), html.indexOf('const benchmarks='));
  return new Function(dsp + presets +
    'return {temples, templeParams, inspect, contact, pathBands, defaults, estimates, materialSources,' +
    ' estimateSection, audible:typeof audibleBands === "function" ? audibleBands : null}')();
}

function prediction(app, index) {
  if (index !== 15) return app.templeParams(app.temples[index], false);
  // Identical survey inputs to field-predictions.cjs on both revisions.
  const {cu, sn, zn} = app.materialSources.modern;
  const p = app.estimates({...app.defaults, cu, sn, zn, diameter:190, height:264,
    crownPct:1900/264, hit:5400/264, upper:.855*190, middle:.89*190, wall:200,
    bodyRatio:34, lipScale:100, uneven:9, mass:32*(190/110)**2,
    length:190*1.4, span:190*1.28, angle:32, distance:3});
  return app.estimateSection(p, null, 18750);
}

const mean = a => a.reduce((sum,v) => sum+v, 0)/a.length;
const mape = (f,ref) => 100*mean(f.map((v,i) => Math.abs(v/ref[i]-1)));
const fmt = a => a.map(v => v.toFixed(2)).join(' ');
function report(label, app) {
  const errors = [];
  for (let i=0; i<=15; ++i) {
    const p = prediction(app,i);
    const d = app.inspect(p);
    const base = app.pathBands(d);
    const f = base.map(m => m.f);
    assert.equal(f.length,5);
    assert(f.every(v => Number.isFinite(v) && v>0));
    const ref = app.temples[i];
    if (i<15) errors.push(mape(f,[ref.f,...ref.partials.slice(1)]));
    if (![0,15].includes(i)) continue;
    const hz = i===15 ? [65,133,154,179,202] : [41.5,102,159,233,285];
    const levels = i===15 ? [-2,0,-1,-3,-1] : [-20,0,-3,-5,-2];
    console.log(label, i===15?'Sojiji':'Chion-in', 'kg', d.before.bellMass.toFixed(1),
      'upper mm', (p.wall*p.bodyRatio/100).toFixed(1));
    for (const group of app.audible ? [base,app.audible(d)] : [base]) {
      const freq = group.map(m => m.f);
      const peak = Math.max(...group.map(m => m.amp));
      const db = group.map(m => 20*Math.log10(m.amp/peak));
      assert(db.every(Number.isFinite));
      console.log(group===base?'fixed':'with axial candidates', 'Hz',fmt(freq),
        'MAPE %',mape(freq,hz).toFixed(3),'dB',fmt(db),
        'MAE dB',mean(db.map((v,k) => Math.abs(v-levels[k]))).toFixed(2));
    }
  }
  console.log('15-bell mean MAPE %',mean(errors).toFixed(3));
}

function verify(app) {
  for (const i of [0,1,12,15]) {
    const p = app.templeParams(app.temples[i],false);
    const d = app.inspect(p), b = d.before, c = app.contact(p,b);
    const modal = c.energy.reduce((total,v) => total+v,0);
    const recoil = .5*b.wood.mass*c.returnSpeed**2 + .5*(b.arm*c.impulse)**2/b.I;
    assert(modal>0 && c.energy.every(v => Number.isFinite(v) && v>=0));
    assert(c.impulses.every((v,k) => v>=0 && c.spread[k]>=0 && c.spread[k]<=v));
    assert(modal + c.work + recoil <= b.energy*1.01);
    const other = {...p,azimuth:75,distance:8,micHeight:1.9};
    const e = app.inspect(other);
    assert.equal(d.force,e.force);
    assert.equal(d.seconds,e.seconds);
    assert.deepEqual(c.energy,app.contact(other,e.before).energy);
    assert.notEqual(app.pathBands(d)[1].amp,app.pathBands(e)[1].amp);
    const symmetric = app.inspect({...p,uneven:0});
    assert(app.pathBands(symmetric).every(m => m.pair.length===1));
    assert(app.audible(d).length===5);
    console.log(app.temples[i].name,'contact ms / incident, modal, plastic, recoil J',
      fmt([d.seconds*1000,b.energy,modal,c.work,recoil]));
  }
}
if (process.argv[2]) report('previous',load(process.argv[2]));
const app = load(path.join(__dirname,'..','index.html'));
report('current',app);
verify(app);
