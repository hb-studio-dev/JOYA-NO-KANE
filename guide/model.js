// Generated from index.html by scripts/build-guide-model.cjs
globalThis.BellPhysics=(()=>{
'use strict';


// Bonshō • SI units inside the solver. No recorded sound or external assets.
const SR=48000, PI=Math.PI, TAU=2*PI, g=9.80665;
const limit=(x,l,h)=>Math.max(l,Math.min(h,x)), sq=x=>x*x;
// The mixture uses integer thousandths of total mass. All geometry in the
// acoustic solver uses SI units; visible diameters are in cm, rim in mm.
const elements=[
 ['cu','銅','Cu',1000,'#d38e66'],['sn','スズ','Sn',1000,'#c4cdd3'],
 ['zn','亜鉛','Zn',1000,'#88b7bd'],['fe','鉄','Fe',1000,'#838fa7'],
 ['carbon','炭素','C',1000,'#a8998a'],['si','ケイ素','Si',1000,'#b4a2c9']
];
const materials={
 bronze:{name:'青銅',mix:[850,150,0,0,0,0]},
 brass:{name:'黄銅',mix:[700,0,300,0,0,0]},
 iron:{name:'鋳鉄',mix:[0,0,0,945,35,20]},
 steel:{name:'鋼',mix:[0,0,0,995,5,0]}
};
const contours={
 straight:{name:'筒形',ratios:[1,1]},
 classic:{name:'和鐘形',ratios:[.855,.89]},
 flare:{name:'広口形',ratios:[.70,.75]}
};
function shapeOf(form,diameter){
 const [a,b]=contours[form].ratios;
 return {upper:Math.round(diameter*a),middle:Math.round(diameter*b),diameter};
}
function recipe(metal){return Object.fromEntries(elements.map(([k],i)=>[k,materials[metal].mix[i]]))}
function materialName(p){
 return Object.keys(materials).find(name=>elements.every(([k],i)=>p[k]===materials[name].mix[i]))||'custom';
}
function shapeName(p){
 if(p.skirt&&p.middle!==p.diameter)return 'custom';
 return Object.keys(contours).find(name=>{
   const {upper,middle}=shapeOf(name,p.diameter);
   return upper===p.upper&&middle===p.middle;
 })||'custom'
}

const woods={
 cedar:{name:'スギ',woodE:7,woodDensity:380,hard:31,cleave:2.8,woodBend:56},
 cypress:{name:'ヒノキ',woodE:10,woodDensity:470,hard:42,cleave:4.3,woodBend:76},
 zelkova:{name:'ケヤキ',woodE:11.8,woodDensity:568,hard:49,cleave:5,woodBend:98},
 oak:{name:'カシ',woodE:15,woodDensity:830,hard:65,cleave:6,woodBend:108}
};
const cleanWood=()=>({crush:0,split:0,lost:0,chips:0});
function timberOf(p){
 const L=p.span/100,radius=Math.sqrt(p.mass/(p.woodDensity*PI*L));
 const {crush,split,lost,chips}=p.wear;
 // Fittings stay on the shaft as it chips. Approximate their inertia
 // as distributed along the remaining wood, without increasing its area.
 const span=L-lost-crush,bare=p.mass*(1-lost/L),mass=bare+p.hardware;
 // Equivalent axial springs in series: crushed fibres and a split tip
 // contribute additional compliance; compaction alone conserves mass.
 const zone=Math.min(.19*L,.86*radius);
 const damage=(4*crush+split*.65+Math.min(zone,lost)*.45)/span;
 const wave=Math.sqrt(p.woodE*1e9*span/(p.woodDensity*(L-lost)*(1+damage))*(bare/mass));
 return {span,mass,radius,wave,zone,damage,crush,split,lost,chips};
}
function hertz(b,r,effective){
 const {wood,m}=b;
 const R=effective??1/((b.endCurve??32)*.01/(wood.radius+wood.crush)+1/r);
 const k=4/3*Math.sqrt(R)/((1-sq(m.nu))/(m.E*1e9)+.91/(b.woodE*1e9));
 return {R,k};
}
// Intersect horizontal slices of the circular end grain with the metal
// left on either side of the opening. The two rims drive the modes together.
// If a narrow tip enters the opening, approximate grazing contact at its edge.
// Hertz equivalent of the two relative principal curvatures. The end
// grain has finite curvature in both axes. Average the meridian curvature
// over a small fraction of the end radius to avoid differentiating corners.
function footprint(p,z,face,b){
 const spot=localShell(p,z),a=face+b.wood.crush;
 const dz=Math.min(.3*face,z-crownPart(p)*p.height*.01,.01*p.height-z);
 let slope=0,bend=0;
 if(dz>1e-5){
   const l=localShell(p,z-dz).r,h=localShell(p,z+dz).r;
   slope=(h-l)/(2*dz);
   bend=(2*spot.r-l-h)/sq(dz)/(1+sq(slope))**1.5;
 }
 const normal=1/Math.hypot(1,slope);
 // The two face radii are equal before local wear. A flat
 // end still has a finite footprint, bounded by the log radius.
 const tip=(p.endCurve??32)*.01/a;
 const across=tip+normal/spot.r;
 const along=Math.max(.0001,tip+limit(bend,-.5*tip,1/a));
 const R=2/(across+along);
 const ratio=limit((across/along)**(1/3),.5,2);
 const {k}=hertz(b,spot.r,R);
 const reduced=1/(1/b.wood.mass+sq(b.arm)/b.I);
 const delta=(1.25*reduced*sq(b.v)/k)**.4;
 const radius=Math.min(face,Math.sqrt(R*delta));
 if(!radius)return {z,spot,fraction:1,samples:[[z,1,0]],rimHit:false};
 const rz=Math.min(face,radius*ratio),rt=Math.min(face,radius/ratio);
 const samples=[];
 // Integrating sqrt(1-u²-v²) across a chord gives the strip weight.
 // Clip at the cap, mouth and end grain. Recover the original resultant.
 let sum=0,full=0;
 for(let j=-5;j<=5;j++){
   const u=j/5.5,t=z+rz*u,weight=1-u*u;
   full+=weight;
   if(t<crownPart(p)*p.height*.01||t>p.height*.01)continue;
   const r=localShell(p,t).r;
   const arc=Math.asin(Math.min(1,rt*Math.sqrt(weight)/r));
   sum+=weight;samples.push([t,weight,arc]);
 }
 if(!sum)return {z,spot,fraction:1,samples:[[z,1,0]],rimHit:false};
 for(const a of samples)a[1]/=sum;
 return {z,spot,fraction:sum/full,samples,rimHit:false,radius,
   footprint:{R,rz,rt,normal,delta}};
}
function contactPatch(p,z,R,b){
 const central=localShell(p,z);
 if(!central.groove)return footprint(p,z,R,b);
 const H=p.height/100;
 let full=0,area=0,near=Infinity,edge=z;
 const sides=[[0,0],[0,0]];
 for(let i=-32;i<=32;i++){
   const u=i/32,t=z+u*R;
   if(t<crownPart(p)*H||t>H)continue;
   const span=R*Math.sqrt(1-u*u),s=localShell(p,t);
   full+=span;
   const remain=Math.max(0,span-s.groove);
   area+=remain;
   const side=sides[+(i>0)];
   side[0]+=t*remain;side[1]+=remain;
 }
 for(const d of p.dents)if(d.broken){
   for(const t of [d.z-d.plug-.0001,d.z+d.plug+.0001]){
     if(t<crownPart(p)*H||t>H||localShell(p,t).groove||Math.abs(t-z)>=near)continue;
     edge=t;near=Math.abs(t-z);
   }
 }
 const samples=sides.filter(a=>a[1]>0).map(([sum,w])=>[sum/w,w/area]);
 if(!samples.length)samples.push([edge,1]);
 const main=samples.reduce((a,b)=>a[1]>b[1]?a:b)[0];
 const at=localShell(p,main).groove&&near<R?edge:main;
 return {z:at,spot:localShell(p,at),samples,rimHit:true,fraction:limit(area/(full||1),.04,1)};
}
// The axial impact compresses the end grain. Splitting needs tension
// across it. Resolve the local normal, the couple F*offset carried over
// one diameter, and the outward pressure on each half of the contact.
// For a Hertz disk the centroid of a half-disk of pressure is 3a/8.
// This is a reduced model, not a crack solver for a particular species.
function splitLaw(p,b){
 const {wood:w,flex}=b,D=2*w.radius,L=p.span/100;
 const depth=Math.min(.13*D,w.zone);
 const strength=p.cleave*1e6;
 // Triangular cohesive traction, with an assumed final opening of
 // 0.15 mm. Use only the opening component of work for crack growth.
 const gc=limit(.5*strength*.00015,40,1500);
 const baseLoad=.5*PI*D*depth*strength*Math.sqrt(b.area);
 const maxLoss=.48*L;
 let split=w.split,work=0,start=null,side=0;
 return {
   capacity(radius){
     if(w.lost>=maxLoss-1e-9)return Infinity;
     const lateral=Math.hypot(flex.normal,flex.offset/D,.375*radius/b.hitRadius);
     side=lateral/Math.hypot(1,lateral);
     return side>0?baseLoad*(1-.85*split/w.zone)/side:Infinity;
   },
   flow(x,f,t,available){
     if(x<=0)return;
     const openingWork=Math.min(x*f*sq(side),Math.max(0,available));
     const da=Math.min(w.zone-split,openingWork/(gc*D));
     if(da<=0)return;
     start??=t;
     split+=da;work+=gc*D*da;
   },
   failed:()=>split>=w.zone*.9999,
   finish(shortening,seconds){
     const broken=this.failed();
     const lost=broken?Math.min(maxLoss-w.lost,w.zone*.24):0;
     // The compliant contact branch dissipates work during one pulse.
     // Its full travel is not permanent timber loss. Approximate the
     // loaded length by the distance reached in half a pulse, limited
     // by the shaft. Below the longitudinal proof strain the delayed
     // indentation recovers after separation, without a second impulse.
     const loaded=Math.min(w.span,w.wave*seconds*.5);
     const proof=p.hard*1e6/(p.woodE*1e9);
     // Reloading traverses the seated end. Only excess beyond the
     // previous envelope leaves additional set. Keep real cracks.
     const set=limit(shortening-proof*loaded,w.crush,.2*L);
     const crush=set-w.crush;
     const wear={crush:broken?Math.max(0,set-lost):set,split:broken?0:split,lost:w.lost+lost,chips:w.chips+Number(broken)};
     const changed=broken||crush>1e-8||split>w.split;
     return {woodNext:changed?wear:null,woodWork:work,woodStart:start,woodAdded:split-w.split,woodBroken:broken,lost,crush,shortening};
   }
 };
}


const defaults={...shapeOf('classic',110),height:150,crownPct:14,loopPct:100*.125/.6,skirt:0,wall:92,bodyRatio:34.25,roofRatio:43,porosity:.25,grain:.45,sling:32,viscNS:0,clearance:72,wellDepth:0,wellDiameter:0,waistGauge:0,bowGauge:0,endCurve:32,azimuth:0,micHeight:1.57,courtWidth:18,castAngle:0,lipScale:110,returnPct:100,shoulder:0,belly:0,uneven:1,...recipe('bronze'),angle:32,mass:32,hardware:0,span:118,length:155,...woods.cypress,hit:25,distance:3,dents:[],wear:cleanWood(),rubble:[]};
const toRad=d=>PI*d/180;
function blendColor(stops){
 const chan=[0,0,0];let total=0;
 for(const [hex,weight] of stops){
   for(let i=0;i<3;i++)chan[i]+=parseInt(hex.slice(1+i*2,3+i*2),16)*weight;
   total+=weight;
 }
 return '#'+chan.map(c=>limit(Math.round(c/total),0,255).toString(16).padStart(2,'0')).join('');
}
function alloy(p){
 const [cu,sn,zn,fe,c,si]=elements.map(([k])=>p[k]/1000);
 // Engineering estimates for common alloys. Intermetallic structure,
 // casting and heat treatment cannot be inferred solely from composition.
 const bronze=cu*Math.min(1,sn/.15),brass=cu*Math.min(1,zn/.30);
 const iron=fe*limit((c-.005+.28*si)/.0356,0,1);
 const rho=1/(cu/8960+sn/7310+zn/7140+fe/7870+c/2250+si/2330)
              +42*bronze+240*brass+247*fe*(c+si)*10;
 const E=110*cu+50*sn+100*zn+206*fe+35*c+120*si+4.7*bronze-10*brass-83*iron;
 const nu=.34*cu+.36*sn+.29*zn+.30*fe+.24*(c+si)-.04*iron;

 // Reference yield (MPa) and structural loss factor, not measurements.
 const yield0=60*cu+10*sn+45*zn+250*fe+35*(si+c)+148*bronze+84*brass-108*iron;
 const loss=(cu*3+sn*8+zn*6+fe*1.2+iron*25+c*14+si*4-2.73*bronze-2.3*brass)*1e-4;
 // Illustrative toughness (MPa√m) and rupture strain. Microstructure
 // cannot be recovered from mass fractions.
 const tough0=72*cu+24*sn+18*zn+96*fe+5*(c+si)-38*bronze-15*brass-79*iron;
 const ductility=Math.max(.004,.34*cu+.54*sn+.08*zn+.22*fe+.008*(c+si)-.37*bronze-.09*brass-.205*iron);
 const ox=cu*limit(sn/.15,0,1),gold=(cu-ox)*limit(zn/.28,0,1);
 const colors=[
  [cu-ox-gold,['#321916','#75402d','#b9683e','#f5ad79','#ffdfbc']],
  [ox,['#101f20','#324d46','#61796a','#b8b680','#f2d999']],
  [gold,['#312016','#725023','#b08c40','#dfc578','#ffebaa']],
  [fe-iron,['#152331','#394958','#7990a3','#adbfcc','#effaff']],
  [iron+c,['#151618','#333233','#57575a','#98948c','#d2c9b8']],
  [sn+zn*(1-gold)+si,['#1d232b','#575e67','#a3a8ab','#cbced0','#fffdf5']]
 ];
 const color=colors[0][1].map((_,i)=>blendColor(colors.map(([w,list])=>[list[i],w])));
 // Dilute spherical cavities. Slider values describe the dense matrix.
 const voids=limit((p.porosity??0)*.01,0,.25),solid=1-voids;
 return {name:materials[materialName(p)]?.name||'自由配合',voids,rho:rho*solid,E:(p.elastic??E)*solid*solid,nu,
   tough:(p.tough??tough0)*solid,ductility,strength:(p.strength??yield0)*solid**1.5,loss:p.lossPPM!=null?p.lossPPM*1e-6:Math.max(1e-5,loss+0.000251*Math.min(1,sn/.15,cu/.85)),color};
}
// Monotone cubic Hermite interpolation passes exactly through all 3 widths.
// Store residuals in log diameter and log gauge on the *physical* height
// coordinate, measured upward from the mouth. They are dimensionless, stay
// positive on edits and travel with the full snapshot into both workers.
// Shape-preserving interpolation of the observed physical dimensions.
// Keep the control values as relative factors for edits. Interpolating
// those factors alone would reintroduce the generic sound bow between
// stations and form a spurious thin patch just above the rim.
function surveyFactor(p,t,k){
 const fn=k?basicThickness:basicWidth;
 const span=sideLength(p)/((1-crownPart(p))*.01*p.height);
 const h=1-t*span;
 const knots=[1-span],values=[fn(p,1)];
 for(let j=0;j<stations.length;j++){
   const v=(1-stations[j])/span;
   if(v>=1-1e-8)continue;
   knots.push(stations[j]);values.push(fn(p,v)*Math.exp(p.contour[j][k]));
 }
 knots.push(1);values.push(fn(p,0));
 let j=0;
 while(j+2<knots.length&&h>knots[j+1])j++;
 const step=i=>knots[i+1]-knots[i];
 const slope=i=>(values[i+1]-values[i])/step(i);
 function tangent(i){
   if(!i||i===knots.length-1)return 0;
   const a=slope(i-1),b=slope(i);
   if(a*b<=0)return 0;
   const u=2*step(i)+step(i-1),v=2*step(i-1)+step(i);
   return (u+v)/(u/a+v/b);
 }
 const d=step(j),u=limit((h-knots[j])/d,0,1);
 const value=values[j]+(values[j+1]-values[j])*u*u*(3-2*u)
    +d*u*(1-u)*((1-u)*tangent(j)-u*tangent(j+1));
 return value/fn(p,t);
}

function sectionScale(p,t,k){
 const a=p.contour;
 if(!a||t<=0||t>=1)return 1;
 if(p.surveyLine)return surveyFactor(p,t,k);
 const span=sideLength(p)/((1-crownPart(p))*.01*p.height);
 const h=1-t*span;
 let i=0;
 while(i<stations.length&&h>stations[i])i++;
 const x=j=>j<0?0:j>=stations.length?1:stations[j];
 const v=j=>a[j]?.[k]??0;
 const slope=j=>(v(j+1)-v(j))/(x(j+1)-x(j));
 function tangent(j){
   if(j<0||j>=stations.length)return 0;
   const l=slope(j-1),r=slope(j);
   return l*r>0?2*l*r/(l+r):0;
 }
 const d=x(i)-x(i-1),u=(h-x(i-1))/d;
 const log=v(i-1)+(v(i)-v(i-1))*u*u*(3-2*u)+
   d*u*(1-u)*((1-u)*tangent(i-1)-u*tangent(i));
 // The return must join the solid lip with zero residual and zero slope.
 return Math.exp(log*(1-rollOff((1-t)*span,0,.015)));
}
function widthAt(p,t){return basicWidth(p,t)*sectionScale(p,t,0)}
function thicknessAt(p,t){return basicThickness(p,t)*sectionScale(p,t,1)}

function basicWidth(p,t){
 // The lowest straight run above the lip can start at the lower band.
 // Nonuniform Hermite spans preserve the three measured diameters.
 const end=1-(p.skirt??0)*.01;
 if(t>=end)return p.diameter;
 const a=p.middle-p.upper,b=(p.diameter-p.middle)*.5/(end-.5);
 const mid=a*b>0?2*a*b/(a+b):0;
 const edge=(x,y)=>x===0?0:x*limit((3-y/x)*.5,0,2);
 const first=t<.5,u=first?t*2:(t-.5)/(end-.5);
 const l=first?p.upper:p.middle,h=first?p.middle:p.diameter;
 const span=2*end-1;
 const dl=first?edge(a,b):span*mid;
 const dr=first?mid:span*edge(b,a)*Math.max(0,1-(p.skirt??0)/8);
 return l+(h-l)*u*u*(3-2*u)+u*(1-u)*((1-u)*dl-u*dr);
}
// Axial dimensions, in metres. The pivot is 3/5 of the way up the loop.
function suspension(p){return Math.min(.006*(p.loopPct??100*.125/.6)*p.height,.255*p.upper)*.01}
function sideLength(p){return (1-crownPart(p))*p.height*.01-lipHeight(p)}
function crownPart(p){return (p.crownPct??14)*.01}
function capThickness(p){return Math.min(crownPart(p)*.94*p.height*.01,p.wall*.00001*p.roofRatio)}
function lipHeight(p){return Math.min(.145*p.height*.01, p.wall*.00001*p.lipScale)}
function bellyPosition(p){
 const anchor=.25*(1-crownPart(p))/(1-crownPart(p)-lipHeight(p)*100/p.height);
 return (1+anchor)/2;
}
function rise(p){
 // Axial run of the inner return to the lip.
 return Math.min(.34,(p.returnPct??100)*.01*limit((1.7*p.wall*.001-lipHeight(p))/sideLength(p),.055,.15));
}
function waistPosition(p){
 const anchor=.25*(1-crownPart(p))*p.height*.01/sideLength(p);
 return (anchor+.65)/2;
}
function basicThickness(p,t){
 const wall=p.wall,u=.25*(1-crownPart(p))*p.height*.01/sideLength(p);
 const gauge=wall*p.bodyRatio*.01;
 const x=limit((t-u)/(1-u),0,1);
 const q=limit(1-t/u,0,1);
 const shoulder=1+.01*p.shoulder*q*q*(3-2*q);
 const bias=16*sq(x*(1-x));
 const waist=gauge*(1+.07*(t-u)/(.325+.07*u))*(1+.01*p.belly*bias)*shoulder;
 const f=limit(1-(1-t)/rise(p),0,1);
 const lip=f*f*(3-2*f);
 // Two smooth windows on the inner surface. Both leave the
 // upper gauge and the lip intact. Rebuild the mass and FE mesh
 // from this same section, including the overlap between windows.
 const z=limit(2*t-1,0,1);
 const a=limit((t-u)/(.65-u),0,1);
 const upper=waist*(1+.01*(p.waistGauge||0)*16*sq(a*(1-a)));
 const lower=upper*(1+.01*(p.bowGauge||0)*16*sq(z*(1-z)));
 return lower+(wall-lower)*lip;
}

function nominalAlloy(p){
 return alloy({...p,porosity:0,strength:null,elastic:null,tough:null,lossPPM:null});
}
function estimates(p){
 const m=nominalAlloy(p);
 return {...p,lossPPM:Math.round(1e6*m.loss),tough:Math.max(1,Math.round(m.tough)),strength:Math.round(m.strength),elastic:+m.E.toFixed(1)};
}
Object.assign(defaults,estimates(defaults));

// For the rigid swing and local vibration solve use the same two
// solid hoops plus an elliptical seat, with the same scale as the drawing.
function headStock(p,rho){
 const pivot=suspension(p),h=pivot/.60*(p.hookRatio??1);
 const wire=Math.min(.10*h,.55*p.wall*.001);
 const radius=.295*h;
 const pipe=Math.max(0,sq(p.pipeOD||0)-sq(p.pipeID||0))*PI*.25*pivot/.60*rho;
 const loops=2*TAU*radius*PI*sq(wire)*rho,hoops=loops+pipe;
 const base=PI*(.75*h)*(.28*h)*1.5*wire*rho;
 const a=pivot-.52*h,b=pivot-.75*wire,c=pivot-.5*pivot/.60;
 return {h,wire,arches:hoops,base,mass:hoops+base,first:loops*a+base*b+pipe*c,
   inertia:pipe*(sq(c)+sq(pivot/.60)/12)+loops*(sq(a)+sq(radius)+sq(.23*h))+base*(sq(b)+sq(.75*h)/4)};
}
// Equivalent volume of raised bosses, bands and two strike seats.
// Apply their inertia at the outside nodes. The thin ornament does
// not act like an equally thick continuous wall in bending.
function reliefStock(p){
 const D=p.diameter*.01,H=sideLength(p),T=p.wall*.001;
 const R=Math.min(p.upper*.01,D);
 const h=Math.min(T/10,D/180);
 const studs=Math.min(.018*R,.018*H,.7*T);
 const lotus=Math.min(D*.112,H*.10);
 const stock=[];
 const add=(t,v,count=0,halfAngle=0)=>stock.push({t,v,count,halfAngle});
 for(let k=0;k<4;k++)add(.09+.06*k,36*TAU*studs**3/3,4,PI*.185);
 for(const t of [.02,.05,.35,.40,.54,.63,.66,.89,.94])
   add(t,PI*widthAt(p,t)*.01*(1.8*h)*h*.65);
 for(let i=0;i<8;i++)add((i+.5)/8,8*(H/8)*1.8*h*h*.65,8,1.8*h/Math.max(.001,R));
 add(.65,2*PI*sq(lotus)*1.2*h,2,2*lotus/D);
 return stock;
}

function geometry(p,m){
 const D=p.diameter/100,H=p.height/100,d=p.wall/1000;
 const s={name:contours[shapeName(p)]?.name||'自由形状'};

 // Integrate mass, first moment and inertia over the solver section.
 const hook=suspension(p),foot=lipHeight(p);
 let M=0,Mz=0,I=0;
 const zoneMass=[0,0,0];
 for(const a of quadrature(section(p,p.wall<.07*p.height?2:1),true,p).points){
   const dm=TAU*a.volume*m.rho,z=hook+a.z;
   zoneMass[a.z<crownPart(p)*H?0:a.z<H-foot?1:2]+=dm;
   M+=dm;Mz+=dm*z;I+=dm*(z*z+.5*a.r*a.r);
 }
 const shellMass=M,head=headStock(p,m.rho);
 let reliefMass=0;
 for(const {t,v} of reliefStock(p)){
   const z=crownPart(p)*H+sideLength(p)*t,r=widthAt(p,t)*.005;
   const dm=m.rho*v*(1-profile(p,z,r,.001*thicknessAt(p,t)).missing);
   reliefMass+=dm;Mz+=dm*(hook+z);I+=dm*(sq(hook+z)+.5*r*r);
 }
 M+=head.mass+reliefMass;Mz+=head.first;I+=head.inertia;
 const hit=hitPoint(p),arm=hook+H-hit.above;
 const hitRadius=localShell(p,H-hit.above).r;
 const sourceHeight=rimHeight(p)+foot*.5;
 return {s,bellMass:M,shellMass,headMass:head.mass,reliefMass,zoneMass,I,arm,omega2:g*Mz/I,com:Mz/M,hitRadius,sourceHeight,sourceArm:hook+H-.5*foot};
}
// Reconstruct unmeasured parts of a casting before the vibration solve.
// Radial measurements digitized from the sections, in mm. Each pair
// is [inside diameter, radial thickness]. No acoustic targets in this table.
// Heights are fractions of the shoulder-to-mouth height from the mouth.
// SURVEY.md gives the method, retention criteria and uncertainty.
const stations=[.05,.10,.20,.35,.50,.65,.75,.85,.95];
const surveys=[
 ["慈眼院",534,57,[[432.0,41.8],[451.3,33.5],[476.0,26.6],[484.1,18.3],[477.4,14.8],[453.8,12.6],[431.0,13.1],[402.2,10.7],[352.3,9.1]]],
 ["袋井市岡崎出土鐘",530,48,[[461.3,29.8],[471.2,25.6],[474.2,22.9],[474.6,18.7],[469.9,15.1],[455.1,11.4],[433.1,10.1],[398.9,11.2],[352.1,11.3]]],
 ["廃世尊寺",1230,133,[[1015.8,90.7],[1036.8,85.3],[1067.9,80.2],[1101.2,59.6],[1098.9,37.3],[1036.8,31.0],[962.1,32.5],[858.8,32.4],[720.1,39.0]]],
 ["玉置神社",477,46,[[400.4,34.7],[407.9,33.2],[416.6,30.5],[417.7,25.6],[414.1,19.9],[399.2,15.6],[382.2,12.9],[362.1,9.3],[330.7,10.1]]],
 ["徳照寺",752,94,[[602.8,65.2],[631.7,50.7],[657.8,43.5],[667.2,40.4],[660.9,35.4],[617.1,31.3],[570.0,29.9],[517.6,27.8],[450.0,25.8]]],
 ["大聖院",682,88,[[554.9,60.2],[581.8,47.7],[611.7,34.2],[632.1,22.5],[622.6,17.3],[594.9,13.5],[555.9,17.4],[509.7,20.7],[446.0,31.1]]],
 ["鰐淵寺",632,68,[[533.4,44.7],[550.3,38.0],[567.5,30.7],[574.9,29.9],[572.5,21.5],[554.1,21.6],[535.0,19.4],[499.3,21.6],[444.6,20.8]]],
 ["笠置寺",670,75,[[548.6,56.8],[565.3,52.0],[587.1,42.3],[600.5,30.8],[595.1,28.0],[574.5,25.7],[554.3,24.1],[529.6,21.6],[494.4,24.4]]]
].map(([name,D,T,readings])=>({name,D,T,readings}));
function surveyMedian(selector){
 const a=surveys.map(selector).sort((a,b)=>a-b);
 return .5*(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)]);
}
const stockRatio=stations.map((_,i)=>surveyMedian(s=>s.readings[i][1]/s.T));
const plainRatio=stations.map((_,i)=>{
 const ratios=surveys.map(s=>s.readings[i][1]/s.T).sort((a,b)=>a-b);
 const j=Math.floor(ratios.length/4);
 return .5*(ratios[j-1]+ratios[j]);
});
const upperRatio=Math.round(1000*stockRatio[6])*.1;
function sparseSection(p){
 // Do not extrapolate thick sound bows to thin shells. T/D in the
 // drawings starts near .09. Blend out over a section width of .02 D.
 const c=.5*(1-rollOff(.1*p.wall/p.diameter,.07,.09));
 if(!c)return p;
 const adjust=(a,b)=>a+c*(b-a);
 // The drawings put 90% of the rim thickness between the edge and
 // the first station. Approximate this depth with a secant, and keep
 // the same lower bound as the full-thickness lip in the editor.
 const H=(1-crownPart(p))*p.height*10;
 const h90=stations[0]*H*.1/(1-stockRatio[0]);
 return {...p,bodyRatio:adjust(p.bodyRatio,upperRatio),roofRatio:adjust(p.roofRatio,30),
   lipScale:adjust(p.lipScale,limit(100*h90/p.wall,20,100))};
}
function inferRim(p,kg){
 // No independent mouth gauge. Close total volume including the
 // hanger at the survey ratio, without feeding a trial gauge back
 // into the thickness prior. Retain the input exterior and axial lip.
 const q={...p,bodyRatio:upperRatio,roofRatio:30},metal=alloy(p);
 let lo=1,hi=300;
 for(let n=0;n<24;n++){
   q.wall=.5*(lo+hi);
   if(geometry(q,metal).bellMass<kg)lo=q.wall;else hi=q.wall;
 }
 return q;
}


