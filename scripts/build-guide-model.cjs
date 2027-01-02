// Run node scripts/build-guide-model.cjs after changing the main solver or presets.
// Only the physics definitions run on the guide page. Never fetch or evaluate page HTML there.
const fs=require('node:fs'), path=require('node:path');
const root=path.join(__dirname,'..'),source=fs.readFileSync(path.join(root,'index.html'),'utf8');
const dsp=source.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
const data=source.slice(source.indexOf('const temples=['),source.indexOf('const benchmarks='));
const {temples,templeParams}=new Function(dsp+data+'return {temples,templeParams}')();
const presets=[0,1,2,3,4,5,12,13,14,15].map(id=>({id,name:temples[id].name,p:templeParams(temples[id])}));
const fields=source.match(/bodyParams:(\[\[.*?\]\]),/)[1];
const end=dsp.indexOf('function localPaths(');
if(end<1||presets.some(t=>!t.name))throw Error('Check index.html delimiters');
const out=`// Generated from index.html by scripts/build-guide-model.cjs
globalThis.BellPhysics=(()=>{
'use strict';
${dsp.slice(0,dsp.lastIndexOf('// First-order returns',end)).trimEnd()}
const presets=${JSON.stringify(presets)};
const controls=${fields};
return {presets,controls,section,widthAt,thicknessAt,sideLength,lipHeight,stockSlice,headStock,basics,
 airColumn,stations,describe,contact,addMode,runModes,SR};
})();
`;
const model=new Function(out+'return BellPhysics')();
if(model.controls.length!==18)throw Error('Check shape parameters');
for (const {p} of model.presets){
 if(!model.airColumn(p).modes.length || !(model.basics(p).bellMass>0))throw Error('Check geometry');
}
fs.writeFileSync(path.join(root,'guide/model.js'),out.replace(/[ \t]+$/gm,''));
