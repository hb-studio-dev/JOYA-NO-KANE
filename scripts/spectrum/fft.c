// Same 16,384-point Hann-windowed, complex stereo FFT as spectrumAnalyzer.
// Pre-pack twiddles by stage. Adjacent butterflies are independent, so
// vectorization does not change the order of additions in any bin.
#define N 16384
#define BINS 769
#define API(name) __attribute__((export_name(#name)))
typedef double pair __attribute__((vector_size(16)));
static double window[N], re[N], im[N], cosine[N], sine[N];
static unsigned short rev[N];
static double peaks[BINS];
static float left[192000+N], right[192000+N];
API(window) double *windowData(void){return window;}
API(reverse) unsigned short *indices(void){return rev;}
API(left) float *channelL(void){return left;}
API(right) float *channelR(void){return right;}
// The inputs in re/im are the reference JS sin/cos tables, calculated once.
API(init) void init(void){
    for(int h=1;h<N;h*=2){
        for(int j=0;j<h;j++){
            int index=j*(N/(2*h));
            cosine[h+j]=re[index];sine[h+j]=im[index];
        }
    }
}
API(cosine) double *real(void){return re;}
API(sine) double *imaginary(void){return im;}
API(fft) double *fft(int begin,int end){
    for(int j=0;j<N;j++){
        int i=begin+j,k=rev[j];
        re[k]=i<end?window[j]*left[i]:0;
        im[k]=i<end?window[j]*right[i]:0;
    }
    for(int j=0;j<N;j+=2){
        double a=cosine[1]*re[j+1]-sine[1]*im[j+1], b=sine[1]*re[j+1]+cosine[1]*im[j+1];
        re[j+1]=re[j]-a;im[j+1]=im[j]-b;re[j]+=a;im[j]+=b;
    }
    for(int h=2;h<N;h*=2){
        for(int base=0;base<N;base+=2*h){
            for(int j=base;j<base+h;j+=2){
                int k=j+h,t=h+j-base;
                pair c=*(pair*)(cosine+t),s=*(pair*)(sine+t);
                pair x=*(pair*)(re+k),y=*(pair*)(im+k);
                pair u=*(pair*)(re+j),v=*(pair*)(im+j);
                pair a=c*x-s*y,b=s*x+c*y;
                *(pair*)(re+k)=u-a; *(pair*)(im+k)=v-b;
                *(pair*)(re+j)=u+a; *(pair*)(im+j)=v+b;
            }
        }
    }
    for(int j=0,k=0;j<BINS;j++){
        int count=j<256?1:1<<((j>>7)-1);
        double peak=0;
        for(int i=0;i<count&&k<=4096;i++,k++){
            int m=(N-k)%N;
            double p=re[k]*re[k]+im[k]*im[k]+re[m]*re[m]+im[m]*im[m];
            if(!(p>=0))p=__builtin_inf();
            if(p>peak)peak=p;
        }
        peaks[j]=peak;
    }
    return peaks;
}