// No frequencies, sound levels, bell identifiers or strike data enter this fit.
// The prior is a section inferred from photographs and dimensions. Treat the
// rim's radial thickness as known and its *axial* extent as uncertain.
function stockLimit(p,m){
 // Counterfactual geometric bound, assuming nowhere below the shoulder
 // is thicker than the mouth and even the top ellipsoid is solid.
 const T=p.wall*.001,D=p.diameter*.01,H=p.height*.01;
 let volume=(2/3)*PI*sq(p.upper/200)*crownPart(p)*H;
 const area=r=>PI*(r*r-sq(Math.max(0,r-T)));
 volume+=lipHeight(p)*area(D/2);
 for(let j=0;j<256;j++)volume+=area(widthAt(p,(j+.5)/256)/200)*sideLength(p)/256;
 return volume*m.m.rho+m.headMass+m.reliefMass;
}
function trialProfile(a,kg){
 // Deliberately stress the hypothesis. No target pitch or recording.
 // This search can violate a traditional bell profile.
 const metal=alloy(a),p={...a};
 const lighter=geometry(a,metal).bellMass>kg;
 let lo=0,hi=1;
 for(let j=0;j<24;j++){
   const t=.5*(lo+hi);
   p.bodyRatio=a.bodyRatio+t*((lighter?5:95)-a.bodyRatio);
   p.belly=a.belly+t*((lighter?-75:150)-a.belly);
   if((geometry(p,metal).bellMass<kg)!==lighter)lo=t;else hi=t;
 }
 return p;
}

// Median per height: a short sound bow need not imply a uniformly thin
// lower body. The sparse prior only uses drawings, never their pitches.
const outsideRatio=stations.map((_,j)=>surveyMedian(s=>(s.readings[j][0]+2*s.readings[j][1])/s.D));
function gaugeCurve(p,readings,weight,outerWeight){
 const span=sideLength(p)/((1-crownPart(p))*.01*p.height);
 return stations.map((h,j)=>{
   const t=(1-h)/span;
   if(t>=1)return [0,0];
   const [D,T]=readings[j];
   return [outerWeight*Math.log((D+2*T)/(10*basicWidth(p,t))),
     weight*Math.log(T/basicThickness(p,t))];
 });
}
// Stage 2. The exterior and the radial gauges at the lip and upper
// anchor are immutable from here. The weights describe missing stock
// around the inside crown and shoulder, not a target frequency.
function closeStock(p,kg,margin=1,measured=false){
 const m=alloy(p),initial=geometry(p,m).bellMass;
 const base=p.contour||stations.map(()=>[0,0]);
 const stats={initial,kg,final:initial,status:kg&&Math.abs(kg-initial)<.002?'matched':'none'};
 if(!kg||!Number.isFinite(kg)||!margin||Math.abs(kg-initial)<.002)
   return {...p,stockCheck:stats};
 const error=kg-initial,sign=Math.sign(error);
 const maxRoof=limit(940*crownPart(p)*p.height/p.wall,10,125);
 const locked=Array.isArray(measured)?measured:null;
 const shoulder=measured?0:.17;
 const top=p.roofRatio*limit((maxRoof-p.roofRatio)/p.roofRatio,0,.22);
 // Preserve t=0, t=1, and the measured 75% gauge. A measured
 // contour also has a bound on each additional station displacement.
 const basis=stations.map((h,j)=>{
   const t=1-h*(1-crownPart(p))*.01*p.height/sideLength(p);
   if(t<=0||t>=1)return 0;
   if(locked){
     if(locked[j][1])return 0;
     // Missing stations: uniform log gauge shift, fading to zero at
     // the measured lip. Limit the plain wall to one lip thickness.
     const max=sign>0?Math.max(0,Math.log(p.wall/thicknessAt(p,t))):Math.log(2);
     return sign*Math.min(max,Math.log(2)*(1-rollOff(h,0,.20)));
   }
   if(h===.75)return 0;
   const rise=1-rollOff(h,.75,.96);
   const room=sign>0?Math.max(0,Math.log(p.wall/thicknessAt(p,t))):.65;
   return sign*Math.min(room,shoulder*rise);
 });
 function at(u){
   const roofRatio=p.roofRatio+u*(sign>0?top:-Math.min(p.roofRatio-10,.35*p.roofRatio));
   const contour=base.map(([d,t],j)=>[d,t+u*basis[j]]);
   return {...p,roofRatio,contour};
 }
 let lo=0,hi=Math.min(1,margin),q=at(hi),mass=geometry(q,m).bellMass;
 if((mass-kg)*sign>0){
   for(let i=0;i<21;i++){
     const mid=.5*(lo+hi);q=at(mid);mass=geometry(q,m).bellMass;
     if(Math.abs(mass-kg)<.001)break;
     if((mass-kg)*sign>0)hi=mid;else lo=mid;
   }
 }
 if(Math.abs(mass-kg)>=Math.abs(error)){q=p;mass=initial}
 return {...q,stockCheck:{initial,kg,final:mass,status:Math.abs(mass-kg)<.01?'matched':'bounded'}};
}
function estimateSection(p,upperWallMm,massKg,toleranceKg=0,listedKg=0){
 // Complete only absent dimensions. Supplied cross-sections always
 // outrank a weight record. Do not refit a measured exterior.
 if(p.contour)return closeStock(p,listedKg||massKg,1,true);
 const shape=shapeFirst(p,upperWallMm,massKg,toleranceKg,listedKg);
 // Discount a disputed weight by the uncertainty in the alternative
 // interval. There is no temple name or frequency input to this step.
 const confidence=toleranceKg&&massKg?1/(1+sq(toleranceKg/(.16*massKg))):1;
 return massKg?closeStock(shape,listedKg||massKg,confidence):shape;
}
function shapeFirst(p,upperWallMm,massKg,toleranceKg=0,listedKg=0){
 const q=coarseSection(p,upperWallMm,massKg,toleranceKg,listedKg);
 // Stay within the range of gauges in the reference drawings. A
 // measured upper thickness or weight also constrains the profile.
 const gauge=.1*q.wall/q.diameter;
 const coverage=(1-rollOff(gauge,.065,.09))*rollOff(gauge,.122,.145);
 if(!coverage||massKg||upperWallMm||!p.sparseExterior)return q;
 // Surveys cluster below 1 m. Avoid extrapolating their full
 // strength to much larger castings. Use only unobserved dimensions.
 const local=rollOff(p.diameter,80,110);
 const a={...q};
 const exterior=coverage*(.30+.27*local);
 // A straight lip of one full gauge puts the first observation inside
 // solid metal. Shorten it only if it was an unmeasured default.
 {
   const blend=(v,x)=>v+exterior*(x-v);
   a.lipScale=blend(q.lipScale,20);
   a.upper=blend(q.upper,q.diameter*(outsideRatio[8]-.5*(outsideRatio[7]-outsideRatio[8])));
   a.middle=blend(q.middle,q.diameter*outsideRatio[4]);
   a.bodyRatio=blend(q.bodyRatio,100*stockRatio[6]);
 }
 // A target ratio at a given elevation already accounts for the
 // reduced waist and shoulder of a typical casting. Applying another
 // shoulder multiplier biases the wall high. Weight only unobserved spans.
 const prior=stations.map((h,j)=>{
   // Shoulder reinforcement and ribs can contribute to the average
   // over a survey line. Use the lower hinge as an estimate of the
   // plain wall, retaining the full median within the sound bow.
   const taper=local*(1-rollOff(h,.10,.35));
   const anchor=a.bodyRatio*.01/stockRatio[6];
   const T=a.wall*(stockRatio[j]+taper*(plainRatio[j]-stockRatio[j]))
        *anchor**((1-local)*Math.exp(-sq((h-.75)/.34)));
   return [10*a.diameter*outsideRatio[j]-2*T,T];
 });
 // Do not let a rectangular lip erase the first survey station.
 const H=10*(1-crownPart(a))*a.height;
 const run=Math.max(20,100*.028*H/a.wall);
 a.lipScale-=coverage*local*Math.max(0,a.lipScale-run);
 a.contour=gaugeCurve(a,prior,coverage*(.36+.54*local),exterior);
 return a;
}

function coarseSection(p,upperWallMm,massKg,toleranceKg=0,listedKg=0){
 if(p.wall==null&&massKg>0)return inferRim(p,massKg);
 // Resort to the alternative range only when the catalog mass would
 // exceed the entire stock envelope of this profile.
 if(toleranceKg&&listedKg&&listedKg<=stockLimit(p,basics(p))){
   massKg=listedKg;toleranceKg=0;
 }
 const observed=prior=>upperWallMm?massKg:limit(prior,massKg-toleranceKg,massKg+toleranceKg);
 const hasMass=massKg>0;
 const slope=(2*p.middle-p.upper-p.diameter)/(100*sideLength(p));
 // A change in tangent means some of the bow is transition, not a
 // full-thickness cylinder. Without a mass constraint only infer this
 // for an outward flare with unknown wall gauge. Leave a documented
 // wall alone without a second constraint. 0.06 is an assumed slope scale.
 const taper=hasMass?slope:Math.min(0,slope);
 if(!hasMass&&(!taper||upperWallMm))return upperWallMm?p:sparseSection(p);
 const bodyRatio=upperWallMm?100*upperWallMm/p.wall:p.bodyRatio;
 const lipScale=bodyRatio+(p.lipScale-bodyRatio)/(1+sq(taper/.06));
 // Resist excess bulge in the estimated midpoint of a barrel-shaped
 // wall. Keep a diameter allowance of half a wall thickness, and preserve
 // both endpoints and the straight skirt fraction.
 const chord=p.upper+.5*(p.diameter-p.upper)/(1-.01*p.skirt);
 const excess=Math.max(0,p.middle-chord-.0005*p.wall*bodyRatio);
 const middle=hasMass?p.middle-.75*excess:p.middle;
 const metal=alloy(p),mass=x=>geometry(x,metal).shellMass;
 const before=mass(p);
 // The roof, suspension details and ornament are incompletely known.
 // Give the mass estimate and section prior equal weight. If mass is
 // unknown conserve the original metal volume, including the crown.
 let target=hasMass ? .5*(before+observed(before)) : before;
 const q={...p,middle,lipScale,bodyRatio,roofRatio:limit(p.roofRatio*target/before,10,125)};
 // When the gauge is unknown, matching the bulk mass by thickening
 // every section equally over-stiffens the waist. First reconstruct a
 // tapered shell. Only use this additional degree of freedom when there
 // is a second observation (mass) to constrain the wall solve.
 if(hasMass&&!upperWallMm){
   const h=.1*p.wall,span=100*sideLength(p); // cm
   const bend=Math.sqrt(.5*p.diameter*h);
   const bow=Math.max(0,p.middle-.5*(p.upper+p.diameter));
   // An outward bow and a full-depth rectangular foot both count the
   // same transition. Limit the barrel to the chord, allow the shoulder
   // to expand by up to one upper gauge in radius, and reserve a short
   // nearly cylindrical run for the sound bow.
   const bendWeight=Math.min(1,sq(taper/.06));
   const gauge=h*bodyRatio*.01;
   q.middle=p.middle-bow*bendWeight;
   q.upper=Math.max(p.upper,Math.min(q.middle-.25*gauge,p.upper+2*gauge));
   q.skirt=limit(Math.max(p.skirt,100*bend/span),0,40);
   q.lipScale=limit(Math.min(100,p.lipScale)/(1+sq(taper/.06)),20,220);
   // Priors for the relief between reinforcing bands. Neither the
   // tapers nor the axial length of the full-gauge lip are surveyed.
   q.shoulder=-30;
   q.belly=-15;
   // Re-evaluate the volume prior as the old barrel is removed.
   // A nearly straight profile keeps its original volume estimate.
   const projected=mass(q);
   const prior=before+bendWeight*(projected-before);
   // A bulk weight can include parts outside the axisymmetric shell.
   // Robustly discount large conflicts instead of forcing all excess
   // into an unmeasured gauge. 30–60% is a prior uncertainty band.
   const trust=rollOff(Math.abs(Math.log(observed(before)/before)),Math.log(1.3),Math.log(1.6));
   // Median upper thickness / diameter from the six paired surveys
   // (102/2710, 81/2760, 26/860, 38/1182, 42/1243, 31/1255).
   const typical=limit(100*.03119*p.diameter/h,5,95);
   const independent=mass({...q,bodyRatio:typical});
   target=independent+trust*(.5*(prior+observed(prior))-independent);

 }
 // Fix a surveyed upper gauge. Bracket the bounded mass equation.
 const key=upperWallMm?'belly':'bodyRatio';
 let lo=upperWallMm?-75:5,hi=upperWallMm?150:95;
 for(let i=0;i<20;i++){
   q[key]=.5*(lo+hi);
   const diff=mass(q)-target;
   if(Math.abs(diff)<1e-6*target)break;
   if(diff<0)lo=q[key];else hi=q[key];
 }
 if(hasMass){
   const r=geometry(q,metal);
   const ref=limit(r.bellMass,massKg-toleranceKg,massKg+toleranceKg);
   const gap=(ref-r.bellMass)/r.shellMass;
   const conflict=1-rollOff(Math.abs(gap),.30,.60);
   if(!upperWallMm){
     q.shoulder=-18;
     // For a badly constrained shoulder keep the lower waist close
     // to the thin-wall end of the 0.20–0.30 cast section survey.
     // Loosen the initial bow estimate toward a linear taper.
     const slender=limit(100*(20/(1.07*q.bodyRatio)-1),-45,0);
     q.belly+=(slender-q.belly)*conflict;
     const chord=.5*(q.upper+q.diameter);
     q.middle+=.5*conflict*Math.max(0,chord-q.middle);
   }
   distributeStock(q,metal,limit(geometry(q,metal).bellMass,massKg-toleranceKg,massKg+toleranceKg),conflict);
   if(!upperWallMm)resolveCrown(q,metal,massKg,toleranceKg);
 }else return sparseSection(q);
 return q;
}

// A volume interval is a soft constraint. A diameter previously inferred
// from the opening can be uncertain by a wall gauge, but cannot grow
// beyond the mouth. First relax that taper and let excess metal flow
// into the crown, leaving the acoustic waist and rim gauges intact.
function resolveCrown(q,metal,kg,tolerance){
 const m=geometry(q,metal).bellMass;
 if(kg<=m)return;
 const uncertainty=tolerance/Math.max(1,m);
 const missing=(kg/m-1)/(1+sq(uncertainty/.20));
 const dD=Math.min(Math.max(0,q.diameter-Math.max(q.upper,q.middle)),q.wall*.1);
 const growth=dD*Math.tanh(missing);
 const start={...q};
 function apply(x){
   q.upper=start.upper+growth*x;
   // Linear radial correction from the shoulder to zero at the mouth.
   q.middle=start.middle+growth*x*.5;
   // Approximate the additional volume using the projected area of
   // an ellipsoidal crown and two co-varying inner radii.
   const dh=missing*m/(3*metal.rho*(2*PI/3)*sq(q.upper/200));
   const ceiling=Math.min(125,940*crownPart(q)*q.height/q.wall);
   q.roofRatio=Math.max(start.roofRatio,Math.min(ceiling,start.roofRatio+1e5*dh*x/q.wall));
   return geometry(q,metal).bellMass;
 }
 if(apply(1)<=kg)return;
 let lo=0,hi=1;
 for(let j=0;j<20;j++){
   const mid=(lo+hi)*.5;
   if(apply(mid)<kg)lo=mid;else hi=mid;
 }
}

