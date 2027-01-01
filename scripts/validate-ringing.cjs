// node scripts/validate-ringing.cjs previous.html /tmp/listening [all|presets|zojoji|field|comparison] [index.html]
// Renders use the normal 48 kHz stereo playback path, including the courtyard.
// Reference audio is never loaded in this process.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const [previous,dir,which='all',current=path.resolve(__dirname,'../index.html')]=process.argv.slice(2);
function load(file){
 const s=fs.readFileSync(file,'utf8');
 const dsp=s.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
 const data=s.slice(s.indexOf('const temples=['),s.indexOf('const benchmarks='));
 return new Function(dsp+data+'return {temples,templeParams,inspect,pathBands,partialLevels,render,SR,fieldSetting,observedCast,validationParams,allCases,surveys,fieldOptions:typeof fieldOptions==\'undefined\'?null:fieldOptions,thicknessAt,geometry,alloy,contact}')();
}
const old=load(previous),now=load(current);
const mean=x=>x.reduce((s,v)=>s+v,0)/x.length;
const main={0:'chion',12:'zojoji',13:'eikan',14:'hawaii'};
fs.mkdirSync(dir,{recursive:true});
function render(a,p,key,tag){
 const seconds=key==='zojoji'&&['before','after','lossTrial'].includes(tag)?18:6;
 const x=new Float32Array(seconds*a.SR);
 for(const {left,right,base} of a.render(p,false)){
  for(let j=0;j<left.length&&base+j<x.length;j++)x[base+j]=(left[j]+right[j])*.5;
  if(base+left.length>=x.length)break;
 }
 assert(x.every(Number.isFinite)&&x.some(v=>Math.abs(v)>.0001));
 fs.writeFileSync(path.join(dir,key+'-'+tag+'.f32'),x);
}
function summary(a,i,p){
 const d=a.inspect(p),b=a.pathBands(d),r=a.temples[i],s=a.partialLevels[i];
 const f=b.map(x=>x.f),amp=b.map(x=>20*Math.log10(Math.max(1e-10,x.amp)));
 const freqError=100*mean(f.map((v,j)=>Math.abs(v/(j?r.partials[j]:r.f)-1)));
 const dbError=mean(amp.map((v,j)=>Math.abs(v-Math.max(...amp)-s[j]+Math.max(...s))));
 const mass=d.before.bellMass,ms=d.seconds*1000,broken=!!(d.woodBroken||d.snap||d.changed||d.woodAdded);
 assert([mass,ms,freqError,dbError,...f].every(Number.isFinite));
 const band=(n,k)=>d.spectrum.filter(q=>q.n===n&&q.branch===k&&q.freq<650)
   .map(({freq,amplitude,life})=>({freq,amplitude,life}));
 return {mass,freqError,dbError,ms,f,amp,broken,t60:b[0].time,
   axial:band(3,1),pair:band(5,0),gauges:[.25,.45,.5,.75,1].map(t=>a.thicknessAt(p,t))};
}

// Use identical perturbations across all the other bells. No selection
// of winning settings per source. Preserve independent field settings.
const changes={wide:{courtWidth:24},narrow:{courtWidth:12},
               thin:{waistGauge:-8},thick:{waistGauge:8}};
