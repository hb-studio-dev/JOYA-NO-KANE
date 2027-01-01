// node scripts/check-calibration.cjs before.html
// Swap only the global acoustic map. Leave the new structure, air,
// contact, measurement solver and directionality identical.
const fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(file,'utf8');
const s=read(path.join(__dirname,'..','index.html')),old=read(process.argv[2]);
const data=s.slice(s.indexOf('const temples=['),s.indexOf('const benchmarks='));
const dsp=s.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
function map(x){return x.slice(x.indexOf('function calibration(p){'),x.indexOf('// Near-resonant exchange'))}
const run=code=>new Function(code+data+'return {temples,inspect,pathBands,templeParams,validationParams,observedCast,allCases}')();
for(const [label,code] of [['prior map',dsp.replace(map(dsp),map(old))],['current',dsp]]){
 const a=run(code),res=[],all=[];
 for(const [i,t] of a.temples.entries()){
   const bands=a.pathBands(a.inspect(a.templeParams(t,false)));
   bands.forEach((q,k)=>{
     const delta=q.f/(k?t.partials[k]:t.f);
     if([1,2,3,4,5,7,9,10,11].includes(i)&&k>=2)res.push(-Math.log(delta));
     all.push(Math.abs(delta-1)*100);
   });
 }
 console.log(label,'median log correction, 16 MAPE',res.sort((a,b)=>a-b)[13],all.reduce((s,x)=>s+x,0)/all.length);
 const p=a.validationParams(4,false),m=a.allCases[4];
 const rows=m.readings.map(([D,T])=>[D+2*T,T]);
 const q=a.observedCast({p,rows,kg:m.kg});
 console.log(label,'same geometry, kg and five orders',q.kg,q.freq);
}
