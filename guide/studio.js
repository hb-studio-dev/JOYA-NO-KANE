(()=>{
'use strict';
const $=id=>document.getElementById(id), all=sel=>[...document.querySelectorAll(sel)];
const M=BellPhysics,scene=$('scene'),viewer=new BellView(scene),tau=Math.PI*2;
const clamp=(x,l,h)=>Math.max(l,Math.min(x,h));
const fmt=(x,d=1)=>Number(x.toFixed(d)).toLocaleString('ja-JP',{maximumFractionDigits:d});
const descriptions={
 upper:[0,'上部の幅','肩から笠へつながる部分の直径です。中央と鐘口をそのままに、上側の丸みが変わります。'],
 middle:[.5,'中部の幅','胴の中ほどの直径です。上部・中部・鐘口の3点を、傾きが滑らかに続く曲線で結びます。'],
 diameter:[1,'口径','鐘口の外径です。下部を広げると、内部の空気が外と行き来する開口も広がります。'],
 height:[.46,'鐘身の高さ','笠の頂点から鐘口までの距離です。竜頭は含みません。高さに連動して打点や笠の位置も動きます。'],
 wall:[1.1,'縁の厚さ','断面の下端に注目。内面が中心に近づくほど肉厚になります。胴の基準厚もこの値から決まります。'],
 bodyRatio:[.25,'胴の厚さ','縁の厚さを100％としたときの胴の基準厚です。外側の輪郭を保ちながら内側が動きます。'],
 belly:[.62,'下胴','胴の下半分を中心に、厚みを増減します。変化の端は滑らかにつながります。'],
 waistGauge:[.46,'胴中央','胴中央の限られた範囲だけを内面から調整します。鐘口の厚みは変わりません。'],
 bowGauge:[.75,'縁の上','縁より少し上を厚く、または薄くします。打点の周辺で金属の分布が変わります。'],
 lipScale:[1.1,'縁の高さ','縁の厚さを基準にした、下端の分厚い部分の高さです。大きくすると側面の長さが短くなります。'],
 returnPct:[.93,'縁へのつながり','胴から縁に向けて内面の厚みが増す範囲です。値が大きいほど高い位置から縁へつながります。'],
 roofRatio:[0,'笠の厚さ','縁の厚さに対する笠の厚さです。笠の高さの94％が上限なので、それ以上は同じ断面になります。'],
 crownPct:[0,'笠の高さ','鐘身の高さのうち、上端の丸い部分が占める割合です。大きくすると肩が下がります。'],
 loopPct:[-.55,'竜頭','吊り下げる金具の高さです。竜頭を高くすると、支点から打点までの距離も変わります。'],
 skirt:[.87,'裾','下部で直径が一定になる部分です。割合を増やすと直線の始まりが上がります。'],
 shoulder:[.06,'肩の厚み','笠と胴の境目にある金属を増減します。外面の形を固定し、肩の内側が動きます。'],
 uneven:[.95,'厚みのむら','断面を下から見てみましょう。円周に沿って厚さが変わると、一つだった振動が近い二つの音に分かれます。'],
 castAngle:[.95,'むらの向き','打点に対して、厚い部分と薄い部分がどちらを向くかを変えます。むらが0％なら向きを変えても同じです。']
};
const groups=[
 ['輪郭',['upper','middle','diameter','height']],
 ['肉厚',['wall','bodyRatio','belly','waistGauge','bowGauge']],
 ['笠と裾',['crownPct','roofRatio','shoulder','loopPct','skirt']],
 ['縁とむら',['lipScale','returnPct','uneven','castAngle']]
];
const info={
 shape:['形を変える','鐘の形を変えて、音の高さや響きがどう変わるか聴いてみましょう。','断面の計算式へ','p3'],
 wave:['振動の形を選ぶ','鐘口の動きをゆっくり眺めて、振動の形と音の高さを結びつけてみましょう。','振動の計算式へ','p6'],
 air:['空気の動きを見る','鐘口と床の隙間を変え、鐘の中で空気が共鳴する周波数を比べてみましょう。','共鳴の計算式へ','p9']
};
let original,p,tab='shape',group=0,focus='upper',cut=false,n=2,airIdx=0,air,modes,revision=0,task,worker;
let moving=!matchMedia('(prefers-reduced-motion: reduce)').matches,phase=0,visible=true,request=0,last=0,dirty=true,gesture=false;
let context,source,audible,token=0;
function activeButtons(root,key,value){
 for(const b of root.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset[key]===String(value)));
}
function makeButtons(id,items,handle){
 $(id).replaceChildren();
 items.forEach((text,i)=>{
  const b=document.createElement('button');b.dataset.i=i;b.textContent=text;b.onclick=()=>handle(i);$(id).append(b);
 });
}
function fill(el){el.style.setProperty('--v',100*(+el.value-el.min)/(el.max-el.min)+'%')}
function setPhase(v){
 phase=v;
 $('phase').value=Math.round(v*360);
 $('deg').textContent=$('phase').value+'°';fill($('phase'));
}
function wake(){
 if(!request&&visible&&!document.hidden)request=requestAnimationFrame(frame);
}
function frame(t){
 request=0;
 if(!visible||document.hidden)return;
 const running=moving&&tab!=='shape';
 if(running&&last&&t-last<38){wake();return}
 if(running)setPhase((phase+(last?Math.min(112,t-last):0)*Number($('speed').value)/3000)%1);
 last=running?t:0;
 const mode=tab==='wave'?(modes?.[n-2]||{n}):null;
 if(dirty){
  viewer.update(p,tab==='air'||(tab==='shape'&&cut),mode,original);dirty=false;
 }
 const [pos,label]=descriptions[focus];
 viewer.render({air:tab==='air'?air:null,index:airIdx,phase:phase*tau,active:{pos,label},fast:running||gesture,annotate:!gesture});
 if(running)wake();
}
function rebuild(){dirty=true;wake()}
new ResizeObserver(wake).observe(scene);
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;last=0;wake()}).observe(scene);
document.addEventListener('visibilitychange',()=>{last=0;wake()});
function animate(play){
 moving=play;
 $('toggle').innerHTML=play?'<svg><path d="M6 3v13M13 3v13" stroke-width="3"/></svg>':'<svg><path d="M5 2 16 9.5 5 17Z" style="fill:currentColor"/></svg>';
 $('toggle').setAttribute('aria-label',play?'一時停止':'再生');
 last=0;wake();
}
$('toggle').onclick=()=>animate(!moving);
$('phase').oninput=e=>{animate(false);setPhase(e.target.value/360)};
function camera(){
 viewer.reset();
 if(tab==='wave'){viewer.pitch=-.62;viewer.yaw=-.23}
 if(cut&&tab==='shape'){viewer.yaw=.23;viewer.pitch=-.1}
 if(tab==='shape'&&['uneven','castAngle'].includes(focus))viewer.pitch=-.98;
 wake();
}
function setCut(v){
 cut=v;$('cut').setAttribute('aria-pressed',cut);camera();rebuild();
}
$('cut').onclick=()=>setCut(!cut);
$('resetView').onclick=camera;
function zoom(d){viewer.zoom=clamp(viewer.zoom*d,.66,1.95);wake()}
$('larger').onclick=()=>zoom(1.15);$('smaller').onclick=()=>zoom(1/1.15);
let drag;
scene.onpointerdown=e=>{
 if(tab==='air'||drag)return;
 scene.setPointerCapture(e.pointerId);
 drag={x:e.clientX,y:e.clientY,id:e.pointerId};gesture=true;
};
function orbit(x,y){
 viewer.yaw+=x;viewer.pitch=clamp(viewer.pitch+y,-1.55,1.45);wake();
}
scene.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return;
 orbit((e.clientX-drag.x)*.012,(e.clientY-drag.y)*.011);
 drag.x=e.clientX;drag.y=e.clientY;
};
scene.onlostpointercapture=()=>{drag=null;gesture=false;wake()};
scene.onkeydown=e=>{
 if(tab==='air')return;
 const a={ArrowLeft:[-.13,0],ArrowRight:[.13,0],ArrowDown:[0,.13],ArrowUp:[0,-.13]}[e.key];
 if(a){e.preventDefault();orbit(...a)}
 if('+-='.includes(e.key))zoom(e.key==='-'?1/1.16:1.16);
 if(e.key==='0')camera();
};
function setHint(key){
 const changed=focus!==key;
 focus=key;
 const [,label,desc]=descriptions[key];
 $('hint').querySelector('strong').textContent=label;
 $('hint').querySelector('p').innerHTML=desc+'<a href="#param-'+key+'">詳しく</a>';
 if(changed&&group===3)camera();
 wake();
}
function knob(key,target){
 const [,name,min,max,step,unit]=key==='clearance'?[key,'鐘口と床の隙間',5,300,1,'cm']:M.controls.find(f=>f[0]===key);
 const a=original[key],isDim=['upper','middle','diameter','height','wall'].includes(key);
 const limits={bodyRatio:[15,65],belly:[-50,85],waistGauge:[-35,50],bowGauge:[-35,70],uneven:[0,40]};
 let [lo,hi]=isDim?[Math.floor(a*.69),Math.ceil(a*1.33)]:(limits[key]||[min,max]);
 lo=Math.max(min,Math.min(a,lo));hi=Math.min(max,Math.max(a,hi));
 const id='f-'+key,wrap=document.createElement('div');wrap.className='knob';
 wrap.innerHTML='<label for="'+id+'">'+name+'<output for="'+id+'"></output></label><input type="range" id="'+id+'">';
 const input=wrap.querySelector('input'),read=wrap.querySelector('output');
 Object.assign(input,{min:lo,max:hi,step,value:p[key]});
 const show=()=>{
  const digits=step<.1?2:1,value=fmt(p[key],digits),base=fmt(a,digits);
  read.innerHTML=(value===base?'':'<small>'+base+' → </small>')+value+' <small>'+unit+'</small>';
  input.setAttribute('aria-valuetext',value+' '+unit);fill(input);
 };
 show();
 input.onfocus=()=>{if(tab==='shape')setHint(key)};
 input.oninput=()=>{
  p[key]=Number(input.value);show();
  if(tab==='shape'&&focus!==key)setHint(key);
  updateGeometry();
 };
 target.append(wrap);
}
function chooseGroup(i){
 group=i;activeButtons($('groups'),'i',i);$('knobs').replaceChildren();
 for(const k of groups[i][1])knob(k,$('knobs'));
 setHint(groups[i][1][0]);setCut(i>0);
}
function selectTab(next){
 tab=next;stop();$('stage').dataset.active=tab;
 activeButtons(document.querySelector('.tabs'),'tab',tab);
 for(const k in info)$(k+'Panel').hidden=k!==tab;
 const [topic,lead,link,id]=info[tab];
 $('topic').textContent=topic;$('lead').textContent=lead;
 $('why').firstChild.data=link+' ';$('why').href='#'+id;
 $('cut').hidden=tab!=='shape';$('viewtag').hidden=tab==='shape';
 $('viewFoot').hidden=tab!=='shape';document.querySelector('.transport').hidden=tab==='shape';
 scene.tabIndex=tab==='air'?-1:0;
 scene.setAttribute('aria-label',tab==='air'?'鐘の断面と空気の圧力分布':(tab==='wave'?'梵鐘の振動':'梵鐘の立体図')+'。ドラッグまたは矢印キーで回転、プラスとマイナスで拡大縮小');
 if(tab==='air'){$('gapControl').replaceChildren();knob('clearance',$('gapControl'))}
 camera();setPhase(0);animate(moving);rebuild();readings();
}
makeButtons('groups',groups.map(g=>g[0]),chooseGroup);
makeButtons('modes',['2次','3次','4次','5次'],i=>{n=i+2;stop();setPhase(0);rebuild();readings()});
makeButtons('airs',['第1共鳴','第2共鳴','第3共鳴'],i=>{airIdx=i;setPhase(0);readings();wake()});
for(const b of all('[data-tab]'))b.onclick=()=>selectTab(b.dataset.tab);
function readings(){
 $('frequency').textContent=modes?modes[0].tones[0].freq.toFixed(1):'—';
 showChanges();
 $('hear').disabled=$('solo').disabled=!modes;
 if(tab==='wave'){
  activeButtons($('modes'),'i',n-2);$('viewtag').textContent='変形を拡大　／　'+n+'次';
  $('waveExplain').textContent=n+'次では、円周が'+n*2+'か所に分かれて逆向きに動きます。白い点の間が最も大きく動く「腹」です。';
  const q=modes?.[n-2]?.tones;
  $('pair').innerHTML=!q?'周波数を計算中…':'<b>'+q.map(a=>a.freq.toFixed(2)).join('・')+' Hz</b>'+(q.length===2?'2音の差は '+(q[1].freq-q[0].freq).toFixed(2)+' Hz。これがうなりの速さです。':'厚みが均一な場合、二つの周波数は重なります。');
 }else if(tab==='air'){
  activeButtons($('airs'),'i',airIdx);$('viewtag').textContent='空気の圧力　／　断面';
  const q=air.modes[airIdx];
  $('airExplain').innerHTML='<b>'+q.freq.toFixed(2)+' Hz</b>第'+(airIdx+1)+'共鳴の1周期は約 '+fmt(1000/q.freq,2)+' ミリ秒です。'+(airIdx===0?'鐘口に近づくほど圧力の変化が小さくなります。':'色の境界では、隣り合う空気の圧力が逆向きに変化します。');
 }
}
function reset(){
 original=M.presets.find(x=>x.id===+$('preset').value).p;
 p={...original};
 chooseGroup(group);updateGeometry(true);selectTab(tab);
}
for(const t of M.presets)$('preset').add(new Option(t.name,t.id));
$('preset').value=2;$('preset').onchange=reset;$('reset').onclick=reset;
let working=false,queued,baseReading;
function showChanges(){
 const after=['kg','frequency','airHz'].map(key=>$(key).textContent);
 const changed=baseReading&&after.some((value,i)=>value!=='—'&&value!==baseReading[i]);
 all('.readings div').forEach((cell,i)=>{
  const line=cell.querySelector('em')||cell.appendChild(document.createElement('em'));
  line.hidden=!changed;
  if(changed)line.textContent='元の値 '+baseReading[i];
 });
}
function invalidate(){
 modes=null;revision++;queued=null;clearTimeout(task);stop();
}
function post(message){
 if(working){queued=message;return}
 working=true;worker.postMessage(message);
}
function updateGeometry(now=false){
 invalidate();
 if(now)baseReading=null;
 air=M.airColumn(p);$('airHz').textContent=air.modes[0].freq.toFixed(1);
 $('kg').textContent=fmt(M.basics(p).bellMass,0);
 $('status').textContent='鐘の固有振動を計算中…';
 readings();rebuild();
 if(!worker)unavailable();
 else if(now)post({p,id:revision,base:$('preset').value});
 else task=setTimeout(()=>post({p,id:revision}),240);
}
function unavailable(){
 $('status').textContent='振動の計算を開始できません。公開サイトを開き直してください。';
 $('pair').textContent='周波数を取得できませんでした。';
}
try{
 worker=new Worker('./guide/solve.js');
 worker.onerror=()=>{worker.terminate();worker=null;working=false;unavailable()};
 worker.onmessage=({data})=>{
  working=false;
  if(queued){const next=queued;queued=null;post(next)}
  if(data.base===$('preset').value&&data.modes){
   baseReading=[fmt(M.basics(original).bellMass,0),data.modes[0].tones[0].freq.toFixed(1),M.airColumn(original).modes[0].freq.toFixed(1)];
  }
  if(data.id!==revision)return;
  if(data.error){
   stop();
   $('status').textContent=data.error==='damage'?'破損する条件のため試聴できません。元の設定でお試しください。':'この条件では計算できません。形状を少し調整してください。';
   if(!modes)$('pair').textContent='この形状での周波数は未確定です。';
  }else if(data.modes){
   modes=data.modes;readings();rebuild();
   $('status').textContent='試聴は反射を加える前の直接音です（4秒）。';
  }else if(data.samples&&audible===(data.listen?'solo':'hear')){
   const buf=context.createBuffer(1,data.samples.length,M.SR);
   buf.copyToChannel(data.samples,0);
   play(buf);$('status').textContent='試聴中　／　'+(data.listen?data.listen+'次の振動':'すべての成分');
  }
 };
}catch{worker=null}

