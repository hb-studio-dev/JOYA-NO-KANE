// node scripts/validate-stock.cjs [temporary directory for 7 s mono 48 kHz f32le trials] [--scan]
// Use the page's actual inputs, including its estimate of the hanger height.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dsp = html.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
const presets = html.slice(html.indexOf('const temples=['),html.indexOf('const benchmarks='));
const app = new Function(dsp + presets +
  'return {temples,templeParams,priorParams,recordMass,stockLimit,trialProfile,basics,measureCast,' +
  'thicknessAt,sideLength,bellyPosition,rise,crownPart,section,quadrature,render,SR}')();
const dir = process.argv.slice(2).find(x=>x!=='--scan');
if (dir) fs.mkdirSync(dir,{recursive:true});
const round = a => a.map(x => +x.toFixed(3));

function check(p, r) {
  const m = app.basics(p);
  const {bellMass,shellMass,headMass,reliefMass,zoneMass} = m;
  assert(Math.abs(zoneMass.reduce((a,b)=>a+b,0)+headMass+reliefMass-bellMass)<1e-6);
  const fine = app.section(p,3);
  assert(fine.every(([r,z,ri,zi]) => r>ri && ri>0 && zi>=z-1e-10));
  const volume = app.quadrature(fine,true,p).points.reduce((a,b)=>a+2*Math.PI*b.volume,0);
  const delta = Math.abs(volume*m.m.rho/shellMass-1);
  assert(delta<.01,r.name+' section convergence '+delta);
  assert(Math.abs(app.thicknessAt(p,1)-p.wall)<1e-6);
  assert(Math.abs(app.thicknessAt(p,1-1e-7)-p.wall)<1e-6);
  const u = (1-app.crownPart(p))*p.height*.0025/app.sideLength(p);
  const t = app.thicknessAt(p,u);
  if (r.upperWall) assert(Math.abs(t-r.upperWall)<.001,r.name+' gauge '+t);
  const measured = app.measureCast(p);
  const f = measured.modes.map(v=>v.f);
  const ref = [r.f,...r.partials.slice(1)];
  const error = f.reduce((s,x,i)=>s+100*Math.abs(x/ref[i]-1)/ref.length,0);
  assert(f.length===ref.length && Number.isFinite(error));
  return {kg:round([bellMass,shellMass,headMass,reliefMass]),refinePct:+(100*delta).toFixed(4),
    boundKg:Math.round(app.stockLimit(p,m)),mm:round([t,app.thicknessAt(p,app.bellyPosition(p)),p.wall]),
    Hz:round(f),mape:+error.toFixed(3)};
}

function render(p,name) {
  const samples = new Float32Array(7*app.SR);
  for(const {left,right,base} of app.render(p,false)){
    for(let i=0;i<left.length && base+i<samples.length;i++)samples[base+i]=.5*(left[i]+right[i]);
    if(base+left.length>=samples.length)break;
  }
  assert(samples.every(Number.isFinite) && samples.some(x=>Math.abs(x)>.0001));
  fs.writeFileSync(path.join(dir,name+'.f32'),samples);
}
// Independent of the interactive trial path. At fixed mouth gauge and
// outer widths, solve for the upper gauge at a grid of lower profiles.
// These counterfactual sections are never used to choose the default.
function scan(p,kg) {
  const values = [];
  for(const scale of [1,1.5,2,3]){
    for(let belly=-75;belly<=145;belly+=20){
      const a = {...p,lipScale:p.lipScale*scale,belly};
      let lo=5,hi=95;
      for(let n=0;n<20;n++){
        a.bodyRatio=.5*(lo+hi);
        if(app.basics(a).bellMass<kg)lo=a.bodyRatio;
        else hi=a.bodyRatio;
      }
      if(Math.abs(app.basics(a).bellMass-kg)>.2)continue;
      values.push(app.measureCast(a).modes[1].f);
    }
  }
  assert(values.length>0 && values.every(Number.isFinite));
  console.log('matched profiles / second partial range Hz',values.length,round([Math.min(...values),Math.max(...values)]));
}
for(const [i,r] of app.temples.entries()){
  const p = app.templeParams(r,false);
  const base = check(p,r);
  console.log(r.name,JSON.stringify(base));
  const kg = app.recordMass[i]*1000;
  // Only the original mass-constrained section solves for recordMass.
  // Keep checking the photo profile above, including its own mass balance.
  if([1,8,10,12].includes(i)){
    const surveyed = app.priorParams(r,false);
    assert(Math.abs(app.basics(surveyed).bellMass-kg)<.05);
  }
  if(i!==0 && i!==15)continue;
  const q = app.trialProfile(p,kg);
  const forced = check(q,r);
  assert(Math.abs(forced.kg[0]-kg)<.05 && q.wall===p.wall);
  assert((base.boundKg<kg)===(i===0));
  console.log(r.name+' 重量優先',JSON.stringify(forced));
  if(i===0){
    const s=280/p.diameter;
    const alt={...p,wall:300,diameter:280,upper:p.upper*s,middle:p.middle*s};
    const m=app.basics(alt);
    console.log('rounded dimensions kg / bound kg',round([m.bellMass,app.stockLimit(alt,m)]));
  }
  if(process.argv.includes('--scan'))scan(p,kg);
  if(dir)render(q,i===0?'chion':'soji');
}