function distributeStock(q,metal,ref,conflict){
 const start={...q},mass=geometry(start,metal).bellMass;
 if(Math.abs(mass-ref)<.001)return;
 const more=mass<ref;
 const direction=more?1:-1;
 // Keep the two measured thicknesses fixed. Above the waist distribute
 // excess by varying plate and haunch stock. Below it adjust the run
 // of the return and axial depth of the solid lip, not its radial gauge.
 let lo=0,hi=1;
 function at(x){
   const w=x*direction;
   q.roofRatio=limit(start.roofRatio*(1+1.1*w),10,Math.min(125,940*crownPart(q)*q.height/q.wall));
   q.shoulder=limit(start.shoulder+50*(1+conflict)*w,-65,85);
   q.lipScale=limit(start.lipScale*(1+.12*w*(1-conflict)),20,220);
   q.returnPct=limit(start.returnPct*(1+.2*w*(1-conflict)),25,200);
   return geometry(q,metal).bellMass;
 }
 if((ref-at(1))*direction>0)return;
 for(let j=0;j<19;j++){
    const mid=.5*(lo+hi),m=at(mid);
    if((m-ref)*direction>0)hi=mid;else lo=mid;
 }
}
const rimHeight=p=>.01*(p.clearance??72);
const EAR_LEVEL=1.57, GAP=.035, MOTION_RATE=240;
function hitPoint(p){
 const H=p.height/100,d=p.wall/1000,foot=lipHeight(p);
 const above=H*p.hit/100;
 return {above,t:limit(((1-crownPart(p))*H-above)/((1-crownPart(p))*H-foot),0,1)};
}
function descent(p){
 const L=p.length/100,dt=1/MOTION_RATE,omega2=g/L;
 let a=toRad(p.angle),w=0;
 const arrival=-Math.asin(GAP/L),samples=[a];
 if(a<=-arrival)return {flight:0,v:0,speed:0,L,arrival,fall:new Float32Array(2)};
 for(let i=0;i<600;i++){
   const prev=a;
   w-=.5*dt*omega2*Math.sin(a);
   a+=dt*w;
   w-=.5*dt*omega2*Math.sin(a);
   samples.push(a);
   if(a<=arrival){
     const flight=(i+(arrival-prev)/(a-prev))*dt;
     const speed=Math.sqrt(2*g*L*(Math.cos(arrival)-Math.cos(toRad(p.angle))));
     return {flight,v:speed*Math.cos(arrival),speed,L,arrival,fall:Float32Array.from(samples)};
   }
 }
 return {flight:0,v:0,speed:0,L,arrival,fall:new Float32Array(2)};
}
function motionCurves(b,c,seconds){
 const dt=1/MOTION_RATE,n=Math.ceil(Math.min(40,seconds)*MOTION_RATE)+3;
 const bell=new Float32Array(n),timber=new Float32Array(n);
 const drag=.165+.044*Math.sqrt(b.omega2/9);
 let w=c.impulse*b.arm/b.I,angle=0;
 let a=b.arrival,u=c.returnSpeed/(b.L*Math.cos(b.arrival));
 const omega=Math.sqrt(g/b.L);
 let friction=.085,caught=false;
 timber[0]=a;
 for(let i=1;i<n;i++){
   w-=.5*dt*b.omega2*Math.sin(angle);
   angle+=w*dt;
   w=(w-.5*dt*b.omega2*Math.sin(angle))*Math.exp(-2*drag*dt);
   bell[i]=angle;
   // A hand on the pull cord brakes the returning timber after the first
   // turning point. Choose damping to let it overshoot without another blow.
   if(!caught&&u<=0&&a>0){
     caught=true;
     const loss=Math.log(Math.max(1,a*b.L/(GAP*.44)));
     friction=limit(loss/Math.hypot(PI,loss),.32,.86);
   }
   u-=dt*.5*omega*omega*Math.sin(a);
   a+=dt*u;
   u=(u-dt*.5*omega*omega*Math.sin(a))*Math.exp(-2*friction*omega*dt);
   const clearance=-b.arm*Math.sin(angle)+b.hitRadius*(Math.cos(angle)-1)-GAP;
   if(b.L*Math.sin(a)<clearance){
     a=Math.asin(limit(clearance/b.L,-.97,.97));
     u=Math.max(u,(-b.arm*Math.cos(angle)-b.hitRadius*Math.sin(angle))*w/(b.L*Math.cos(a)));
   }
   timber[i]=a;
 }
 return {bell,timber};
}
function swingAt(curve,t){
 const u=t*MOTION_RATE,i=Math.floor(u);
 if(t<0||i>=curve.length-1)return 0;
 return curve[i]+(curve[i+1]-curve[i])*(u-i);
}


// K q = w² M q. Banded Cholesky K=L Lᵀ, followed by an orthogonal
// Krylov projection of L⁻¹ M L⁻ᵀ. The largest eigenvalues are 1/w².
// Retain converged low modes only. Each returned q has qᵀ M q = 1 kg.
function dot(a,b){
 let v=0;for(let i=0;i<a.length;i++)v+=a[i]*b[i];return v;
}
function diagonalize(A,n){
 const V=new Float64Array(n*n);
 for(let i=0;i<n;i++)V[i*n+i]=1;
 for(let sweep=0;sweep<32;sweep++){
   let count=0;
   for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){
     const a=A[p*n+p],b=A[q*n+q],d=A[p*n+q];
     if(!d||Math.abs(d)<1e-13*Math.sqrt(Math.abs(a*b)))continue;
     const u=(b-a)/(2*d),t=(u<0?-1:1)/(Math.abs(u)+Math.sqrt(1+u*u));
     const c=1/Math.sqrt(1+t*t),s=c*t;
     count++;A[p*n+p]=a-t*d;A[q*n+q]=b+t*d;A[p*n+q]=A[q*n+p]=0;
     for(let j=0;j<n;j++){
       if(j!==p&&j!==q){
         const x=A[j*n+p],y=A[j*n+q];
         A[j*n+p]=A[p*n+j]=x*c-y*s;
         A[j*n+q]=A[q*n+j]=x*s+y*c;
       }
       const x=V[j*n+p],y=V[j*n+q];
       V[j*n+p]=x*c-y*s;V[j*n+q]=x*s+y*c;
     }
   }
   if(!count)break;
 }
 return Array.from({length:n},(_,i)=>({val:A[i*n+i],col:Float64Array.from({length:n},(_,j)=>V[j*n+i])})).sort((x,y)=>y.val-x.val);
}
// Store the symmetric band only. Row i has its diagonal at
// i*(stride+1), so (i,j) is i*stride+j for |i-j| <= band.
function modesOf(K,M,N,order,band,fast=null){
 const stride=2*band;
 if(!fast)for(let i=0;i<N;i++){
   const low=Math.max(0,i-band);
   for(let j=low;j<=i;j++){
     let v=K[i*stride+j];
     for(let k=low;k<j;k++)v-=K[i*stride+k]*K[j*stride+k];
     if(j===i&&!(v>0))throw Error('Singular cross-section');
     K[i*stride+j]=i===j?Math.sqrt(v):v/K[j*stride+j];
   }
 }
 function back(x){
   for(let i=N-1;i>=0;i--){
     let v=x[i],end=Math.min(N,i+band+1);
     for(let j=i+1;j<end;j++)v-=K[j*stride+i]*x[j];
     x[i]=v/K[i*stride+i];
   }
   return x;
 }
 const m=order<=6?30:24,Q=[],T=new Float64Array(m*m);
 let a=Float64Array.from({length:N},(_,i)=>!order&&i%3===1?0:Math.sin(.7+i*2.174));
 let beta=Math.sqrt(dot(a,a));
 if(fast)beta=fast.project(a,beta,m,Q,T);
 else for(let k=0;k<m;k++){
   if(k)T[(k-1)*m+k]=T[k*m+k-1]=beta;
   for(let j=0;j<N;j++)a[j]/=beta;
   Q.push(a);
   const x=back(a.slice()),v=new Float64Array(N);
   for(let i=0;i<N;i++){
     const low=Math.max(0,i-band),end=Math.min(N,i+band+1);
     let y=0;
     // Mass couples only like components of a node. Keep their order.
     for(let j=low+(i-low)%3;j<end;j+=3)y+=M[i*stride+j]*x[j];
     for(let j=low;j<i;j++)y-=K[i*stride+j]*v[j];
     v[i]=y/K[i*stride+i];
   }
   T[k*m+k]=dot(v,a);
   for(let pass=0;pass<2;pass++)for(const q of Q){
     const t=dot(q,v);for(let i=0;i<N;i++)v[i]-=t*q[i];
   }
   a=v;beta=Math.sqrt(dot(a,a));
 }
 const out=[];
 for(const {val,col} of diagonalize(T,m).slice(0,order<=6?14:10)){
   const residual=Math.abs(beta*col[m-1]/val);
   if(val<=0||residual>1e-3)continue;
   const q=new Float64Array(N),w=1/Math.sqrt(val);
   for(let k=0;k<m;k++){
     const c=col[k]*w;
     for(let i=0;i<N;i++)q[i]+=c*Q[k][i];
   }
   out.push({freq:w/TAU,q:back(q),residual});
 }
 return out;
}

// Each mark represents the plastically deformed sector on the striker side.
// Lengths in metres. Project its true cross-sectional area onto the mesh
// surface of revolution, keeping the local profile for contact and display.
function shellAt(p,z){
 const H=p.height*.01,foot=lipHeight(p);
 const t=limit((z-crownPart(p)*H)/((1-crownPart(p))*H-foot),0,1);
 const r=widthAt(p,t)/200,h=Math.min(r,.001*thicknessAt(p,t));
 return {r,h};
}
function profile(p,z,r,h){
 let depth=0,loss=0,missing=0,slack=0,fold=0,local=0,groove=0;
 if(!p.dents.length||z<=crownPart(p)*p.height*.01)return {depth,loss,missing,slack,fold,local,groove};
 for(const d of p.dents){
   const s=d.size,u=(z-d.z)/s,arc=Math.min(.32,s/(Math.sqrt(TAU)*r));
   const a=Math.exp(-.5*u*u),taper=limit((z-crownPart(p)*p.height*.01)/(.4*s),0,1);
   const bend=d.buckled?.38*(1-Math.cos(4*u)):0;
   const dent=d.depth*a*(1-bend)*taper;
   depth+=dent;
   loss+=arc*dent;
   fold+=d.buckled?a*d.depth/s:0;
   const crack=d.crack||0,branch=Math.min(d.plug*2,crack*.5);
   const near=Math.exp(-.5*sq((z-d.z)/(.55*s+branch)));
   const slit=crack/(crack+2*h);
   const stretch=(Math.hypot(1,d.depth/s)-1)*a;
   local+=(stretch+(d.buckled?.35*a:0)+slit*near);
   // Effective compliance of the remaining ligament around a slit.
   slack+=arc*(stretch+(d.buckled?.7*a:0)+near*crack/Math.max(d.plug,h));
   if(d.broken){
     const span=Math.sqrt(Math.max(0,sq(d.plug)-sq(z-d.z)));
     missing+=span/(PI*r);
     groove=Math.max(groove,span);
   }
 }
 return {depth:Math.min(.85*r,depth),loss:Math.min(.42*r,loss),missing:limit(missing,0,.65),
         slack,fold,local,groove};
}
function localShell(p,z){
 const {r,h}=shellAt(p,z),d=profile(p,z,r,h);
 return {...d,r:Math.max(.03*r,r-d.depth),h:Math.min(r,h*stockSlice(p,limit((z-crownPart(p)*.01*p.height)/sideLength(p),0,1),r,h,128)[0])/Math.sqrt(1+d.local)};
}
function depthAt(p,z){return localShell(p,z).depth}
function sectionRow(p,r,z,h){
 const d=profile(p,z,r,h);
 const outer=r-d.loss;
 // Preserve the annular area under plastic flow. Detached fragments are
 // removed separately from the volume integrals (see quadrature).
 const area=Math.min(r,h)*(2*r-Math.min(r,h));
 const inner=Math.sqrt(Math.max(sq(outer*.0001),outer*outer-area));
 return [outer,z,inner,z];
}
function damageSummary(p){
 const state={depth:0,crack:0,broken:0,buckled:0};
 for(const d of p.dents){
   state.depth=Math.max(state.depth,depthAt(p,d.z));
   state.crack+=d.crack;state.broken+=+d.broken;state.buckled+=+d.buckled;
 }
 return state;
}
// Shallow arch strip along the circumference. For radial displacement x,
// the change in arc length introduces cubic membrane force. A turning
// point of that force (zero tangent stiffness) allows a local snap-through.
// Plastic hinge capacity limits the load on either side of the fold.
function failureLaw(p,b){
 const {m,wood,z,thick:h,hitRadius:r}=b;
 const old=p.dents.find(d=>!d.broken&&Math.abs(d.z-z)<1e-6);
 const size=old?.size??Math.min(.4*r,.23*p.height*.01,Math.max(Math.sqrt(r*h),.46*wood.radius));
 const plug=old?.plug??Math.min(.85*wood.radius,.86*size);
 const half=Math.min(.8*r,Math.max(2.35*Math.sqrt(r*h),1.6*size));
 const rise=half*half/(2*r);
 const ratio=sq(h/rise)/(3*(1-sq(m.nu)));
 const critical=ratio<.5?rise*(1-Math.sqrt((1-2*ratio)/3)):Infinity;
 const Y=m.strength*1e6,Et=m.E*1e9/(1-sq(m.nu));
 const Kc=m.tough*1e6,flaw=h*(.025+.18*p.uneven/100)+2*m.voids*(p.grain??.45)*.001;
 const strainLimit=m.ductility;
 const total=TAU*plug;
 let crack=old?.crack||0,buckled=old?.buckled||false,fractureWork=0;
 const depth0=b.depth,base=old?.depth||0;
 // Critical energy per crack area, plus plastic tearing for ductile failure.
 const brittle=Kc*Kc/Et,tearing=brittle+Y*strainLimit*h;
 const law={
   critical,plug,size,

   capacity(dent){
     const d=depth0+dent,x=d/rise;
     const K=1.12*Math.sqrt(PI*(flaw+crack*.5));
     const ligament=Math.max(0,1-crack/total);
     const limitStress=Kc/K;
     const x0=critical/rise;
     const shape=u=>ratio*u+u*(1-u)*(1-u*.5);
     const factor=x>x0?Math.max(ratio,shape(Math.min(2,x))/shape(x0)):1;
     const hinge=Y*h*(PI*h/2+2*d)*factor;
     const crackLoad=PI*.5*limitStress*h*h;
     const strain=.5*sq(d/size)+h*d/sq(size);
     law.fracturing=crackLoad<hinge||strain>=strainLimit;
     law.cost=(crackLoad<hinge?brittle:tearing)*h;
     return ligament*(law.fracturing?Math.min(hinge,crackLoad):hinge);
   },
   flow(amount,force,dent){
     if(law.fracturing){
       const used=Math.min((total-crack)*law.cost,force*amount);
       crack+=used/law.cost;fractureWork+=used;
       if(crack>=total*.995)crack=total;
       amount-=used/force;
     }
     if(dent+amount>0&&depth0+dent+amount>=critical)buckled=true;
     return Math.max(0,amount);
   },
   failed:()=>crack>=total,
   finish(dent){
     const depth=base+dent,added=crack-(old?.crack||0);
     const changed=dent>1e-7||added>1e-7||buckled!==!!old?.buckled;
     const mark={depth,z,size,plug,crack,buckled,broken:crack>=total};
     const next=changed?[...p.dents.filter(q=>q!==old),mark]:p.dents;
     return {next,changed,added,fractureWork,mark,critical};
   }
 };
 return law;
}
// A meridional section swept around the z axis. Coordinates are in m,
// z increases down from the crown. One quadratic element through the wall.
// Each row is [outer radius, outer z, inner radius, inner z].
const gauss=[[-Math.sqrt(.6),5/9],[0,8/9],[Math.sqrt(.6),5/9]];
const basis=x=>[.5*x*(x-1),1-x*x,.5*x*(x+1)];
const deriv=x=>[x-.5,-2*x,x+.5];
// Inner crown with a rounded haunch. The shoulder gauge and roof
// height fix the endpoints. Increase the metal section where forces
// from the central seat spread into the dome. In the thin-wall limit
// the radial setback vanishes with the smaller of the two gauges.
function vault(p){
 const R=p.upper/200,cap=crownPart(p)*p.height*.01;
 const roof=capThickness(p),gauge=.001*thicknessAt(p,0);
 const ri=Math.max(.0001*R,R-gauge);
 const curve=Math.min(.42,Math.min(roof,gauge)/R);
 const radius=c=>ri*Math.sqrt(Math.max(0,1-c*c))*(1-curve*c*c);
 return {R,cap,roof,radius};
}

function section(p,refine=1){
 const H=p.height/100,cap=crownPart(p)*H,d=p.wall*.001,lip=lipHeight(p),span=H-cap-lip;
 const rows=[];
 const dome=vault(p),{R,roof}=dome;
 function crown(u){
   const a=.10+(PI*.5-.10)*u,c=Math.cos(a);
   return [R*Math.sin(a),cap*(1-c),dome.radius(c),cap-(cap-roof)*c];
 }
 function side(t){
   const r=widthAt(p,t)/200,z=cap+span*t,h=.001*thicknessAt(p,t);
   return sectionRow(p,r,z,h);
 }
 function append(fn,l,r){
   const mid=fn(.5*(l+r)),end=fn(r);
   if(!rows.length)rows.push(fn(l));
   // If a clipped section becomes solid inside this element, linearise
   // just its inner radius to avoid a negative quadratic overshoot.
   const start=rows.at(-1);
   if(start[1]===start[3]&&gauss.some(([x])=>{
     const [a,b,c]=basis(x);
     const inner=a*start[2]+b*mid[2]+c*end[2];
     return inner<=0||inner>=a*start[0]+b*mid[0]+c*end[0];
   })){
     mid[0]=.5*(start[0]+end[0]);mid[2]=.5*(start[2]+end[2]);
   }
   rows.push(mid,end);
 }
 const cuts=[0,.125,.25,.375,.5,.625,.75,.85,.92,.97,1];
 // Add nodes around the most recent folds and crack tips. Limit the
 // matrix size even after striking at many different heights.
 for(const mark of p.dents.slice(-4)){
   for(const f of [0,-1,1]){
     const at=(mark.z+f*mark.size-cap)/span;
     if(at>0&&at<1&&cuts.every(t=>Math.abs(t-at)>.018))cuts.push(at);
   }
 }
 cuts.sort((a,b)=>a-b);
 function segment(fn,l,r){for(let j=0;j<refine;j++)append(fn,l+(r-l)*j/refine,l+(r-l)*(j+1)/refine)}
 // Resolve the formerly omitted disk under the hanger. Stop a tiny
 // distance from the polar axis to avoid the cylindrical singularity.
 segment(crown,(.0001-.10)/(PI*.5-.10),0);
 for(let j=0;j<5;j++)segment(crown,j/5,(j+1)/5);
 for(let j=1;j<cuts.length;j++)segment(side,cuts[j-1],cuts[j]);
 segment(t=>sectionRow(p,p.diameter/200,H-lip+lip*t,d),0,1);
 return rows;
}
function quadrature(rows,bodyOnly=false,p=null){
 const points=[],skin=[];
 for(let e=0;e+2<rows.length;e+=2){
   for(const [u,wu] of gauss){
     const B=basis(u),D=deriv(u),ro=rows.slice(e,e+3);
     const h=[0,0,0,0],dh=[0,0,0,0];
     for(let i=0;i<3;i++)for(let k=0;k<4;k++){
       h[k]+=B[i]*ro[i][k];dh[k]+=D[i]*ro[i][k];
     }
     const damage=p?.dents.length?profile(p,h[1],h[0],h[0]-h[2]):null;
     const kept=1-(damage?.missing||0);
     const stiffness=1/(1+(damage?.slack||0));
     skin.push({e,B,r:h[0],z:h[1],dr:dh[0],dz:dh[1],weight:wu*kept,
        ir:h[2],iz:h[3],idr:dh[2],idz:dh[3],asym:damage?.slack||0});
     for(const [v,wv] of gauss){
       const y=(v+1)/2,Q=basis(v),P=deriv(v);
       const r=y*h[0]+(1-y)*h[2],ru=y*dh[0]+(1-y)*dh[2],rv=(h[0]-h[2])*.5;
       const zu=y*dh[1]+(1-y)*dh[3],zv=(h[1]-h[3])*.5;
       const det=ru*zv-zu*rv;
       if(!(r>0&&det<0))throw Error('Cross-section folds over');
       if(bodyOnly){points.push({r,z:y*h[1]+(1-y)*h[3],stiffness,volume:r*(-det)*wu*wv*kept});continue}
       const shape=[];
       for(let i=0;i<3;i++)for(let k=0;k<3;k++){
         const idx=3+9*(e+i)+k*3;
         const a=D[i]*Q[k],b=B[i]*P[k];
         shape.push({idx,N:B[i]*Q[k],R:(a*zv-b*zu)/det,Z:(b*ru-a*rv)/det});
       }
       points.push({shape,r,stiffness,volume:r*(-det)*wu*wv*kept});
     }
   }
 }
 if(p&&!bodyOnly)for(const {t,v} of reliefStock(p)){
   const z=crownPart(p)*p.height*.01+sideLength(p)*t;
   let e=0;
   while(e+4<rows.length&&rows[e+2][1]<z)e+=2;
   const B=basis(2*(z-rows[e][1])/(rows[e+2][1]-rows[e][1])-1);
   const r=widthAt(p,t)*.005,kept=1-profile(p,z,r,.001*thicknessAt(p,t)).missing;
   const shape=B.map((N,i)=>({N,idx:3+9*(e+i)+6,R:0,Z:0}));
   points.push({shape,r,volume:v*kept/TAU,stiffness:0,attachment:true});
 }
 return {points,skin,N:3+9*rows.length};
}
// Three additional coordinates for the moving heads of the two
// arches. Four half-arches are represented by equivalent bending
// springs in series with the compliance at the hanging eye. The seat
// rides on the outer bronze, not on the air cavity. Integrate each
// Fourier harmonic over the equivalent ring (mean cos² = 1/2 for n>0).
function attachHead(mesh,K,M,m,n){
 const {seat,head}=mesh,stride=2*seat;
 const {wire,arches,base,h}=head;
 const E=m.E*1e9,L=Math.PI*.295*h;
 const I=PI*wire**4/4,A=PI*wire**2;
 const kBend=4*3*E*I/L**3;
 const kAxial=4*E*A/L;
 const factor=n?.5:1;
 const springs=[];
 for(let j=0;j<3;j++){
   if(!n&&j===1)continue;
   const i=seat+j;
   // Vertical load is shared between bending and extension of the legs.
   const k=factor*(j===2?2/(1/kBend+1/kAxial):kBend);
   // A narrow metal ring also resists ovalisation. In a circular beam
   // the change of curvature scales as (n²-1)/r² for a Fourier displacement.
   const ring=2*TAU*E*I/(.295*h)**3*sq(Math.max(0,n*n-1));
   const top=factor*((j===2?kAxial:kBend)+ring);
   K[i*stride+i]+=k;K[i*stride+j]-=k;K[j*stride+j]+=k+top;
   M[i*stride+i]+=factor*base;M[j*stride+j]+=factor*arches;
   springs.push({i,j,k,top});
 }
 return q=>{
   let potential=0,kinetic=0,headSpeed=0;
   for(const {i,j,k,top} of springs){
     potential+=k*sq(q[i]-q[j])+top*sq(q[j]);
     headSpeed+=factor*sq(q[j]);
     kinetic+=M[j*stride+j]*sq(q[j])+factor*base*sq(q[i]);
   }
   return {potential,kinetic,headSpeed};
 };
}

