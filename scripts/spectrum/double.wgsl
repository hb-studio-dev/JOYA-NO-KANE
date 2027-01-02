// Binary64 is stored as two words, least significant word first.
// All arithmetic on the signal is integer, including round-to-nearest,
// ties-to-even after each operation. Fall back on exceptional exponents.
alias D = vec2u;
const zero = vec2u(0u);
const one = vec2u(0u,0x3ff00000u);
const sign = 0x80000000u;
@group(0) @binding(0) var<storage,read_write> invalid: atomic<u32>;

fn lift(x:u32) -> D {
    let e=(x>>23u)&255u;
    if(e==0u) {
        if((x<<1u)==0u){return zero;}
        let n=countLeadingZeros(x&0x7fffffu)-8u;
        return D((x<<n)<<29u, (x&sign)|((897u-n)<<20u)|(((x<<n)>>3u)&0xfffffu));
    }
    if(e==255u){atomicOr(&invalid,1u);}
    return D(x<<29u,(x&sign)|((e+896u)<<20u)|((x>>3u)&0xfffffu));
}
fn less(a:D,b:D)->bool {
    return a.y<b.y || (a.y==b.y && a.x<b.x);
}
fn neg(a:D)->D {return D(a.x,a.y^sign);}
fn sum(a:D,b:D)->D {
    let lo=a.x+b.x;
    return D(lo,a.y+b.y+u32(lo<a.x));
}
fn diff(a:D,b:D)->D {
    return D(a.x-b.x,a.y-b.y-u32(a.x<b.x));
}
// Leading bit at 55, then 52 fraction bits, guard, round, sticky.
fn pack(m:D,e:u32,s:u32)->D {
    if(e==0u || e>=2046u){atomicOr(&invalid,2u);}
    let frac=D((m.x>>3u)|(m.y<<29u), (m.y>>3u)+((e-1u)<<20u)+s);
    return sum(frac,D(u32((m.x&7u)+((m.x>>3u)&1u)>4u),0u));
}
fn align(m:D,d:u32)->D {
    if(d==0u){return m;}
    if(d<32u){
        let n=32u-d;
        return D((m.x>>d)|(m.y<<n)|u32((m.x<<n)!=0u),m.y>>d);
    }
    if(d==32u){return D(m.y|u32(m.x!=0u),0u);}
    return D((m.y>>(d-32u))|u32((m.x|(m.y<<(64u-d)))!=0u),0u);
}
fn sig(a:D)->D {
    return D(a.x<<3u,((a.y&0xfffffu)<<3u)|0x800000u|(a.x>>29u));
}
fn plus(x:D,y:D)->D {
    let swap=less(D(x.x,x.y&0x7fffffffu),D(y.x,y.y&0x7fffffffu));
    let a=select(x,y,swap);
    let b=select(y,x,swap);
    var e=(a.y>>20u)&2047u;
    let small=(b.y>>20u)&2047u;
    if(small==0u || e-small>54u){return a;}
    let u=sig(a);
    let v=align(sig(b),e-small);
    var m=D(0u);
    if(((a.y^b.y)&sign)==0u){
        m=sum(u,v);
        if(m.y>=0x1000000u){m=align(m,1u);e++;}
    }else{
        m=diff(u,v);
        if((m.x|m.y)==0u){return zero;}
        let d=select(countLeadingZeros(m.y),32u+countLeadingZeros(m.x),m.y==0u)-8u;
        if(d>=32u){m=D(0u,m.x<<(d-32u));}
        else if(d!=0u){m=D(m.x<<d,(m.y<<d)|(m.x>>(32u-d)));}
        e-=d;
    }
    return pack(m,e,a.y&sign);
}
// Four base-2^14 digits keep each convolution coefficient below 2^30.
fn digits(a:D)->vec4u {
    return vec4u(a.x&16383u,(a.x>>14u)&16383u,((a.x>>28u)|(a.y<<4u))&16383u,
                 ((a.y>>10u)&1023u)|1024u);
}
fn times(x:D,y:D)->D {
    let ex=(x.y>>20u)&2047u;
    let ey=(y.y>>20u)&2047u;
    if(ex==0u || ey==0u){return zero;}
    let a=digits(x);
    let b=digits(y);
    let w0=a.x*b.x;
    let w1=(w0>>14u)+a.x*b.y+a.y*b.x;
    let w2=(w1>>14u)+a.x*b.z+a.y*b.y+a.z*b.x;
    let w3=(w2>>14u)+a.x*b.w+a.y*b.z+a.z*b.y+a.w*b.x;
    let w4=(w3>>14u)+a.y*b.w+a.z*b.z+a.w*b.y;
    let w5=(w4>>14u)+a.z*b.w+a.w*b.z;
    let w6=(w5>>14u)+a.w*b.w;
    let high=w6>>21u;
    let d=7u+high;
    let sticky=((w0|w1|w2)&16383u)|(w3&((1u<<d)-1u));
    let lo=((w3&16383u)>>d)|((w4&16383u)<<(14u-d))|((w5&16383u)<<(28u-d))|u32(sticky!=0u);
    let hi=((w5&16383u)>>(4u+d))|(w6<<(10u-d));
    return pack(D(lo,hi),ex+ey+high-1023u,(x.y^y.y)&sign);
}