function demoLabel(){
 return $('lowTone').checked&&$('highTone').checked?'2音を聴く':'1音を聴く';
}
function stop(){
 token++;
 if(source){source.onended=null;source.stop();source.disconnect();source=null}
 if(audible){
  $(audible).classList.remove('busy');
  $(audible).querySelector('span').textContent=({hear:'この鐘を聴く',solo:'この振動だけを聴く',demo:demoLabel()})[audible];
  if(audible!=='demo'&&modes)$('status').textContent='試聴は反射を加える前の直接音です（4秒）。';
 }
 audible=null;
}
async function prepare(id){
 const same=id===audible;stop();if(same)return false;
 const k=token;audible=id;
 $(id).classList.add('busy');$(id).querySelector('span').textContent='停止';
 try{
  context??=new (window.AudioContext||window.webkitAudioContext)();
  await context.resume();
  return token===k;
 }catch{
  stop();$(id==='demo'?'diff':'status').textContent='ブラウザで音声の再生を許可してください。';return false;
 }
}
function play(buf){
 source=context.createBufferSource();source.buffer=buf;source.connect(context.destination);
 source.onended=()=>{if(audible==='demo')timeAt(4);stop()};
 source.start();
}
for(const id of ['hear','solo'])$(id).onclick=async()=>{
 if(!await prepare(id))return;
 $('status').textContent='直接音を合成中…';
 post({p,id:revision,listen:id==='solo'?n:0});
};
// Hokoji reference, with time zero at the end of contact. These are the
// complex modal initial conditions of the two components documented below.
const tones=[[8.15592213,.319218405,150.05406257,2.27046379,'#78d8c9'],[9.11025353,.46486980,262.04613555,1.15995091,'#f5af6a']];
const amp=(i,t)=>tones[i][0]*Math.exp(-tones[i][1]*t),X=t=>29+112*t,Y=v=>126-11*v;
let chart='';
for(let y=0;y<=10;y+=5)chart+='<path d="M29 '+Y(y)+'h448" stroke="#ffffff22"/><text x="1" y="'+(Y(y)+5)+'">'+y+'</text>';
for(let i=0;i<=4;i++)chart+='<text x="'+X(i)+'" y="151" text-anchor="middle">'+i+' 秒</text>';
tones.forEach((q,i)=>{
 let d='';
 for(let j=0;j<=160;j++)d+=(j?'L':'M')+X(j/40)+' '+Y(amp(i,j/40));
 chart+='<path id="trace'+i+'" d="'+d+'" stroke="'+q[4]+'" stroke-width="2.8" fill="none" stroke-dasharray="'+(i?'7 4':'none')+'"/>';
});
$('tails').innerHTML='<g fill="#b4c3c5" font-size="13">'+chart+'</g><line id="cursor" y1="10" y2="127" stroke="#ffffff88"/>'+tones.map((q,i)=>'<circle id="dot'+i+'" r="5" fill="'+q[4]+'"/>').join('');
function timeAt(t){
 $('time').value=t;fill($('time'));$('clock').textContent=t.toFixed(2)+' 秒';
 $('cursor').setAttribute('x1',X(t));$('cursor').setAttribute('x2',X(t));
 for(let i=0;i<2;i++){
  $('dot'+i).setAttribute('cx',X(t));$('dot'+i).setAttribute('cy',Y(amp(i,t)));
  const a=$(i?'highTone':'lowTone').checked?'1':'.18';
  $('dot'+i).style.opacity=a;$('trace'+i).style.opacity=a;
 }
 const db=20*Math.log10(amp(0,t)/amp(1,t));
 $('diff').textContent='振幅の差　'+(Math.abs(db)<.01?'ほぼ同じ強さ':(db>0?'150':'262')+' Hz が '+Math.abs(db).toFixed(2)+' dB 強い');
}
function scrub(t){if(audible==='demo')stop();timeAt(t)}
$('crossAt').onclick=()=>scrub(.759733434);
$('time').oninput=e=>scrub(+e.target.value);
function seek(e){
 const box=$('tails').getBoundingClientRect();
 scrub(clamp(((e.clientX-box.left)*500/box.width-29)/112,0,4));
}
$('tails').onpointerdown=e=>{$('tails').setPointerCapture(e.pointerId);seek(e)};
$('tails').onpointermove=e=>{if($('tails').hasPointerCapture(e.pointerId))seek(e)};
for(const id of ['lowTone','highTone'])$(id).onchange=()=>{
 if(!$('lowTone').checked&&!$('highTone').checked)$(id==='lowTone'?'highTone':'lowTone').checked=true;
 scrub(+$('time').value);$('demo').querySelector('span').textContent=demoLabel();
};
$('demo').onclick=async()=>{
 if(!await prepare('demo'))return;
 const start=+$('time').value>3.95?0:+$('time').value;
 const buf=context.createBuffer(1,Math.ceil((4-start)*M.SR),M.SR),out=buf.getChannelData(0);
 for(const [i,[a,loss,f,angle]] of tones.entries()){
  if(!$(i?'highTone':'lowTone').checked)continue;
  for(let j=0;j<out.length;j++){
   const t=start+j/M.SR;
   out[j]+=.026*a*Math.exp(-loss*t)*Math.sin(tau*f*t+angle)*Math.min(1,j/180,(out.length-1-j)/1400);
  }
 }
 const origin=context.currentTime,seq=token;
 play(buf);
 function tick(){if(seq!==token)return;timeAt(Math.min(4,start+context.currentTime-origin));requestAnimationFrame(tick)}
 tick();
};
timeAt(0);
// Reading mode: persistent section anchors, parameter search and live cross-links.
const dictionary=all('.cat');
for(const entry of dictionary){
 const key=entry.id.slice(6),row=entry.firstElementChild;
 const add=(name,fn)=>{
  const b=document.createElement('button');b.textContent=name;b.onclick=fn;row.append(b);
 };
 if(key in descriptions||key==='clearance')add('立体図で試す',()=>{
  selectTab(key==='clearance'?'air':'shape');
  if(key!=='clearance'){chooseGroup(groups.findIndex(g=>g[1].includes(key)));setHint(key)}
  location.hash='lab';$('f-'+key).focus({preventScroll:true});
 });
 add('グラフで比較',()=>{
  $('sel').value=key;$('sel').dispatchEvent(new Event('change'));
  $('p18').open=true;location.hash='explore';$('explore').scrollIntoView();
 });
}
function search(){
 const q=$('find').value.trim().normalize('NFKC').toLowerCase();let count=0;
 for(const cat of dictionary){
  const key=cat.querySelector('.title').textContent+' '+cat.querySelector('code').textContent;
  cat.hidden=!key.normalize('NFKC').toLowerCase().includes(q);if(!cat.hidden)count++;
 }
 for(const item of all('#lexicon details').slice(1)){
  item.hidden=!item.querySelector('.cat:not([hidden])');
  item.open=!!q&&!item.hidden;
 }
 $('matches').textContent=count+' 件';
}
$('find').oninput=search;
function reveal(hash){
 const target=$(hash.slice(1));if(!target)return;
 const parent=target.closest('details.entry');
 if(parent){
  if(parent.hidden||target.hidden){$('find').value='';search()}
  parent.open=true;
  requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));
 }
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href^="#"]');
 if(a&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey)reveal(a.hash);
});
window.addEventListener('hashchange',()=>reveal(location.hash));
function mark(sel){
 let active;
 for(const a of all(sel)){
  const id=a.hash.slice(1);
  if($(id).getBoundingClientRect().top<150)active=a;
 }
 if(active){for(const a of all(sel))a.classList.toggle('active',a===active)}
}
function highlight(){mark('.links a');mark('#directory a')}
addEventListener('scroll',highlight,{passive:true});
window.addEventListener('pagehide',stop);
reset();highlight();reveal(location.hash);
})();