// Cylindrical 3D elasticity with angular basis [U cos(nθ), V sin(nθ),
// W cos(nθ)]. Engineering shear strains. Integrate Bᵀ C B and ρ Nᵀ N.
// Solve each order before projecting the casting asymmetry.
function assemble(mesh,m,n,shift=0){
 const E=m.E*1e9,mu=E/(2*(1+m.nu)),lambda=2*mu*m.nu/(1-2*m.nu);
 // All element spans are <=26. The hanger seat is at least 27
 // coordinates away and sets the half-bandwidth. Reuse the workspace
 // across angular orders, after each mode is fully projected.
 const {N,points}=mesh,stride=2*mesh.seat;
 const fast=mesh.accelerator;
 const K=fast?fast.K:mesh.K??=new Float64Array(N*(stride+1));
 const M=fast?fast.M:mesh.M??=new Float64Array(K.length);
 K.fill(0);M.fill(0);
 const zone=fast?fast.zone:new Float64Array(N*27);
 const cells=fast?null:Array.from({length:27},()=>new Float64Array(9));
 if(fast)fast.assemble(n,lambda,mu,m.rho,n?PI:TAU);
 else for(const {shape,r,volume,stiffness,attachment} of points){
   let k=0;
   for(const {idx,N:b,R,Z} of shape){
     const u=attachment?0:b/r;
     // global index, volumetric strain, rr, θθ, zz, rθ, rz, θz, shape
     cells[k++].set([idx,R+u,R,u,0,-n*u,Z,0,b]);
     if(n)cells[k++].set([idx+1,n*u,0,n*u,0,R-u,0,Z,b]);
     cells[k++].set([idx+2,Z,0,0,Z,0,R,-n*u,b]);
   }
   const vol=volume*(n?PI:TAU);
   for(let i=0;i<k;i++){
     const a=cells[i],ia=a[0],row=ia*stride;
     for(let j=0;j<=i;j++){
       const b=cells[j],ib=b[0];
       const kij=vol*(lambda*a[1]*b[1]+mu*(2*(a[2]*b[2]+a[3]*b[3]+a[4]*b[4])+a[5]*b[5]+a[6]*b[6]+a[7]*b[7]));
       K[row+ib]+=kij*stiffness;
       if(stiffness<1)zone[ia*27+ia-ib]+=kij*stiffness*(1-stiffness);
       if((ia-ib)%3===0){
         const mass=m.rho*vol*a[8]*b[8];
         M[row+ib]+=mass;
         if(i!==j)M[ib*stride+ia]+=mass;
       }
     }
   }
 }
 const motion=attachHead(mesh,K,M,m,n);
 if(!n)for(let i=1;i<N;i+=3)K[i*stride+i]=1;
 // Under a very thin hanger the near-rigid tilt can lose positive
 // definiteness in floating point. Reassemble (Cholesky is in-place),
 // solve (K + σM)q = (ω² + σ)Mq and remove σ from the eigenvalues.
 // Neither mode shapes nor the physical stiffness change.
 if(shift)for(let i=0;i<K.length;i++)K[i]+=shift*M[i];
 let modes;
 try{modes=modesOf(K,M,N,n,mesh.seat,fast)}
 catch(error){
   if(!shift&&error.message==='Singular cross-section')return assemble(mesh,m,n,TAU*TAU);
   throw error;
 }
 if(shift)modes=modes.filter(v=>sq(TAU*v.freq)>shift).map(v=>({...v,freq:Math.sqrt(sq(TAU*v.freq)-shift)/TAU}));
 return modes.map(mode=>{
   const {potential,kinetic,headSpeed}=motion(mode.q);
   let energy=0;
   if(mesh.hasDamage)for(let i=0;i<N;i++)for(let j=0;j<27&&j<=i;j++)
     energy+=mode.q[i]*mode.q[i-j]*zone[i*27+j]*(j?2:1);
   return {...mode,q:mode.q.slice(3),affected:limit(energy/sq(TAU*mode.freq),0,1),support:limit(potential/sq(TAU*mode.freq),0,1),hanger:kinetic,headSpeed};
 });
}
function skinValue(q,e,B,component){
 let value=0;
 for(let i=0;i<3;i++){
   const j=9*(e+i)+6+component;
   if(j>=0)value+=B[i]*q[j];
 }
 return value;
}
const maxOrder=16;
function solveShape(p,m,refine=1){
 const rows=section(p,refine),mesh=quadrature(rows,false,p),out=[];
 mesh.seat=3+9*(2*refine)+6;
 if(typeof fastSpectrum!=='undefined')mesh.accelerator=fastSpectrum.shell?.(mesh);
 mesh.hasDamage=mesh.points.some(v=>v.stiffness>0&&v.stiffness<1);
 mesh.head=headStock(p,m.rho);
 for(let n=0;n<=maxOrder;n++){
   let branch=0,local=0;
   for(const {freq,q,residual,support,hanger,headSpeed,affected} of assemble(mesh,m,n)){
     // Omit the slow tilt already integrated by the rigid pendulum.
     if(freq>=SR*.435||(n===1&&branch===0&&freq<4&&support>.9))continue;
     const radial=rows.map((row,i)=>q[9*i+6]);
     const U=mesh.skin.map(({e,B})=>skinValue(q,e,B,0));
     const W=mesh.skin.map(({e,B})=>skinValue(q,e,B,2));
     const inner=mesh.skin.map(({e,B,ir,idr,idz,weight})=>{
       const val=c=>skinValue(q,e,B,c-6);
       return TAU*ir*weight*(val(0)*idz-val(2)*idr);
     });
     // The lower annulus radiates in the downward axial direction.
     const [R,Z,ri]=rows.at(-1),start=q.length-9;
     const kept=1-profile(p,Z,R,R-ri).missing;
     const edge=gauss.map(([u,w])=>{
       const B=basis(u),r=ri+(u+1)*.5*(R-ri);
       const vz=B[0]*q[start+2]+B[1]*q[start+5]+B[2]*q[start+8];
       return {r,z:Z,vz,dV:TAU*r*(R-ri)*.5*w*vz*kept};
     });
     out.push({freq,n,branch:hanger>.5?--local:branch++,U,W,edge,inner,radial,residual,support,hanger,headSpeed,affected});
   }
 }
 return {modes:out.sort((a,b)=>a.freq-b.freq),skin:mesh.skin,rows};
}
// Axial finite volumes for the air, including a radiation impedance on the
// mouth and extra parallel openings in the damaged wall. Solve
// -(S P')' = (w/c)^2 S P with a rigid roof. Pressure is volume normalised.
const AIR=1.2,C0=343;
function airColumn(p,N=32){
 const H=p.height*.01,cap=crownPart(p)*H,h=p.wall*.001;
 // Between the open rim and a rigid floor the air turns sideways.
 // Resolve the vertical approach to the annular opening. The spherical
 // segment underneath has the same volume as a short column extension.
 const dome=vault(p),roof=capThickness(p);
 const mouth=Math.max(0,.005*p.diameter-h);
 const gap=Math.max(.001,rimHeight(p)),a=Math.min(.005*(p.wellDiameter||0),mouth);
 const depth=Math.min(.01*(p.wellDepth||0),a);
 const well=PI*depth*(3*a*a+depth*depth)/6;
 const area=PI*mouth*mouth;
 const immersion=mouth?rollOff(gap/mouth,.55,1.35):0;
 const extension=immersion*(gap+well/Math.max(1e-10,area));
 const dz=(H-roof+extension)/N;
 const radius=z=>{
   if(z>=H)return mouth;
   if(z<cap)return dome.radius((cap-z)/(cap-roof));
   const {r,h}=shellAt(p,z);
   if(h>=r)return 0;
   return Math.max(0,sectionRow(p,r,z,h)[2]);
 };
 const volume=[],R=[],A=new Float64Array(N*N),ports=[];
 let litres=0;
 for(let i=0;i<N;i++){
   R[i]=radius(roof+dz*(i+.5));
   volume[i]=PI*sq(R[i])*dz;
   litres+=1000*volume[i];
 }
 for(let i=1;i<N;i++){
   const k=PI*sq(radius(roof+i*dz))/dz;
   if(!volume[i]||!volume[i-1]||!k)continue;
   A[i*N+i]+=k/volume[i];A[(i-1)*N+i-1]+=k/volume[i-1];
   A[i*N+i-1]=A[(i-1)*N+i]=-k/Math.sqrt(volume[i]*volume[i-1]);
 }
 function vent(i,r,neck,wall){
   if(!volume[i]||!(r>0))return;
   const S=PI*r*r,L=neck+.6133*r;
   A[i*N+i]+=S/(L*volume[i]);
   ports.push({i,r,S,L,wall});
 }
 // Add the inertance of radial flow in the slit, referred to mouth
 // area. For a large clearance the usual unflanged end correction
 // remains. Keep the physical volume of the bell separate for display.
 const outlet=mouth?immersion*sq(mouth)*Math.log1p(h/mouth)/(2*gap):0;
 vent(N-1,radius(H),dz/2+outlet,false);
 if(p.pipeID>0)vent(0,Math.min(R[0],p.pipeID/2),dz/2+roof+suspension(p)/.60,false);
 for(const d of p.dents){
   if(!d.crack)continue;
   const {h}=shellAt(p,d.z);
   const gap=Math.min(.2*h,.001*d.crack+.04*d.depth);
   const hole=d.broken?d.plug:Math.sqrt(d.crack*gap/PI);
   const i=limit(Math.floor((d.z-roof)/dz),0,N-1);
   vent(i,Math.min(hole,R[i]),h+.61*hole,true);
 }
 const modes=[];
 for(const {val,col} of diagonalize(A,N).reverse()){
   if(!(val>1e-7))continue;
   const w=C0*Math.sqrt(val),freq=w/TAU;
   if(modes.length>=6||freq>SR*.42)break;
   const P=col.map((v,i)=>volume[i]?v/Math.sqrt(volume[i]):0);
   // Normalised aperture volume flux. Resistive part approaches plane-wave
   // impedance at large ka. Add thermal/viscous losses on the cavity wall.
   let pressure=0,loss=0;
   for(const {i,r,S,L,wall} of ports){
     const x=w*r/C0,u=P[i]*C0/(w*L);
     const direct=wall?1:2*ringFactor(1,x)/x;
     pressure+=C0*Math.sqrt(AIR)*S*P[i]*direct/(4*PI*L);
     loss+=C0*S*u*u*sq(x)/(4+sq(x));
   }
   for(let j=0;j<N;j++)if(R[j])loss+=sq(col[j])*Math.sqrt(2*1.5e-5*w)*1.47/R[j];
   modes.push({freq,w,pressure,alpha:loss*.5,P});
 }
 if(extension){
   litres=0;
   const dzBody=(H-roof)/N;
   for(let i=0;i<N;i++)litres+=1000*PI*sq(radius(roof+(i+.5)*dzBody))*dzBody;
 }
 return {litres,well:1000*well,extension,modes,roof,dz,opening:radius(H),vents:ports.filter(a=>a.wall).length};
}
// Surface integral of inner normal displacement against each air mode.
// The azimuthal integral cancels non-axisymmetric waves in an ideal shell.
// Project the missing fraction and the initial thickness variation as well.
function airFlux(q,skin,air,p){
 let az=q.n?0:1;
 if(q.n&&p.uneven){
   for(let j=0;j<256;j++)az+=(variation(p,j)-1)*Math.cos(q.n*TAU*j/256)/256;
 }
 const g=new Float64Array(air.modes.length);
 for(let i=0;i<skin.length;i++){
   const s=skin[i],v=(s.iz-air.roof)/air.dz-.5;
   const k=limit(Math.floor(v),0,air.modes[0].P.length-2),t=limit(v-k,0,1);
   const asym=q.n?Math.min(.32,s.asym/(1+s.asym)):0;
   const flux=C0*Math.sqrt(AIR)*q.inner[i]*(az-asym);
   for(let j=0;j<g.length;j++){
     const P=air.modes[j].P;
     g[j]+=flux*(P[k]+(P[k+1]-P[k])*t);
   }
 }
 return g;
}
// Two-way vibroacoustic coupling in energy coordinates [w_s q, p/(c√ρ)].
// The symmetric matrix is [Ωs², -Ωs G; -Gᵀ Ωs, Ωa² + GᵀG].
// Transform back to mass-normalised displacements before contact. Project
// damping on the coupled modes, retaining the signs of both radiation paths.
function couple(list,air){
 const shell=list.filter(q=>q.g),N=shell.length,M=air.modes.length,L=N+M;
 if(!N||!M)return list;
 const K=new Float64Array(L*L);
 for(let i=0;i<N;i++){
   const w=TAU*shell[i].freq,g=shell[i].g;
   K[i*L+i]=w*w;
   for(let j=0;j<M;j++){
     K[i*L+N+j]=K[(N+j)*L+i]=-w*g[j];
     for(let k=0;k<M;k++)K[(N+j)*L+N+k]+=g[j]*g[k];
   }
 }
 for(let j=0;j<M;j++)K[(N+j)*L+N+j]+=sq(air.modes[j].w);
 const result=list.filter(q=>!q.g);
 for(const {val,col} of diagonalize(K,L)){
   if(!(val>0))continue;
   const w=Math.sqrt(val),freq=w/TAU,side=new Float64Array(4);
   if(freq>=SR*.43||freq<.1)continue;
   let drive=0,point=0,re=0,im=0,dr=0,di=0,gx=0,gy=0,alpha=0,fraction=0,largest=0,n=0,branch=0;
   for(let i=0;i<N;i++){
     const q=shell[i],r=col[i]*w/(TAU*q.freq);
     drive+=r*q.drive;
     point+=r*q.point;
     const out=w/TAU/q.freq*r;
     re+=out*q.re;im+=out*q.im;dr+=out*q.dr;di+=out*q.di;gx+=out*q.gx;gy+=out*q.gy;
     for(let j=0;j<4;j++)side[j]+=out*q.side[j];
     alpha+=r*r*q.alpha;
     if(r*r>largest){largest=r*r;n=q.n;branch=q.branch}
   }
   for(let j=0;j<M;j++){
     const a=air.modes[j],power=sq(a.w/w*col[N+j]);
     re-=a.pressure*col[N+j];alpha+=a.alpha*power;fraction+=power;
   }
   if(!Number.isFinite(alpha)||alpha<=0)continue;
   result.push({side,freq,alpha,gx,gy,life:Math.log(1000)/alpha,n,invMass:sq(drive),
       branch,point,drive,transfer:Math.hypot(re,im),phase:Math.atan2(im,re),scatter:Math.hypot(dr,di),scatterPhase:Math.atan2(di,dr),air:fraction>.5});
 }
 return result;
}

// The casting pattern is fixed so comparisons are reproducible. Mean zero,
// unit peak on the angular quadrature. Smooth imperfections split doublets.
const angular=Float64Array.from({length:256},(_,j)=>{
 const t=TAU*j/256;
 return [1,2,4,6,8,10,12,14,16,18,20].reduce((s,n,i)=>s+Math.cos(n*t+.82+i*1.913)/(1+i*.46),0);
});
const peak=Math.max(...angular.map(Math.abs));
// Rotate the same periodic wall pattern relative to the striking boss.
// Neither the listener nor the incident momentum changes its orientation.
let lastOrientation=0,oriented=angular;
function variation(p,j){
 const angle=p.castAngle||0;
 if(angle!==lastOrientation){
   lastOrientation=angle;
   oriented=angle===0||angle===360?angular:Float64Array.from(angular,(_,i)=>{
     const t=TAU*i/256-toRad(angle);
     return [1,2,4,6,8,10,12,14,16,18,20].reduce((s,n,m)=>s+Math.cos(n*t+.82+m*1.913)/(1+m*.46),0);
   });
 }
 return 1+oriented[j]/peak*p.uneven*.01;
}
// Height-dependent casting in cylindrical coordinates. Enforce the
// section's equivalent hollow area by normalizing the inner radius RMS.
// The nominal axial solid then has exactly the same slice mass. The
// angular modes see the local stiffness and anisotropic inertia.
function stockSlice(p,t,r,h,size=64){
 const vals=new Float64Array(size);
 const hole=Math.max(0,r-h);
 if(!p.uneven||hole<1e-9||h<1e-9)return vals.fill(1);
 let sum=0;
 const drift=(1-t)*.20; // core runout changes over the lift of the mould
 for(let j=0;j<size;j++){
   const k=j*256/size;
   const v=(1-drift)*variation(p,k)+drift*variation(p,(k+32)&255);
   vals[j]=Math.max(0,r-h*v);sum+=sq(vals[j]);
 }
 // Positive, bounded recentering, including nearly solid experiments.
 if(!sum)return vals.fill(1);
 const scale=hole/Math.sqrt(sum/size);
 const largest=Math.max(...vals)*scale;
 const gain=largest<r?1:.999*Math.sqrt((r*r-hole*hole)/(largest*largest-hole*hole));
 for(let j=0;j<size;j++){
   const a=vals[j]*scale;
   vals[j]=(r-Math.sqrt(Math.max(0,sq(hole)+sq(gain)*(sq(a)-sq(hole)))))/h;
 }
 return vals;
}
function stockGrid(p){
 const rows=[];
 for(let i=0;i<=8;i++){
   const t=i/8,r=widthAt(p,t)/200,h=Math.min(r,thicknessAt(p,t)/1000);
   rows.push(stockSlice(p,t,r,h,128));
 }
 return rows;
}
function modalStock(grid,q,skin,p){
 const radial=new Float64Array(grid.length);
 const top=.01*p.height*crownPart(p),side=sideLength(p);
 let sum=0;
 for(let i=0;i<skin.length;i++){
   const {r,ir,z,dr,dz,weight}=skin[i];
   if(z<top)continue;
   const v=limit((z-top)/side,0,1)*(grid.length-1),j=Math.min(grid.length-2,Math.floor(v));
   const w=weight*Math.hypot(dr,dz)*sq(q.U[i])*r*Math.max(0,r-ir);
   radial[j]+=w*(1-v+j);radial[j+1]+=w*(v-j);sum+=w;
 }
 if(sum<1e-16)return null;
 const h=new Float64Array(grid[0].length),k=new Float64Array(h.length);
 for(let i=0;i<radial.length;i++){
   const w=radial[i]/sum;
   if(!w)continue;
   for(let j=0;j<h.length;j++){
     const v=grid[i][j];
     h[j]+=w*v;k[j]+=w*v*v*v;
   }
 }
 return {h,k};
}
// Resolve the second angular harmonic of the relief inertia. A circular
// band is already represented in the FE matrix. Only the nonuniform
// remainder of discrete seats, stud panels and ribs enters this projection.
function reliefMoment(p,q,skin,b){
 if(!q.n)return 0;
 let result=0;
 for(const s of reliefStock(p)){
   if(!s.count||2*q.n%s.count)continue;
   const z=crownPart(p)*.01*p.height+sideLength(p)*s.t;
   let at=0;
   for(let i=1;i<skin.length;i++)if(Math.abs(skin[i].z-z)<Math.abs(skin[at].z-z))at=i;
   const w=2*q.n*s.halfAngle;
   const factor=w?Math.sin(w)/w:1;
   result+=.5*b.m.rho*s.v*(sq(q.U[at])+sq(q.W[at]))*factor;
 }
 // A pair of arches also has a preferred axis. Hanger kinetic fraction
 // comes from the FE solve. Torsional inertia is left axisymmetric.
 if(q.n===2)result+=.25*q.hanger;
 return limit(result,-.15,.15);
}
function basics(p){
 const m=alloy(p),fall=descent(p),wood=timberOf(p);
 return {...geometry(p,m),woodE:p.woodE,endCurve:p.endCurve,...fall,m,energy:.5*wood.mass*sq(fall.speed),wood};
}

// Project local variations onto the two orthogonal polarisations. Mass
// varies as h, bending rigidity as h³. A stretched dent thins a local patch.
// For large imperfections this reduced, uncoupled-order model is exploratory.
function pairs(p,n,damage,stock,moment=0){
 // Modal inertia depends only on excitation. The pressure at a different
 // azimuth is proportional to the signed product of the two projections.
 const theta=n*toRad(p.azimuth||0);
 // With no specified irregularity, keep the complete axisymmetric
 // equivalent of the mass attachments and avoid an arbitrary beat.
 if(!p.uneven&&!damage)return [{ratio:1,weight:1,view:Math.cos(theta)}];
 let a=0,b=0,ac=0,as=0,bc=0,bs=0;
 const N=stock?.h.length??256;
 for(let j=0;j<N;j++){
   const t=TAU*j/N,remain=1-damage*Math.exp(-20*(1-Math.cos(t)));
   const h=(stock?stock.h[j]:variation(p,j))*remain;
   const c=Math.cos(2*n*t),s=Math.sin(2*n*t),v=stock?stock.k[j]*remain**3:h**3;
   a+=v;b+=h;ac+=v*c;as+=v*s;bc+=h*c;bs+=h*s;
 }
 bc+=moment*b;
 if(!n)return [{ratio:Math.sqrt(a/b),weight:N/b}];
 const phi=Math.atan2(as/a-bs/b,ac/a-bc/b);
 return [1,-1].map(sign=>{
   const mass=b+sign*(bc*Math.cos(phi)+bs*Math.sin(phi));
   const stiff=a+sign*(ac*Math.cos(phi)+as*Math.sin(phi));
   // The drive uses the positive root. Choose the same sign for the
   // Fourier axis of this polarization so coupling is sign invariant.
   const axis=phi/2+(sign<0?PI/2:0);
   return {axis:Math.cos(axis)<0?axis+PI:axis,ratio:Math.sqrt(stiff/mass),weight:N*.5*(1+sign*Math.cos(phi))/mass,
     view:theta===0?1:(Math.cos(theta)+sign*Math.cos(theta-phi))/Math.max(1e-12,1+sign*Math.cos(phi))};
 });
}
// Fourier integral over a radiating ring, i^n J_n(x) with i^n applied later.
const tables=Array.from({length:maxOrder+1},()=>[]);
function ringFactor(n,x){
 // Tabulate every 1/16 rad and use cubic interpolation. Avoid angular
 // aliasing at short wavelengths by increasing the quadrature order.
 if(x<.07){
   let lead=1;for(let j=1;j<=n;j++)lead*=x/(2*j);
   return lead*(1-x*x/(4*(n+1)))*(n%4>=2?-1:1);
 }
 const u=x*16,i=Math.floor(u),t=u-i;
 const table=tables[n]??=[];
 if(table[i-1]===undefined||table[i]===undefined||table[i+1]===undefined||table[i+2]===undefined)
   tabulateRing(table,i,n);
 const a=table[i-1],b=table[i],c=table[i+1],d=table[i+2];
 return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
}
function tabulateRing(table,i,n){
 for(let j=i-1;j<=i+2;j++){
   if(table[j]!==undefined)continue;
   const a=j/16,N=32*Math.ceil((a*1.3+n+25)/32);
   let value=0;
   for(let k=0;k<=N/2;k++){
     const phi=TAU*k/N,y=a*Math.cos(phi);
     value+=Math.cos(n*phi)*(n%2?Math.sin(y):Math.cos(y))*(k===0||k===N/2?1:2);
   }
   table[j]=value/N;
 }
}
// Exterior, free-space single-layer approximation. Integrate mass-normalised
// normal velocity over the actual surface, retaining phase cancellation.
const fieldAngles=Array.from({length:maxOrder+1},(_,n)=>Array.from({length:25},(_,j)=>{
 const a=PI*j/24;
 return {c:Math.cos(n*a)*(j===0||j===24?.5:1)/24,s:4*sq(Math.sin(.5*a))};
}));
// Gauss-Legendre on the upper hemisphere. Power is even in cosine
// elevation for real modes. Use more directions as phase winds faster.
const angleRules=[8,12,20].map(N=>Array.from({length:N},(_,i)=>{
 let x=Math.cos(PI*(i+.75)/(N+.5)),d;
 for(let j=0;j<8;j++){
   let a=0,b=1;
   for(let n=1;n<=N;n++)[a,b]=[b,((2*n-1)*x*b-(n-1)*a)/n];
   d=N*(a-x*b)/(1-x*x);
   x-=b/d;
 }
 const mu=(x+1)*.5;
 return {mu,sine:Math.sqrt(1-mu*mu),weight:1/((1-x*x)*d*d)};
}));

