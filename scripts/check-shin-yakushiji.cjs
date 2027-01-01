// node scripts/check-shin-yakushiji.cjs /tmp/dc972f6.html [index.html]
// The input photo is not redistributed. Each sample is (row, full width)
// in pixels, read approximately from the side walls of the 800 x 1422 view.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
function load(file){
 const s=fs.readFileSync(file,'utf8');
 const dsp=s.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
 const data=s.slice(s.indexOf('const temples=['),s.indexOf('const benchmarks='));
 return new Function(dsp+data+'return {temples,templeParams,partialLevels,widthAt,lipHeight,sideLength,calibration,inspect,pathBands,render,SR,fieldSetting,fieldOptions,observedCast,allCases,validationParams,surveys}')();
}
const old=load(process.argv[2]),now=load(process.argv[3]||'index.html');
const samples=[[249,497],[265,502],[408,580],[463,593],[508,605],[532,611],[589,620],
 [640,626],[690,633],[732,635],[760,633],[796,631],[924,622],[965,619],[1010,616],[1108,608],[1140,606]];
const avg=v=>v.reduce((a,b)=>a+b,0)/v.length;
const get=(a,on)=>a.templeParams(a.temples[6],on);
function projectionError(a,p){
 // Fixed pinhole camera for all comparisons. Project the tangent, not
 // the front of the ring. Hold the endpoint width at the two limits.
 const f=908.448,L=1.554913,h=.844972,c=Math.cos(-.1115202),s=Math.sin(-.1115202);
 const nodes=Array.from({length:1001},(_,i)=>{
   const t=i/1000,z=a.sideLength(p)*(1-t)+a.lipHeight(p)-h;
   const r=a.widthAt(p,t)/200,d=L*c+z*s,front=r*r*c/d;
   return [711-f*(z*c-L*s+front*s)/(d-front*c),2*f*r/Math.sqrt(d*d-r*r*c*c)];
 });
 return avg(samples.map(([y,w])=>{
   const i=nodes.findIndex(pt=>pt[0]>=y);
   if(i<=0)return Math.abs(w-nodes[i<0?nodes.length-1:0][1]);
   const [u,x]=nodes[i-1],[v,b]=nodes[i];
   return Math.abs(w-x-(b-x)*(y-u)/(v-u));
 }));
}
function evaluate(a,on){
 const p=get(a,on),r=a.temples[6],d=a.inspect(p),bands=a.pathBands(d);
 const db=b=>{
   const levels=b.map(m=>20*Math.log10(m.amp));
   return avg(levels.map((x,i)=>Math.abs(x-Math.max(...levels)+40-a.partialLevels[6][i])));
 };
 const mic={...p,azimuth:90,distance:3,micHeight:p.clearance/100};
 const out={photoPx:projectionError(a,p),kg:d.before.bellMass,
   freq:bands.map(b=>b.f),mae:100*avg(bands.map((b,i)=>Math.abs(b.f/(i?r.partials[i]:r.f)-1))),
   kurihara:100*avg(bands.map((b,i)=>Math.abs(b.f/r.partials[i]-1))),
   // Okuma's independently tabulated ascending frequency ratios need
   // not be the same modes. This rank comparison is a sensitivity check.
   okuma:100*avg(bands.map((b,i)=>Math.abs(b.f/(r.f*[1,2.75,4.43,4.60,4.71][i])-1))),
   relativeDb:db(bands),surveyMicDb:db(a.pathBands(a.inspect(mic)))};
 assert(!d.changed&&!d.woodBroken&&!d.snap&&!d.woodAdded);
 return out;
}
const off=get(now,false),on=get(now,true);
for(const k of ['upper','middle','skirt','lipScale','diameter','height','crownPct','loopPct','wall','hit'])
 assert.equal(off[k],on[k],k);
assert.equal(on.diameter,104.3);
assert.equal(on.hit*on.height/100,50.6);
assert.equal(on.wall,64);
assert(Math.abs(now.sideLength(on)+now.lipHeight(on)-1.374)<1e-8);
for(let i=0;i<=100;i++)assert.equal(now.widthAt(on,i/100),now.widthAt(off,i/100));
for(const use of [false,true]){
 const pre=evaluate(old,use),post=evaluate(now,use);
 console.log(use?'ON':'OFF',JSON.stringify({pre,post}));
 assert(post.photoPx<pre.photoPx&&post.photoPx<10);
 assert(post.mae<pre.mae);
 if(use){assert(post.relativeDb<pre.relativeDb);assert(post.surveyMicDb<pre.surveyMicDb)}
 let peak=0;
 for(const {left,right,base} of now.render(get(now,use),false)){
   for(const channel of [left,right])for(const v of channel)peak=Math.max(peak,Math.abs(v));
   if(base+left.length>=6*now.SR)break;
 }
 assert(Number.isFinite(peak)&&peak>1e-4&&peak<=1);
}
// Check all other public presets and the extra validation cases at the
// inputs to the solver and at the only change to the common regression.
function same(p,q){
 assert.deepEqual(p,q);
 assert.deepEqual(old.calibration(p),now.calibration(q));
}
for(const [i,r] of now.temples.entries()){
 same(old.templeParams(old.temples[i],true,true),now.templeParams(r,true,true));
 if(i!==6)for(const use of [false,true])same(old.templeParams(old.temples[i],use),now.templeParams(r,use));
}
for(const key of ['senso','ueno','kongou','nikko','shin','kawagoe','peace','hondoji','em']){
 const getCase=a=>{
   if(key!=='em')return a.fieldSetting(key);
   const {kg,readings}=a.allCases[4];
   return a.observedCast({p:a.validationParams(4,false),rows:readings.map(([d,t])=>[d+2*t,t]),kg}).forward;
 };
 const k=key==='em'?now.surveys.length+4:key;
 same(getCase(old),getCase(now));
 same({...getCase(old),...old.fieldOptions[k]},{...getCase(now),...now.fieldOptions[k]});
}
console.log('Other 24 preset and validation cases unchanged.');