const field=a=>{
 const {kg,readings}=a.allCases[4];
 return a.observedCast({p:a.validationParams(4,false),rows:readings.map(([d,t])=>[d+2*t,t]),kg}).forward;
};
// Compare the shared propagation change with exactly the same inputs first.
// A second pass adds the physical estimates. Never use reference audio here.
if(which==='comparison'){
 const selected=new Set(process.argv.slice(6));
 const want=key=>!selected.size||selected.has(key);
 function compareWave(key,p,fit){
  render(old,p,key,'before');
  render(now,p,key,'fixed');
  render(now,fit,key,'after');
  render(now,{...p,legacyField:true},key,'replay');
  const file=tag=>path.join(dir,key+'-'+tag+'.f32');
  // The optional switch on the listening page must reproduce the last release.
  assert(fs.readFileSync(file('before')).subarray(0,6*48000*4)
    .equals(fs.readFileSync(file('replay'))),key+' previous release');
  fs.unlinkSync(file('replay'));
 }
 for(const [i,r] of now.temples.entries()){
  const key=main[i]||'temple'+i;
  if(!want(key))continue;
  const base=old.templeParams(old.temples[i]),fit=now.templeParams(r);
  assert.deepEqual(now.templeParams(r,true,true),base);
  const before=summary(old,i,base),fixed=summary(now,i,base),after=summary(now,i,fit);
  assert.deepEqual(before.f,fixed.f);
  assert.equal(before.mass,fixed.mass);
  assert(!after.broken);
  assert(Math.abs(after.mass/before.mass-1)<.0002);
  if(main[i]){
   compareWave(key,base,fit);
   if(key==='hawaii')for(const azimuth of [11,50,40]){
    render(now,{...fit,azimuth},key,'view'+azimuth);
   }
  }else{
   assert(after.freqError<before.freqError,r.name+' frequencies');
   assert(after.dbError<before.dbError,r.name+' levels');
  }
  fs.writeFileSync(path.join(dir,'bell'+i+'.json'),JSON.stringify({name:r.name,before,fixed,after},null,2));
  console.log(key,r.name,before.freqError,after.freqError,before.dbError,after.dbError);
 }
 for(const key of ['senso','ueno','kongou','nikko','shin','kawagoe','peace','hondoji','em']){
  if(!want(key))continue;
  const get=a=>key==='em'?field(a):a.fieldSetting(key);
  const base=get(old);
  assert.deepEqual(get(now),base);
  const input=now.fieldOptions[key==='em'?now.surveys.length+4:key];
  assert(input);
  const fit={...base,...input};
  if(base.stockCheck?.kg){
   assert(Math.abs(now.geometry(fit,now.alloy(fit)).bellMass-base.stockCheck.kg)<.05,key+' mass');
  }
  compareWave(key,base,fit);
  console.log(key);
 }
 return;
}
if(which==='all'||which==='field'){
 for(const key of ['senso','ueno','kongou','nikko','shin','kawagoe','peace','hondoji','em']){
  const get=a=>key==='em'?field(a):a.fieldSetting(key);
  const base=get(now);
  render(old,get(old),key,'before');
  render(now,base,key,'after');
  for(const [tag,v] of Object.entries(changes))render(now,{...base,...v},key,tag);
  console.log(key);
 }
}
for(const [i,r] of now.temples.entries()){
 if(which!=='all'&&which!==(i===12?'zojoji':'presets'))continue;
 const before=old.templeParams(old.temples[i],true),after=now.templeParams(r,true);
 const settings={before,after};
 if(i===12){
  const prior=keys=>({...after,...Object.fromEntries(keys.split(' ').map(k=>[k,before[k]]))});
  Object.assign(settings,{
   oldSection:prior('upper middle bodyRatio belly skirt lipScale roofRatio returnPct shoulder elastic bowGauge waistGauge'),
   oldWood:prior('span mass hardware endCurve angle woodE woodDensity'),
   oldEar:prior('distance azimuth micHeight courtWidth'),
   lossTrial:{...after,viscNS:375,lossPPM:57},
   oldPattern:prior('castAngle uneven'),
   symmetric:{...after,uneven:0},
   fixedWidth:{...after,courtWidth:18},
   noWaist:{...after,waistGauge:0}
  });
 }else{
  for(const [tag,v] of Object.entries(changes))settings[tag]={...after,...v};
 }
 const row={name:r.name};
 for(const [tag,p] of Object.entries(settings)){
  const a=tag==='before'?old:now;
  row[tag]=summary(a,i,p);
  if(main[i])render(a,p,main[i],tag);
 }
 if(i===12){
  assert.equal(row.fixedWidth.mass,row.after.mass);
  assert.deepEqual(row.fixedWidth.f,row.after.f);
  assert.notEqual(row.noWaist.mass,row.after.mass);
  assert.equal(row.symmetric.pair.length,1);
  assert.equal(row.after.pair.length,2);
 }
 assert(!row.after.broken,r.name+' damaged on first strike');
 if(i!==12){
  if(main[i])assert(fs.readFileSync(path.join(dir,main[i]+'-before.f32'))
    .equals(fs.readFileSync(path.join(dir,main[i]+'-after.f32'))));
  for(const t of ['before','narrow','wide']){
   assert.deepEqual(row.after.f,row[t].f);
   assert.equal(row.after.mass,row[t].mass);
  }
 }
 console.log(r.name,row.before.mass,row.after.mass);
 fs.writeFileSync(path.join(dir,'bell'+i+'.json'),JSON.stringify(row,null,2));
}