// One open-end pass of the non-axisymmetric inner velocity. Use the
// first Neumann transverse wavenumber and a tapered equivalent duct.
// Below cutoff the wave decays exponentially rather than propagating
// with the speed of a plane wave. The n=0 path stays in couple().
function mouthSource(q,skin,k,p){
 if(!q.n||!q.inner)return null;
 const H=.01*p.height,R=Math.max(0,.005*p.diameter-.001*p.wall);
 if(!R)return null;
 const root=[0,1.8412,3.0542,4.2012,5.3176,6.4156,7.5013,8.5778][q.n]??q.n+.81*Math.cbrt(q.n);
 let re=0,im=0;
 for(let i=0;i<skin.length;i++){
   const {ir,iz}=skin[i],d=Math.max(0,H-iz);
   const kz2=k*k-sq(root/Math.sqrt(R*Math.max(1e-6,ir)));
   const phase=d*Math.sqrt(Math.max(0,kz2));
   const attenuation=Math.exp(-d*Math.sqrt(Math.max(0,-kz2)));
   // The inner normal points into the cavity. Only the downward
   // traveling half of the source is incident on the mouth.
   const v=-.5*q.inner[i]*attenuation;
   re+=v*Math.cos(phase);im-=v*Math.sin(phase);
 }
 // Approximate the first radial aperture shape by r^n. Its normalized
 // radial probability density is (n+2) x^(n+1). Integrate in area.
 return {re,im,rings:gauss.map(([x,w])=>({z:H,r:R*((x+1)*.5)**(1/(q.n+2)),scale:.5*w}))};
}
function radiation(q,skin,freq,p,b){
 const w=TAU*freq,k=w/C0;
 let emitted=0,meanRe=0,meanIm=0;
 let v2area=0;
 const flux=new Float64Array(skin.length+q.edge.length);
 for(let i=0;i<skin.length;i++){
   const {r,dr,dz,weight}=skin[i];
   const v=q.U[i]*dz-q.W[i]*dr;
   flux[i]=TAU*r*weight*v;
   v2area+=flux[i]*v/Math.max(1e-15,Math.hypot(dz,dr));
 }
 for(let i=0;i<q.edge.length;i++){
   const {dV,vz}=q.edge[i];
   flux[skin.length+i]=dV;v2area+=dV*vz;
 }
 const mouth=mouthSource(q,skin,k,p);
 // The low-ka exterior potential of a cylindrical harmonic falls
 // as r^-n. A free-space sheet alone radiates on both sides, giving
 // half the exterior pressure. Include the wall reaction below cutoff.
 // Model the bore and the annular opening as competing radiation
 // paths. Use a bounded power fraction instead of switching off the
 // reaction at a fixed gap. The unflanged lip still loads the outer
 // surface for sub-cutoff modes over an axial decay length ~R/n.
 const ratio=q.n?k*p.diameter*.005/q.n:Infinity;
 const port=2*rimHeight(p)/Math.max(.0001,.005*p.diameter-.001*p.wall);
 const confined=1/(1+sq(port));
 const exterior=rollOff(ratio,0,1)*Math.max(0,1-1/Math.max(1,q.n));
 const reaction=1+rollOff(ratio,.5,1)*(confined+(1-confined)*exterior);
 for(let j=0;j<skin.length;j++)flux[j]*=reaction;
 skin=skin.concat(q.edge);
 // This angular integral sets radiation loss and cannot depend on the ear.
 const span=k*p.height*.01;
 const zone=span<20?0:1;
 const mix=zone?rollOff(span,22,28):rollOff(span,10,14);
 for(let m=0;m<=1;m++){
   const part=m?1-mix:mix;if(!part)continue;
   const rule=angleRules[zone+m];
   const offset=k*(p.height*.01+rimHeight(p)-b.sourceHeight);
   for(const {mu,sine,weight} of rule){
     const kr=k*sine;
     let x=0,y=0;
     for(let i=0;i<skin.length;i++){
       const {r,z}=skin[i],v=flux[i]*ringFactor(q.n,kr*r);
       x+=v*Math.cos(k*z*mu);y+=v*Math.sin(k*z*mu);
     }
     // For complex aperture velocities the two hemispheres no longer
     // radiate equal power. Average both before calculating damping.
     let power=x*x+y*y;
     if(mouth){
       let a=0;
       for(const v of mouth.rings)a+=v.scale*ringFactor(q.n,kr*v.r);
       const t=k*p.height*.01*mu,c=a*Math.cos(t),s=a*Math.sin(t);
       const backX=x+c*mouth.re+s*mouth.im,backY=-y+c*mouth.im-s*mouth.re;
       x+=c*mouth.re-s*mouth.im;y+=c*mouth.im+s*mouth.re;
       power=.5*(x*x+y*y+backX*backX+backY*backY);
     }
     emitted+=power*weight*part;
     // Retain the mode sign in the common return path. Use the
     // phase of the mean field over the lower hemisphere relative
     // to the source point that drives the courtyard path delays.
     const a=offset*mu;
     const c=Math.cos(a),s=Math.sin(a);
     meanRe+=(x*c+y*s)*weight*part;
     meanIm+=(y*c-x*s)*weight*part;
   }
 }
 // The propagation stage already delays and attenuates from sourceHeight.
 // Factor that path out. Retain relative path length, orientation and
 // complex phase of the vibrating rings, including axial sign changes.
 function field(D,ear){
   const H=p.height*.01+rimHeight(p)-ear;
   const ref=Math.hypot(D,b.sourceHeight-ear);
   const near=rollOff(k*Math.max(p.diameter,p.upper,p.middle)/200,8,14);
   let re=0,im=0;
   const angles=fieldAngles[q.n];
   for(let i=0;i<skin.length;i++){
     const {r,z}=skin[i],dz=H-z,v=flux[i];
     if(near>0){
       const dr2=sq(D-r)+sq(dz);
       for(const a of angles){
         const L=Math.sqrt(dr2+D*r*a.s);
         const f=v*near*ref/Math.max(.04,L)*a.c;
         const t=k*(ref-L);
         re+=f*Math.cos(t);im+=f*Math.sin(t);
       }
     }
     if(near<1){
       const L=Math.hypot(D,dz),phase=k*(ref-L)+(q.n%2)*PI/2;
       const f=v*(1-near)*ref/L*ringFactor(q.n,k*r*D/L);
       re+=f*Math.cos(phase);im+=f*Math.sin(phase);
     }
   }
   if(mouth)for(const {r,z,scale} of mouth.rings){
     const dz=H-z,L=Math.hypot(D,dz),t=k*(ref-L)+(q.n%2)*PI/2;
     const v=scale*ref/Math.max(.04,L)*ringFactor(q.n,k*r*D/Math.max(L,.04));
     re+=v*(mouth.re*Math.cos(t)-mouth.im*Math.sin(t));
     im+=v*(mouth.re*Math.sin(t)+mouth.im*Math.cos(t));
   }
   return [re,im];
 }
 const [re,im]=field(p.distance,p.micHeight);
 // Image of the ear in the paving. Its azimuth matches the receiver,
 // its elevation and distances to individual rings do not.
 const [floorX,floorY]=field(p.distance,-p.micHeight);
 // First-order images of the ear in the two facades. Retain the
 // source directivity and phase of each radiating ring. The delay
 // line supplies the centre-to-image flight time and 1/r ratio.
 const side=walls.map(({offset},i)=>{
   if(p.legacyField)return null;
   const width=2*offset*(p.courtWidth??18)/(walls[0].offset+walls[1].offset);
   const D=Math.hypot(width,p.distance);
   const cosine=width/Math.hypot(D,b.sourceHeight-p.micHeight);
   // Gaussian variation of depth across the facade, in metres.
   // The extra path length at incidence is twice depth*cosine.
   const coherent=Math.exp(-.5*sq(2*k*.09*cosine));
   if(coherent<1e-5)return null;
   const [x,y]=field(D,p.micHeight);
   const az=toRad(p.azimuth||0)+(i?-1:1)*Math.atan2(width,p.distance);
   return {x,y,az,coherent};
 });
 // Integral over observation azimuth contributes mean cos²(nθ).
 const drag=AIR*w*w*emitted/((q.n?2:1)*4*PI*C0);
 const scale=AIR*w/(4*PI);
 // Pressure averaged in power over the sphere, including directions
 // where a vertical node or the listener's azimuth hides a partial.
 // P/(rho c integral(v_normal^2 dS)), with identical azimuth
 // convention for pressure power and the velocity reference.
 const efficiency=drag*(q.n?2:1)/(AIR*C0*Math.max(v2area,1e-18));
 const phaseNorm=Math.hypot(meanRe,meanIm,1e-9*Math.sqrt(emitted),1e-22);
 const yr=meanRe/phaseNorm,yi=meanIm/phaseNorm;
 return {side,scale,drag,efficiency,vent:mouth?Math.hypot(mouth.re,mouth.im):0,gx:scale*floorX,gy:scale*floorY,phRe:q.n%2?-yi:yr,phIm:q.n%2?yr:yi,re:scale*re,im:scale*im,rms:scale*Math.sqrt(emitted/(q.n?2:1))};
}
// First symmetric bending mode of a free beam. The short contact is much
// faster than the motion of the cords. Normalise the shape at the end.
// The shell normal supplies transverse force; an off-centre axial force
// also contributes a moment. Both act on the very same contact coordinate.
function flexure(p,b,requested){
 const {span:L,radius:r,mass,wave,damage}=b.wood;
 const H=p.height/100,d=Math.min(.06*H,.48*r);
 const low=Math.max(crownPart(p)*H,b.z-d),high=Math.min(H,b.z+d);
 const slope=(localShell(p,high).r-localShell(p,low).r)/Math.max(.0001,high-low);
 const normal=slope/Math.hypot(1,slope);
 const offset=limit(b.z-requested+r*slope/Math.hypot(Math.max(.01,.01*(p.endCurve??32)),slope),-r,r);
 const beta=4.73004,drive=-normal+4.647*offset/L;
 const shear=1+sq(beta*r/L);
 const omega=beta*beta*wave*r/(2*L*L*Math.sqrt(shear));
 const modalMass=.25*mass,invMass=sq(drive)/modalMass;
 const E=p.woodE*1e9/(1+damage);
 const stressScale=17.77*E*r/(L*L*Math.sqrt(shear));
 const strength=p.woodBend*1e6;
 // Work per crack area from elastic energy density over a process zone.
 const cost=PI*r*r*Math.max(40,sq(strength)/(2*E)*Math.min(.5*r,.06*L));
 const alpha=(.016+.09*damage)*omega;
 const freq=omega/TAU;
 // The lobes of the bending beam do not radiate as a single piston
 // when the beam is longer than an acoustic wavelength.
 const kL=omega*L/C0,aperture=Math.min(.25,sq(kL)/70)/Math.hypot(1,.8*kL);
 const transfer=1.2*omega*(2*r*L)*drive/(4*PI*modalMass)*aperture;
 return {normal,offset,drive,omega,modalMass,stressScale,cost,strength,
    mode:{freq,alpha,life:Math.log(1000)/alpha,wood:true,flex:true,invMass,transfer,phase:0}};
}

// Absorb poorly converged and out-of-band components smoothly, both
// in the force feedback and in the radiation to the listener.
function rollOff(x,lo,hi){
 const u=limit((x-lo)/(hi-lo),0,1);
 return (1-u)*(1-u)*(1+2*u);
}
const shapes=new Map();
// Reduced-order correction for missing details of a cast profile.
// Robust ridge fits on ten bells. Zero individual reference frequencies
// enter the oscillator. The straight-wall taper was evaluated on Todai-ji.
function calibration(p){
 const x=.1*p.wall/p.diameter;
 const band=(v,a,b,w)=>limit(1-Math.max(0,a-v,v-b)/w,0,1);
 const coverage=band(x,.06,.115,.055)*band(p.height/p.diameter,1.15,1.66,.5)
   *band(p.upper/p.diameter,.75,.94,.16)*band(p.middle/p.diameter,.81,.98,.13)
   *band(p.bodyRatio,20,55,23);
 const u=Math.log(limit(x,.06,.115)/.09);
 const coefficients=[[0, 0], [0, 0], [-0.123911, -0.434972], [0.116347, -0.36535], [-0.144897, -0.618093], [-0.346373, -0.473132], [-0.478554, -0.324033]];
 const v=Math.log(limit(p.diameter,80,276)/130);
 const receiver=[[0, 0], [0, 0], [5.910839, -12.560597], [0.0, 0.0], [1.89672, 2.169992], [2.97669, -3.256445], [5.479588, 8.772041]].map(([a,b])=>10**((a+b*v)*coverage/20));
 // Positive stiffness corrections were fitted on flared sections.
 // Estimate the radial spread over one bending length above the lip.
 // Below the smallest spread in the fitting set (~0.047 wall widths),
 // taper that extrapolation on thick rims. Thin rims retain the original fit.
 const h=p.wall*.1,R=p.diameter*.5;
 const side=100*sideLength(p);
 const t=1-Math.min(.5,Math.sqrt(R*h)/side);
 const flare=1-rollOff(Math.abs(R-widthAt(p,t)*.5)/h,0,.045)*(1-rollOff(x,.06,.085));
 // Profile corrections for the first two branches were fitted with
 // thin upper walls. A thick waist and next-to-rim gauges approaching
 // the lip remove that extrapolation. Use the sampled physical section.
 const body=thicknessAt(p,.5)/p.wall;
 const thick=(1-rollOff(body,.42,.60))*
    (1-rollOff(x,.065,.085))*rollOff(lipHeight(p)/(.001*p.wall),.40,.80);
 // One common log offset: median residual for orders 4-6, nine
 // reference profiles. Taper at the limits of the known gauge range.
 const highBias=.034464*rollOff(body,.35,.5)*rollOff(x,.105,.12);
 // The separate width ranges also admit a shoulder that opens out
 // almost entirely in the top half. Measure the radial bow above the
 // straight shoulder-to-mouth chord in units of rim thickness. Beyond
 // the old calibration sample, fade out the frequency regression and
 // use the shell solution. The transition is a heuristic, not a survey.
 const bow=(2*p.middle-p.upper-p.diameter)/(.4*p.wall);
 const supportShape=rollOff(bow,.75,1);
 // Shared, dimensionless end correction. Use the actual section (m),
 // including any measured contour. A deep lip facing a thin cap lets
 // more of the side participate in axial bending. The cubic ratio is
 // a bending-stiffness proxy, the bounded weights are empirical.
 const lip=lipHeight(p),cap=capThickness(p),gauge=thicknessAt(p,.5)*.001;
 const compliance=Math.max(0,(lip-cap)/(lip+cap))/(1+(cap/gauge)**3);
 // Suppress sensitivity to small variations in the estimated cap
 // compliance. Keep the same limiting response for a flexible cap.
 const participation=x=>x*(1-rollOff(x,0,.25));
 const flex=participation(compliance*limit(lip/gauge-1,0,1));
 const extension=limit(flex*lip/sideLength(p),0,.06);
 // A quadratic weight keeps small gauge variations near neutral.
 const taper=Math.min(.6,2*sq(Math.max(0,1-thicknessAt(p,.75)*.001/gauge)));
 const scale=coefficients.map(([a,b],order)=>{
   const shift=a+b*u;
   const aspect=lipHeight(p)/(.001*p.wall);
   // Empirical reliability taper for the high-order correction.
   // The old fit assumes a full-depth foot, a poor extrapolation
   // when the axial height is only a fraction of the radial gauge.
   const support=order<4?1:1-Math.max(0,1-aspect)**4;
   const relax=order===4||order===5?1/(1+.6*order*extension):1;
   return relax*Math.exp(supportShape*coverage*(shift*(shift>0?flare:support)*(order===2?1-.5*thick:order===3?1-thick:1)
      +(order>=4?highBias*support*(1-thick):0)));
 });
 // Continue the last log slope with a fractional step, then return
 // smoothly to the shell solution. Previously the correction jumped
 // to unity immediately after the sixth circumferential order.
 const edge=scale[6]*(scale[6]/scale[5])**.45;
 for(let n=7;n<=maxOrder;n++)scale[n]=edge**rollOff(n,7,12);
 // For a thin lower wall, blend the last fitted order back toward
 // the slope of the preceding two. Do not propagate this local
 // uncertainty through the entire extrapolated series.
 scale[6]*=(sq(scale[5])/(scale[4]*scale[6]))**(1.5*taper);
 receiver[7]=receiver[6]/edge**.75;
 return {scale,receiver,flex,taper,axial:(1+extension)**-1.2};
}

// Receiver corrections affect only the direct field, never the energy
// radiated by the bell or the mechanical impulse returned to the beam.
function receiverGain(fit,n,kR){
 if(n<2||n>7)return 1;
 const below=rollOff(kR/n,.65,1);
 if(n===7)return fit.receiver[n]**below;
 let gain=fit.receiver[n]**rollOff(kR,PI/2,PI);
 if(n===2)gain*=1+.3*(fit.flex+fit.taper);
 if(n===4||n===5)gain*=(1-.45*fit.flex)*(1-fit.taper*below);
 if(n>=5){
   // Estimate the transition above acoustic coincidence from the
   // circumferential phase velocity divided by the speed of sound.
   // Bound the empirical pressure correction at four times amplitude.
   const speed=kR/n;
   const high=1-rollOff(speed,1,1.1);
   const far=1-rollOff(speed,1.25,1.5);
   gain*=Math.min(4,Math.max(1,fit.receiver[n]-1)**(.65*high) * 4**far);
 }
 if(n===6)gain*=1+3*fit.flex+fit.taper;
 return gain;
}
// Near-resonant exchange in the mass-normalised, perfectly round
// shell basis. First-order perturbation of K - w² M by angular gauge
// variations. The diagonal and within-order pairs are already in pairs().
// Project the difference h³/<h³> - h/<h> through the two polarizations
// and the signed meridional shapes of circumferential bending.
function bendingTrace(q,skin){
 const a=Float64Array.from(skin,({r,ir,dr,dz,weight},i)=>
    q.U[i]*Math.sqrt(weight*Math.hypot(dr,dz)*((r-ir)/r)**3));
 const length=Math.sqrt(dot(a,a))||1;
 for(let i=0;i<a.length;i++)a[i]/=length;
 return a;
}
function exchange(list,p){
 if(!p.uneven)return {links:0,participation:0};
 const ids=[];
 for(let i=0;i<list.length;i++)if(list[i].trace)ids.push(i);
 const size=ids.length;
 const modes=ids.map(i=>list[i]);
 const h=Float64Array.from({length:256},(_,i)=>variation(p,i));
 const mean=h.reduce((v,x)=>v+x,0)/256;
 const cubic=h.reduce((v,x)=>v+x*x*x,0)/256;
 const delta=h.map(x=>(x**3/cubic-x/mean)/128);
 const axes=modes.map(q=>h.map((_,i)=>Math.cos(q.n*TAU*i/256-q.axis)));
 const matrix=new Float64Array(size*size);
 const sums=new Float64Array(size);
 let links=0;
 for(let i=0;i<size;i++){
   const a=modes[i];
   for(let j=0;j<i;j++){
     const b=modes[j];if(a.n===b.n)continue;
     // Retain the slow difference-frequency terms; separated branches
     // are represented by the original independent oscillators.
     const close=rollOff(Math.abs(Math.log(a.freq/b.freq)),.05,.25);
     if(!close)continue;
     let az=0;
     for(let k=0;k<256;k++){
       const l=k>>1,term=a.field&&b.field?.h?
          (a.field.k[l]+b.field.k[l]-a.field.h[l]-b.field.h[l])/256:delta[k];
       az+=term*axes[i][k]*axes[j][k];
     }
     const v=close*az*dot(a.trace,b.trace);
     if(Math.abs(v)<1e-12)continue;
     sums[i]+=Math.abs(v);sums[j]+=Math.abs(v);
     matrix[i*size+j]=matrix[j*size+i]=v*a.freq*b.freq;
     links++;
   }
 }
 if(!links)return {links,participation:0};
 // Preserve a positive stiffness even for the extreme casting settings.
 const scale=Math.max(1,2*Math.max(...sums));
 for(let i=0;i<matrix.length;i++)matrix[i]/=scale;
 for(let i=0;i<size;i++)matrix[i*size+i]=sq(modes[i].freq);
 const basis=diagonalize(matrix,size);
 // Assign each reference branch once, without using measured frequencies.
 const choices=[];
 for(const v of basis)for(let i=0;i<size;i++)choices.push([Math.abs(v.col[i]),v,i]);
 const taken=new Set();
 for(const [,v,i] of choices.sort((a,b)=>b[0]-a[0])){
   if(v.label==null&&!taken.has(i)){v.label=i;taken.add(i)}
 }
 let participation=0;
 for(const {val,col,label} of basis){
   const freq=Math.sqrt(val),ref=modes[label],side=new Float64Array(4);
   let drive=0,point=0,alpha=0,re=0,im=0,dr=0,di=0,gx=0,gy=0,g=null;
   // The same orthogonal transform acts on contact and both pressure
   // paths. Their coherent sum carries the beats between the original
   // shapes. Project losses diagonally (weak damping approximation).
   for(let j=0;j<size;j++){
     const q=modes[j],x=col[j];if(!x)continue;
     drive+=x*q.drive;point+=x*q.point;alpha+=x*x*q.alpha;
     const r=x*freq/q.freq;
     re+=r*q.re;im+=r*q.im;dr+=r*q.dr;di+=r*q.di;gx+=r*q.gx;gy+=r*q.gy;
     for(let k=0;k<4;k++)side[k]+=r*q.side[k];
     if(q.g){
       if(!g)g=new Float64Array(q.g.length);
       for(let k=0;k<g.length;k++)g[k]+=x*q.g[k];
     }
   }
   participation=Math.max(participation,1-sq(col[label]));
   list[ids[label]]={side,n:ref.n,branch:ref.branch,freq,drive,point,invMass:sq(drive),
     alpha,life:Math.log(1000)/alpha,g,re,im,dr,di,gx,gy,transfer:Math.hypot(re,im),
     phase:Math.atan2(im,re),scatter:Math.hypot(dr,di),scatterPhase:Math.atan2(di,dr)};
 }
 return {links,participation};
}

