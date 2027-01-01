// node scripts/validate-sections.cjs   (Node.js, no network or packages)
// Compare the same thirteen surveyed bells, with and without estimateSection.
// The four regressions motivated this model, so this is a diagnostic split,
// not a blind test. Eikando and Oahu do not have surveyed rim thicknesses.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const dsp = html.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
const presets = html.slice(html.indexOf('const temples=['), html.indexOf('const benchmarks='));

// Execute the local app's solver and preset definitions in a fresh scope
// per arm. Clear both the estimate cache and the FEM cache between arms.
function solver(reconstruct) {
  return new Function('reconstruct', dsp + presets + `
    if (!reconstruct) estimateSection = p => p;
    return {
      refs: temples.slice(0,13),
      predict: r => templeParams(r,false),
      measure: p => {
        const result = measureCast(p);
        if (result.damage) throw Error('Unexpected damage');
        return result.modes.map(m => m.f);
      },
      disableCalibration: () => {
        calibration = () => ({scale:[], receiver:[]});
      }
    };
  `)(reconstruct);
}
const all = Array.from({length:13}, (_,i) => i);
const excluded = [0,6,8,12];
const nine = all.filter(i => !excluded.includes(i));
const mean = xs => xs.reduce((a,b) => a+b,0) / xs.length;
const dot = (x,y) => x.reduce((s,v,k) => s+v*y[k],0);
function score(f,ref) {
  assert.equal(f.length,5);
  assert(f.every(v => v > 0 && Number.isFinite(v)));
  return 100*mean(f.map((v,j) => Math.abs(v/ref[j]-1)));
}

// Independent check of frequency prediction. Discard both production
// correction tables, then learn log(reference/raw) for each mode using
// only the training rows. Predictors are log rim/diameter and log side/
// diameter. Center to leave the intercept unpenalized. Fixed ridge 0.04.
function fit(rows) {
  const mx = mean(rows.map(r => r.x)), my = mean(rows.map(r => r.y));
  const x = rows.map(r => r.x-mx), y = rows.map(r => r.y-my);
  const a = dot(x,x)+.04, b = dot(x,y), c = dot(y,y)+.04;
  const det = a*c-b*b;
  const coef = Array.from({length:5}, (_,j) => {
    const z = rows.map(r => Math.log(r.ref[j]/r.raw[j]));
    const xz = dot(x,z), yz = dot(y,z);
    return [mean(z),(c*xz-b*yz)/det,(a*yz-b*xz)/det];
  });
  return ({x,y,raw}) => raw.map((f,j) => f*Math.exp(dot(coef[j],[1,x-mx,y-my])));
}
function evaluate(reconstruct) {
  const app = solver(reconstruct);
  assert.equal(app.refs.length,13);
  const inputs = app.refs.map(r => app.predict(r));
  const live = inputs.map(p => app.measure(p));
  app.disableCalibration();
  const rows = inputs.map((p,i) => {
    const r = app.refs[i];
    assert.equal(p.diameter, r.D);
    assert.equal(p.wall, r.T);
    if (r.upperWall) assert(Math.abs(p.wall*p.bodyRatio/100-r.upperWall)<.0001);
    assert(Math.abs(p.height*p.hit/100-r.h)<.012);
    assert(p.upper <= p.middle && p.middle <= p.diameter);
    const ref = [r.f,...r.partials.slice(1)];
    return {name:r.name,ref,live:score(live[i],ref),raw:app.measure(p),
      x:Math.log(.1*p.wall/p.diameter),y:Math.log(r.H/p.diameter)};
  });
  const predict = fit(nine.map(i => rows[i]));
  return rows.map((r,i) => {
    const leaveOneOut = fit(rows.filter((_,k) => k!==i));
    return {name:r.name,live:r.live,loo:score(leaveOneOut(r),r.ref),
      held:excluded.includes(i) ? score(predict(r),r.ref) : null};
  });
}
const before = evaluate(false), after = evaluate(true);
function summary(ids,metric) {
  return [before,after].map(rows => mean(ids.map(i => rows[i][metric])).toFixed(3)).join(' → ');
}
console.table(all.map(i => ({
  '寺院':after[i].name, '共通式 (%)':summary([i],'live'),
  '残り12口から予測 (%)':summary([i],'loo'),
  '別の9口から予測 (%)':excluded.includes(i) ? summary([i],'held') : '—'
})));
console.log('13口の交差検証 (%)',summary(all,'loo'));
console.log('4口同時に除外 (%)',summary(excluded,'held'));
