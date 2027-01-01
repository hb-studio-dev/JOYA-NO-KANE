// node scripts/validate-listening.cjs previous.html /tmp/listening [all|temples|field] [index.html]
// Renders use the normal 48 kHz stereo playback path, including the courtyard.
// Reference audio is never loaded in this process.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const [previous,dir,which='all',current=path.resolve(__dirname,'../index.html')]=process.argv.slice(2);
function load(file){
 const s=fs.readFileSync(file,'utf8');
 const dsp=s.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
 const data=s.slice(s.indexOf('const temples=['),s.indexOf('const benchmarks='));
 return new Function(dsp+data+'return {temples,templeParams,inspect,pathBands,partialLevels,render,SR,fieldSetting,observedCast,validationParams,allCases}')();
}
const old=load(previous),now=load(current);
const mean=x=>x.reduce((s,v)=>s+v,0)/x.length;
const main={0:'chion',12:'zojoji',13:'eikan',14:'hawaii'};
fs.mkdirSync(dir,{recursive:true});
function render(a,p,key,tag){
 const x=new Float32Array(6*a.SR);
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
 return {mass,freqError,dbError,ms,f,amp,broken,t60:b[0].time};
}
if(which!=='field'){
 const rows=[];
 for(const [i,r] of now.temples.entries()){
  const before=old.templeParams(old.temples[i],false),after=now.templeParams(r,true);
  const control=now.templeParams(r,false);
  const withoutTip={...after,endCurve:32},withoutGauge={...after,bowGauge:0};
  const variants={before,after,withoutTip,withoutGauge};
  const record={name:r.name};
  if(i===12){
   const subset=keys=>Object.fromEntries(keys.split(' ').map(k=>[k,after[k]]));
   const wood=subset('span length mass hardware woodDensity woodE angle hit endCurve');
   const position=subset('azimuth distance micHeight');
   const metal=subset('elastic uneven castAngle lossPPM viscNS');
   const shape=subset('upper middle diameter shoulder wall bodyRatio belly bowGauge skirt lipScale roofRatio returnPct');
   Object.assign(variants,{diameter:{...control,diameter:after.diameter},wood:{...control,...wood},
    position:{...control,...position},shape:{...control,...shape},metal:{...control,...metal},
    casting:{...control,...shape,...metal},existing:{...withoutGauge,endCurve:32},
    noPosition:{...control,...shape,...metal,...wood},noWood:{...control,...shape,...metal,...position}});
  }
  if(i===14){
   // These visits share all bell and striker parameters with A.
   variants.viewC={...after,azimuth:50};
   variants.viewBD={...after,azimuth:10};
  }
  if(i===12){
   // An independent inversion restricted to controls available before
   // this change. The public preset at the time used the blind profile.
   variants.retuned={...before,diameter:176.6,upper:168,middle:175.525,
    bodyRatio:65.868,roofRatio:120,shoulder:-52,belly:-42.163,lipScale:87.007,
    returnPct:105.384,skirt:17.413,elastic:89,azimuth:144,distance:2.5,
    micHeight:1.2,angle:16,uneven:.6,castAngle:0,mass:64.8,hardware:8.1,
    lossPPM:450,viscNS:20};
  }
  for(const [tag,p] of Object.entries(variants)){
   const a=tag==='before'||tag==='retuned'?old:now;
   record[tag]=summary(a,i,p);
   if(main[i])render(a,p,main[i],tag);
  }
  assert(!record.after.broken,r.name+' damaged on first strike');
  const plain=summary(now,i,control);
  for(const k of ['mass','freqError','dbError'])assert(Math.abs(plain[k]-record.before[k])<1e-7,r.name+' prediction changed '+k);
  rows.push(record);
  console.log(r.name,...['before','after'].flatMap(t=>['freqError','dbError','mass'].map(k=>record[t][k].toFixed(3))));
  fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify(rows,null,2));
 }
}
if(which!=='temples'){
 // Additional field recordings. Hold the bell and impact fixed across
 // recordings and test the same small set of physical perturbations.
 const settings={flat:{endCurve:5},round:{endCurve:64},side:{azimuth:30},back:{azimuth:150},far:{distance:10}};
 const field=a=>{
  const {kg,readings}=a.allCases[4];
  return a.observedCast({p:a.validationParams(4,false),rows:readings.map(([d,t])=>[d+2*t,t]),kg}).forward;
 };
 for(const key of ['senso','ueno','kongou','nikko','shin','kawagoe','peace','hondoji','em']){
  const get=a=>key==='em'?field(a):a.fieldSetting(key);
  const base=get(now);
  render(old,get(old),key,'before');
  render(now,base,key,'after');
  for(const [tag,v] of Object.entries(settings))render(now,{...base,...v},key,tag);
  console.log(key);
 }
}