// Reduced loss budget. E, density and heat capacity use SI here.
// One thermal diffusion pole across a structural grain plus a broader
// population of pores. These are priors, not metallographic observations.
function dissipation(p,m,q,w,drag,fit){
 const f=w/TAU,upper=1-rollOff(f,300,620);
 const rate=f/490*Math.sqrt(p.viscNS/220);
 const viscous=w*p.viscNS*1e-9*(1-.96*upper*sq(rate)/(1+sq(rate)));
 const iron=p.fe/1000,cp=385+75*iron;
 const k=limit(385/(1+180*(p.sn+.4*p.zn)/1000)+35*iron,24,385);
 const thermal=m.E*1e9*sq((17-5*iron)*1e-6)*293/(m.rho*cp);
 const x=w*m.rho*cp*sq((p.grain??.45)*.001/PI)/k;
 const debye=u=>u/(1+u*u);
 // Account for the uncorrected curvature of the higher orders when
 // estimating loss. A compliant end separates slowly decaying low
 // modes from the shorter-lived waist modes. Keep all loss positive.
 let strain=1;
 if(q.branch===0&&q.n>=7)strain=fit.scale[q.n]**-1.35;
 if(q.branch===0&&(q.n===4||q.n===5))strain=1+fit.flex;
 if(q.branch===1)strain=1-.35*fit.flex;
 const low=rollOff(w*p.diameter*.005/C0,1.25,4.5);
 const matrix=m.loss*strain*(1-Math.min(.7,1.2*fit.flex)*low)+viscous+thermal*.04*debye(x);
 const flaws=thermal*Math.min(.6,8*m.voids)*(debye(.25*x)+2*debye(x)+debye(4*x))*.25+.045*q.affected;
 // Outgoing longitudinal waves in two steel suspension legs. Head
 // velocities are normalised to unit modal mass. Suppress a coherent
 // piston approximation above the quarter-wave frequency.
 const speed=Math.sqrt(1e9*m.E/m.rho);
 const mount=1/(1+sq(4*f*p.height*.01/speed));
 const impedance=2*7850*5050*PI*sq((p.sling??32)*.0005);
 const support=.012*q.support*(1-upper+upper*mount)+impedance*q.headSpeed*mount/w;
 return {matrix,flaws,support,radiation:drag/w,alpha:.5*(w*(matrix+flaws+support)+drag)};
}

function describe(p){
 const b=basics(p),{m,wood}=b,hit=hitPoint(p);
 const requested=p.height/100-hit.above;
 const {z,spot,samples,fraction,rimHit,radius,footprint:patch}=contactPatch(p,requested,wood.radius,b);
 b.arm+=z-requested;b.hitRadius=spot.r;b.rimHit=rimHit;b.area=fraction;b.patchRadius=radius;b.footprint=patch;
 const key=JSON.stringify([p.upper,p.middle,p.diameter,p.height,p.crownPct,p.skirt,p.shoulder,p.wall,p.bodyRatio,p.lipScale,p.roofRatio,p.belly,p.waistGauge,p.bowGauge,p.returnPct,p.loopPct,p.hookRatio,p.pipeOD,p.pipeID,p.contour,p.surveyLine,m.E,m.rho,m.nu,p.dents]);
 if(!shapes.has(key)){
   if(shapes.size>=3)shapes.delete(shapes.keys().next().value);
   const refinement=p.wall<.07*p.height?2:1;
   try{shapes.set(key,solveShape(p,m,refinement))}
   catch(error){
     if(!/Singular cross-section|Cross-section folds over/.test(error.message))throw error;
     // Very thin folded sections can be ill-conditioned for one mesh.
     // Rebuild the same geometry with a different element spacing.
     shapes.set(key,solveShape(p,m,refinement+1));
   }
 }
 const shape=shapes.get(key),{skin,modes,rows}=shape;
 // Radiation depends on shell geometry, mode and exact frequency, plus
 // the source and receiver positions. Reuse only identical integrals.
 // Keep a single field per shell, even during long slider gestures.
 const fieldKey=JSON.stringify([b.sourceHeight,rimHeight(p),p.distance,p.micHeight,p.courtWidth,p.azimuth,p.legacyField]);
 const previous=shape.fieldKey===fieldKey?shape.field:null;
 const radiationField=new Map();
 shape.fieldKey=fieldKey;shape.field=radiationField;
 const air=airColumn(p);
 b.air={litres:air.litres,well:air.well,extension:air.extension,opening:air.opening,vents:air.vents,freqs:air.modes.map(a=>a.freq)};

 b.thick=spot.h;b.z=z;b.depth=spot.depth;b.groove=spot.groove;
 const list=[];
 // Interpolate the nodal radial displacement with the same quadratic
 // functions used by the shell. Resolve the mid-node on the curved cap.
 function locate(z){
   let e=0;
   while(e+4<rows.length&&rows[e+2][1]<z)e+=2;
   const a=rows[e][1],c=rows[e+2][1],b=rows[e+1][1];
   let x=limit(2*(z-a)/(c-a)-1,-1,1);
   for(let step=0;step<3;step++){
     const d=.5*(c-a),q=.5*(a+c)-b;
     x=limit(x-(b-z+x*(d+q*x))/Math.max(1e-12,d+2*x*q),-1,1);
   }
   return {e,B:basis(x)};
 }
 function atHeight(q,{e,B}){
   return q.radial[e]*B[0]+q.radial[e+1]*B[1]+q.radial[e+2]*B[2];
 }
 const drive=samples.map(([s,weight,arc=0])=>({at:locate(s),weight,arc}));
 const fit=calibration(p),center=locate(z),grid=p.uneven?stockGrid(p):null;
 const sections=[],overtones={};
 const samplesAt=stations.map(h=>locate((1-h*(1-crownPart(p)))*p.height*.01));
 let main;
 for(const q of modes){
   const lowest=q.branch===0;
   const corrected=q.freq*(lowest?fit.scale[q.n]:q.branch>0?fit.axial:1);
   // Measure the first axial branch's participation at the mouth
   // independently of the sign or normalisation of the eigenvector.
   const rim=q.branch===1&&q.n>=2?Math.abs(q.radial.at(-1))/Math.max(1e-16,...q.radial.map(Math.abs)):0;
   const participation=1+3*fit.flex*rim**6;
   const confidence=rollOff(q.residual,.0001,.001)*rollOff(q.freq/SR,.40,.435);
   const projection=drive.reduce((v,{at,arc,weight})=>{
     const x=arc*q.n,face=x<1e-5?1:2*ringFactor(1,x)/x;
     return v+weight*face*atHeight(q,at);
   },0);
   const damage=Math.min(.95,q.affected);
   const split=q.branch>0?(1-fit.flex*(1-damage))**3:1;
   const coupling=air.modes.length&&q.n<=2?rollOff(corrected/air.modes.at(-1).freq,1.6,2):0;
   const g=coupling?airFlux(q,skin,air,p):null;
   const group=[];
   const trace=p.uneven&&q.n>=2&&q.n<=8&&q.branch>=0&&q.branch<=2?bendingTrace(q,skin):null;
   const field=grid?modalStock(grid,q,skin,p):null;
   const moment=reliefMoment(p,q,skin,b)*(1-rollOff(p.uneven,0,1));
   for(const {ratio,weight,view=1,axis=0} of pairs(p,q.n,damage,field,moment)){
     const freq=corrected*(1+(ratio-1)*split);
     if(freq>=SR*.43||freq<.1||weight<=1e-12)continue;
     const taper=confidence*rollOff(freq/SR,.4,.43);
     const at=projection*taper*(q.n>10?1-rollOff(freq,300,510):1);
     let rays=radiationField.get(q);
     if(!rays){rays=new Map();radiationField.set(q,rays)}
     const rad=previous?.get(q)?.get(freq)??radiation(q,skin,freq,p,b),drag=rad.drag;
     rays.set(freq,rad);
     const rowKey=q.n+'-'+q.branch;
     if(q.n>=2&&q.n<=6&&q.branch>=0&&q.branch<=3&&!overtones[rowKey]){
       const values=samplesAt.map(a=>atHeight(q,a));
       const peak=values.reduce((a,x)=>Math.abs(x)>Math.abs(a)?x:a,0);
       overtones[rowKey]={freq,support:q.support,hanger:q.hanger,efficiency:rad.efficiency,vent:rad.vent,drag,values:values.map(v=>peak?v/peak:0)};
     }
     if(lowest&&overtones[rowKey])sections[q.n]=overtones[rowKey];
     // The normalised impact coordinate is shared by both radiation
     // paths. Project a point and a full disk separately for the
     // growth and unloading of the patch during the force solve.
     const pt=radius?atHeight(q,center)*taper*
       (q.n>10?1-rollOff(freq,300,510):1):at;
     const w=TAU*freq,budget=dissipation(p,m,q,w,drag,fit),alpha=budget.alpha;
     if(overtones[rowKey]&&!overtones[rowKey].budget)overtones[rowKey].budget=budget;
     // The first fitted orders already include the excitation response.
     // Estimate the coherent part of the higher-mode pressure from the
     // transit time along the timber. Apply it to every listening path,
     // without removing mechanical admittance or changing air coupling.
     const transit=.8*w*wood.span/wood.wave;
     const coherence=lowest&&q.n<=6?1:.1+.9/(1+sq(sq(transit)));
     const mechanical=Math.sqrt(weight),impact=mechanical*participation;
     const root=mechanical*coherence;
     const drive=at*impact,point=pt*impact;
     const parity=q.n%2?-1:1;
     const kR=w*p.diameter*.005/C0;
     const gain=lowest?receiverGain(fit,q.n,kR):1;
     const re=parity*view*root*rad.re*gain,im=parity*view*root*rad.im*gain;
     // Late returns use a diffuse angular average, even at a directional
     // null. The worklet adds scatter to direct, hence the complex difference.
     // rms already includes the azimuth integral. The empirical gain
     // for a single receiver must not be applied to total radiated power.
     // A single coherent return bus projects both split components
     // along the strike. This preserves their sum at degeneracy.
     const diffuse=parity*rad.rms*root;
     const dr=diffuse*rad.phRe-re,di=diffuse*rad.phIm-im;
     // Only the actual receiving point gets the old receiver fit.
     // The image is a second direction and uses the calculated pressure.
     // Coherent part of the first floor return. Treat 4 cm rms
     // variation of reflection height as a shared effective spread
     // (floor, steps, plinth), the same phase averaging as walls.
     const dy=b.sourceHeight+p.micHeight;
     const incidence=dy/Math.hypot(p.distance,dy);
     const floorScale=parity*view*root*Math.exp(-.5*sq(2*w/C0*.04*incidence));
     // Store the difference from the diffuse bus. Compute the two
     // signed projections at the wall directions BEFORE mixing modes.
     const side=new Float64Array(4);
     for(let j=0;j<2;j++){
       const ray=rad.side[j];if(!ray)continue;
       const directivity=Math.cos(q.n*ray.az-axis)/Math.max(1e-8,Math.abs(Math.cos(axis)));
       const spec=ray.coherent*parity*root*directivity*rad.scale;
       const rest=(Math.sqrt(Math.max(0,1-sq(ray.coherent)))-1)*diffuse;
       side[2*j]=spec*ray.x+rest*rad.phRe;
       side[2*j+1]=spec*ray.y+rest*rad.phIm;
     }
     const mode={side,gx:floorScale*rad.gx-re,gy:floorScale*rad.gy-im,freq,n:q.n,branch:q.branch,life:Math.log(1000)/alpha,alpha,
       invMass:sq(drive),point,drive,re,im,dr,di,
       transfer:Math.hypot(re,im),phase:Math.atan2(im,re),
       scatter:Math.hypot(dr,di),scatterPhase:Math.atan2(di,dr)};
     if(g&&g.some(x=>Math.abs(x)>1e-10)){
       mode.g=g.map(x=>x*mechanical*coupling*taper);
     }
     if(trace){mode.trace=trace;mode.axis=axis;mode.field=field}
     list.push(mode);group.push(mode);
   }

   // Protect the fundamental from excessive contrast near a directional
   // null or lobe. Use one factor for a complete polarisation pair.
   if(lowest&&q.n===2&&group.length){
     let direct=0,diffuse=0;
     for(const m of group){
       direct+=m.invMass*(sq(m.re)+sq(m.im));
       diffuse+=m.invMass*(sq(m.dr+m.re)+sq(m.di+m.im));
     }
     if(direct>0&&diffuse>0){
       const ratio=Math.sqrt(direct/diffuse);
       const correction=limit(Math.sqrt(limit(ratio,.25,5)/ratio),.5,2);
       if(correction!==1)for(const m of group){
         const x=m.re*(correction-1),y=m.im*(correction-1);
         m.re+=x;m.im+=y;m.dr-=x;m.di-=y;m.gx-=x;m.gy-=y;
         m.transfer=Math.hypot(m.re,m.im);
         m.scatter=Math.hypot(m.dr,m.di);m.scatterPhase=Math.atan2(m.di,m.dr);
       }
     }
   }
   if(lowest&&q.n===2&&!main&&group.length)main=group;
 }
 const exchangeInfo=exchange(list,p);
 for(const q of list)if(q.trace){delete q.trace;delete q.axis;delete q.field}
 const flex=flexure(p,b,requested);
 const rod=flex.mode.freq<SR*.43&&Math.abs(flex.drive)>1e-7?[flex.mode]:[];
 // Free longitudinal rod, impulse applied at one end. End radiation
 // represented by two opposite, compact volume sources along the shaft.
 for(let j=1;j<=6;j++){
   const freq=j*wood.wave/(2*wood.span);
   if(freq>=SR*.43)break;
   const w=TAU*freq,k=w/343,area=PI*sq(wood.radius),invMass=2/wood.mass;
   const aperture=2*ringFactor(1,k*wood.radius)/(k*wood.radius);
   const apertureWeight=rollOff(freq/SR,.4,.43);
   const transfer=invMass*1.2*w*area*aperture*apertureWeight/(4*PI);
   const alpha=.5*((.018+.24*wood.damage)*w+1.2*343*area*invMass);
   rod.push({freq,alpha,life:Math.log(1000)/alpha,invMass:invMass*sq(apertureWeight),transfer,phase:0,wood:true});
 }
 const first=main?.[0];
 return {...b,flex,sections,overtones,exchangeInfo,list:[...couple(list,air),...rod],f:first?.freq,decay:first?.life,split:main?.length===2?Math.abs(first.freq-main[1].freq):0};
}
// Integrate contact at 192 kHz. The timber and the suspended body translate,
// while each modal velocity feeds back into the indentation at the contact.
// Elastic Hertz loading, with dissipative flow at a local pressure limit
// or the shell's plastic bending load, followed by an energy-limited tear.
function contact(p,b){
 const dt=1/(4*SR),{wood,m,list,thick}=b;
 const law=failureLaw(p,b),split=splitLaw(p,b);
 let crackStart=null;
 const {R,k:k0}=hertz(b,b.hitRadius,b.footprint?.R),k=k0*Math.sqrt(b.area);
 const yieldPa=m.strength*1e6,metalPressure=2.7*yieldPa,woodPressure=p.hard*1e6;
 const rigid=1/wood.mass+sq(b.arm)/b.I;
 // Approximate the crushing zone as a dissipative Hertz contact.
 // Rate sensitivity is referenced to the speed corresponding to the
 // elastic proof strain in the wood. No attraction on separation.
 const proofSpeed=wood.wave*p.hard*1e6/(p.woodE*1e9);
 const rate=.5/Math.max(.1,proofSpeed);
 const spread=[],energy=new Float64Array(list.length);
 const modes=list.map(q=>{
   const w=TAU*q.freq,r=Math.exp(-q.alpha*dt);
   const a=q.point??Math.sqrt(q.invMass);
   return {z:0,u:0,c:r*Math.cos(w*dt),s:r*Math.sin(w*dt),w,a,
     delta:(q.drive??a)-a,at:a};
 });
 const flex=b.flex,fq=modes[list.findIndex(q=>q.flex)];
 let maxStress=0,snap=null;
 function checkBend(z,u,t){
   const x=z*fq.at/flex.drive,velocity=u*fq.w*fq.at/flex.drive;
   const stress=flex.stressScale*Math.abs(x);
   maxStress=Math.max(maxStress,stress);
   if(stress<flex.strength)return;
   const energy=.5*flex.modalMass*(sq(velocity)+sq(fq.w*x));
   const available=Math.min(energy,b.energy-work);
   if(available>=flex.cost){
     snap={t,energy:available,cost:flex.cost,x,velocity};
   }
 }
 let approach=b.v,overlap=0,opening=0,dent=0,shortening=0,work=0,impulse=0,force=0;
 let impulses=[],previous=0,contactEnd=0;
 const clippingDepth=Math.min(.8*b.hitRadius,wood.span);
 for(let i=0;b.v>0&&!law.failed()&&!split.failed()&&i<.08/dt;i++){
   // Use midpoint compliance in the local nonlinear force solve.
   const free=overlap-opening+.5*dt*approach;
   // The first finite-area correction to the mean displacement is
   // proportional to the squared contact radius. During unloading use
   // the elastic indentation, not any permanent crush.
   const depth=Math.max(0,free-dent-shortening);
   const area=b.footprint?Math.min(1,Math.min(wood.radius,Math.sqrt(R*depth)*b.footprint.rz/b.patchRadius)
       *Math.min(wood.radius,Math.sqrt(R*depth)*b.footprint.rt/b.patchRadius)/(b.footprint.rz*b.footprint.rt)):1;
   let total=rigid;
   for(const q of modes){
     q.at=q.a+q.delta*area;
     total+=sq(q.at);
   }
   const compliance=.25*dt*dt*total;
   let f=0;
   if(free>dent+shortening){
     const bend=law.capacity(dent);
     const pressure=Math.min(woodPressure,metalPressure)*PI*R*b.area;
     // Limit the bearing area to the remaining face. As the patch
     // spreads, the outward component of normal pressure changes.
     const radius=Math.min(wood.radius,Math.sqrt(R*free));
     const splitLoad=split.capacity(radius);
     const faceLoad=Math.min(woodPressure,metalPressure)*PI*sq(wood.radius)*b.area;
     const cap=Math.min(bend,splitLoad,faceLoad,pressure*free/(1+pressure*compliance));
     const dynamicK=k*limit(1+rate*approach,.15,2.5);
     let elastic=free-dent-shortening;
     for(let step=0;step<4;step++){
       const u=compliance*dynamicK*Math.sqrt(elastic);
       elastic=(free-dent-shortening+.5*u*elastic)/(1+1.5*u);
     }
     f=dynamicK*elastic**1.5;
     if(f>cap&&cap>0){
       f=cap;
       const flow=Math.max(0,free-compliance*f-(f/dynamicK)**(2/3)-dent-shortening);
       if(cap===bend){
         if(law.fracturing&&flow>0)crackStart??=i*dt;
         const delta=law.flow(flow,f,dent);
         dent+=delta;opening+=flow-delta;
       }else if(cap===splitLoad){
         split.flow(flow,f,i*dt,b.energy-work);opening+=flow;
       }else if(metalPressure<woodPressure)dent+=flow;
       else shortening+=flow;
       work+=flow*f;
     }
   }
   const j=f*dt;
   spread.push(j*area);impulses.push(j);impulse+=j;force=Math.max(force,f);
   // Free relative advance minus displacement from this time step's force.
   const dv=rigid*j;
   previous=overlap;
   overlap+=dt*(b.v-rigid*impulse+dv*.5);
   approach=b.v-rigid*impulse;
   for(const q of modes){
     const u=q.u+j*q.at/q.w,z=q.z*q.c+u*q.s;
     q.u=u*q.c-q.z*q.s;
     overlap-=(z-q.z)*q.at;approach-=q.u*q.w*q.at;q.z=z;
   }
   if(f>0)contactEnd=i+1;
   if(fq){
     checkBend(fq.z,fq.u,(i+1)*dt);
     if(snap)break;
   }
   if(dent+shortening>clippingDepth||overlap<opening+dent+shortening&&previous>overlap&&approach<0&&i>2)break;
 }
 // A short pulse can end before the first maximum of bending strain.
 if(fq&&!snap&&contactEnd){
   const a=(Math.atan2(fq.u,fq.z)+PI)%PI;
   const decay=Math.exp(-a*flex.mode.alpha/fq.w);
   checkBend((fq.z*Math.cos(a)+fq.u*Math.sin(a))*decay,0,impulses.length*dt+a/fq.w);
 }
 // Actual energy in every unit-mass oscillator at separation. The
 // signed projection, rather than an energy-derived gain, preserves
 // cancellation when convolving the identical impulse in the renderer.
 for(const [i,q] of modes.entries())energy[i]=.5*sq(q.w)*(sq(q.u)+sq(q.z));
 const timber=split.finish(shortening,contactEnd*dt);
 if(snap){
   timber.woodNext={...(timber.woodNext||p.wear),snapped:true};
   work+=snap.cost;
 }
 const exceeded=dent+shortening>clippingDepth||impulses.length>=.08/dt-1;
 return {...law.finish(dent),...timber,snap,maxStress,crackStart,impulse,impulses,spread,energy,returnSpeed:impulse/wood.mass-b.v,force,dent,work,seconds:contactEnd*dt,exceeded};
}
// A short unloading pulse excites a local strip. Detached pieces are
// represented by a free beam of equivalent volume and bending thickness.
// Material data for the paving and fracture speeds are estimates.
function debris(p,b,c){
 const events=[];
 for(const wood of [false,true]){
   const work=wood?c.woodWork:c.fractureWork;
   if(!(work>0))continue;
   const broken=wood?c.woodBroken:c.mark.broken;
   const E=1e9*(wood?p.woodE:b.m.E),rho=wood?p.woodDensity:b.m.rho;
   const wave=Math.sqrt(E/rho),nu=wood?.32:b.m.nu;
   const L=wood?b.wood.zone:2*c.mark.plug;
   const h=wood?Math.min(.45*b.wood.radius,.6*L):b.thick;
   const mass=wood?(broken?c.lost:b.wood.zone*.24)*p.mass/(p.span*.01):rho*PI*sq(L/2)*h;
   const start=wood?c.woodStart:c.crackStart;
   const growth=wood?c.woodAdded:c.added;
   const height=rimHeight(p)+p.height/100-b.z;
   const loss=wood?.026+b.wood.damage*.14:b.m.loss+.002;
   const e={wood,broken,L,h,mass,wave,rho,loss,height,start:start??0,release:c.seconds,
     energy:work,rise:Math.max(2/SR,Math.min(L,growth)/(wave*(wood?.22:.38))),hits:[]};

   events.push(e);
 }
 if(c.snap){
   const w=timberOf({...p,wear:c.woodNext});
   events.push({shaft:true,wood:true,broken:true,start:c.snap.t,release:c.snap.t,
     height:rimHeight(p)+p.height*p.hit/10000,L:w.span/2,h:2*w.radius,mass:w.mass/2,
     rho:p.woodDensity,wave:w.wave,loss:.026+w.damage*.14,
     energy:c.snap.cost+.24*(c.snap.energy-c.snap.cost),rise:2*w.radius/(.22*w.wave),hits:[]});
 }
 return events;
}
// Planar rigid bodies, metres, x measured from the bell axis and y down
// from the paving. Discs represent compact fragments. Each half of a
// snapped shaft uses a capsule and the original cord on that side.
const PIECE_RATE=80,PIECE_END=3.35,MAX_REST=8;
function scatter(p,b,c,events){
 const bodies=[],hits=[];
 const face=b.hitRadius,dt=1/960,frames=Math.round(PIECE_RATE*PIECE_END);
 const numSteps=Math.round(1/(dt*PIECE_RATE));
 const wood=timberOf({...p,wear:c.woodNext||p.wear});
 function add(mat,r,x,y,vx,vy,w,t,cord=null){
   const arm=cord?Math.max(0,mat.L*.5-r):0;
   const inertia=mat.mass*(cord?sq(mat.L)/12+sq(r)/4:sq(r)/2);
   bodies.push({id:bodies.length,mat,r,x,y,vx,vy,w,t,cord,arm,theta:0,
      im:1/mat.mass,ii:1/inertia,path:new Float32Array(3*(frames+1))});
 }
 if(!events.some(e=>e.broken))return null;
 for(const piece of p.rubble){
   add(piece.mat,piece.r,piece.x,piece.y,0,0,0,0);
   bodies.at(-1).theta=piece.angle;
 }
 for(const e of events){
   if(!e.broken)continue;
   if(e.shaft){
     const L=wood.span,h=2*wood.radius,r=Math.min(h*.5,L*.235);
     const offset=rimHeight(p)+p.height*p.hit/10000;
     const remaining=Math.max(0,c.snap.energy-c.snap.cost);
     // Equal and opposite velocities preserve centre-of-mass momentum.
     const v=Math.sqrt(2*remaining*.24/wood.mass);
     const spin=Math.sign(c.snap.x)*Math.sqrt(2*remaining*.52/(wood.mass*(sq(L/2)/12+sq(r)/4)));
     const mat={wood:true,L:L/2,h,mass:wood.mass/2,wave:e.wave,rho:e.rho,loss:e.loss};
     for(const side of [-1,1]){
       const x=L*(side===-1?.25:.75),u=L*(side===-1?.235:.77);
       const cord={dx:u-x,len:b.L,x:face+GAP+u,y:-offset-b.L*Math.cos(b.arrival)};
       add(mat,r,face+x,-offset,c.returnSpeed+side*v,0,side*spin,e.release,cord);
     }
     continue;
   }
   // Estimate secondary fractures from the energy to cut through the
   // detached section. The sum of the child masses is the detached mass.
   const gc=e.wood?limit(p.cleave*1e6*.000075,40,1500):sq(b.m.tough*1e6)*(1-sq(b.m.nu))/(b.m.E*1e9);
   const cost=gc*e.h*e.L;
   const n=1+Math.min(3,Math.floor(.7*e.energy/cost));
   const weights=Array.from({length:n},(_,i)=>1+.32*Math.cos(i*2.4));
   const total=weights.reduce((a,x)=>a+x,0);
   // Use a small part of the available release work for translation and
   // rotation. The fragments begin adjacent, with no forced impacts.
   const speed=Math.min(.52*b.v,Math.sqrt(.17*e.energy/e.mass));
   let y=-e.height-e.L*.5;
   for(let j=0;j<n;j++){
     const ratio=weights[j]/total,r=e.L*.5*ratio;
     const mat={wood:e.wood,L:e.L*Math.sqrt(ratio),h:e.h,mass:e.mass*ratio,wave:e.wave,rho:e.rho,loss:e.loss};
     const u=n>1?2*j/(n-1)-1:0;
     const spin=(j%2?-1:1)*.35*speed/r;
     add(mat,r,face+e.L*.22,y+r,speed*(.57+.075*u),speed*.26*u,spin,e.release);
     y+=2*r;
   }
 }
 const nextAllowed=new Map();
 function strike(a,b,nx,ny,x,y,depth,t,kind){
   // Normal from B towards A. Include angular velocity at contact,
   // effective mass along the normal, restitution and Coulomb friction.
   const A=a.im,B=b?b.im:0;
   const ax=x-a.x,ay=y-a.y,bx=b?x-b.x:0,by=b?y-b.y:0;
   const sep=Math.max(0,depth-1e-6)*.85/(A+B);
   a.x+=nx*sep*A;a.y+=ny*sep*A;
   if(b){b.x-=nx*sep*B;b.y-=ny*sep*B}
   const ar=ax*ny-ay*nx,br=bx*ny-by*nx;
   const rel=(a.vx-(b?.vx||0))*nx+(a.vy-(b?.vy||0))*ny+a.w*ar-(b?.w||0)*br;
   if(rel>=0)return;
   const u=-rel,inv=A+B+sq(ar)*a.ii+sq(br)*(b?.ii||0);
   const coeff=q=>(q.mat.wood?.31:.46)*Math.exp(-PI*q.mat.loss);
   const k=u<.12?0:b?Math.sqrt(coeff(a)*coeff(b)):coeff(a);
   const j=(1+k)*u/inv;
   function push(q,x,y,vx,vy){
     q.vx+=vx*q.im;q.vy+=vy*q.im;q.w+=(x*vy-y*vx)*q.ii;
   }
   push(a,ax,ay,nx*j,ny*j);
   if(b)push(b,bx,by,-nx*j,-ny*j);
   const at=ax*nx+ay*ny,bt=bx*nx+by*ny;
   const tangent=(a.vy-(b?.vy||0))*nx-(a.vx-(b?.vx||0))*ny+a.w*at-(b?.w||0)*bt;
   const ft=limit(-tangent/(A+B+sq(at)*a.ii+sq(bt)*(b?.ii||0)),-.37*j,.37*j);
   push(a,ax,ay,-ny*ft,nx*ft);
   if(b)push(b,bx,by,ny*ft,-nx*ft);
   const energy=.5*sq(u)*(1-k*k)/inv;
   if(u<.12||energy<1e-6||hits.length>=64)return;
   const key=a.id*32+(b?b.id:kind==='floor'?30:31);
   if(t<(nextAllowed.get(key)||0))return;
   nextAllowed.set(key,t+.018);
   const compliance=q=>(q.mat.wood?.9:.94)/(q.mat.rho*sq(q.mat.wave));
   const elastic=1/(compliance(a)+(b?compliance(b):.94/48e9));
   const radius=1/(1/a.r+(b?1/b.r:0));
   const rise=2.94*(1/(inv*inv*radius*elastic*elastic*u))**.2;
   hits.push({kind,t,x,y,a:a.id,b:b?.id,energy,rise,speed:u});
 }
 function pair(a,b,t){
   const R=a.r+b.r;
   if(sq(a.x-b.x)+sq(a.y-b.y)>sq(a.arm+b.arm+R))return;
   // Closest points on two finite line segments (degenerating to discs).
   const x=a.x-b.x,y=a.y-b.y,ax=a.cos,ay=a.sin,bx=b.cos,by=b.sin;
   const uv=ax*bx+ay*by,ua=x*ax+y*ay,ub=x*bx+y*by;
   let s=limit((uv*ub-ua)/Math.max(1e-10,1-uv*uv),-a.arm,a.arm);
   const v=limit(ub+uv*s,-b.arm,b.arm);
   s=limit(uv*v-ua,-a.arm,a.arm);
   const dx=x+ax*s-bx*v,dy=y+ay*s-by*v,d=Math.hypot(dx,dy);
   if(d>=R)return;
   const nx=d?dx/d:1,ny=d?dy/d:0;
   strike(a,b,nx,ny,a.x+ax*s-a.r*nx,a.y+ay*s-a.r*ny,R-d,t,'pair');
 }
 function tether(q){
   const cord=q.cord,dx=q.cos*cord.dx,dy=q.sin*cord.dx;
   const x=q.x+dx-cord.x,y=q.y+dy-cord.y,d=Math.hypot(x,y);
   if(d<cord.len)return;
   const nx=x/d,ny=y/d,arm=dx*ny-dy*nx;
   q.x-=(d-cord.len)*nx;q.y-=(d-cord.len)*ny;
   const speed=q.vx*nx+q.vy*ny+arm*q.w;
   const j=Math.max(0,speed)/(q.im+arm*arm*q.ii);
   q.vx-=j*nx*q.im;q.vy-=j*ny*q.im;q.w-=arm*j*q.ii;
 }
 const active=[];
 for(let i=0;i<=frames*numSteps;i++){
   const t=i*dt;
   active.length=0;
   for(const a of bodies){
     if(t<a.t)continue;
     active.push(a);
     if(i>0){
       const drag=a.cord?.9986:.99996;
       a.vy=a.vy*drag+g*dt;a.vx*=drag;a.w*=a.cord?.99845:.9997;
       a.x+=a.vx*dt;a.y+=a.vy*dt;a.theta+=a.w*dt;
     }
     a.cos=Math.cos(a.theta);a.sin=Math.sin(a.theta);
   }
   for(let pass=0;pass<4;pass++){
     for(let j=0;j<active.length;j++){
       const a=active[j];
       if(a.cord)tether(a);
       for(let k=0;k<j;k++)pair(a,active[k],t);
       const end=a.arm*Math.sign(a.sin);
       const depth=a.y+end*a.sin+a.r;
       if(depth>0){
         strike(a,null,0,-1,a.x+end*a.cos,0,depth,t,'floor');
         // Rolling resistance at the paving.
         a.w*=.997;a.vx*=.997;
       }
       if(a.cord){
         const edge=-Math.sign(a.cos)*a.arm;
         const overlap=face+a.r-a.x-edge*a.cos;
         if(overlap>0)strike(a,null,1,0,face,a.y+edge*a.sin,overlap,t,'stop');
       }
     }
   }
   if(i%numSteps===0){
     const j=3*i/numSteps;
     for(const a of bodies){a.path[j]=a.x;a.path[j+1]=a.y;a.path[j+2]=a.theta}
   }
 }
 const rest=bodies.filter(q=>!q.cord).slice(-MAX_REST).map(q=>({mat:q.mat,r:q.r,x:q.x,y:q.y,angle:q.theta}));
 const pose=bodies.filter(q=>q.cord).map(q=>({mat:q.mat,r:q.r,x:q.x,y:q.y,angle:q.theta,cord:q.cord}));
 return {bodies,hits,rest,pose,face,span:wood.span};
}

