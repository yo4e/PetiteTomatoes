// Petite Tomatoes 02 • a ring of Alpine peaks and a sunlit cloud sea
// The output is an equirectangular upper hemisphere. Azimuth increases
// to the right, origin at image center. The final row meets the horizon.
// This offline baker does not need any source textures.
// Build: g++ -O3 -ffast-math -fopenmp -std=c++17 sky.cpp -o sky
// Run: ./sky 8192 > alps.ppm
// Filter: convert alps.ppm -resize 6144x -quality 79 -define webp:method=6 sky.webp
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>
using namespace std;

constexpr float pi=3.1415926535897932f, tau=2*pi, deg=pi/180.f;
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.f,1.f);}
float sm(float t){return t*t*(3-2*t);}
float ramp(float a,float b,float x){return sm(sat((x-a)/(b-a)));}
struct V{
  float x,y,z;
  V(float a=0):x(a),y(a),z(a){}
  V(float a,float b,float c):x(a),y(b),z(c){}
  V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
  V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
  V operator*(V b)const{return {x*b.x,y*b.y,z*b.z};}
  V operator*(float a)const{return {x*a,y*a,z*a};}
};
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
V unit(V a){return a*(1/sqrt(dot(a,a)));}
V ray(float az,float el){return V(sin(az)*cos(el),sin(el),cos(az)*cos(el));}
const V sun=ray(34*deg,26*deg);
template<class T>T blend(T a,T b,float x){return a+(b-a)*x;}
uint32_t scramble(uint32_t x){
  x= (x^(x>>16))*0x7feb352dU;
  x= (x^(x>>15))*0x846ca68bU;
  return x^(x>>16);
}
float jitter(uint32_t x){return (scramble(x)>>8)*0x1p-24f;}
float randomField[128*128*128];
inline float lookup(int i,int j,int k=0){
  return randomField[(i&127)+128*(j&127)+16384*(k&127)];
}
inline float layer(int i,int j,int k,float u,float v){
  return blend(blend(lookup(i,j,k),lookup(i+1,j,k),u),blend(lookup(i,j+1,k),lookup(i+1,j+1,k),u),v);
}
float noise(float x,float y){
  int i=floor(x),j=floor(y);
  return layer(i,j,0,sm(x-i),sm(y-j));
}
float noise(V p){
  int i=floor(p.x),j=floor(p.y),k=floor(p.z);
  float u=sm(p.x-i),v=sm(p.y-j);
  return blend(layer(i,j,k,u,v),layer(i,j,k+1,u,v),sm(p.z-k));
}
float rough(float x,float z,int n,float g=.52f){
  float v=0,amp=1;
  for(int i=0;i<n;i++){
    v+=noise(x,z)*amp; amp*=g;
    float t=x; x=1.84f*x+.83f*z;z=1.84f*z-.83f*t;
  }
  return v;
}
// Specify the skyline in degrees. Distances also shape the faces turned
// toward the light. Match the endpoints to close the ring.
struct Peak{float yaw,h,dist;};
constexpr Peak range[]={
 {-180,13,1.14},{-165,18,1.09},{-150,12,1.2},{-134,20,1.18},{-115,11,1.07},
 {-98,12,1.21},{-80,16,.96},{-72,13.5,1.1},{-61,20,1.16},{-50,13,1.14},
 {-38,18,1.10},{-29,12.7,1.16},{-21,15,1.04},{-14,17.1,1.07},{-8.3,22.3,1.084},
 {-5.6,19.8,1.139},{1,16.7,1.16},{10,11.3,1.13},{13.4,11.9,1.08},
 {19,16.2,1.04},{22.4,19.3,1.06},{28,15,1.12},{35,13,1.11},
 {48,19.6,1.12},{58,17,1.19},{73,11,1.02},{89,15.8,1.09},{100,16,1.15},
 {110,12,1.2},{122,19,1.11},{127,17,1.13},{140,16,1.08},{156,20,1.17},{164,16,1.08},{180,13,1.14}};
