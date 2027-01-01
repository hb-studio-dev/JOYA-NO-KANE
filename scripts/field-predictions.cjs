// node scripts/field-predictions.cjs [directory for temporary mono f32le, 48 kHz]
// No reference spectra are passed to the app. Optionally set BONSHO_HTML
// to a local copy of another revision to compare the same physical inputs.
'use strict';
const fs = require('node:fs'), path = require('node:path');
function load(file){
  const html = fs.readFileSync(file,'utf8');
  const dsp = html.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
  const presets = html.slice(html.indexOf('const temples=['),html.indexOf('const benchmarks='));
  return new Function(dsp+presets+
    'return {temples,templeParams,estimates,defaults,materialSources,geometry,alloy,estimateSection,measureCast,render,SR,field:typeof fieldSetting==="function"?fieldSetting:null}')();
}
const app=load(process.env.BONSHO_HTML || path.join(__dirname,'..','index.html'));
// Optionally hold the old physical section fixed while changing the solver.
const inputs=process.env.BONSHO_INPUT_HTML?load(process.env.BONSHO_INPUT_HTML):app;
const dir = process.argv[2];
if (dir) fs.mkdirSync(dir,{recursive:true});
function surveyed(D,H,h,T,stock='edo',kg=0,cap=.10*D) {
  const {cu,sn,zn}=inputs.materialSources[stock];
  const p=inputs.estimates({...inputs.defaults,cu,sn,zn,diameter:D,height:H+cap,crownPct:100*cap/(H+cap),
    hit:h*100/(H+cap),upper:.855*D,middle:.89*D,wall:T,bodyRatio:34,lipScale:100,
    uneven:9,mass:32*(D/110)**2,length:D*1.4,span:D*1.28,angle:32,distance:3});
  if (T) return inputs.estimateSection(p,null,kg);
  // Sole missing gauge, no second fit. Use the total mass returned by that version.
  let lo=1,hi=300;
  for(let k=0;k<24;k++){
    p.wall=(lo+hi)/2;
    if(inputs.geometry(p,inputs.alloy(p)).bellMass<kg)lo=p.wall;
    else hi=p.wall;
  }
  return p;
}
function run(name,p) {
  const result=app.measureCast(p);
  if(result.damage)throw Error('Damage in '+name);
  const f=result.modes.map(m=>m.f);
  if(!f.every(v=>Number.isFinite(v)&&v>0))throw Error('Missing mode');
  console.log(JSON.stringify({name,wall:p.wall,mass:result.mass,f}));
  if(!dir)return;
  const out=new Float32Array(7*app.SR);
  for(const {left,right,base} of app.render(p,false)){
    for(let i=0;i<left.length&&i+base<out.length;i++)out[i+base]=(left[i]+right[i])*.5;
    if(base+left.length>=out.length)break;
  }
  if(!out.every(Number.isFinite)||!out.some(x=>Math.abs(x)>.0001))throw Error('Invalid waveform');
  fs.writeFileSync(path.join(dir,name+'.f32'),out);
}
run('chion',inputs.templeParams(inputs.temples[0],false));
run('zojoji',inputs.templeParams(inputs.temples[12],false));
// No audio fitting. A missing rim gauge is inferred from mass.
if(inputs.field){
  for(const id of ['senso','ueno','kongou','nikko'])run(id,inputs.field(id));
}else{
  // Keep the original physical input path when rendering an older release.
  run('senso',surveyed(115.5,147,36.7,122));
  run('ueno',surveyed(110.2,142,28.3,155));
  const body=138/1.2,side=body-8.22;
  run('kongou',surveyed(82.2,side,side*.23,null,'lowTin',600));
  run('nikko',surveyed(120,150,150*.23,135));
}
// Supplementary literature check of the mass-constrained path. No recording.
// Keep it separate from both the four clips and the fifteen site presets.
run('soji',surveyed(190,245,54,200,'modern',18750));