const roots=[4.73004,7.8532,10.9956,14.1372,17.2788];
function fragmentSound(out,e,at,rise,energy,landing){
 const {wave,rho,h,L,loss}=e;
 const offset=Math.round(at*SR),n=Math.min(out.length-offset,Math.round(SR*.57));
 if(n<4||!(energy>0))return;
 const signal=new Float32Array(n);
 // Far-field pressure from the derivative of the smooth local force pulse.
 const width=limit(Math.round(rise*SR),6,n-1);
 for(let i=1;i<width;i++)signal[i]=Math.sin(TAU*i/width)*Math.sin(PI*i/width);
 // Free/free Euler-Bernoulli modes, allowing for rotary inertia of thick
 // fragments. Short-wavelength modes are filtered by finite contact time.
 let coupling=0,flexural=0;
 for(const beta of roots){
   const kh=beta*h/L;
   const w=beta*kh*wave/(Math.sqrt(12+4*kh*kh)*L);
   if(w>TAU*SR*.41||w<1)continue;
   const bandwidth=1/Math.hypot(1,sq(w*rise/TAU));
   const radiation=Math.min(1,sq(w*L/(C0*beta)));
   const a=radiation*bandwidth*roots[0]/beta;
   coupling=Math.max(coupling,a);
   const leakage=AIR*C0*radiation/(rho*h);
   const alpha=.5*(loss*w+leakage);
   // Bending stores energy in the fragment and radiates over many
   // cycles. Compare its acoustic and internal decay rates.
   flexural+=sq(a)*leakage/(2*alpha);
   const r=Math.exp(-alpha/SR),rc=2*r*Math.cos(w/SR),rr=r*r;
   let x=0,y=a*r*Math.sin(w/SR);
   for(let i=1;i<n;i++){
     signal[i]+=y*Math.min(1,2*i/width);
     const z=rc*y-rr*x;x=y;y=z;
   }
 }
 // Allocate a fraction of dissipated energy to outgoing sound, using
 // impedance transmission as a scale. Integrate p²/(rho_air*c) at 1 m.
 const Z=AIR*C0,solid=rho*wave;
 const efficiency=4*Z*solid/sq(Z+solid);
 const bending=Math.min(.04,sq(h/L))*flexural;
 const radiated=energy*(efficiency*(.25+.75*coupling)+bending)*(landing?.55:.7);
 let norm=0;
 for(let i=0;i<n;i++){
   signal[i]*=Math.min(1,(n-1-i)/(.04*SR));
   norm+=sq(signal[i]);
 }
 const scale=Math.sqrt(radiated*Z*SR/(4*PI*Math.max(1e-16,norm)));
 for(let i=0;i<n;i++)out[offset+i]+=scale*signal[i];
}
function eventAudio(events,world,scene=null){
 if(!events.length)return null;
 const snap=new Float32Array(BLOCK),floor=new Float32Array(BLOCK);
 for(const e of events){
   // Separate crack initiation from the last ligament letting go.
   const two=e.broken&&e.release-e.start>e.rise;
   fragmentSound(snap,e,e.start,e.rise,e.energy*(two?.5:1),false);
   if(two)fragmentSound(snap,e,e.release,e.rise*.5,e.energy*.5,false);
 }
 if(world)for(const hit of world.hits){
   // Both resonators respond to the same impulse. Split the dissipated
   // energy by their normal mobility. Never pay it twice.
   const a=world.bodies[hit.a],b=world.bodies[hit.b];
   const fraction=b?a.im/(a.im+b.im):1;
   const channel=hit.y<-.35?snap:floor;
   // The two shared spatial buses sit at the fracture and ground.
   // Correct the direct distance for the actual point of each collision.
   let time=hit.t,energy=hit.energy;
   if(scene){
     const {origin:o,distance:d,micHeight=EAR_LEVEL}=scene;
     const ref=Math.hypot(d+o.x,(channel===snap?o.y:o.ground)-micHeight);
     const range=Math.max(.25,Math.hypot(d+hit.x,-hit.y-micHeight));
     time=Math.max(0,time+(range-ref)/C0);
     energy*=sq(fragmentLevel(range,scene.courtWidth)/fragmentLevel(ref,scene.courtWidth));
   }
   fragmentSound(channel,a.mat,time,hit.rise,energy*fraction,true);
   if(b)fragmentSound(channel,b.mat,time,hit.rise,energy*(1-fraction),true);
 }
 return [snap,floor];
}

// Keep the physical decay cutoff independent of playback normalization.
const GAIN=.02, MAX_LIFT=1.75, TARGET_LUFS=-14, PEAK_LIMIT=10**(-.1/20);
// Interpolate the point and disk excitations at every sub-sample.
// Rod modes already embed the drive in their transfer.
function modalImpulse(c,q,i){
 const j=c.impulses[i];
 return q.point==null?j:q.point*j+(q.drive-q.point)*c.spread[i];
}
function duration(b,c){
 if(!c.impulse)return 2;
 let end=0;
 for(const q of b.list){
   // Save until each partial crosses the absolute 16-bit noise floor.
   const extent=q.point==null?1:Math.max(Math.abs(q.point),Math.abs(q.drive));
   const wall=q.side?Math.max(Math.hypot(q.side[0],q.side[1]),Math.hypot(q.side[2],q.side[3])):0;
   const level=GAIN*(Math.abs(q.transfer)+Math.abs(q.scatter||0)+wall)*c.impulse*extent;
   if(level>1/65536)end=Math.max(end,Math.log(level*65536)/q.alpha);
 }
 return Math.min(300,Math.max(c.fractureWork||c.woodWork||c.snap?6:2,end+2));
}
// Solve before contact, update the permanent state, then reassemble the
// affected section and coupled cavity. The prediction is side-effect free.
// Reproject the measured force pulse onto this new basis for the ring-down.
function strikeSolution(p,prepared){
 const before=prepared?.before||describe(p),c=contact(p,before);
 let b=prepared?.body||(c.changed||c.woodNext?describe({...p,dents:c.next,wear:c.woodNext||p.wear}):before);
 if(c.snap&&!prepared?.body){
   // The old shaft ceases to ring. Half-beams radiate separately below.
   b={...b,list:b.list.filter(q=>!q.wood)};
 }
 const events=debris(p,before,c);
 const world=scatter(p,before,c,events);
 if(world&&c.snap)c.woodNext={...c.woodNext,pose:world.pose,face:world.face};
 return {before,b,c,events,world};
}
function forStrike(p){
 return p.wear.snapped?{...p,wear:cleanWood()}:p;
}
function inspect(p,forSpectrum=false){
 p=forStrike(p);
 const {before,b,c,events,world}=strikeSolution(p);
 const spectrum=b.list.map((q,i)=>{
   const w=TAU*q.freq/(SR*4);
   let force;
   if(b===before&&q.point!=null){
     force=Math.sqrt(2*c.energy[i]);
   }else{
     let x=0,y=0;
     for(let j=0;j<c.impulses.length;j++){
       const impulse=modalImpulse(c,q,j)*Math.exp(-q.alpha*(c.impulses.length-j)/(4*SR));
       x+=Math.cos(w*j)*impulse;y+=Math.sin(w*j)*impulse;
     }
     force=Math.hypot(x,y);
   }
   const phase=q.phase||0;
   return {freq:q.freq,branch:q.branch,energy:b===before?c.energy[i]:null,amplitude:Math.abs(q.transfer)*force,
     phase,ground:[(q.gx||0)*force,(q.gy||0)*force],walls:q.side?Array.from(q.side,x=>x*force):null,
     direct:q.transfer*force,scattered:(q.scatter||0)*force,delta:(q.scatterPhase??phase)-phase,life:q.life,n:q.n,wood:!!q.wood,air:!!q.air};
 }).sort((a,b)=>b.amplitude-a.amplitude);
 const {force,seconds,crush,shortening,dent,work,exceeded}=c;
 const collisions=world?.hits.filter(q=>q.kind==='pair')||[];
 const landing=world?.hits.find(q=>q.kind==='floor'&&q.t>c.seconds);
 // The graph can render this exact solve without repeating contact,
 // fracture and debris simulation. No changes are committed to the bell.
 const prepared=forSpectrum?{strike:{before,b,c,events,world}}:null;
 return {...prepared,before,events,collisions,landing,fragments:world?.bodies.filter(q=>q.t>0).length||0,maxStress:c.maxStress,snap:c.snap,body:b,mark:c.mark,critical:c.critical,woodAdded:c.woodAdded,woodBroken:c.woodBroken,woodWork:c.woodWork,added:c.added,fractureWork:c.fractureWork,changed:c.changed,f:b.f,decay:b.decay,split:b.split,spectrum,force,seconds,crush,shortening,dent,work,exceeded,time:duration(b,c)};
}

// Both AudioWorklet and WAV use these same moving paths. A facing listener
// stands to the left of the bell. The two side buildings are 7 and 11 m away.
// The ground and the side façades are image sources. Only later, scattered
// energy enters the feedback network. Its decay belongs to the courtyard.
const walls=[{offset:7,reflection:.72},{offset:11,reflection:.60}];
// Listening compensation is fixed by geometry, never by the audio envelope.
// Keep a soft level slope around the original reference position (3 m).
const listeningLevel=r=>.54*(3/Math.max(.75,r))**.07;
// Small sources get no listening compensation. Approximate the extra
// loss across the paving with a gradual roll-off beyond one courtyard.
const fragmentLevel=(r,width=18)=>1.55/(Math.max(1.2,r)*Math.hypot(1,r/width));
const airFilter=(rate,d,fragment=false)=>1-Math.exp(-TAU*18500/(rate*(1+(fragment ? .115 : .019)*d)));

class Courtyard{
 constructor(rate,curve,arm,height,distance,fragment=false,micHeight=EAR_LEVEL,courtWidth=18){
   // Similar courtyards. Keep the source eccentricity and materials,
   // scale image paths, return delays and mean free path together.
   this.breadth=courtWidth;
   const scale=courtWidth/(walls[0].offset+walls[1].offset);
   this.leftWall=walls[0].offset*scale;
   this.rightWall=walls[1].offset*scale;
   this.micHeight=micHeight;
   this.fragment=fragment;
   this.rate=rate;this.curve=curve;this.arm=arm;this.height=height;
   this.distance=this.target=distance;
   this.ring=new Float32Array(2**Math.ceil(Math.log2(rate*.5)));
   this.image=fragment?this.ring:new Float32Array(this.ring.length);
   this.reflected=fragment?this.ring:new Float32Array(this.ring.length);
   this.wallL=fragment?this.ring:new Float32Array(this.ring.length);
   this.wallR=fragment?this.ring:new Float32Array(this.ring.length);
   this.mask=this.ring.length-1;this.index=0;
   this.a=new Float64Array(13);this.b=new Float64Array(13);
   this.old=new Float64Array(13);this.end=new Float64Array(13);
   this.fade=1;this.previous=distance;
   this.lpL=0;this.lpR=0;
   this.echo=[.0311,.0427,.0539,.0683,.0177,.0229].map(t=>new Float32Array(Math.round(rate*t*scale)));
   // Each return loses energy to both façades and the open sky. Derive
   // the feedback per delay from the mean flight between reflections.
   const flight=courtWidth/343;
   const retention=Math.sqrt(walls[0].reflection*walls[1].reflection*(1-.25));
   this.feedback=this.echo.map(r=>Math.pow(retention,r.length/(rate*flight)));
   this.pos=new Uint32Array(this.echo.length);this.lows=new Float64Array(2);
 }
 paths(time,d,p){
   const ang=swingAt(this.curve,time-d/343);
   const s=Math.sin(ang),c=Math.cos(ang);
   const x=d-this.arm*s,h=this.height+this.arm*(1-c);
   const direct=Math.hypot(x,h-this.micHeight),ground=Math.hypot(x,h+this.micHeight);

   const k=this.rate/343;
   p[0]=direct*k;p[1]=ground*k;
   // Split the available power between early paths and the late field.
   // All paths from a collision share the small-source falloff.
   const level=this.fragment?fragmentLevel(direct,this.breadth):listeningLevel(direct);
   const dl=Math.hypot(direct,2*this.leftWall),dr=Math.hypot(direct,2*this.rightWall);
   const breadth=this.breadth;
   const diffuse=.85*direct/(direct+.65*breadth);
   const groundRatio=.26*direct/ground;
   const sideL=.62*direct/dl,sideR=.62*direct/dr;
   const norm=1+sq(groundRatio)+sq(sideL)*(sq(walls[0].reflection-.06)+sq(.06))
     +sq(sideR)*(sq(walls[1].reflection+.06)+sq(.06));
   const front=level*Math.sqrt((1-diffuse)/norm);
   p[2]=front;
   p[3]=front*groundRatio;
   for(let j=0;j<2;j++){
     const ear=(j-.5)*.175,i=4+j*4;
     p[i]=Math.hypot(direct,2*this.leftWall+ear)*k;
     p[i+1]=Math.hypot(direct,2*this.rightWall-ear)*k;
     p[i+2]=front*(walls[0].reflection-.12*j)*sideL;
     p[i+3]=front*(walls[1].reflection+.12*j)*sideR;
   }
   p[12]=level*Math.sqrt(diffuse);
 }
 tap(n,delay,ring=this.reflected){
   const u=n-delay,j=Math.floor(u),frac=u-j;
   return ring[j&this.mask]*(1-frac)+ring[(j+1)&this.mask]*frac;
 }
 process(input,left,right,time,base=0,count=left.length,add=false,offAxis=null,groundDelta=null,wallL=null,wallR=null){
   if(this.fade>=1&&this.distance!==this.target){
     this.previous=this.distance;this.distance=this.target;this.fade=0;
   }
   const {a,b,old,end,echo,pos,lows,feedback}=this;
   const t1=time+count/this.rate;
   this.paths(time,this.distance,a);this.paths(t1,this.distance,b);
   if(this.fade<1){this.paths(time,this.previous,old);this.paths(t1,this.previous,end)}
   const targetFilter=airFilter(this.rate,this.distance,this.fragment);
   const lastFilter=this.fade<1?airFilter(this.rate,this.previous,this.fragment):targetFilter;
   for(let k=0;k<count;k++){
     const i=base+k,n=this.index++,f=k/count;
     const dry=input?input[i]:0;
     this.ring[n&this.mask]=dry;
     if(!this.fragment)this.image[n&this.mask]=dry+(groundDelta?groundDelta[i]:0);
     if(!this.fragment){
       const d=dry+(offAxis?offAxis[i]:0);
       this.reflected[n&this.mask]=d;
       this.wallL[n&this.mask]=d+(wallL?wallL[i]:0);
       this.wallR[n&this.mask]=d+(wallR?wallR[i]:0);
     }
     let l=0,r=0,scatter=0;
     // Crossfade new listener locations. Only the bell's actual motion
     // modulates pitch; dragging the distance slider never scrubs the audio.
     for(let j=0;j<(this.fade<1?2:1);j++){
       const u=j?old:a,v=j?end:b,mix=j?1-this.fade:this.fade,F=1-f;
       const incident=this.tap(n,F*u[0]+f*v[0],this.ring);
       const direct=incident*(F*u[2]+f*v[2]);
       const ground=this.tap(n,F*u[1]+f*v[1],this.image)*(F*u[3]+f*v[3]);
       const first=this.tap(n,F*u[4]+f*v[4],this.wallL)*(F*u[6]+f*v[6])+this.tap(n,F*u[5]+f*v[5],this.wallR)*(F*u[7]+f*v[7]);
       const second=this.tap(n,F*u[8]+f*v[8],this.wallL)*(F*u[10]+f*v[10])+this.tap(n,F*u[9]+f*v[9],this.wallR)*(F*u[11]+f*v[11]);
       l+=mix*(direct+ground+first);
       r+=mix*(direct+ground+second);
       scatter+=mix*this.tap(n,F*u[0]+f*v[0])*(F*u[12]+f*v[12]);
     }
     const cutoff=lastFilter+this.fade*(targetFilter-lastFilter);
     if(this.fade<1)this.fade=Math.min(1,this.fade+1/(this.rate*.043));
     // Two delayed trains of scattered reflections. The all-pass sections
     // spread an arrival into weaker returns without colouring sustained modes.
     const m=echo[0][pos[0]],s=echo[1][pos[1]];
     echo[0][pos[0]]=echo[1][pos[1]]=scatter;
     let mid=m,side=s;
     for(let j=2;j<echo.length;j+=2){
       const nextM=echo[j][pos[j]]-feedback[j]*mid;
       const nextS=echo[j+1][pos[j+1]]-feedback[j+1]*side;
       echo[j][pos[j]]=mid+feedback[j]*nextM;
       echo[j+1][pos[j+1]]=side+feedback[j+1]*nextS;
       mid=nextM;side=nextS;
     }
     for(let j=0;j<echo.length;j++)if(++pos[j]===echo[j].length)pos[j]=0;
     lows[0]+=.63*(mid-lows[0]);lows[1]+=.63*(side-lows[1]);
     const common=.8*lows[0],width=.6*lows[1];
     this.lpL+=cutoff*(l+common+width-this.lpL);
     this.lpR+=cutoff*(r+common-width-this.lpR);
     left[i]=(add?left[i]:0)+this.lpL;
     right[i]=(add?right[i]:0)+this.lpR;
   }
 }
}


