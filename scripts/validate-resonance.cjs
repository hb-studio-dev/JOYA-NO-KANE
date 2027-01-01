// node scripts/validate-resonance.cjs before.html /tmp/bonsho
// No audio or frequency targets are read by the forward model.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
function load(file){
 const s=fs.readFileSync(file,'utf8');
 const dsp=s.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
 const data=s.slice(s.indexOf("const temples=["),s.indexOf("const benchmarks="));
 const hash=require('node:crypto').createHash('sha256').update(dsp).digest('hex');
 console.log(file,'DSP',hash);
 return new Function(dsp+data+'return {stations,surveys,allCases,validationParams,radialSection,'+
   'fieldInputs,fieldSetting,observedCast,airColumn,inspect,render,SR,pathBands,basics,temples,templeParams}')();
}
const next=load(path.join(__dirname,'..','index.html')),prev=load(process.argv[2]),out=process.argv[3];
assert.equal(prev.allCases.length,8);
assert.equal(next.allCases.length,12);
prev.allCases.push(...next.allCases.slice(8));
for(const k of ['shinShape','shin'])prev.fieldInputs[k]=next.fieldInputs[k];
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const fmt=xs=>xs.map(v=>v.toFixed(4)).join(' ');
const avg=rows=>rows[0].map((_,i)=>mean(rows.map(r=>r[i])));
function measure(a,p,row,exclude=[]){
 return avg(a.stations.flatMap((h,j)=>{
   const [d,t]=a.radialSection(p,h),[D,T]=row.readings[j];
   assert(d>0&&t>0);
   return exclude.includes(j)?[]:[[d+2*t-D-2*T,d-D,t-T].map(Math.abs)];
 }));
}
function render(a,p,stage,name,seconds=6){
 if(!out)return;
 const dir=path.join(out,stage);
 fs.mkdirSync(dir,{recursive:true});
 const buf=new Float32Array(a.SR*seconds);
 for(const {left,right,base} of a.render(p,false)){
   for(let i=0;i<left.length&&base+i<buf.length;i++)buf[base+i]=.5*(left[i]+right[i]);
   if(base+left.length>=buf.length)break;
 }
 assert(buf.every(Number.isFinite)&&buf.some(x=>Math.abs(x)>.0001));
 fs.writeFileSync(path.join(dir,name+'.f32'),buf);
}
function modeGroup(d,n,k=0){
 const pair=d.body.list.filter(q=>q.n===n&&q.branch===k&&!q.air);
 const lines=d.spectrum.filter(q=>q.n===n&&q.branch===k&&!q.air);
 return [mean(pair.map(q=>q.freq)),10*Math.log10(lines.reduce((s,q)=>s+q.energy,0)),
    20*Math.log10(Math.hypot(...pair.map(q=>q.transfer)))];
}
for(const [stage,a] of [['before',prev],['after',next]]){
 assert.equal(a.surveys.length,8);
 const sets=[[],[],[]];
 for(const [i,s] of a.allCases.entries()){
   if(i===4)continue;
   const r=[...measure(a,a.validationParams(i,false),s),...measure(a,a.validationParams(i,true),s)];
   console.log(stage,s.name,'OD ID T, then reconstruction',fmt(r));
   sets[i<4?0:i<8?1:2].push(r);
 }
 for(const [j,t] of sets.entries())console.log(stage,['first4','last3','unseen4'][j],fmt(avg(t)));
 for(const id of ['shinShape','shin']){
   const p=a.fieldSetting(id),d=a.inspect(p);
   console.log(stage,id,'wall kg first five',fmt([p.wall,d.before.bellMass,...a.pathBands(d).map(x=>x.f)]));
   render(a,p,stage,id);
 }
 const u=a.validationParams(4,false),m=a.allCases[4],kg=m.kg;
 const rows=m.readings.map(([D,T])=>[D+2*T,T]);
 const full=a.observedCast({p:u,rows,kg});
 const partial=keep=>rows.map(([D,T],j)=>[D,keep.includes(j)?T:0]);
 const three=[1,4,6];
 const settings={basic:u,weight:a.observedCast({p:u,rows:rows.map(()=>[0,0]),kg}).forward,
    outer:a.observedCast({p:u,rows:partial([]),kg}).forward,
    three:a.observedCast({p:u,rows:partial(three),kg}).forward,
    drawing:a.validationParams(4,true),locked:a.observedCast({p:u,rows,kg:0}).forward,full:full.forward};
 for(const [label,p] of Object.entries(settings)){
   const d=a.inspect(p),air=d.before.air;
   const t=measure(a,p,m,label==='three'?three:[])[2];
   const g=[modeGroup(d,2),modeGroup(d,3),modeGroup(d,2,1),modeGroup(d,4)];
   console.log(stage,label,'kg wallMAE 2air freq[02,03,12,04] energy2-3 transfer2-3 dB',
      fmt([d.before.bellMass,t,...air.freqs.slice(0,2),...g.map(v=>v[0]),g[0][1]-g[1][1],g[0][2]-g[1][2]]));
   render(a,p,stage,label,label==='full'||label==='drawing'?30:6);
 }
 if(a===next){
   const q=settings.full;
   assert(Math.max(...measure(a,q,m))<1e-5);
   assert(Math.abs(a.basics(settings.outer).bellMass-kg)<.01);
   for(const j of three)assert(Math.abs(a.radialSection(settings.three,a.stations[j])[1]-rows[j][1])<1e-5);
   const plain={...q,wellDiameter:0,wellDepth:0,clearance:72};
   assert.equal(a.basics(plain).bellMass,a.basics(q).bellMass);
   assert(Math.abs(a.airColumn(plain).litres-a.airColumn(q).litres)<1e-6);
   for(const [id,p] of Object.entries({flat:plain,nopit:{...q,wellDepth:0},open:{...q,clearance:250}})){
     console.log(id,'air',fmt(a.airColumn(p).modes.slice(0,2).map(m=>m.freq)));
     render(a,p,stage,id);
   }
 }
 {
   const q=settings.full;
   for(const angle of [0,30,60,90]){
     for(const r of [3,q.diameter/200+.30]){
       const p={...q,azimuth:angle,distance:r,micHeight:r===3?q.micHeight:0.50};
       render(a,p,stage,(r===3?'ear':'rim')+angle);
     }
   }
 }
}

// Optional investigation of the regression preceding the baseline. Use
// the same shape in two engines. The SWAP tests need no reference audio.
if(process.argv[4]){
 const html=fs.readFileSync(process.argv[4],'utf8');
 const prior=new Function(html.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1]+
  html.slice(html.indexOf("const temples=["),html.indexOf("const benchmarks="))+
  'return {temples,templeParams,inspect,pathBands}')();
 for(const [label,geometry,engine] of [['old',prior,prior],['shape',prev,prior],
       ['engine',prior,prev],['baseline',prev,prev],['current',next,next]]){
   const errors=geometry.temples.map((s,i)=>{
     const p=geometry.templeParams(s,false);
     const bands=engine.pathBands(engine.inspect(p));
     return bands.map((x,k)=>100*Math.abs(x.f/(k?s.partials[k]:s.f)-1));
   });
   console.log('swap',label,'all, by order',fmt([mean(errors.flat()),...avg(errors)]));
 }
}
