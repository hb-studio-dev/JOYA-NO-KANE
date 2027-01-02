// Linked look-ahead and BS.1770 metering for a single 4 s, 48 kHz block.
// Gain iteration and the predicted tail stay in the common JS renderer.
#define API(name) __attribute__((export_name(#name)))
#define BLOCK 192000
#define HOP 4800
#define DELAY 240
typedef double pair __attribute__((vector_size(16)));
static float left[BLOCK], right[BLOCK], previewL[BLOCK], previewR[BLOCK];
static double power[BLOCK/HOP];
API(left) float *channelL(void){return left;}
API(right) float *channelR(void){return right;}
API(previewL) float *forecastL(void){return previewL;}
API(previewR) float *forecastR(void){return previewR;}
static inline double min(double a, double b){return a<b?a:b;}
// Trial runs of the limiter start from a clean state. The actual output
// uses the original stateful PeakGuard across successive blocks.
API(meter) double *meter(int trial,double scale,double speed,double limit){
    float delayL[DELAY],delayR[DELAY];
    double gains[DELAY], current=1,previous=1,release=1,sum=DELAY;
    int i=0;
    pair s={0},t={0},u={0},v={0};
    for(int j=0;j<BLOCK/HOP;j++){
        pair energy={0};
        for(int k=j*HOP;k<(j+1)*HOP;k++){
            float l=left[k],r=right[k];
            if(trial){
                double a=l*scale,b=r*scale;
                double x=__builtin_fabs(a),y=__builtin_fabs(b),peak=x>y?x:y;
                if(peak>limit)current=min(current,limit/peak);
                release=min(min(current,previous),release+(1-release)*speed);
                sum+=release-(k<DELAY?1:gains[i]);gains[i]=release;
                double gain=sum/DELAY;
                l=k<DELAY?0:delayL[i]*gain;r=k<DELAY?0:delayR[i]*gain;
                delayL[i]=a;delayR[i]=b;
                if(++i==DELAY){previous=current;current=1;i=0;}
            }
            pair sample={l,r};
            pair a=1.53512485958697*sample+s;
            s=-2.69169618940638*sample+1.69065929318241*a+t;
            t=1.19839281085285*sample-.73248077421585*a;
            pair b=a+u;
            u=-2.0*a+1.99004745483398*b+v;
            v=a-.99007225036621*b;
            if(!trial){previewL[k]=b[0];previewR[k]=b[1];}
            energy+=b*b;
        }
        power[j]=energy[0]/HOP+energy[1]/HOP;
    }
    return power;
}