float stepAngle;
int W,H,R;
vector<float> relief;
float distAt(int r){return .165f*exp(r*stepAngle);}
float get(int i,int r){
  return relief[clamp(r,0,R-1)*W+((i+W)%W)];
}
// A logarithmic radial coordinate makes adjacent samples about as far
// apart as adjacent panorama rays, even on the closest forested slopes.
void column(int i){
  float angle=(float(i)+.5f)*stepAngle-pi;
  float u=sin(angle), v=cos(angle), a=angle/deg;
  int j=0;while(range[j+1].yaw<a)j++;
  auto p=range[j],q=range[j+1];
  float t=(a-p.yaw)/(q.yaw-p.yaw);
  float h=blend(p.h,q.h,t), d=blend(p.dist,q.dist,sm(t));
  float base=d*tan(h*deg);
  float crest=d+.028f*rough(8*u,8*v,3);
  float ridge2=.665f+.06f*rough(6*u,6*v,3);
  float ridge1=.326f+.022f*rough(4*u,4*v,3);
  float mid=ridge2*(.142f+.047f*rough(4*u,4*v,3)+.031f*sin(angle*16));
  float near=ridge1*(.076f+.031f*rough(4*u,4*v,3)+.024f*cos(angle*11));
  for(int r=0;r<R;r++){
    float z=distAt(r),x=z*u,y=z*v;
    float m=base-(crest-z)*(z<crest?.956f:-.78f);
    float n=mid-.49f*abs(ridge2-z);
    float b=near-.373f*abs(ridge1-z);
    m=max(m,max(n,b));
    if(m<-.08f){relief[r*W+i]=-.1f;continue;}
    float s=ramp(.2f,1.05f,z);
    float foot=ramp(.024f,.17f,crest-z);
    float swell=rough(6*x,7*y,4);
    m+=.063f*foot*swell*s*s;
    m+=.016f*rough(13*x+53,15*y+2,4)*(1-s);
    float X=x+.011f*rough(x*17,y*15,3);
    float Z=y+.006f*rough(x*25,y*25,3);
    float ridges=0,amp=.038f+.013f*foot;
    X*=13;Z*=9;
    for(int l=0;l<8;l++){
      float t=noise(X,Z);
      ridges+=amp*(.39f-abs(t));
      amp*=.46f;
      float f=X;X=1.94f*X-.65f*Z;Z=.65f*f+1.94f*Z;
    }
    float erosion=rough(x*48,y*29,5);
    float fine=rough(x*384,y*271,4);
    m+=(.106f+.894f*s)*(ridges+.0055f*erosion+.00055f*fine);
    m+=.00035f*rough(x*315,y*234,3);
    relief[r*W+i]=m;
  }
}
// Warp the lower slopes laterally to suggest branching ridges and gullies.
void sweep(int r){
  float z=distAt(r);
  if(z<.505f||z>1.16f)return;
  float strength=.036f*ramp(1.16f,.875f,z)*ramp(.505f,.765f,z);
  vector<float> ring(W);
  for(int i=0;i<W;i++){
    float az=(i+.5f)*stepAngle-pi;
    float offset=strength*rough(sin(az)*z*9,cos(az)*z*10,4,.43f);
    float j=i+offset/stepAngle;
    int k=floor(j);
    ring[i]=blend(get(k,r),get(k+1,r),j-k);
  }
  copy(ring.begin(),ring.end(),relief.begin()+r*W);
}
float visibility(int i,int r,float a,float b,float y){
  // A ray cast up the valley toward the low sun, in log-polar coordinates.
  float res=1;
  for(float s=1.6f;s<.52f/stepAngle;s=s*1.18f+1){
    float len=s*stepAngle;
    float lateral=a*len;
    float radial=1+b*len;
    float ii=i+atan2(lateral,radial)/stepAngle;
    float jj=r+log(sq(lateral)+sq(radial))*(.5f/stepAngle);
    if(jj>R-2)break;
    float slope=(y+len*.4877f*distAt(r)-get(round(ii),round(jj)))/(len*distAt(r));
    res=min(res,ramp(-.045f,.063f,slope+.03f/s));
    if(res<.001f)return 0;
  }
  return res;
}
V shade(int i,int r,float a,float b,float z,float y,V dir,float h){
  float da=z*stepAngle;
  float dx=(get(i+1,r)-get(i-1,r))/(2*da);
  float dz=(get(i,r+1)-get(i,r-1))/(2*da);
  float steep=sqrt(dx*dx+dz*dz);
  float x=dir.x*z,w=dir.z*z;
  float light=max(0.f,(.4384f-.8988f*(a*dx+b*dz))/sqrt(1+steep*steep));
  float mask=light>.015f?visibility(i,r,a,b,y):0;
  float occl=0;
  for(int l=2;l<=48;l*=3){
    float avg=(get(i+l,r)+get(i-l,r)+get(i,r+l)+get(i,r-l))*.25f;
    occl+=clamp((y-avg)/(da*l),-.36f,.36f)*.20f;
  }
  float faults=rough(x*83+w*23,w*116+y*67,4);
  float grain=rough(x*217-y*144,w*169+y*48,4);
  float strata=.27f*rough(x*151+w*138,y*405+x*84+w*47+2*grain,4)+.41f*faults+.53f*grain;
  float contrast=.5f+.5f*strata;
  float snowline=.244f+.033f*rough(9*x,9*w,4)+.019f*faults;
  float slope=steep+.09f*strata;
  float snow=ramp(.32f,-.22f,slope-1.23f-9.f*(y-snowline))*ramp(-.025f,.038f,y-snowline);
  float sunlit=sqrt(light)*mask;
  float cliff=ramp(.86f,1.52f,steep+.33f*strata)*ramp(.23f,.72f,z);
  float tree=jitter(1235737u*i+r);
  float pine=.72f+.24f*rough(56*x,50*w,4)+.55f*tree+.09f*grain;
  V forest=V(24,44,32)*pine;
  occl*=1.58f;
  V grass=V(67,72,41);
  V stone=V(79,78,83)+V(50,46,45)*(contrast-.5f);
  V meadows=blend(forest,grass,ramp(.068f,.14f,y));
  V ground=blend(meadows,stone,max(cliff,ramp(.107f,.184f,y)));
  V sunColor=V(1.52f,1.30f,.86f)*ground;
  V rgb=(ground*V(.53f,.63f,.79f)+sunColor*sunlit)*(1+occl);
  V ice=V(166,189,216)*(1+occl*.6f)+V(137,93,57)*sunlit;
  rgb=blend(rgb,ice,snow);
  // Skylight in the valley. Dawn haze is deeper at the foot of the cliffs.
  float glint=dot(sun,ray(atan2(dir.x,dir.z),h));
  float haze=1-exp(-(.39f+1.2f*exp(-h*8))*z);
  float dawn=exp(-max(0.f,1-glint)*12);
  V air=blend(V(143,180,212),V(255,227,191),.65f*dawn);
  float veil=ramp(.27f,.025f,h)*dawn;
  rgb=blend(rgb,air,sat(haze+veil*.14f)*ramp(.063f,.436f,z));
  return rgb+V(47,33,15)*dawn;
}

