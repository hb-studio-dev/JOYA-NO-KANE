// Stereo propagation for fixed listeners. The bell still moves. Distances,
// gains and air losses are computed in JS by Courtyard.paths / airFilter.
// Each delay line uses the same float storage as Courtyard.process.
#define API(name) __attribute__((export_name(#name)))
#define BLOCK 192000
#define STEP 128
#define RING 32768
#define MASK (RING-1)
#define ECHO 131072
static float input[5][BLOCK],output[2][BLOCK],ring[5][RING],echo[ECHO];
static int lengths[6],pos[6];
static double coeff[6],filters[4],path[BLOCK/STEP][26];

API(inputs) float *inputs(void){return input[0];}
API(outputs) float *outputs(void){return output[0];}
API(rings) float *rings(void){return ring[0];}
API(echoes) float *echoes(void){return echo;}
API(lengths) int *sizes(void){return lengths;}
API(positions) int *positions(void){return pos;}
API(feedback) double *feedback(void){return coeff;}
API(filters) double *states(void){return filters;}
API(paths) double *paths(void){return path[0];}

static inline double tap(const float *bus,double time){
    double start=__builtin_floor(time),f=time-start;
    int j=(int)start;
    return bus[j&MASK]*(1-f)+bus[(j+1)&MASK]*f;
}
// Only the first full block is eligible for parallel path sampling.
// Save both the exact ring history and the packed values for the GPU.
static double arrivals[BLOCK][3];
API(arrivals) double *arrivalBuffer(void){return arrivals[0];}
API(stage) void stage(void){
    for(int i=0;i<BLOCK;i++){
        int index=i&MASK;
        double dry=input[0][i],d=dry+input[1][i];
        ring[0][index]=dry;
        input[1][i]=ring[1][index]=dry+input[2][i];
        input[2][i]=ring[2][index]=d;
        input[3][i]=ring[3][index]=d+input[3][i];
        input[4][i]=ring[4][index]=d+input[4][i];
    }
}
// Mode 0 is the one-pass reference. Mode 1 measures propagation alone
// for the speed/accuracy test. Mode 2 consumes CPU or GPU arrivals.
API(field) void field(int base,int len,double cutoff,int mode){
    float *e[6];
    e[0]=echo;
    for(int j=1;j<6;j++)e[j]=e[j-1]+lengths[j-1];
    double lowM=filters[0],lowS=filters[1],lpL=filters[2],lpR=filters[3];
    for(int k=0;k<len;k+=STEP){
        int count=len-k<STEP?len-k:STEP;
        const double *u=path[k/STEP],*v=u+13;
        for(int i=k;i<k+count;i++){
            int n=base+i,index=n&MASK;
            double l,r,scatter;
            if(mode==2){
                l=arrivals[i][0];r=arrivals[i][1];scatter=arrivals[i][2];
            }else{
                double dry=input[0][i],d=dry+input[1][i];
                ring[0][index]=dry;ring[1][index]=dry+input[2][i];
                ring[2][index]=d;ring[3][index]=d+input[3][i];ring[4][index]=d+input[4][i];
                double f=(double)(i-k)/count;
                #define AT(j) ((1-f)*u[j]+f*v[j])
                double direct=tap(ring[0],n-AT(0))*AT(2);
                double ground=tap(ring[1],n-AT(1))*AT(3);
                double first=tap(ring[3],n-AT(4))*AT(6)+tap(ring[4],n-AT(5))*AT(7);
                double second=tap(ring[3],n-AT(8))*AT(10)+tap(ring[4],n-AT(9))*AT(11);
                l=direct+ground+first;r=direct+ground+second;
                scatter=tap(ring[2],n-AT(0))*AT(12);
                #undef AT
                if(mode==1){
                    arrivals[i][0]=l;arrivals[i][1]=r;arrivals[i][2]=scatter;
                    continue;
                }
            }
            double mid=e[0][pos[0]],side=e[1][pos[1]];
            e[0][pos[0]]=e[1][pos[1]]=scatter;
            for(int j=2;j<6;j+=2){
                double a=e[j][pos[j]]-coeff[j]*mid,b=e[j+1][pos[j+1]]-coeff[j+1]*side;
                e[j][pos[j]]=mid+coeff[j]*a;e[j+1][pos[j+1]]=side+coeff[j+1]*b;
                mid=a;side=b;
            }
            for(int j=0;j<6;j++)if(++pos[j]==lengths[j])pos[j]=0;
            lowM+=.63*(mid-lowM);lowS+=.63*(side-lowS);
            double common=.8*lowM,width=.6*lowS;
            lpL+=cutoff*(l+common+width-lpL);lpR+=cutoff*(r+common-width-lpR);
            output[0][i]=lpL;output[1][i]=lpR;
        }
    }
    filters[0]=lowM;filters[1]=lowS;filters[2]=lpL;filters[3]=lpR;
}