const BLOCK=SR*4;
function addMode(parts,out,c,mode,amp,phase=0){
 const {freq,life}=mode;
 if(!amp||freq>SR*.43||freq<.1)return;
 const a=TAU*freq/SR,damp=Math.log(1000)/(life*SR),r=Math.exp(-damp),rc=2*r*Math.cos(a),rr=r*r;
 let re=0,im=0;
 const q=Math.exp(-damp*.25),co=Math.cos(a*.25)*q,si=Math.sin(a*.25)*q;
 const scale=amp/Math.max(1e-9,c.impulse);
 const cp=Math.cos(phase),sp=Math.sin(phase);
 let n=0;
 for(let i=0;i<c.impulses.length||i%4!==0;i++){
   const v=re+(i<c.impulses.length?modalImpulse(c,mode,i)*scale:0);
   re=v*co-im*si; im=v*si+im*co;
   if((i&3)===3)out[n++]+=im*cp+re*sp;
 }
 if(r<1e-10)return;
 const y1=im*cp+re*sp,y0=(im*Math.cos(phase-a)+re*Math.sin(phase-a))/r;
 parts.push({y0,y1,rc,rr,offset:n,end:Math.ceil(life*SR*1.48)});
}
function runModes(parts,out,offset){
 if(typeof fastSpectrum!=='undefined'&&fastSpectrum.modes?.(parts,out,offset))return;
 // Advance two independent oscillators per iteration. The original
 // Float32 bus rounds after EACH addition, even between paired modes.
 const active=parts.filter(q=>q.end>offset);
 function finish(q,start){
   let {y0,y1,rc,rr}=q;
   const end=Math.min(out.length,q.end-offset);
   for(let i=start;i<end;i++){
     const y=rc*y1-rr*y0;out[i]+=y;y0=y1;y1=y;
   }
   q.y0=y0;q.y1=y1;
 }
 for(let j=0;j<active.length;j+=2){
   const a=active[j],b=active[j+1],start=offset?0:a.offset;
   if(!b){finish(a,start);break}
   if(!offset&&b.offset!==start){finish(a,start);finish(b,b.offset);continue}
   const end=Math.min(out.length,Math.min(a.end,b.end)-offset);
   const ar=a.rc,as=a.rr,br=b.rc,bs=b.rr;
   let a0=a.y0,a1=a.y1,b0=b.y0,b1=b.y1;
   for(let i=start;i<end;i++){
     const x=ar*a1-as*a0,y=br*b1-bs*b0;
     out[i]=Math.fround(out[i]+x)+y;
     a0=a1;a1=x;b0=b1;b1=y;
   }
   a.y0=a0;a.y1=a1;b.y0=b0;b.y1=b1;
   if(end<out.length){
     finish(a,Math.max(start,end));finish(b,Math.max(start,end));
   }
 }
}
const presets=[{"id":0,"name":"知恩院","p":{"upper":226.316,"middle":257.246,"diameter":274,"height":330,"crownPct":9.090909090909092,"loopPct":20.833333333333336,"skirt":17,"wall":290,"bodyRatio":40.8474822,"roofRatio":67.1592379,"porosity":0.25,"grain":0.45,"sling":38.914569,"viscNS":133.68279,"clearance":155,"wellDepth":0,"wellDiameter":0,"waistGauge":-35.2,"bowGauge":-29.1921846,"endCurve":4.7827,"azimuth":47.809572,"micHeight":2.946356,"courtWidth":19.471114,"castAngle":26.02687,"lipScale":20,"returnPct":25,"shoulder":-65,"belly":42.362004,"uneven":2.700562,"cu":870,"sn":110,"zn":20,"fe":0,"carbon":0,"si":0,"angle":15.31328,"mass":167.142733,"hardware":11.9,"span":362.765315,"length":384,"name":"ヒノキ","woodE":9.489292,"woodDensity":463.133517,"hard":42,"cleave":4.3,"woodBend":76,"hit":31.818181818181817,"distance":11.721677,"dents":[],"wear":{"crush":0,"split":0,"lost":0,"chips":0},"rubble":[],"lossPPM":591.824804,"tough":41,"strength":153,"elastic":81.355189,"contour":[[0,-0.3960767],[0,0.0881586],[0,-0.0239012],[0,-0.080427],[0,0],[0,0.2038932],[0,0],[0,-0.0958261],[0,-0.49]],"early":[[0.993271,0.450849],[4.023104,0.489657]]}},{"id":1,"name":"東大寺","p":{"upper":209.4064347,"middle":253.8000085,"diameter":271,"height":320,"crownPct":6.09375,"loopPct":20.625,"skirt":6.7899129,"wall":232,"bodyRatio":43.96551724137931,"roofRatio":23.6075997,"porosity":0.25,"grain":0.45,"sling":32,"viscNS":0,"clearance":165,"wellDepth":0,"wellDiameter":0,"waistGauge":9.4768803,"bowGauge":-5.458041,"endCurve":8,"azimuth":115.85,"micHeight":0.78,"courtWidth":18,"castAngle":177,"lipScale":44.8514015,"returnPct":91.0060083,"shoulder":-65,"belly":20.5646643,"uneven":9,"cu":958,"sn":42,"zn":0,"fe":0,"carbon":0,"si":0,"angle":15,"mass":180,"hardware":20,"span":448,"length":379,"name":"ケヤキ","woodE":11.8,"woodDensity":568,"hard":49,"cleave":5,"woodBend":98,"hit":34.0625,"distance":9,"dents":[],"wear":{"crush":0,"split":0,"lost":0,"chips":0},"rubble":[],"lossPPM":178.338,"tough":60,"strength":98,"elastic":98.505956,"contour":[[0,0.0874799],[0,0.0755566],[0,0.0442946],[0,-0.0180057],[0,0],[0,0.0113478],[0,0],[0,-0.1569038],[0,-0.0449611]]}},{"id":2,"name":"方広寺","p":{"upper":201.4606781,"middle":250.4782545,"diameter":276,"height":325,"crownPct":6.461538461538462,"loopPct":24.307692307692307,"skirt":11.6044609,"wall":270,"bodyRatio":30,"roofRatio":77.30372,"porosity":0.25,"grain":0.45,"sling":32,"viscNS":75,"clearance":85,"wellDepth":0,"wellDiameter":0,"waistGauge":-1.124509,"bowGauge":53.374627,"endCurve":1,"azimuth":64,"micHeight":1.256762,"courtWidth":12.661512,"castAngle":27.458587,"lipScale":74.1294376,"returnPct":88.872479,"shoulder":77.704654,"belly":-4.223148,"uneven":7.257918,"cu":870,"sn":110,"zn":20,"fe":0,"carbon":0,"si":0,"angle":9.380994,"mass":95,"hardware":0,"span":279,"length":386,"name":"ヒノキ","woodE":13,"woodDensity":370,"hard":42,"cleave":4.3,"woodBend":76,"hit":33.23076923076923,"distance":11.894508,"dents":[],"wear":{"crush":0,"split":0,"lost":0,"chips":0},"rubble":[],"lossPPM":277,"tough":41,"strength":153,"elastic":100.834159,"contour":[[0,0.0334051],[0,0.271585],[0,0.1235443],[0,-0.008559],[0,0],[0,0.1350845],[0,0],[0,0.0246707],[0,-0.0347329]],"early":[[1.007562,0.177102],[5.152146,0.632153],[8.575,0.575977]]}},{"id":3,"name":"妙心寺","p":{"upper":69.924,"middle":83.1670942,"diameter":86,"height":124.4,"crownPct":4.340836012861736,"loopPct":22.186495176848872,"skirt":26,"wall":53,"bodyRatio":49.056604,"roofRatio":28.000510918397794,"porosity":0.25,"grain":0.45,"sling":32,"viscNS":73.961,"clearance":80,"wellDepth":0,"wellDiameter":0,"waistGauge":12.911979030999728,"bowGauge":-37.451596227712564,"endCurve":0,"azimuth":67.8,"micHeight":1.756,"courtWidth":18,"castAngle":0,"lipScale":33,"returnPct":107.7866992453293,"shoulder":-64.53922244761992,"belly":44.035614487489035,"uneven":0.246,"cu":950,"sn":50,"zn":0,"fe":0,"carbon":0,"si":0,"angle":18,"mass":4,"hardware":0,"span":75.696,"length":120,"name":"ヒノキ","woodE":16,"woodDensity":470,"hard":42,"cleave":4.3,"woodBend":76,"hit":39.22829581993569,"distance":5.067,"dents":[],"wear":{"crush":0,"split":0,"lost":0,"chips":0},"rubble":[],"lossPPM":366.627,"tough":58,"strength":104,"elastic":119.83581492294387,"contour":[[0,0.3226976266408794],[0,0.28958700639047463],[0,0.11695864673655718],[0,-0.19773282282364854],[0,0],[0,-0.07884450735816233],[0,-0.013314364750131525],[0,-0.027519365175244958],[0,-0.011298517199760653]],"early":[[3.278133,0.472631],[7.351874,0.518858],[4.37284,0.486033]]}},{"id":4,"name":"観世音寺","p":{"upper":56.9,"middle":81,"diameter":86.2,"height":124.2,"crownPct":4.428341384863124,"loopPct":28.502415458937197,"skirt":4,"wall":60,"bodyRatio":42.847540170841825,"roofRatio":60.18141945045317,"porosity":0.25,"grain":0.45,"sling":32,"viscNS":71.33623,"clearance":80,"wellDepth":0,"wellDiameter":0,"waistGauge":-25.157244897643388,"bowGauge":-33.20137277059882,"endCurve":42.80532,"azimuth":111.70118,"micHeight":2.03161,"courtWidth":18.564749,"castAngle":123.20048,"lipScale":55,"returnPct":109.15361000272445,"shoulder":-1.2035182180007684,"belly":-39.00265395392415,"uneven":1.95716,"cu":950,"sn":50,"zn":0,"fe":0,"carbon":0,"si":0,"angle":47.18376,"mass":4,"hardware":0,"span":122.260096,"length":121,"name":"ヒノキ","woodE":8.21436,"woodDensity":365.63757,"hard":42,"cleave":4.3,"woodBend":76,"hit":39.049919484702095,"distance":4.29247,"dents":[],"wear":{"crush":0,"split":0,"lost":0,"chips":0},"rubble":[],"lossPPM":396.26788,"tough":58,"strength":104,"elastic":107.84138290789471,"contour":[[0,-0.001130209021153517],[0,-0.2320285064560176],[0,0.009901656969251944],[0,0.1959289423651382],[0,0],[0,0.2150511810949977],[0,0.07625580556135123],[0,-0.2902568006635743],[0,-0.04311614214204505]],"early":[[3.578058,0.185529],[4.303948,0.8],[0.785683,0.681648]]}},{"id":5,"name":"法隆寺西院","p":{"upper":95,"middle":114,"diameter":118.2,"height":148,"crownPct":7.4324324324324325,"loopPct":26.35135135135135,"skirt":12,"wall":127,"bodyRatio":29.92126,"roofRatio":34.11922331774281,"porosity":0.25,"grain":0.45,"sling":31.973657,"viscNS":56.021481,"clearance":80,"wellDepth":0,"wellDiameter":0,"waistGauge":10.87098145770268,"bowGauge":11.292211054734775,"endCurve":10.009118,"azimuth":48.193191,"micHeight":2.974359,"courtWidth":20.986093,"castAngle":125.124772,"lipScale":46,"returnPct":113.28817334336065,"shoulder":-15.994940115447521,"belly":18.137483375493176,"uneven":1.175243,"cu":950,"sn":50,"zn":0,"fe":0,"carbon":0,"si":0,"angle":37.705597,"mass":7.423966,"hardware":0,"span":128.585359,"length":165,"name":"ヒノキ","woodE":18,"woodDensity":285,"hard":42,"cleave":4.3,"woodBend":76,"hit":32.770270270270274,"distance":1.796199,"dents":[],"wear":{"crush":0,"split":0,"lost":0,"chips":0},"rubble":[],"lossPPM":426.773643,"tough":58,"strength":104,"elastic":117.712305,"contour":[[0,0.14274349003650896],[0,0.15955491418335233],[0,-0.05810975688686334],[0,0.19526999233950187],[0,0],[0,0.37601953756378165],[0,0.21309956528206592],[0,0.31953656429682187],[0,-0.0947917992351559]],"early":[[0.350146,0.20807],[1.872208,0.8]]}},{"id":12,"name":"増上寺","p":{"upper":139.0044,"middle":171.7086,"diameter":176.6,"height":264,"crownPct":14,"loopPct":25,"skirt":11.036916,"wall":190,"bodyRatio":77.87357309,"roofRatio":120.3670521,"porosity":0.25,"grain":0.45,"sling":26.17998249,"viscNS":345.44489,"clearance":180,"wellDepth":0,"wellDiameter":0,"waistGauge":-21.06586319,"bowGauge":-30.09209643,"endCurve":21.52169,"azimuth":18.08779,"micHeight":1.62854,"courtWidth":20.73991051,"castAngle":97.48720685,"lipScale":37.95,"returnPct":96.28693149,"shoulder":63.78252269,"belly":-44.3598294,"uneven":1.29432,"cu":870,"sn":110,"zn":20,"fe":0,"carbon":0,"si":0,"angle":47,"mass":22.16654737,"hardware":0,"span":89.93068858,"length":245,"name":"ヒノキ","woodE":16.27051,"woodDensity":413.17175,"hard":42,"cleave":4.3,"woodBend":76,"hit":18.181818181818183,"distance":8.20357,"dents":[],"wear":{"crush":0,"split":0,"lost":0,"chips":0},"rubble":[],"lossPPM":195,"tough":41,"strength":153,"elastic":80.05768,"contour":[[0,-0.14147243],[0,-0.20538622],[0,0.1325244],[0,-0.1033011],[0,0],[0,-0.4187086],[0,-0.06545878],[0,0.18582219],[0,0.21486225]],"early":[[0.326651,0.8],[4.311163,0.379832],[7.072529,0.521924]]}},{"id":13,"name":"永観堂","p":{"upper":72.8,"middle":93.2,"diameter":98,"height":150,"crownPct":14,"loopPct":20.833333333333336,"skirt":10,"wall":84.1914761,"bodyRatio":32.1766607,"roofRatio":18.633,"porosity":0.25,"grain":0.45,"sling":32,"viscNS":0,"clearance":105,"wellDepth":0,"wellDiameter":0,"waistGauge":0.1713418,"bowGauge":0,"endCurve":16,"azimuth":57,"micHeight":2.1278732,"courtWidth":18,"castAngle":70,"lipScale":88,"returnPct":95.4490473,"shoulder":-14.682,"belly":10.2016632,"uneven":1,"cu":870,"sn":110,"zn":20,"fe":0,"carbon":0,"si":0,"angle":10.106567,"mass":27.9,"hardware":1.5,"span":125,"length":137,"name":"ヒノキ","woodE":10,"woodDensity":470,"hard":42,"cleave":4.3,"woodBend":76,"hit":28.666666666666668,"distance":3.7378675,"dents":[],"wear":{"crush":0,"split":0,"lost":0,"chips":0},"rubble":[],"lossPPM":700,"tough":41,"strength":153,"elastic":120.3018967,"early":[[1.472042,0.8],[8.446375,0.637061],[4.6305,0.340201]]}},{"id":14,"name":"ハワイ平等院","p":{"upper":86.1,"middle":113,"diameter":118,"height":152.4,"crownPct":14,"loopPct":20.833333333333336,"skirt":6,"wall":141.46487,"bodyRatio":28.02843,"roofRatio":101.0551,"porosity":0.25,"grain":0.45,"sling":32,"viscNS":0,"clearance":105,"wellDepth":0,"wellDiameter":0,"waistGauge":3.09071,"bowGauge":8.02336,"endCurve":45.9778529,"azimuth":159.3830858,"micHeight":1.6499688,"courtWidth":17.7760018,"castAngle":43.0246276,"lipScale":31,"returnPct":51.52856,"shoulder":-26.54998,"belly":5.4523,"uneven":0.7547228,"cu":850,"sn":150,"zn":0,"fe":0,"carbon":0,"si":0,"angle":24.8952413,"mass":39.4459,"hardware":5.4,"span":150,"length":165,"name":"ヒノキ","woodE":10,"woodDensity":470,"hard":42,"cleave":4.3,"woodBend":76,"hit":24,"distance":1,"dents":[],"wear":{"crush":0,"split":0,"lost":0,"chips":0},"rubble":[],"lossPPM":647.2019373,"tough":33,"strength":178,"elastic":87.60628,"early":[[1.536354,0.681644],[0.864646,0.655635]]}},{"id":15,"name":"總持寺","p":{"upper":144.46,"middle":171.01,"diameter":190,"height":264,"crownPct":7.196969696969697,"loopPct":21.96969696969697,"skirt":8.9750538,"wall":200,"bodyRatio":40.8498912,"roofRatio":125,"porosity":0.25,"grain":0.45,"sling":46.799129,"viscNS":3.119455,"clearance":175,"wellDepth":0,"wellDiameter":0,"waistGauge":-20.2496898,"bowGauge":-40,"endCurve":7.569796,"azimuth":145.720336,"micHeight":2.464307,"courtWidth":18,"castAngle":157.298462,"lipScale":48.4935728,"returnPct":25,"shoulder":85,"belly":-19.3489078,"uneven":9,"cu":850,"sn":150,"zn":0,"fe":0,"carbon":0,"si":0,"angle":11.908222,"mass":100.600269,"hardware":0,"span":203.840372,"length":266,"name":"ヒノキ","woodE":9.38904,"woodDensity":431.779685,"hard":42,"cleave":4.3,"woodBend":76,"hit":20.454545454545453,"distance":4.007066,"dents":[],"wear":{"crush":0,"split":0,"lost":0,"chips":0},"rubble":[],"lossPPM":499.294102,"tough":33,"strength":178,"elastic":75.885498,"contour":[[0,0.1533724],[0.0036053,0.49],[0.0100978,-0.4568845],[-0.0087,-0.3023854],[0,0],[0.0076978,-0.49],[0,0],[0.0060274,0.1356111],[0.011,0.49]],"early":[[3.208479,0.648076],[1.043292,0.471853],[5.3165,0.404487]]}}];
const controls=[['upper','上部の幅',12,350,.1,'cm'],['middle','中部の幅',12,350,.1,'cm'],['diameter','下部の幅（口径）',20,350,.1,'cm'],['height','鐘身の高さ',20,420,.1,'cm'],['wall','縁の厚さ',1,300,1,'mm'],['bodyRatio','胴の厚さ',5,95,.05,'%'],['belly','下胴の増減',-75,150,1,'%'],['waistGauge','胴中央の厚み補正',-40,70,.1,'%'],['bowGauge','縁の上の厚み補正',-40,70,.1,'%'],['lipScale','縁の高さ',20,220,1,'%'],['returnPct','内側が厚くなる範囲',25,200,1,'%'],['roofRatio','笠の厚さ',10,125,.1,'%'],['crownPct','笠の高さ',4,15,.05,'%'],['loopPct','竜頭の高さ',6,36,.1,'%'],['skirt','裾の垂直部分',0,40,.05,'%'],['shoulder','肩の厚みの増減',-65,85,.5,'%'],['uneven','厚みのむら',0,85,.01,'%'],['castAngle','厚みのむらの向き',0,360,.1,'°']];
return {presets,controls,section,widthAt,thicknessAt,sideLength,lipHeight,stockSlice,headStock,basics,
 airColumn,stations,describe,contact,addMode,runModes,SR};
})();
