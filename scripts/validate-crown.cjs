// node scripts/validate-crown.cjs /tmp/6eb1bb4.html /tmp/crown
// No access to audio during the simulation. Leave the two validation
// bells out of all calibration arrays and read inputs from the same UI.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
function load(file){
  const s=fs.readFileSync(file,'utf8');
  const dsp=s.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
  const presets=s.slice(s.indexOf('const temples=['),s.indexOf('const benchmarks='));
  return new Function(dsp+presets+'return {temples,templeParams,fieldInputs,fieldSetting,dimensions,estimateSection,render,SR,describe,inspect,pathBands,basics,SoundField,PeakGuard,exchange:typeof exchange==="function"?exchange:null}')();
}
const current=load(path.join(__dirname,'..','index.html'));
const previous=load(process.argv[2]);
const dir=process.argv[3];
function render(app,p,out,name){
  const samples=new Float32Array(7*app.SR);
  for(const {left,right,base,first} of app.render(p)){
    if(first)assert(!first.damage&&!first.wear,'Unexpected damage in '+name);
    for(let i=0;i<left.length&&base+i<samples.length;i++)samples[base+i]=.5*(left[i]+right[i]);
    if(base+left.length>=samples.length)break;
  }
  assert(samples.every(Number.isFinite)&&samples.some(x=>Math.abs(x)>.0001));
  fs.writeFileSync(path.join(out,name+'.f32'),samples);
}
for(const [version,app] of [['before',previous],['after',current]]){
  const out=path.join(dir,version);
  fs.mkdirSync(out,{recursive:true});
  for(const id of ['peace','hondoji']){
    const [,D,H,h,T,stock,kg]=current.fieldInputs[id];
    const p=app.estimateSection(app.dimensions(D,H,h,T,stock),null,kg);
    if(app===current)assert.deepEqual(p,app.fieldSetting(id));
    const mass=app.basics(p).bellMass;
    if(kg)assert(Math.abs(mass-kg)<.01);
    console.log(version,id,{D,H,h,T,stock,kg,wall:p.wall,mass});
    render(app,p,out,id);
  }
  for(const i of [0,15]){
    const p=app.templeParams(app.temples[i],false),d=app.inspect(p);
    const modes=app.pathBands(d);
    const db=modes.map(q=>20*Math.log10(q.amp/Math.max(...modes.map(x=>x.amp))));
    console.log(version,app.temples[i].name,'kg',d.before.bellMass,'zones',d.before.zoneMass,
      'Hz',modes.map(q=>q.f.toFixed(2)),'direct dB',db.map(x=>x.toFixed(2)),d.before.exchangeInfo||'');
  }
}

// Check that angular asymmetry transfers energy, and no velocity norm is
// gained in a change of basis. Two nearly resonant unit-mass oscillators,
// with a unit impulse only on the first. Evaluate undamped beat transfer.
const toy=()=>[2,3].map((n,i)=>({n,axis:0,branch:0,freq:100+i,
  trace:new Float64Array([1,0]),point:1-i,drive:1-i,alpha:.1,re:1,im:0,dr:0,di:0,gx:0,gy:0}));
const p=current.templeParams(current.temples[0],false);
const symmetric=toy(),coupled=toy();
assert.equal(current.exchange(symmetric,{...p,uneven:0}).links,0);
assert.equal(current.exchange(coupled,p).links,1);
const power=coupled.map(q=>q.drive**2);
assert(Math.abs(power[0]+power[1]-1)<1e-10);
const beat=1/Math.abs(coupled[0].freq-coupled[1].freq);
const transfer=4*power[0]*power[1];
assert(transfer>0&&transfer<=1+1e-10);
console.log('Synthetic pair, beat s and maximum envelope transfer',beat,transfer);
const initial=current.describe(p);
assert(initial.exchangeInfo.links>0&&initial.exchangeInfo.participation>0);
assert.equal(current.describe({...p,uneven:0}).exchangeInfo.links,0);
assert.equal(current.describe({...p,distance:p.distance+20}).exchangeInfo.links,initial.exchangeInfo.links);
const taller={...p,loopPct:p.loopPct*1.2};
const moved=current.describe(taller);
assert(moved.headMass>initial.headMass);
assert.notEqual(moved.sections[2].freq,initial.sections[2].freq);
assert.equal(current.describe(p).sections[2].freq,initial.sections[2].freq);

// At constant distance the worklet inputs must give the exact samples
// of the offline path. Exercise both the three- and five-channel buses.
for(const trial of [p,{...p,wall:12,angle:62,mass:530,strength:18,tough:2}]){
  const a=current.render(trial,true).next().value;
  const b=current.render(trial,false).next().value;
  const field=new current.SoundField(current.SR,a.first.scene),guard=new current.PeakGuard(current.SR);
  const l=new Float32Array(a.left.length),r=new Float32Array(l.length);
  const input=[a.left,a.offAxis,a.groundDelta,...(a.fx||[])];
  assert.equal(input.length,trial===p?3:5);
  for(let j=0;j<l.length;j+=128)field.process(input,l,r,j/current.SR,j,Math.min(128,l.length-j));
  guard.process(l,r,l,r);
  assert(l.every((v,i)=>Number.isFinite(v)&&v===b.left[i]&&r[i]===b.right[i]));
  console.log('Matched stereo samples per channel',input.length,l.length);
}
const thin=current.describe({...p,loopPct:6,wall:1});
assert(thin.f>0&&thin.list.every(q=>Number.isFinite(q.freq)&&Number.isFinite(q.transfer)));
