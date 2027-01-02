// Orthographic surface of revolution. A small depth buffer keeps the inner wall,
// cut faces, casting details and suspension visible even without WebGL.
window.BellView=(()=>{
const M=BellPhysics,pi=Math.PI,tau=pi*2,{sin,cos,sqrt,abs,max,min,hypot}=Math;
const mix=(a,b,u)=>a+(b-a)*u,clamp=(v,a,b)=>min(b,max(a,v));
function sample(values,x){
 const t=clamp(x,0,values.length-1),i=Math.floor(t);
 return mix(values[i],values[min(values.length-1,i+1)],t-i);
}
function modeAt(values,h){
 if(!values)return h<.95?1:(1-h)*20;
 const a=M.stations;
 if(h<=a[0])return values[0];
 if(h>=a.at(-1))return values.at(-1)*clamp((1-h)/(1-a.at(-1)),0,1);
 let j=1;while(a[j]<h)j++;
 return mix(values[j-1],values[j],(h-a[j-1])/(a[j]-a[j-1]));
}
function geometry(p,cut,mode){
 const H=p.height*.01,R=p.diameter*.005,cap=H*p.crownPct*.01,run=M.sideLength(p);
 const loop=M.headStock(p,1),h=loop.h,wire=loop.wire;
 const verts=[],indices=[],count=cut?64:128,start=cut?32:0;
 const ring=(r,y,a)=>[r*sin(a),y,r*cos(a)];
 let seed=718;
 const random=()=>((seed=seed*16807%2147483647)/2147483647);
 function grid(nx,ny,fn,finish='outer',reverse=false,wrap=false){
  const first=verts.length,N=nx+1;
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++)verts.push(fn(i/nx,j/ny,i,j));
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   const k=first+j*N+i,v=verts[k];
   const l=verts[i?k-1:wrap?k+nx-1:k],r=verts[i<nx?k+1:wrap?k-nx+1:k];
   const t=verts[j?k-N:k],b=verts[j<ny?k+N:k];
   const a0=r[0]-l[0],a1=r[1]-l[1],a2=r[2]-l[2];
   const b0=b[0]-t[0],b1=b[1]-t[1],b2=b[2]-t[2];
   const x=a1*b2-b1*a2,y=a2*b0-b2*a0,z=a0*b1-b0*a1;
   const scale=(reverse?-1:1)/(hypot(x,y,z)||1);
   const angle=Math.atan2(v[0],v[2]),r0=hypot(v[0],v[2]);
   const amp=mode?modeAt(mode.shape,(H-v[1])/(H-cap))*cos(angle*mode.n):0;
   const taper=mode?amp*.098*min(r0,R):0;
   const patina=.065*sin(angle*7+v[1]*8)+.03*sin(angle*24-v[1]*3)+.08*(random()-.5);
   v.push(x*scale,y*scale,z*scale,finish,taper*sin(angle),taper*cos(angle),amp,patina);
   if(i<nx&&j<ny)indices.push(k,k+1,k+N,k+1,k+N+1,k+N);
  }
 }
 // Refine the exact quadratic elements used by the solver.
 const rows=M.section(p,p.wall<.07*p.height?2:1),skin=[];
 for(let j=0;j+2<rows.length;j+=2)for(let s=0;s<4;s++){
  const u=s/2-1;
  const [r,y,ir,iy]=rows[j].map((x,k)=>u*(u-1)*.5*x+(1-u*u)*rows[j+1][k]+u*(u+1)*.5*rows[j+2][k]);
  skin.push([r,y,clamp(ir,0,r),iy]);
 }
 skin.push(rows.at(-1));
 const zlast=skin.length-1;
 const inner=skin.map(([r,y,ir])=>y+1e-8<cap?null:M.stockSlice(p,clamp((y-cap)/run,0,1),r,r-ir,128));
 function node(j,i,inside){
  const [r,y,ir,iy]=skin[j],k=(i+start)%128;
  const radius=inside?r-(r-ir)*(inner[j]?.[k]??1):r;
  return ring(radius,inside?iy:y,tau*k/128);
 }
 for(const inside of [false,true])
  grid(count,zlast,(_,v,i,j)=>node(j,i,inside),inside?'inner':'outer',inside,!cut);
 grid(count,1,(_,v,i)=>node(zlast,i,v),'edge',false,!cut);
 if(cut)for(const side of [0,count])grid(1,zlast,(u,v,i,j)=>node(j,side,u),'section',side===count);
 const width=t=>M.widthAt(p,clamp(t,0,1))*.005;
 const band=min(.0001*p.wall,2*R/180),stud=min(.00018*p.upper,.018*run,.0007*p.wall);
 function turned(radius,profile,finish){
  grid(count,profile.length-1,(u,v,i,j)=>ring(radius+profile[j][0],profile[j][1],tau*(i+start)/128),finish,false,!cut);
 }
 // Bands and studs use reliefStock's spacing. Ornament contours are schematic.
 for(const t of [.02,.05,.35,.40,.54,.63,.66,.89,.94]){
  const w=t===.94?1.5*band:band;
  const points=[[-1.3,-.13],[-1,.38],[-.6,.89],[.44,1],[1,.42],[1.28,-.13]];
  turned(0,points.map(([dy,dr])=>[width(t+dy*w/run)+dr*w,cap+run*t+dy*w]),'ridge');
 }
 turned(0,[[R*.995,H-M.lipHeight(p)],[R+band*.88,H-M.lipHeight(p)*.86],[R+band,H-band*.7],[R,H]],'rim');
 for(let m=0;m<4;m++){
  if(cut&&(m===0||m===3))continue;
  for(let border of [.061,.939]){
   grid(6,28,(u,v)=>{
    const a=(m+border)*pi/2+(u-.5)*2.2*band/width(v);
    return ring(width(v)+band*(.9*sin(pi*u)-.15),cap+run*v,a);
   },'ridge');
  }
  for(let j=0;j<4;j++)for(let k=0;k<9;k++){
   const t=.09+.06*j,a=(m+.14+.09*k)*pi/2;
   const y=cap+run*t,r=width(t);
   grid(10,4,(u,v)=>{
    const d=(v-.5)*pi*.978,s=stud*cos(d),z=r+s*cos(u*tau)-.12*stud,x=s*sin(u*tau);
    return [z*sin(a)+x*cos(a),y+stud*sin(d),z*cos(a)-x*sin(a)];
   },'ridge',false,true);
  }
 }
 for(const a of cut?[pi]:[0,pi]){
  const lotus=min(R*.224,run*.10),t=.65;
  const profile=[[.001,3.8],[.23,3.4],[.35,2],[.6,1.8],[.76,.95],[.82,1.8],[.95,1.6],[1,-.25]];
  grid(80,profile.length-1,(u,v,i,j)=>{
   const [part,amt]=profile[j],theta=u*tau,d=lotus*part;
   const dy=d*sin(theta),x=d*cos(theta),r=width(t+dy/run);
   const z=sqrt(max(0,r*r-x*x))+band*(amt+(j===3?cos(12*theta)*.77:0));
   return [z*sin(a)+x*cos(a),cap+run*t+dy,z*cos(a)-x*sin(a)];
  },'ridge',true,true);
 }
 // Twin suspension hoops, a saddle, and their feet.
 for(let side of [-1,1]){
  grid(48,14,(u,v)=>{
   const a=u*tau,b=v*tau,r=.303*h+wire*cos(b);
   return [side*.247*h+r*cos(a),-.50*h+r*sin(a),wire*sin(b)];
  },'ridge',true,true);
 }
 grid(64,6,(u,v)=>[.74*h*sin(u*tau)*(.88+sin(pi*v)*.12),wire*(v*1.75-1.53),.28*h*cos(u*tau)*(.88+sin(pi*v)*.12)],'ridge',false,true);
 for(const side of [-1,1])grid(24,12,(u,v)=>{
  const phi=pi*(v-.5)*.996,r=cos(phi);
  return [side*.4*h+r*.22*h*sin(tau*u),-.185*h+.16*h*sin(phi),r*.149*h*cos(tau*u)];
 },'ridge',false,true);
 return {verts,indices:new Uint32Array(indices),R,cap,H,h,run,skin,rmax:max(...skin.map(v=>v[0]))};
}
// Gouraud shading with two studio lights, rim lighting and a brushed bronze patina.
function shade(v,nx,ny,nz,d,glow){
 const mat=v[6],ox=v[10],f=abs(nz),edge=1-min(1,f),key=max(0,-nx*.69-ny*.54+nz*.51),
  lobe=max(0,-.42*nx-.24*ny+.874*nz),rim=max(0,.86*nx-.3*ny+.41*nz);
 const spec=pow12(lobe)*(.48+.95*pow12(lobe)),spec2=pow12(rim);
 let r,g,b;
 if(mat==='section'){
  r=239;g=192;b=117;
 }else{
  const inner=mat==='inner',k=inner?.34:mat==='ridge'?1.19:mat==='rim'?.93:1;
  const t=(.34+key*.76+rim*.38+ox)*k;
  const s=(spec*81+spec2*90)*(inner?.18:1),e=edge*edge*(inner?.35:1);
  const a=mat==='ridge'?1:mat==='edge'?.78:0;
  r=(59+42*a)*t+s+e*76+ox*72;
  g=(91+12*a)*t+s*.86+e*98;
  b=(84-8*a)*t+s*.55+e*101-ox*26;
  if(glow){
   const amp=v[9]*d,w=abs(amp)*.84;
   r=mix(r,amp>0?65:249,w);g=mix(g,amp>0?219:152,w);b=mix(b,amp>0?199:75,w);
  }
 }
 return [r,g,b];
}
function pow12(a){const b=a*a*a;return b*b*b*b}
class Surface{
 constructor(){this.el=document.createElement('canvas');this.cx=this.el.getContext('2d')}
 init(w,h){
  if(w!==this.w||h!==this.h){
   this.el.width=this.w=w;this.el.height=this.h=h;
   this.im=this.cx.createImageData(w,h);
   this.z=new Float32Array(w*h);
   this.noise=new Float32Array(w*h);
   for(let i=0;i<w*h;i++)this.noise[i]=(Math.random()+Math.random()-1)*13;
  }else this.im.data.fill(0);
  this.z.fill(-1e6);
 }
 tri(a,b,c){
  const W=this.w,H=this.h,D=this.im.data,Z=this.z;
  const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],area=bx*cy-cx*by;
  if(abs(area)<.00001)return;
  const x0=max(0,Math.ceil(min(a[0],b[0],c[0]))),x1=min(W-1,Math.floor(max(a[0],b[0],c[0]))),
    y0=max(0,Math.ceil(min(a[1],b[1],c[1]))),y1=min(H-1,Math.floor(max(a[1],b[1],c[1])));
  if(x1<x0||y1<y0)return;
  const ux=cy/area,uy=-cx/area,vx=-by/area,vy=bx/area;
  for(let y=y0;y<=y1;y++){
   let u=(x0-a[0])*ux+(y-a[1])*uy,v=(x0-a[0])*vx+(y-a[1])*vy;
   for(let x=x0,i=x0+y*W;x<=x1;x++,i++,u+=ux,v+=vx){
    const w=1-u-v;
    if(u<-.00005||v<-.00005||w<-.00005)continue;
    const z=w*a[2]+u*b[2]+v*c[2];if(z<=Z[i])continue;
    Z[i]=z;
    const j=i*4,k=this.noise[i];
    D[j]=w*a[3]+u*b[3]+v*c[3]+k;
    D[j+1]=w*a[4]+u*b[4]+v*c[4]+k;
    D[j+2]=w*a[5]+u*b[5]+v*c[5]+k;
    D[j+3]=255;
   }
  }
 }
 draw(ctx,g,project,yaw,pitch,d,moving,glow){
  const res=moving?min(1,700/ctx.canvas.width):1;
  this.init(Math.round(ctx.canvas.width*res),Math.round(ctx.canvas.height*res));
  const Y=cos(yaw),S=sin(yaw),P=cos(pitch),T=sin(pitch);
  const points=g.verts.map(v=>{
    const [x,y,z]=project(v[0]+d*v[7],v[1],v[2]+d*v[8]);
    const nz=v[5]*Y-v[3]*S;
    const rgb=shade(v,v[3]*Y+v[5]*S,v[4]*P+T*nz,P*nz-v[4]*T,d,glow);
    return [x*res,y*res,z,...rgb];
  });
  const ids=g.indices;
  for(let i=0;i<ids.length;i+=3)this.tri(points[ids[i]],points[ids[i+1]],points[ids[i+2]]);
  this.cx.putImageData(this.im,0,0);ctx.drawImage(this.el,0,0,ctx.canvas.width,ctx.canvas.height);
 }
}

