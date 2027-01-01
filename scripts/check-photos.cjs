// node scripts/check-photos.cjs /tmp/6f32730.html /tmp/photos [index.html] [preset indices ...]
// All three versions are rendered from physical inputs only.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
function load(file){
 const s=fs.readFileSync(file,'utf8');
 const dsp=s.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
 const data=s.slice(s.indexOf('const temples=['),s.indexOf('const benchmarks='));
 return new Function(dsp+data+'return {temples,templeParams,partialLevels,inspect,pathBands,widthAt,thicknessAt,sideLength,lipHeight,fieldSetting,fieldOptions,render,SR,priorParams:typeof priorParams==="undefined"?null:priorParams}')();
}
const [before,dir,current='index.html',...selection]=process.argv.slice(2);
const old=load(before),now=load(current),mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const names={0:'chion',12:'zojoji',13:'eikan',14:'hawaii',16:'senso',18:'kongou',20:'shin',21:'kawagoe',22:'peace',23:'hondoji'};
const inputs=(a,i)=>i<16?a.templeParams(a.temples[i]):{...a.fieldSetting(names[i]),...a.fieldOptions[names[i]]};
fs.mkdirSync(dir,{recursive:true});
function exterior(a,p){
 return Array.from({length:101},(_,k)=>a.widthAt(p,Math.min(1,(a.sideLength(p)+a.lipHeight(p))*k/100/a.sideLength(p))));
}
function summary(a,i,p){
 const d=a.inspect(p),b=a.pathBands(d),t=a.temples[i],l=a.partialLevels[i];
 const f=b.map(q=>q.f),amp=b.map(q=>20*Math.log10(q.amp)),kg=d.before.bellMass;
 const w=exterior(a,p);
 assert([kg,...w,...f,...amp].every(Number.isFinite));
 assert(!d.snap&&!d.changed&&!d.woodBroken&&!d.woodAdded,'damage at '+i);
 for(let k=0;k<=100;k++){
  const u=k/100,x=a.thicknessAt(p,u);
  assert(x>0&&x<a.widthAt(p,u)*5,'inner radius at '+i);
 }
 return {kg,w,f,shoulder:p.upper,mid:p.middle,sideCm:(a.sideLength(p)+a.lipHeight(p))*100,t60:b[0].time,db:amp.map(x=>x-Math.max(...amp)),...(t?{
  mape:mean(f.map((v,j)=>100*Math.abs(v/(j?t.partials[j]:t.f)-1))),
  mae:mean(amp.map((v,j)=>Math.abs(v-Math.max(...amp)-l[j]+Math.max(...l))))
 }:{})};
}
function render(a,p,file){
 const samples=new Float32Array(6*a.SR);
 let max=0;
 for(const {left,right,base} of a.render(p,false)){
  for(let j=0;j<left.length&&base+j<samples.length;j++){
   max=Math.max(max,Math.abs(left[j]),Math.abs(right[j]));
   samples[base+j]=(left[j]+right[j])/2;
  }
  if(base+left.length>=samples.length)break;
 }
 assert(max>.0001&&max<=1,file);
 fs.writeFileSync(file,samples);
}
for(const i of [...now.temples.keys(),16,18,20,21,22,23]){
 if(selection.length&&!selection.includes(String(i)))continue;
 const p=inputs(old,i),q=inputs(now,i),name=names[i];
 if(i<16){
  const r=now.temples[i];
  assert.deepEqual(now.priorParams(r),p);
  assert.deepEqual(now.templeParams(r,true,true),old.templeParams(old.temples[i],true,true));
  if(i===6||i===9)assert.deepEqual(q,p);
  else{
   const x=exterior(now,now.templeParams(r,false));
   assert(exterior(now,q).every((d,j)=>Math.abs(d-x[j])<1e-8),'different exteriors at '+i);
  }
  if(r.upperWall)assert(Math.abs(q.bodyRatio*q.wall/100-r.upperWall)<.001);
  if(i<13||i===15)assert.equal(p.wall,q.wall);
 }else assert.deepEqual(old.fieldSetting(name),now.fieldSetting(name));
 for(const k of ['diameter','height','crownPct','loopPct','hit','cu','sn','zn'])assert.equal(p[k],q[k],k);
 const row={name:now.temples[i]?.name||name,before:summary(old,i,p),after:summary(now,i,q)};
 if(i!==6&&i!==9){
  const changed={...p};
  for(const k of ['upper','middle','skirt'])changed[k]=q[k];
  changed.lipScale=q.lipScale*q.wall/p.wall;
  if(q.contour)changed.contour=q.contour.map(([v],j)=>[v,p.contour?.[j]?.[1]??0]);
  assert(exterior(now,changed).every((v,j)=>Math.abs(v-row.after.w[j])<1e-7),'geometry control '+i);
  if(!name){
   const d=now.inspect(changed),t=now.temples[i];
   row.geometryError=mean(now.pathBands(d).map(({f},j)=>100*Math.abs(f/(j?t.partials[j]:t.f)-1)));
   assert(Number.isFinite(row.geometryError));
   row.geometryDamage=!!(d.changed||d.snap||d.woodBroken||d.woodAdded);
  }else for(const [key,params] of [['before',p],['fixed',changed],['after',q]]){
   const file=dir+'/'+name+'-'+key+'.f32';
   render(key==='before'?old:now,params,file);
  }
 }
 fs.writeFileSync(dir+'/photo'+i+'.json',JSON.stringify(row,null,2));
 console.log(i,row.name,row.after.kg,row.after.mape,row.after.mae);
}
for(const k of ['ueno','nikko'])assert.deepEqual(now.fieldOptions[k],old.fieldOptions[k]);
