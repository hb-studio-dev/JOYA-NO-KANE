// node scripts/validate-profiles.cjs /tmp/951151f.html /tmp/bonsho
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
   'stockLimit,trialProfile,fieldInputs,fieldSetting,surveyMedian,recordMass,validationParams,'+
   'cast:typeof castSections==="undefined"?null:castSections,'+
   'observed:typeof observedCast==="undefined"?null:observedCast,'+
   'slice:typeof stockSlice==="undefined"?null:stockSlice,'+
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
assert.equal(next.cast.length,3);
assert.equal(prev.extra.length,5);
// Extend only the old, evaluation-only drawing selector, never the set
// used by surveyMedian. Old last-item special case is Korean so keep it last.
if(!prev.cast)prev.extra.splice(4,0,...next.cast);
const spec=next.fieldInputs.kawagoe;
prev.fieldInputs.kawagoe=spec;
for(const [stage,a] of [['before',prev],['after',next]]){
 const tests=[];
 for(const [j,r] of next.cast.entries()){
   const i=j+(a===prev&&!prev.cast?4:5);
   const basic=a.validationParams(i,false);
   const fit=a.validationParams(i,true);
   const row=[...score(a,basic,r),...score(a,fit,r)];
   tests.push(row);
   console.log(stage,r.name,'OD, ID, wall MAE (mm), then 9-point fit',fmt(row));
 }
 console.log(stage,'new 3',fmt(table(tests)));
 for(const i of [0,2,15]){
   const r=a.temples[i],p=a.templeParams(r,false),kg=1000*a.recordMass[i];
   const b=a.basics(p);
   const trial=a.trialProfile(p,kg);
   const ref=[r.f,...r.partials.slice(1)];
   const freq=q=>a.pathBands(a.inspect(q)).map(m=>m.f);
   const err=q=>mape(freq(q),ref);
   console.log(stage,r.name,'kg prior, final, envelope, target, stress; MAPE final and stress',
     fmt([p.stockCheck?.initial??b.bellMass,b.bellMass,a.stockLimit(p,b),kg,a.basics(trial).bellMass,err(p),err(trial)]));
   if(a===next){
     assert(Math.abs(b.bellMass-kg)<=Math.abs(p.stockCheck.initial-kg)+1e-6);
     for(const thickness of [.001,.12,.52]){
       const wall=a.slice({...p,uneven:65},.58,.6,thickness,128);
       const area=mean(Array.from(wall,x=>(.6-thickness*x)**2));
       assert(Math.abs(area-(.6-thickness)**2)<1e-10);
     }
   }
 }
 const [,D,H,h,,stock,kg]=spec,priorT=D*10*a.surveyMedian(s=>s.T/s.D);
 const basic=a.estimateSection(a.dimensions(D,H,h,priorT,stock),null,0);
 if(a===next)assert.deepEqual(basic,a.fieldSetting('kawagoeShape'));
 for(const [name,p] of [['shape',basic],['mass',a.fieldSetting('kawagoe')]]){
   const m=a.inspect(p);
   console.log(stage,'Kawagoe',name,'T mm, kg, Hz',fmt([p.wall,m.before.bellMass,...a.pathBands(m).map(v=>v.f)]));
   render(a,p,stage,name);
 }
}
const museum=next.extra[4];
const p=next.validationParams(4,false);
const rows=museum.readings.map(([D,T])=>[D+2*T,T]);
const args={p,kg:museum.kg,rows};
const cast=next.observed(args);
assert(Math.abs(cast.kg-args.kg)<Math.abs(cast.shapeMass-args.kg));
const measured=next.observed({...args,peaks:[64.5,189.6,282.1].map(freq=>({freq}))});
assert.deepEqual(cast.forward,measured.forward);
assert.deepEqual(cast.freq,measured.freq);
const errors=score(next,cast.forward,museum);
console.log('measured gauges, mass before/after kg, OD ID wall errors, matches',fmt([cast.shapeMass,cast.kg,...errors]),measured.matches);
assert(Math.max(...errors)<.001);
assert.throws(()=>next.observed({...args,rows:rows.map(()=>[100,120])}));
render(next,cast.forward,'after','gauged');
render(next,next.observed({...args,kg:0}).forward,'after','gaugedOnly');
// Change only the nine corrections in the previous acoustic solver,
// keeping its cap, lip, material, microphone and impact unchanged.
// The Korean drawing was moved to the end of the old test selector.
const last=prev.cast?4:prev.extra.length-1;
const fitted=prev.validationParams(last,true);
for(const [key,od,wall] of [['coarse',0,0],['outer',1,0],['wall',0,1],['both',1,1]]){
 const contour=fitted.contour.map(([d,t])=>[od*d,wall*t]);
 const r={...fitted,contour};
 const state=prev.inspect(r);
 console.log('ablation',key,'kg Hz',fmt([state.before.bellMass,...prev.pathBands(state).map(b=>b.f)]));
 render(prev,r,'before',key);
}
