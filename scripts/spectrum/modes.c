// The modal states use doubles. Each contribution rounds separately
// on the float bus, including between the three independent recurrences.
#define LANES 3
#define API(name) __attribute__((export_name(#name)))
typedef struct { double a,b,r,s,end; } Mode;
extern unsigned char __heap_base;
API(scratch) unsigned scratch(void){return (unsigned)&__heap_base;}
static void finish(Mode *q, float *out,int start){
    double a=q->a,b=q->b,r=q->r,s=q->s;
    for(int i=start,n=q->end;i<n;i++){ double c=r*b-s*a;out[i]+=c;a=b;b=c; }
    q->a=a;q->b=b;
}
API(bank) void bank(Mode *restrict p, float *restrict out,int n,int start){
   const int m=LANES;
   for(;n>=m;n-=m,p+=m){
     int stop=p[0].end;
     double a[m],b[m],r[m],s[m];
     #pragma clang loop unroll(full)
     for(int j=0;j<m;j++){
        if(p[j].end<stop)stop=p[j].end;
        a[j]=p[j].a;b[j]=p[j].b;r[j]=p[j].r;s[j]=p[j].s;
     }
     int i=start;
     #pragma clang loop unroll_count(2)
     for(;i<stop;i++){
        float sum=out[i];
        #pragma clang loop unroll(full)
        for(int j=0;j<m;j++){
          double v=r[j]*b[j]-s[j]*a[j];
          a[j]=b[j];b[j]=v;sum+=v;
        }
        out[i]=sum;
     }
     #pragma clang loop unroll(full)
     for(int j=0;j<m;j++){p[j].a=a[j];p[j].b=b[j];}
     for(int j=0;j<m;j++)if(p[j].end>i)finish(&p[j],out,i);
   }
   for(;n>0;n--,p++)finish(p,out,start);
}
