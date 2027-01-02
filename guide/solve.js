// The first four seconds of direct sound, before reflections and loudness processing.
importScripts('model.js');
const M=BellPhysics;
let solution;
self.onmessage=({data:{p,id,listen,base}})=>{
 try{
  if(!solution||solution.id!==id){
   const b=M.describe(p);
   const modes=[2,3,4,5].map(n=>({
     n,shape:b.sections[n]?.values,
     tones:b.list.filter(q=>q.n===n&&q.branch===0).sort((a,b)=>a.freq-b.freq)
                 .map(({freq,life})=>({freq,life}))
   }));
   if(modes.some(m=>!m.shape||!m.tones.length||m.tones.some(q=>!Number.isFinite(q.freq+q.life))))throw Error('Unresolved modes');
   solution={id,b};
   postMessage({id,modes,base});
  }
  if(listen==null)return;
  const {b}=solution,c=M.contact(p,b);
  if(c.snap||c.changed||c.woodNext)throw Error('Damage');
  const samples=new Float32Array(M.SR*4),parts=[];
  for(const q of b.list){
   if(listen&&(q.n!==listen||q.branch!==0))continue;
   M.addMode(parts,samples,c,q,-q.transfer*c.impulse,q.phase);
  }
  M.runModes(parts,samples,0);
  let peak=0;
  for(const v of samples)peak=Math.max(peak,Math.abs(v));
  if(!(peak>1e-9))throw Error('No signal');
  const scale=.52/peak;
  for(let i=0;i<samples.length;i++)samples[i]*=scale*Math.min(1,(samples.length-1-i)/(M.SR*.24));
  postMessage({id,samples,listen},[samples.buffer]);
 }catch(err){postMessage({id,error:err.message==='Damage'?'damage':'solve',listen});}
};