// Density in the stratified cumulus layer. The light march uses fewer
// noise octaves than the camera march, for softer self-shadowing.
float billow(V p,int octaves){
  float v=noise(p)+.47f*noise(p*2.08f);
  if(v<-.54f)return 0;
  float height=p.y-4.25f;
  float q=v-.47f-.83f*sq(height);
  if(q<-.45f)return 0;
  p=p*4.15f;
  float amp=.29f;
  for(int j=0;j<octaves;j++){
    q+=amp*noise(p);
    p=p*2.06f+V(-6,4,9);
    amp*=.55f;
  }
  return ramp(-.06f,.3f,q);
}
V atmosphere(V v,float random){
  float angle=max(.0f,1-dot(v,sun));
  float above=max(0.f,v.y);
  V zenith=V(52,109,169),horizon=V(180,214,237);
  V sky=blend(zenith,horizon,exp(-4.6f*above));
  sky=sky+V(53,41,22)*exp(-angle*5)+V(69,45,25)*exp(-angle*33);
  V p=v*(1/(v.y+.018f));
  float cirrus=rough(p.z*2.9f+.25f*p.x,p.x*11+rough(p.z*2,p.x*3,3),6,.58f);
  float wisps=ramp(.27f,1.4f,cirrus)*ramp(.12f,.38f,v.y);
  sky=blend(sky,V(255,249,239),.22f*wisps);
  V cloud;
  float trans=1;
  float tmin=3.05f/max(.1f,v.y),tmax=5.65f/max(.1f,v.y);
  float ds=.052f+.003f*tmin;
  float edge=exp(-angle*14);
  for(float t=tmin+ds*random;t<tmax;t+=ds){
    V p=v*t*V(.78f,1,.78f)+V(2.8f,0,-1.2f);
    float f=billow(p,5);
    if(f<.004f)continue;
    float shade=0;
    for(float s=.04f;s<1.45f;s*=1.87f){
      shade+=billow(p+sun*s,3)*s*.77f;
      if(shade>.51f)break;
    }
    float glow=exp(-shade*5.9f);
    V c=blend(V(162,177,198),V(208,218,229),ramp(3.7f,5.1f,p.y));
    c=c+V(95,82,60)*(glow*(1+.96f*edge));
    float opacity=sat(f*ds*5);
    cloud=cloud+c*(trans*opacity);
    trans*=1-opacity;
    if(trans<.007f)break;
  }
  float disk=1-ramp(.00001f,.000023f,angle);
  V added=V(107,90,63)*(.0014f/(.0014f+angle))+V(240,220,160)*disk;
  return sky*trans+cloud+added*(.30f+.70f*trans);
}
vector<unsigned char> pixels;
void plot(int i,int j,V c){
  auto p=pixels.data()+3*(i+(H-1-j)*W);
  p[0]=clamp(c.x+.5f,0.f,255.f);
  p[1]=clamp(c.y+.5f,0.f,255.f);
  p[2]=clamp(c.z+.5f,0.f,255.f);
}
void render(int i){
  float az=(i+.5f)*stepAngle-pi;
  V direction=ray(az,0);
  float a=sin(34*deg-az),b=cos(34*deg-az);
  int top=-1;
  for(int r=1;r<R-1;r++){
    float y=get(i,r);
    if(y<0)continue;
    float z=distAt(r),h=atan(y/z);
    int high=int(h/stepAngle);
    if(high<=top)continue;
    V c=shade(i,r,a,b,z,y,direction,h);
    // A conifer stands about one thousandth of a mountain distance tall.
    float spruce=ramp(.102f,.036f,y)*ramp(.81f,.42f,z);
    float canopy=spruce*sq(jitter(1738957u*i+r))*.00162f/(z*stepAngle);
    high+=int(canopy+.5f);
    while(top<high){
      float tip=ramp(high-canopy,high+.25f,top+.5f);
      plot(i,++top,c*(1+spruce*(.41f*tip-.12f)));
    }
  }
  for(int j=top+1;j<H;j++){
    V v=ray(az,(j+.5f)*stepAngle);
    float a=jitter(32749u*i+j);
    plot(i,j,atmosphere(v,a)+V(a-.5f));
  }
}
int main(int argc,char**argv){
  W=argc>1?atoi(argv[1]):4096;
  if(W<256||W>16384||W%4){
    fprintf(stderr,"Expected width divisible by four in [256, 16384].\n");
    return 1;
  }
  H=W/4;stepAngle=tau/W;
  R=1+ceil(log(1.65f/.165f)/stepAngle);
  relief.resize(R*W);pixels.resize(W*H*3);
  for(int i=0;i<128*128*128;i++)randomField[i]=2*jitter(i+728)-1;
  #pragma omp parallel for schedule(dynamic,8)
  for(int i=0;i<W;i++)column(i);
  #pragma omp parallel for schedule(dynamic,8)
  for(int r=0;r<R;r++)sweep(r);
  #pragma omp parallel for schedule(dynamic,8)
  for(int i=0;i<W;i++)render(i);
  printf("P6\n%d %d\n255\n",W,H);
  fwrite(pixels.data(),1,pixels.size(),stdout);
}
