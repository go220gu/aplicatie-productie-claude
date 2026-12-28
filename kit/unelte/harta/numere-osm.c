// f <mod n|w> <lungime interval> <prefix> [noduri.bin] < flux
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <zlib.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <fcntl.h>
#include <arpa/inet.h>
typedef uint8_t u8; typedef struct{const u8*p,*e;}B; typedef struct{int64_t id;int32_t x,y;}N;
static inline uint64_t V(B*b){uint64_t r=0;int s=0;while(b->p<b->e){u8 c=*b->p++;r|=(uint64_t)(c&127)<<s;if(!(c&128))break;s+=7;}return r;}
static inline int64_t Z(B*b){uint64_t v=V(b);return (int64_t)(v>>1)^-(int64_t)(v&1);}
static int F(B*b,int*f,uint64_t*v,B*s){if(b->p>=b->e)return 0;uint64_t k=V(b);*f=k>>3;switch(k&7){case 0:*v=V(b);break;case 2:{uint64_t n=V(b);if(n>(uint64_t)(b->e-b->p))n=b->e-b->p;s->p=b->p;s->e=b->p+n;b->p+=n;break;}case 1:b->p+=8;break;case 5:b->p+=4;break;default:return 0;}return 1;}
static B st[1<<20];static int ns;static FILE*fn,*fa;static N*T;static size_t nT;static const char*K[]={"addr:housenumber","addr:street","addr:city","addr:place","addr:postcode"};static int ki[5];
#define X0 202000000
#define X1 298000000
#define Y0 435500000
#define Y1 483000000
static long cn,cw,ca;
static void S_(int i){if(i>=0&&i<ns)for(const u8*q=st[i].p;q<st[i].e;q++)fputc(*q=='\t'||*q=='\n'||*q=='\r'?' ':*q,fa);}
static void scrie(char t,int64_t id,int x,int y,int*v){fprintf(fa,"%c%lld\t%.7f\t%.7f",t,(long long)id,x/1e7,y/1e7);for(int i=0;i<5;i++){fputc('\t',fa);if(v[i]>=0)S_(v[i]);}fputc('\n',fa);ca++;}
static void bloc(const u8*d,size_t n,char mod){B b={d,d+n},s,g[64];int f,ng=0;uint64_t v;int64_t gr=100,la=0,lo=0;ns=0;for(int i=0;i<5;i++)ki[i]=-1;
 while(F(&b,&f,&v,&s)){if(f==1){B q=s,r;while(F(&q,&f,&v,&r))if(f==1&&ns<(1<<20)){for(int i=0;i<5;i++)if((size_t)(r.e-r.p)==strlen(K[i])&&!memcmp(r.p,K[i],r.e-r.p))ki[i]=ns;st[ns++]=r;}}else if(f==2&&ng<64)g[ng++]=s;else if(f==17)gr=v;else if(f==19)la=v;else if(f==20)lo=v;}
 for(int i=0;i<ng;i++){B q=g[i];while(F(&q,&f,&v,&s)){
  if(f==2&&mod=='n'){B I={0},A={0},O={0},T_={0},r;while(F(&s,&f,&v,&r)){if(f==1)I=r;else if(f==8)A=r;else if(f==9)O=r;else if(f==10)T_=r;}int64_t id=0,a=0,o=0;
   while(I.p<I.e){id+=Z(&I);a+=Z(&A);o+=Z(&O);cn++;int64_t y=(la+gr*a)/100,x=(lo+gr*o)/100;int in=x>=X0&&x<=X1&&y>=Y0&&y<=Y1,t[5]={-1,-1,-1,-1,-1};if(in){N w={id,x,y};fwrite(&w,16,1,fn);}
    if(T_.p<T_.e)for(;;){int k=V(&T_);if(!k)break;int l=V(&T_);if(in)for(int j=0;j<5;j++)if(k==ki[j])t[j]=l;}
    if(in&&t[0]>=0)scrie('n',id,x,y,t);}}
  else if(f==3&&mod=='w'){cw++;if(ki[0]<0)continue;B Kk={0},Vv={0},R={0},r;int64_t id=0;while(F(&s,&f,&v,&r)){if(f==1)id=v;else if(f==2)Kk=r;else if(f==3)Vv=r;else if(f==8)R=r;}int t[5]={-1,-1,-1,-1,-1};while(Kk.p<Kk.e){int k=V(&Kk),l=V(&Vv);for(int j=0;j<5;j++)if(k==ki[j])t[j]=l;}if(t[0]<0)continue;
   int64_t ref=0;double sx=0,sy=0;int m=0,first=1;int64_t f0=0;while(R.p<R.e){ref+=Z(&R);if(first){f0=ref;first=0;}else if(ref==f0)break;size_t a=0,z=nT;while(a<z){size_t c=(a+z)/2;if(T[c].id<ref)a=c+1;else z=c;}if(a<nT&&T[a].id==ref){sx+=T[a].x;sy+=T[a].y;m++;}else if(!m)break;}if(m)scrie('w',id,(int)(sx/m),(int)(sy/m),t);}
 }}}
static u8*buf;static size_t cap=64<<20,av,off;static int plin(size_t n){while(av-off<n){if(off>32<<20){memmove(buf,buf+off,av-off);av-=off;off=0;}size_t r=fread(buf+av,1,cap-av>1<<20?1<<20:cap-av,stdin);if(!r)return 0;av+=r;}return 1;}
int main(int c,char**a){char m=a[1][0];int64_t L=atoll(a[2]),poz=0;char p[500];sprintf(p,"%s.n",a[3]);if(m=='n')fn=fopen(p,"wb");sprintf(p,"%s.%s",a[3],m=='n'?"na":"wa");fa=fopen(p,"wb");
 if(m=='w'){int h=open(a[4],O_RDONLY);struct stat q;fstat(h,&q);T=mmap(0,q.st_size,PROT_READ,MAP_SHARED,h,0);nT=q.st_size/16;}
 buf=malloc(cap);u8*z=malloc(40<<20);int sync=0;long blk=0,err=0;
 for(;;){if(!sync){for(;;){if(!plin(20))goto gata;if(!memcmp(buf+off+4,"\x0a\x07OSMData\x18",10)&&!buf[off]&&!buf[off+1])break;off++;poz++;}sync=1;}
  if(poz>=L)break;if(!plin(4))break;uint32_t h=ntohl(*(uint32_t*)(buf+off));if(h>65536){err++;break;}if(!plin(4+h))break;B q={buf+off+4,buf+off+4+h},s;int f;uint64_t v=0,ds=0;while(F(&q,&f,&v,&s))if(f==3)ds=v;if(!plin(4+h+ds)){err++;break;}
  B d={buf+off+4+h,buf+off+4+h+ds};uint64_t rs=0;B zz={0};int zf=0;while(F(&d,&f,&v,&s)){if(f==2)rs=v;else if(f==3)zz=s,zf=3;else if(f==1||f>3)zf=f;}
  if(zf==3){uLongf o=40<<20;if(uncompress(z,&o,zz.p,zz.e-zz.p)==Z_OK)bloc(z,o,m),blk++;else err++;}else err++;
  off+=4+h+ds;poz+=4+h+ds;}
 gata:if(fn)fclose(fn);fclose(fa);printf("%s blocuri=%ld noduri=%ld cai=%ld adrese=%ld erori=%ld poz=%lld\n",a[3],blk,cn,cw,ca,err,(long long)poz);return err||poz<L?1:0;}
