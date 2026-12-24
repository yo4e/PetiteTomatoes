// Japanese white birch, adaxial surface. Shape observations: Hokkaido Regional Forest Office
// https://www.rinya.maff.go.jp/hokkaido/komagatake_fc/guide/36_sirakanba.html
// g++ -O3 -std=c++17 -fopenmp lamina.cpp -o lamina
// ./lamina | convert -size 512x512 -depth 8 rgba:- -quality 87 -define webp:method=6 leaf.webp
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <vector>
#include <random>
using namespace std;
constexpr int ss=3, W=512, N=ss*W;
constexpr double tau=6.28318530718;
struct V {
  double x,y;
  V operator+(V v) const{return {x+v.x,y+v.y};}
  V operator-(V v) const{return {x-v.x,y-v.y};}
  V operator*(double k) const{return {x*k,y*k};}
  double dot(V v) const{return x*v.x+y*v.y;}
  double length() const{return sqrt(dot(*this));}
  V perp()const{return {-y,x};}
  V unit()const{return *this*(1./length());}
};
double sat(double x){return clamp(x,0.,1.);}
double mix(double a,double b,double t){return a+(b-a)*t;}
V mix(V a,V b,double t){return a+(b-a)*t;}
double fade(double x){return x*x*(3-2*x);}
double eps(double a,double b,double t){return fade(sat((t-a)/(b-a)));}
mt19937 seed(471986);
double rnd(double a=-1,double b=1){return mix(a,b,seed()/4294967296.);}
uint32_t hash2(int i,int j){
  uint32_t k=0x9147739U+0x358be11dU*i+0x1762a77fU*j;
  k=0x85ebca6bU*(k^(k>>16));
  k=0xc2b2ae35U*(k^(k>>13));
  return k^(k>>16);
}
double value(int i,int j){return hash2(i,j)/2147483648.-1.;}
double noise(V p,double sz,double k=0){
  double x=p.x/sz+33.3*k,y=p.y/sz+52.1*k;
  int i=floor(x),j=floor(y);
  double a=fade(x-i),b=fade(y-j);
  return mix(mix(value(i,j),value(i+1,j),a),mix(value(i,j+1),value(i+1,j+1),a),b);
}
double cells(V p,double width){
  p=p*(1./width);
  int i=floor(p.x),j=floor(p.y);
  double a=99,b=99;
  for(int x=i-1;x<=i+1;x++)for(int y=j-1;y<=j+1;y++){
    uint32_t h=hash2(x,y);
    V d=V{x+.05+.9*(h&65535)/65536.,y+.05+.9*(h>>16)/65536.}-p;
    double r=d.dot(d);
    if(r<a){b=a;a=r;}else if(r<b)b=r;
  }
  return sqrt(b)-sqrt(a);
}
struct Sample{
  float vein=0,minor=0,furrow=0,ridge=0,stain=0,face=0,rim=0,mottled=0,veil=0,h=0,green=0;
  bool visible=false;
};
Sample map_[N][N];
unsigned char out[W][W][4];
enum Type{spine,tributary,mesh,spot,edge};
void stroke(V p,V q,double width,double endWidth,Type type,double color){
  V v=q-p;
  double den=max(1.e-6,v.dot(v));
  double level=max(width,endWidth);
  double pad=(type==mesh||type==spot?3:type==edge?6:10)*level;
  int x0=max(0,int((min(p.x,q.x)-pad)*ss)),x1=min(N,int((max(p.x,q.x)+pad)*ss)+1);
  int y0=max(0,int((min(p.y,q.y)-pad)*ss)),y1=min(N,int((max(p.y,q.y)+pad)*ss)+1);
  for(int y=y0;y<y1;y++)for(int x=x0;x<x1;x++){
    V h=V{(x+.5)/ss,(y+.5)/ss}-p;
    double t=sat(h.dot(v)/den),w=mix(width,endWidth,t);
    V d=h-v*t;
    double dist=d.dot(d)/(w*w);
    Sample &s=map_[y][x];
    float k=color*exp(-dist);
    if(type==mesh)s.minor=max(s.minor,k);
    else if(type==spot)s.stain=max(s.stain,k);
    else if(type==edge)s.rim=max(s.rim,k);
    else{
      s.vein=max(s.vein,k);
      s.furrow=max<double>(s.furrow,exp(-dist*.092)*color);
      s.ridge=max<double>(s.ridge,color*(exp(-dist*.14)*.25+exp(-dist*.028)*.63));
    }
  }
}
V center(double y){
  return {256+(3.5*sin(y*.01252)+1.65*sin(y*.02841)+noise({y,0},33)*.62)*sin(y/502*tau/2),y+5};
}
void outline(int side){
  const V profile[]={{-95,0},{0,0},{95,2},{171,12},{219,47},{238,99},{241,145},{225,214},
    {190,275},{138,333},{78,396},{39,443},{16,472},{0,502},{-21,532}};
  auto border=[&](double a){
    int i=min(11,int(a))+1;
    double t=a-i+1,u=1-t;
    V v=profile[i]*(u*u*(1+2*t))+profile[i+1]*(t*t*(3-2*t))+
      ((profile[i+1]-profile[i-1])*u-(profile[i+2]-profile[i])*t)*(.5*t*u);
    V base=center(v.y);
    double warp=sin(tau*v.y/1004);
    return V{base.x+side*v.x+warp*noise(v,110,4+side)*7,base.y+warp*side*6.3};
  };
  vector<V> line;
  auto put=[&](V p){if(!line.empty())stroke(line.back(),p,.92,1.03,edge,1.);line.push_back(p);};
  const double stations[]={0.,2.,3.94,5.59,6.76,7.91,8.92,9.76,10.62,12.};
  const double origins[]={0.,0.,9.,49.,119.,188.,265.,338.,404.,502.};
  put(border(0));
  for(int j=1;j<=9;j++){
    double lo=stations[j-1],hi=stations[j];
    auto tooth=[&](double t,double scale){
      const double k=mix(lo,hi,t);
      V tangent=(border(k+.0005)-border(k-.0005)).unit();
      V normal=tangent.perp()*-side;
      return border(k)+(normal+tangent*.57)*(scale*min(1.,k*.42)*min(1.,(12-k)*.80));
    };
    int n=max(4,int((border(hi)-border(lo)).length()/9.5));
    double last=0;
    for(int i=1;i<=n;i++){
      double t=i==n?1.:(i+rnd(-.27,.27))/n;
      const double d=(i==n?10.2:(n-i)%3==0?5.2:2.9)*rnd(.75,1.20);
      put(tooth(mix(last,t,rnd(.34,.61)),-rnd(1.,3.4)));
      put(tooth(t,d));last=t;
    }
    if(j<2||j>8)continue;
    // Each secondary vein reaches a major tooth. Fine tributaries fork away.
    V p=center(origins[j]+rnd(-5.,7.)),q=line.back(),dir=q-p;
    V sweep=dir.perp()*(-side*dir.length()*.0002*(.85+.27*sin(j+side)));
    auto rib=[&](double t){
      V v=p+dir*t;
      return v+(sweep+dir.perp().unit()*((1.*noise(v,13,1.)+1.2*noise(v,40,6.)+.6*noise(v,5.))))*(4*t*(1-t));
    };
    int parts=1+int(dir.length()/3.);
    double lineWidth=rnd(1.19,1.55)*(1.-(j-2)*.061);
    for(int k=0;k<parts;k++){
      double t=double(k)/parts,u=double(k+1)/parts;
      stroke(rib(t),rib(u),mix(lineWidth,.32,t),mix(lineWidth,.32,u),tributary,.78-.32*t);
    }
    for(int s:{-1,1})for(double t=rnd(.073,.15);t<.97;t+=rnd(7.,16.)/dir.length()){
      V a=rib(t),b=rib(t+.01),u=(b-a).unit(),v=u.perp()*s;
      double len=rnd(12.,39.)*min(1.,(1.-t)*8.);
      V target=a+v*len+u*(len*rnd(.19,.79));
      V here=a;
      for(int k=1;k<=6;k++){
        double w=k/6.;
        V there=mix(a,target,w)+u*(1.6*noise(here,5.,s)*sin(w*3.14));
        stroke(here,there,.73-.28*w,.64-.32*w,mesh,.53*(1.-w*.68));
        if(k==3||k==4)
          stroke(there,there+v*4.+u*rnd(-10.,10.),.5,.3,mesh,.17);
        here=there;
      }
    }
  }
  // Even-odd scan conversion of the double-serrate margin against the centreline.
  for(int y=0;y<N;y++){
    double z=(y+.5)/ss;
    if(z<5||z>=507.)continue;
    vector<double> nodes={center(z-5).x};
    for(size_t i=1;i<line.size();i++){
      V a=line[i-1],b=line[i];
      if((a.y>z)!=(b.y>z))nodes.push_back(mix(a.x,b.x,(z-a.y)/(b.y-a.y)));
    }
    sort(nodes.begin(),nodes.end());
    for(size_t i=1;i<nodes.size();i+=2)for(int x=max(0,int(nodes[i-1]*ss+.5));x<min(N,int(nodes[i]*ss+.5));x++)map_[y][x].visible=true;
  }
}
int main(){
  for(int side:{-1,1})outline(side);
  for(int k=0;k<251;k++){
    double t=k/251.,u=(k+1)/251.;
    stroke(center(t*502),center(u*502),mix(3.7,.39,t),mix(3.7,.39,u),spine,.94-.38*t);
  }
  for(int j=0;j<175;j++){
    V a{rnd(10,501),rnd(12,496)};
    double r=rnd(.18,1.51);
    stroke(a,a+V{rnd()*.93,rnd()*.73},r,r,spot,rnd(.09,.86));
  }
  #pragma omp parallel for
  for(int y=0;y<N;y++)for(int x=0;x<N;x++){
    Sample &s=map_[y][x];if(!s.visible)continue;
    V p{(x+.5)/ss,(y+.5)/ss};
    double a=noise(p,102),b=noise(p,38),c=noise(p,16),d=noise(p,5),e=noise(p,2.1),f=noise(p,.78);
    V z=p+V{.61*d+.33*e+.19*f,.75*noise(p,5,4)+.38*noise(p,2.,3)};
    double small=cells(z,5.83),large=cells(z+V{50,128},15.);
    s.mottled=.32*a+.41*b+.32*c+.19*d+.124*e+.156*f;
    s.veil=(1.-eps(0,.117,small))*.72+(1.-eps(0,.056,large))*.45;
    s.h=(1.-s.furrow)*(.47*c+.28*d+.082*e+.035*f+.115*small+.19*large)-.37*s.furrow-.67*s.ridge+.12*s.vein-.31*s.minor;
    s.face=sin((p.x-256.)*.014+p.y*.004)*.45+noise(p,53,7)*.76;
    s.green=noise(p,72,3)*.58+.42*noise(p,28,3)+.23*noise(p,11,7);
  }
  #pragma omp parallel for
  for(int y=0;y<W;y++)for(int x=0;x<W;x++){
    double r=0,g=0,b=0;int count=0;
    for(int j=y*ss;j<(y+1)*ss;j++)for(int i=x*ss;i<(x+1)*ss;i++){
      Sample &s=map_[j][i];if(!s.visible)continue;
      ++count;
      double nx=(map_[j][i+1].h-map_[j][i-1].h)*ss*.5;
      double ny=(map_[j+1][i].h-map_[j-1][i].h)*ss*.5;
      double spec=pow(sat(.52+1.24*nx-.95*ny+.26*s.face),4.);
      double k=1.+.19*s.mottled+.13*s.face+.26*nx-.21*ny-.159*s.furrow-.14*s.ridge;
      double rib=s.vein+.79*s.minor+.15*s.veil;
      double sheen=28*spec+4*value(i,j);
      double spots=s.stain;
      r+=78*k+15*s.green+118*rib+sheen+26*s.rim+34*spots;
      g+=116*k+10*s.green+80*rib+sheen+14*s.rim-32*spots;
      b+=36*k-4*s.green+38*rib+sheen+2*s.rim-17*spots;
    }
    int alpha=round(count*255./(ss*ss));
    for(int c=0;c<3;c++)out[511-y][x][c]=count?int(clamp((c==0?r:c==1?g:b)/count,0.,255.)):(c==0?83:c==1?118:37);
    out[511-y][x][3]=alpha;
  }
  fwrite(out,1,sizeof(out),stdout);
}
