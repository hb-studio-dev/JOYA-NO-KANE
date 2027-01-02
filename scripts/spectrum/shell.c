// Mirrors assemble() and modesOf() in index.html. Prepacked quadrature
// records are shared by the angular orders of exactly one cross-section.
// Each row stores its diagonal and the same half-band on either side.
#define API(name) __attribute__((export_name(#name)))
extern unsigned char __heap_base;
API(scratch) unsigned scratch(void){return (unsigned)&__heap_base;}

typedef struct { double id, div, rr, tt, zz, rt, rz, tz, shape; } Strain;
API(assemble) void assemble(const double *data, int count, int stride, int n,
                            double lambda, double mu, double rho, double angle,
                            double *K, double *M, double *zone){
    Strain cells[27];
    for(int point=0;point<count;point++){
        int nodes=*data++,k=0;
        double vol=*data++ * angle;
        double stiff=*data++;
        for(int j=0;j<nodes;j++){
            double id=*data++,b=*data++,R=*data++,Z=*data++,u=*data++;
            cells[k++]=(Strain){id,R+u,R,u,0,-n*u,Z,0,b};
            if(n)cells[k++]=(Strain){id+1,n*u,0,n*u,0,R-u,0,Z,b};
            cells[k++]=(Strain){id+2,Z,0,0,Z,0,R,-n*u,b};
        }
        for(int i=0;i<k;i++){
            const Strain a=cells[i];
            int ia=a.id;
            for(int j=0;j<=i;j++){
                const Strain b=cells[j];
                int ib=b.id;
                double kij=vol*(lambda*a.div*b.div+mu*(2*(a.rr*b.rr+a.tt*b.tt+a.zz*b.zz)
                            +a.rt*b.rt+a.rz*b.rz+a.tz*b.tz));
                K[ia*stride+ib]+=kij*stiff;
                if(stiff<1)zone[ia*27+ia-ib]+=kij*stiff*(1-stiff);
                if((ia-ib)%3==0){
                    double mass=rho*vol*a.shape*b.shape;
                    M[ia*stride+ib]+=mass;
                    if(i!=j)M[ib*stride+ia]+=mass;
                }
            }
        }
    }
}

static double dot(const double *a,const double *b,int n){
    double s=0;
    for(int i=0;i<n;i++)s+=a[i]*b[i];
    return s;
}

// Banded Cholesky followed by Lanczos with two reorthogonalization
// passes. Preserve reduction order and signal a non-positive pivot so
// the caller can retry with the usual shift. JS diagonalizes T.
API(project) double project(double *K,const double *M,int N,int band,int m,
                           double *Q,double *T,double *x,double beta){
    int stride=band*2;
    for(int i=0;i<N;i++){
        int low=i>band?i-band:0;
        for(int j=low;j<=i;j++){
            double v=K[i*stride+j];
            for(int k=low;k<j;k++)v-=K[i*stride+k]*K[j*stride+k];
            if(j==i&&!(v>0))return -1;
            K[i*stride+j]=i==j?__builtin_sqrt(v):v/K[j*stride+j];
        }
    }
    for(int k=0;k<m;k++){
        if(k)T[(k-1)*m+k]=T[k*m+k-1]=beta;
        double *a=Q+k*N,*v=a+N;
        for(int i=0;i<N;i++)a[i]/=beta;
        for(int i=N-1;i>=0;i--){
            double y=a[i];
            int high=i+band+1<N?i+band+1:N;
            for(int j=i+1;j<high;j++)y-=K[j*stride+i]*x[j];
            x[i]=y/K[i*stride+i];
        }
        for(int i=0;i<N;i++){
            int low=i>band?i-band:0,high=i+band+1<N?i+band+1:N;
            double y=0;
            for(int j=low+(i-low)%3;j<high;j+=3)y+=M[i*stride+j]*x[j];
            for(int j=low;j<i;j++)y-=K[i*stride+j]*v[j];
            v[i]=y/K[i*stride+i];
        }
        T[k*m+k]=dot(v,a,N);
        for(int pass=0;pass<2;pass++){
            for(int j=0;j<=k;j++){
                double *q=Q+j*N,t=dot(q,v,N);
                for(int i=0;i<N;i++)v[i]-=t*q[i];
            }
        }
        beta=__builtin_sqrt(dot(v,v,N));
    }
    return beta;
}
