// A 16384-point radix-2 FFT in two groups of seven stages. Each
// workgroup handles a 128-point row or column with the original weights.
@group(0) @binding(1) var<storage,read> table:array<D>;
@group(0) @binding(2) var<storage,read> input:array<u32>;
@group(0) @binding(3) var<storage,read_write> field:array<vec4u>;
@group(0) @binding(4) var<storage,read_write> peaks:array<D>;
var<workgroup> tile:array<vec4u,128>;

fn windowed(row:u32,k:u32)->vec4u {
    let j=reverseBits(k)>>18u;
    let i=row*2400u+j;
    let w=table[j];
    return vec4u(times(w,lift(input[i])),times(w,lift(input[33280u+i])));
}
fn transform(t:u32,offset:u32,step:u32){
    for(var h=1u;h<128u;h*=2u){
        let ix=t%h;
        let a=t*2u-ix;
        let b=a+h;
        let r=(offset+step*ix)*(8192u/(h*step));
        let c=table[16384u+r];
        let s=table[24576u+r];
        workgroupBarrier();
        let u=tile[a];let v=tile[b];
        let x=plus(times(c,v.xy),neg(times(s,v.zw)));
        let y=plus(times(s,v.xy),times(c,v.zw));
        tile[a]=vec4u(plus(u.xy,x),plus(u.zw,y));
        tile[b]=vec4u(plus(u.xy,neg(x)),plus(u.zw,neg(y)));
    }
    workgroupBarrier();
}
@compute @workgroup_size(64)
fn rows(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) t:u32){
    let i=g.x*128u+t;
    tile[t]=windowed(g.y,i);
    tile[t+64u]=windowed(g.y,i+64u);
    transform(t,0u,1u);
    let k=g.y*16384u+t*128u+g.x;
    field[k]=tile[t];field[k+8192u]=tile[t+64u];
}
@compute @workgroup_size(64)
fn columns(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) t:u32){
    let i=g.y*16384u+g.x*128u+t;
    tile[t]=field[i];tile[t+64u]=field[i+64u];
    transform(t,g.x,128u);
    field[i]=tile[t];field[i+64u]=tile[t+64u];
}
fn spectrum(row:u32,k:u32)->vec4u{
    return field[row*16384u+(k%128u)*128u+k/128u];
}
@compute @workgroup_size(64)
fn bands(@builtin(global_invocation_id) g:vec3u){
    let j=g.x;
    if(j>=769u){return;}
    let width=1u<<(max(1u,j>>7u)-1u);
    let start=select((128u+(j%128u))*width,j,j<256u);
    let end=min(4097u,start+width);
    var peak=zero;
    for(var i=start;i<end;i++){
        let a=spectrum(g.y,i);
        let b=spectrum(g.y,(16384u-i)&16383u);
        let p=plus(plus(plus(times(a.xy,a.xy),times(a.zw,a.zw)),times(b.xy,b.xy)),times(b.zw,b.zw));
        peak=select(peak,p,less(peak,p));
    }
    peaks[g.y*769u+j]=peak;
}
