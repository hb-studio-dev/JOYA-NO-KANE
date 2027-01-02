// Each thread synthesizes one stereo sample before the all-pass echoes.
// Input buses have already been rounded to their Float32 ring values.
@group(0) @binding(1) var<storage,read> paths:array<D>;
@group(0) @binding(2) var<storage,read> bus:array<u32>;
@group(0) @binding(3) var<storage,read_write> arrivals:array<D>;
fn number(n:u32,shift:u32)->D {
    if(n==0u){return zero;}
    let z=countLeadingZeros(n);
    let v=n<<z;
    return D(v<<21u,((1054u-z-shift)<<20u)|((v>>11u)&0xfffffu));
}
fn tap(channel:u32,time:D,n:u32)->D {
    // The first block starts with empty delay rings. A request for
    // earlier data outside the ring is handled by the reference path.
    let negative=(time.y&sign)!=0u;
    let e=(time.y>>20u)&2047u;
    if(e>=1041u){atomicOr(&invalid,4u);return zero;}
    if(negative && e>=1023u){return zero;}
    let j=select(0u,((time.y&0xfffffu)|0x100000u)>>min(31u,1043u-e),e>=1023u);
    if(j>n || n-j>=32768u){atomicOr(&invalid,8u);return zero;}
    let k=channel*192000u+j;
    let a=lift(bus[k]);
    if(negative){return times(a,plus(time,one));}
    let f=plus(time,neg(number(j,0u)));
    let b=lift(bus[k+1u]);
    return plus(times(a,plus(one,neg(f))),times(b,f));
}
@compute @workgroup_size(64)
fn propagate(@builtin(global_invocation_id) tid:vec3u){
    let i=tid.x;
    let n=number(i,0u);
    let f=number(i%128u,7u);
    let u=plus(one,neg(f));
    let offset=(i/128u)*26u;
    var path:array<D,13>;
    for(var j=0u;j<13u;j++){
        path[j]=plus(times(u,paths[offset+j]),times(f,paths[offset+13u+j]));
    }
    let t=plus(n,neg(path[0]));
    let direct=times(tap(0u,t,i),path[2]);
    let ground=times(tap(1u,plus(n,neg(path[1])),i),path[3]);
    let sharedSum=plus(direct,ground);
    for(var ear=0u;ear<2u;ear++){
        let j=4u+ear*4u;
        let a=times(tap(3u,plus(n,neg(path[j])),i),path[j+2u]);
        let b=times(tap(4u,plus(n,neg(path[j+1u])),i),path[j+3u]);
        arrivals[i*3u+ear]=plus(sharedSum,plus(a,b));
    }
    arrivals[i*3u+2u]=times(tap(2u,t,i),path[12]);
}
