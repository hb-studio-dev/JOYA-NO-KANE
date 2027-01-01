// node scripts/validate-survey.cjs [older index.html]
// Reproduce the section fits and compare two power integration rules
// on identical shell modes, including the same lower face in both.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
function load(file,extra){
  const html=fs.readFileSync(file,'utf8');
  const dsp=html.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
  const presets=html.slice(html.indexOf('const temples=['),html.indexOf('const benchmarks='));
  return new Function(dsp+presets+'return {estimateSection,temples,templeParams,field:typeof fieldSetting==="function"?fieldSetting:null,'+
    'shellAt,crownPart,estimate:measureCast,alloy,geometry,describe,'+extra+'}')();
}
const app=load(path.join(__dirname,'..','index.html'),
  'stations,surveys,drawingInputs,fromDrawing,radialSection,stockRatio,upperRatio,fieldInputs,solveShape,ringFactor,radiation,mouthSource,C0,AIR,basics');
const old=process.argv[2]?load(process.argv[2],''):null;
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const fmt=a=>a.map(x=>x.toFixed(4)).join(' ');
const errors=(p,s)=>app.stations.map((h,i)=>{
  const [d,t]=app.radialSection(p,h);
  const [D,T]=s.readings[i];
  assert(d>0&&t>0);
  return [Math.abs(d-D),Math.abs(t-T)];
});
console.log('thickness / rim medians',fmt(app.stockRatio));
const rows=[];
for(const [i,s] of app.surveys.entries()){
  const p=app.drawingInputs(i);
  const prior=app.estimateSection(p,null,0);
  const projected=app.fromDrawing(i);
  assert(projected.wall===s.T && projected.diameter===s.D*.1);
  const a=errors(prior,s),b=errors(projected,s);
  const all=a.map((v,j)=>v.concat(b[j]));
  rows.push(...all);
  console.log(s.name,'mean abs mm prior ID / t and fit ID / t',fmt([0,1,2,3].map(k=>mean(all.map(t=>t[k])))));
  assert(Math.abs(b[6][1])<.001);
  const result=app.estimate(projected);
  assert(result.modes.every(q=>Number.isFinite(q.f)&&q.f>0));
}
console.log('72 points (fit residual, not validation on unseen sections)',fmt([0,1,2,3].map(k=>mean(rows.map(t=>t[k])))));
if(old){
  // No recording or partial is used here. Compare the priors for known
  // rims on the same eight drawings before fitting their nine stations.
  for(const engine of [old,app]){
    const samples=app.surveys.flatMap((s,i)=>{
      const p=engine.estimateSection(app.drawingInputs(i),null,0);
      return app.stations.map((h,j)=>{
        const {r,h:t}=engine.shellAt(p,p.height*.01*(1-h*(1-engine.crownPart(p))));
        const [D,T]=s.readings[j];
        return [Math.abs(2000*(r-t)-D),Math.abs(1000*t-T)];
      });
    });
    console.log(engine===old?'previous':'current','prior ID / t MAE mm',fmt([0,1].map(k=>mean(samples.map(t=>t[k])))));
  }
}

// A dense trapezoidal integral evaluates the same directional power
// independently of the production Gauss-Legendre weights and blending.
function power(q,skin,p,w,N){
  // Exterior cylindrical wall loading applies to the shell only.
  // Express the two smooth cutoffs independently from rollOff.
  const smooth=x=>{const u=Math.min(1,Math.max(0,x));return u*u*(3-2*u)};
  const bore=Math.max(.0001,.005*p.diameter-.001*p.wall);
  const areaRatio=.02*(p.clearance??72)/bore;
  const load=1+smooth(2-.01*p.diameter*w/(q.n*app.C0))*smooth(2-areaRatio);
  const rings=skin.map(({r,z,dr,dz,weight},i)=>({
    r,z,dV:load*2*Math.PI*r*weight*(q.U[i]*dz-q.W[i]*dr)
  })).concat(q.edge);
  let sum=0;
  const k=w/app.C0;
  const mouth=app.mouthSource(q,skin,k,p);
  for(let j=-N;j<=N;j++){
    const mu=j/N,kr=k*Math.sqrt(1-mu*mu);
    let re=0,im=0;
    for(const {r,z,dV} of rings){
      const v=dV*app.ringFactor(q.n,kr*r);
      re+=v*Math.cos(k*z*mu);im+=v*Math.sin(k*z*mu);
    }
    if(mouth)for(const {z,r,scale} of mouth.rings){
      const phase=k*z*mu,u=Math.cos(phase),v=Math.sin(phase);
      const a=scale*app.ringFactor(q.n,kr*r);
      re+=a*(u*mouth.re-v*mouth.im);
      im+=a*(u*mouth.im+v*mouth.re);
    }
    sum+=(re*re+im*im)*(Math.abs(j)===N?.5:1);
  }
  return app.AIR*w*w*sum/N/(16*Math.PI*app.C0);
}
const results=[];
for(const p of [app.templeParams(app.temples[0],false),app.templeParams(app.temples[15],false),
                 ...Object.keys(app.fieldInputs).map(app.field)]){
  const b=app.basics(p);
  const {skin,modes}=app.solveShape(p,b.m);
  for(let n=2;n<=6;n++){
    const q=modes.find(v=>v.n===n && v.branch===0);
    const rad=app.radiation(q,skin,q.freq,p,b);
    const far=app.radiation(q,skin,q.freq,{...p,distance:42,micHeight:.8},b);
    // An eigenvector can change sign without changing the physics.
    const flip={...q,U:q.U.map(x=>-x),W:q.W.map(x=>-x),inner:q.inner.map(x=>-x),
      edge:q.edge.map(a=>({...a,dV:-a.dV,vz:-a.vz}))};
    const reversed=app.radiation(flip,skin,q.freq,p,b);
    for(const k of ['phRe','phIm','re','im'])assert(Math.abs(rad[k]+reversed[k])<1e-12);
    assert.equal(rad.drag,reversed.drag);
    assert.equal(rad.drag,far.drag);
    assert.equal(rad.efficiency,far.efficiency);
    assert(rad.efficiency>0 && Number.isFinite(rad.efficiency));
    const w=2*Math.PI*q.freq,ref=power(q,skin,p,w,512);
    results.push([power(q,skin,p,w,8),rad.drag].map(x=>100*Math.abs(x/ref-1)));
  }
}
const avg=[0,1].map(i=>mean(results.map(t=>t[i])));
console.log(results.length+' raw modes / mean relative power error % old rule and current',fmt(avg));
console.log('max %',fmt([0,1].map(i=>Math.max(...results.map(t=>t[i])))));
assert(avg[1]<avg[0]);