// Air pressure comes from the 32 finite volumes. Particle displacement follows
// the axial pressure gradient. The short paths outside the rim illustrate exit only.
function airLayer(c,g,p,air,i,t,project,unit){
 const mode=air.modes[i];if(!mode)return;
 const P=mode.P,peak=max(...P.map(abs))||1;
 const deriv=Array.from(P,(_,k)=>(P[max(0,k-1)]-P[min(P.length-1,k+1)])/(k?2:1));
 const diff=max(...deriv.map(abs))||1,ph=cos(t),d=P.length;
 const [cx,top]=project(0,air.roof,0),bottom=project(0,g.H,0)[1],floor=project(0,g.H+p.clearance/100,0)[1];
 const W=g.R*unit;
 c.save();
 c.textAlign='right';c.font='13px sans-serif';c.fillStyle='#aec5c9';c.fillText('床',cx-1.36*W,floor-6);c.fillStyle='#59747b';c.fillRect(cx-1.62*W,floor,W*3.24,1);
 for(let x=cx-1.58*W;x<cx+1.6*W;x+=9){c.beginPath();c.moveTo(x,floor+1);c.lineTo(x-4,floor+5);c.strokeStyle='#385057';c.stroke()}
 c.beginPath();
 for(const dir of [-1,1])for(const row of dir<0?g.skin:g.skin.slice().reverse()){
  const [x,y]=project(row[2]*dir,row[3],0);c.lineTo(x,y);
 }
 c.closePath();c.clip();
 const dz=air.dz*unit,grad=c.createLinearGradient(0,top,0,top+dz*d);
 P.forEach((v,j)=>{const q=v*ph/peak;grad.addColorStop((j+.5)/d,(q>0?'rgba(245,162,76,':'rgba(50,191,212,')+(.06+.58*abs(q))+')')});
 c.fillStyle=grad;c.fillRect(cx-W*1.8,top,3.6*W,bottom-top);
 for(let j=1;j<32;j++){
  const y=top+j*dz;
  c.fillStyle='#eefbfe1c'; c.fillRect(cx-W*1.8,y,3.6*W,1);
 }
 for(let j=0;j<25;j++){
  const y=top+(bottom-top)*(j+.6)/25,k=(y-top)/dz-.5;
  const disp=-sample(deriv,k)/diff*ph;
  for(let col=-6;col<=6;col++){
   const x=cx+col*.122*W,py=y+disp*min(15,.061*(bottom-top));
   c.beginPath();c.arc(x,py,max(1.2,W/96),0,tau);c.fillStyle='rgba(231,250,251,.78)';c.fill();
  }
 }
 function arrow(x,y,dx,dy){
  if(hypot(dx,dy)<1.4)return;
  c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx));
  const length=hypot(dx,dy);
  c.beginPath();c.moveTo(-length*.5,0);c.lineTo(length*.5,0);c.lineTo(length*.5-4,-3);
  c.moveTo(length*.5,0);c.lineTo(length*.5-4,3);c.lineWidth=1.7;c.strokeStyle='#ffffff';c.stroke();c.restore();
 }
 for(let j=1;j<=4;j++){
  const y=top+(bottom-top)*j/5;
  const delta=sin(t)*sample(deriv,(y-top)/dz-.5)/diff;
  for(const col of [-.32,.32])arrow(cx+W*col,y,0,delta*min(W*.25,(bottom-top)/5));
 }
 c.restore();
 const gap=floor-bottom,sign=Math.sign(P.at(-1));
 for(const s of [-1,1]){
  c.beginPath();c.moveTo(cx+s*W*.25,bottom);c.quadraticCurveTo(cx+s*W*.25,bottom+.62*gap,cx+s*1.33*W,bottom+.62*gap);
  c.strokeStyle='#abd6d452';c.setLineDash([3,5]);c.stroke();c.setLineDash([]);
  if(gap>9)arrow(cx+s*.95*W,bottom+.60*gap,s*W*.31*sin(t)*sign,0);
 }
}
function polar(c,W,H,mode,phase,dpr){
 const r=min(W*.097,H*.105,60*dpr),x=W-r-15*dpr,y=H-r-75*dpr;
 c.save();c.translate(x,y);c.lineWidth=dpr;c.setLineDash([3*dpr,4*dpr]);
 c.beginPath();c.arc(0,0,.78*r,0,tau);c.strokeStyle='#cde3d681';c.stroke();c.setLineDash([]);
 c.beginPath();for(let k=0;k<=160;k++){
  const a=k*tau/160,r0=r*(.78+.20*cos(phase)*cos(mode.n*a));
  c.lineTo(r0*sin(a),-r0*cos(a));
 }
 c.strokeStyle='#eac587';c.lineWidth=1.7*dpr;c.stroke();
 for(let i=0;i<mode.n*2;i++){
  const a=pi*(i+.5)/mode.n;
  c.beginPath();c.arc(.78*r*sin(a),-.78*r*cos(a),2.5*dpr,0,tau);c.fillStyle='#fff';c.fill();
 }
 c.restore();
}
return class{
 constructor(canvas){
  this.c=canvas.getContext('2d');this.surface=new Surface();this.reset();
 }
 reset(){this.zoom=1;this.yaw=-.42;this.pitch=-.16}
 update(p,cut,mode,basis){
  this.airCache=null;this.p=p;this.g=geometry(p,cut,mode);this.mode=mode;
  this.original=basis;this.cut=cut;
 }
 render({air,index,phase,active,fast,annotate}){
  const c=this.c,el=c.canvas,dpr=min(window.devicePixelRatio||1,1.75,1190/max(1,el.clientWidth));
  const W=Math.round(el.clientWidth*dpr),H=Math.round(el.clientHeight*dpr);
  if(!W||!H||!this.g)return;
  if(el.width!==W||el.height!==H){el.width=W;el.height=H}
  else c.clearRect(0,0,W,H);
  const {g,p,mode,cut,original}=this;
  const yaw=air?0:this.yaw,pitch=air?0:this.pitch;
  const A=cos(yaw),B=sin(yaw),C=cos(pitch),S=sin(pitch),gap=air?p.clearance*.01:0;
  const small=W/dpr<495;
  const full=g.H+g.h+gap;
  const ref=(original.height/100+M.headStock(original,1).h);
  // Project the axial bounds too, so the animation never goes behind the scrubber.
  const topPad=(small?50:45)*dpr,basePad=(air?79:mode?66:small?50:34)*dpr;
  const upper=min(-g.h*C-.25*g.h*abs(S),...g.skin.map(r=>r[1]*C-abs(S)*r[0]*1.1));
  const lower=(g.H+gap)*C+abs(S)*g.rmax*1.1;
  const fitH=H-topPad-basePad;
  const unit=min(fitH/max(lower-upper,air?full:ref*.93),W*(air?.30:mode?.296:.352)/g.rmax)*this.zoom;
  const origin=topPad+fitH/2-(upper+lower)*.5*unit;
  const center=mode?(small?.405:.432):.5;
  const project=(x,y,z)=>{
   const zd=z*A-x*B;
   return [W*center+unit*(x*A+z*B),origin+unit*(y*C+S*zd),C*zd-S*y];
  };
  const [x,y]=project(0,g.H,0);
  if(!air){
   c.save();c.translate(x,y+unit*g.R*(abs(S)+.064));c.scale(unit*g.rmax,unit*g.rmax*.132);
   const grad=c.createRadialGradient(0,0,0,0,0,1.45);grad.addColorStop(0,'#010809bd');grad.addColorStop(1,'#020c0d00');
   c.fillStyle=grad;c.fillRect(-1.5,-1.5,3,3);
   c.lineWidth=.006;c.strokeStyle='#a4c6b046';c.beginPath();c.arc(0,0,1.21,0,tau);c.stroke();
   c.restore();
  }
  // Pressure animates independently of the rigid cavity. Reuse its shaded shell.
  if(air&&this.airCache===W+'x'+H)c.drawImage(this.surface.el,0,0,W,H);
  else{
   this.surface.draw(c,g,project,yaw,pitch,cos(phase),fast&&!air,!!mode);
   this.airCache=air?W+'x'+H:null;
  }
  if(air)airLayer(c,g,p,air,index,phase,project,unit);
  if(mode)polar(c,W,H,mode,phase,dpr);
  if(!air&&!mode&&annotate&&this.zoom<=1.05){
   const {pos,label}=active;
   const Y=pos<0?g.h*pos:pos>1?g.H-.5*M.lipHeight(p):g.cap+g.run*pos;
   const R=pos<0?g.h*.39:M.widthAt(p,min(pos,1))/200;
   if(abs(pitch)>.71||cut&&abs(yaw)>.78)return;
   const [x,y]=cut?project(.972*R,Y,0):project(.86*R*cos(yaw)-.51*R*sin(yaw),Y,.86*R*sin(yaw)+.51*R*cos(yaw));
   const end=W-22*dpr,yy=clamp(y-19*dpr,76*dpr,H-67*dpr);
   c.font='500 '+12*dpr+'px sans-serif';
   const tw=c.measureText(label).width;
   c.beginPath();c.moveTo(x,y);c.lineTo(max(x+10*dpr,end-tw-18*dpr),yy);c.lineTo(end,yy);
   c.strokeStyle='#f1cc89bc';c.lineWidth=dpr;c.stroke();
   c.beginPath();c.arc(x,y,3*dpr,0,tau);c.fillStyle='#ffda91';c.fill();
   c.textAlign='right';c.shadowBlur=5;c.shadowColor='#001419';c.fillText(label,end,yy-6*dpr);c.shadowBlur=0;
  }
 }
};
})();
