// node scripts/validate-profiles.cjs /tmp/3d960a6.html /tmp/bonsho
// No media or measured acoustic targets are passed to the solver.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const root=process.argv[3];
function load(file){
 const s=fs.readFileSync(file,'utf8');
 return new Function(s.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1]+
   s.slice(s.indexOf('const temples=['),s.indexOf('const benchmarks='))+
   'return {temples,templeParams,partialLevels,inspect,pathBands,basics,estimateSection,dimensions,render,SR,'+
   'stations,surveys,drawingSizes,drawingInputs,fromDrawing,radialSection,estimates,materialSources,'+
   'extra:typeof validationSections==="undefined"?null:validationSections,'+
   'profile:typeof museumGauge==="undefined"?null:museumGauge,'+
   'match:typeof pairPeaks==="undefined"?null:pairPeaks}')();
}
const next=load(path.join(__dirname,'..','index.html'));
const prev=load(process.argv[2]);
const mean=xs=>xs.reduce((s,x)=>s+x,0)/xs.length;
const fmt=xs=>xs.map(v=>v.toFixed(4)).join(' ');
const mape=(xs,ys)=>100*mean(xs.map((x,i)=>Math.abs(x/ys[i]-1)));
function score(a,p,r){
 const errors=a.stations.map((h,j)=>{
   const [d,t]=a.radialSection(p,h),[D,T]=r.readings[j];
   assert(d>0&&t>0);
   return [d+2*t-D-2*T,d-D,t-T].map(Math.abs);
 });
 return [0,1,2].map(i=>mean(errors.map(e=>e[i])));
}
function render(a,p,stage,name){
 if(!root)return;
 const dir=path.join(root,stage);
 fs.mkdirSync(dir,{recursive:true});
 const buf=new Float32Array(a.SR*7);
 for(const {left,right,base} of a.render(p,false)){
   for(let i=0;i<left.length&&base+i<buf.length;i++)buf[base+i]=.5*(left[i]+right[i]);
   if(base+left.length>=buf.length)break;
 }
 assert(buf.every(Number.isFinite)&&buf.some(x=>Math.abs(x)>.0001));
 fs.writeFileSync(path.join(dir,name+'.f32'),buf);
}
function table(data){
 return data[0].map((_,i)=>mean(data.map(r=>r[i])));
}
assert.equal(next.surveys.length,8);
assert.equal(next.extra.length,5);
assert.deepEqual(next.match([{freq:100},{freq:200},{freq:300}],[{freq:101},{freq:299}]),[[100,101],[200,null],[300,299]]);
// Reserve the original 8 in both engines. Old code has no separate case
// reader, so append only AFTER construction of its fixed geometry priors.
if(!prev.extra)for(const r of next.extra){
 prev.surveys.push(r);
 prev.drawingSizes.push([r.H,r.h,r.cap]);
}
for(const [stage,a] of [['before',prev],['after',next]]){
 console.log(stage,'profile MAE mm (basic OD/ID/gauge, then 9-point reconstruction OD/ID/gauge)');
 const train=[],fresh=[];
 for(const [i,r] of next.surveys.concat(next.extra).entries()){
   const korean=i===12;
   function physical(p){
     return korean?a.estimates({...p,loopPct:7380/292.5,cu:859,sn:141,zn:0}):p;
   }
   const blind=a.estimateSection(physical(a.drawingInputs(i)),null,0);
   const fit=physical(a.fromDrawing(i));
   const result=[...score(a,blind,r),...score(a,fit,r)];
   if(!korean)(i<8?train:fresh).push(result);
   console.log(r.name,fmt(result));
   if(!korean)continue;
   for(const [key,p] of [['basic',blind],['drawing',fit]]){
     // Withhold all readings that entered the 9 linear interpolants.
     const unused=next.profile.map((T,k)=>{
       const h=(k+1)/26.1;
       if(h>1||a.stations.some(t=>Math.abs(26.1*t-(k+1))<1))return null;
       return Math.abs(a.radialSection(p,h)[1]-T);
     }).filter(x=>x!==null);
     const d=a.inspect(p);
     console.log('museum',key,'additional thickness n / mm',unused.length,fmt([mean(unused)]),
       'kg / first five Hz',fmt([d.before.bellMass,...a.pathBands(d).map(b=>b.f)]));
     render(a,p,stage,key);
   }
 }
 console.log('original 8',fmt(table(train)),'new 4',fmt(table(fresh)));
 const scores=[],decay=[];
 for(const [i,r] of a.temples.entries()){
   const p=a.templeParams(r,false),d=a.inspect(p),b=a.pathBands(d);
   const level=Math.max(...b.map(x=>x.amp));
   const error=mape(b.map(x=>x.f),[r.f,...r.partials.slice(1)]);
   const ref=a.partialLevels[i],mae=mean(b.map((x,j)=>Math.abs(20*Math.log10(x.amp/level)-ref[j]+Math.max(...ref))));
   const li=[error,mae];
   if(r.t60)decay.push(mape([b[0].time],[r.t60]));
   scores.push(li);
   if(i>=13&&i<=14)render(a,p,stage,i===13?'eikan':'hawaii');
   if(a===next){
     assert(b.every(x=>Number.isFinite(x.time)&&x.time>0));
     const budget=d.before.sections[2].budget;
     assert(['matrix','flaws','support','radiation'].every(k=>budget[k]>=0));
     const w=2*Math.PI*d.before.sections[2].freq;
     assert(Math.abs(w*(budget.matrix+budget.flaws+budget.support+budget.radiation)-2*budget.alpha)<1e-8);
   }
   console.log(r.name,'MAPE,dB,T60,kg,tones',fmt([...li,b[0].time,d.before.bellMass,d.spectrum.length]));
 }
 console.log(stage,'MAPE,dB,decay',fmt([...table(scores),mean(decay)]));
 // Other Japanese bells from Kurihara 1981 I & II, Table 1 (Edo rows).
 // Retain exactly the same assumed cap, alloy and striker in both passes.
 const literature=[];
 for(const [name,D,H,h,T,ref] of [
    ['金剛峯寺',98.5,131.2,29.8,88,[108,298,359,418,469]],
    ['浄土寺',94.8,110,28.5,110,[147,345,449,496,565]],
    ['西大寺',95.5,121,30,92,[129,347,457,504,710]]]){
   const p=a.estimateSection(a.dimensions(D,H,h,T),null,0);
   const f=a.pathBands(a.inspect(p)).map(q=>q.f);
   const e=mape(f,ref);literature.push(e);
   console.log(name,'Hz / MAPE',fmt([...f,e]));
 }
 console.log(stage,'extra 3 MAPE',fmt([mean(literature)]));
}

