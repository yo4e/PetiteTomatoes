// Petite Tomatoes | alpine vegetation atlas
// Build with C++17 and ImageMagick. Four 512px cutouts, all tips facing up.
// g++ -O2 -std=c++17 grow.cpp -o grow
// Add -DWHITE_GROVE to build the two-birch atlas (birches.webp).
// ./grow | magick -size 1024x1024 -depth 8 rgba:- -quality 84 -define webp:method=6 atlas.webp
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <vector>
using namespace std;
constexpr double pi=3.141592653589793;
constexpr int res=512,S=3,N=res*S;
uint32_t key=812391;
double r(double a=0,double b=1){
    key=key*1664525u+1013904223u;
    return a+(b-a)*double(key>>8)/16777216.;
}
struct P{
    double x,y;
    P operator+(P b)const{return {x+b.x,y+b.y};}
    P operator-(P b)const{return {x-b.x,y-b.y};}
    P operator*(double t)const{return {x*t,y*t};}
    P perp()const{return {-y,x};}
    double len()const{return sqrt(x*x+y*y);}
};
P ray(double a){return {sin(a),cos(a)};}
P mix(P a,P b,double t){return a+(b-a)*t;}
struct Color{
    double R,G,B;
    Color operator*(double t)const{return {R*t,G*t,B*t};}
    Color operator+(Color b)const{return {R+b.R,G+b.G,B+b.B};}
};
Color mix(Color a,Color b,double t){return a*(1-t)+b*t;}
struct Pixel{uint8_t R,G,B,A;};
uint8_t chan(double a){return uint8_t(clamp(a+.5,0.,255.));}
Pixel pix(Color c,uint8_t a=255){return {chan(c.R),chan(c.G),chan(c.B),a};}
Pixel draft[N][N],atlas[res*2][res*2];
void stroke(P a,P b,double w,double e,Color base,Color tip){
    // Orthogonal projection of a tapered stroke, with rounded end caps.
    a=a*S;b=b*S;w*=S*.5;e*=S*.5;
    double m=max(w,e),ux=b.x-a.x,uy=b.y-a.y;
    int x0=max(0,int(min(a.x,b.x)-m)), x1=min(N-1,int(max(a.x,b.x)+m));
    int y0=max(0,int(min(a.y,b.y)-m)), y1=min(N-1,int(max(a.y,b.y)+m));
    double f=1/max(.00001,ux*ux+uy*uy);
    for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){
        double px=x+.5-a.x,py=y+.5-a.y;
        double t=clamp(f*(px*ux+py*uy),0.,1.);
        px-=t*ux;py-=t*uy;
        double width=w+(e-w)*t;
        if(px*px+py*py<=width*width)draft[y][x]=pix(mix(base,tip,t));
    }
}
void line(P p,P q,double w,Color c){stroke(p,q,w,w,c,c);}
void wood(P a,P b,double w, double e, Color c){
    stroke(a,b,w,e,c*.69,c*.85);
    stroke(a-P{w*.18,0},b-P{e*.18,0},w*.39,e*.39,c*1.22,c*1.04);
}
P curve(P a,P b,P c,double t){return mix(mix(a,b,t),mix(b,c,t),t);}
void bough(P p,P b,P q,double w,double end,Color color){
    P last=p;
    for(int i=1;i<=10;i++){
        P next=curve(p,b,q,.1*i);
        wood(last,next,w+(end-w)*.1*(i-1),w+(end-w)*.1*i,color);
        last=next;
    }
}
void spray(P p,double angle,double len,double tone){
    P d=ray(angle),n=d.perp(), end=p+d*len;
    Color pine={68,99,49};
    line(p,end,1.5,Color{82,66,40}*tone);
    const double curl=r(-.14,.14);
    double size=r(.8,1.24), warmth=r(-1,1);
    for(int i=0;i<len*2.2;i++){
        double t=r(), a=angle+curl*t+r(-1.36,1.36)*(1-.49*t*t);
        P b=p+d*(len*t)+n*(curl*len*t*t*.45);
        double exposure=(a<angle?1.09:.92)*tone*r(.63,1.24)*(.72+t*.55);
        double l=size*r(8,17)*(1.04-t*t*.43);
        Color c=(pine+Color{12,9,-3}*warmth)*exposure;
        stroke(b,b+ray(a)*l,r(.88,1.76),.29,c*.64,c*1.45);
    }
}
void fir(){
    Color bark={73,53,36};
    P root={256,3},top={247,476},bow={275,271};
    P last=root;
    for(int i=1;i<=22;i++){
        P p=curve(root,bow,top,i/22.);
        wood(last,p,5.5-i*.17,5.4-i*.17,bark);last=p;
    }
    for(int layer=0;layer<2;layer++){
        for(int i=0;i<24;i++){
            int sign=i%2?1:-1;
            double t=.082+.84*(i+r(-.2,.23))/24;
            double a=sign*r(.69,1.32);
            double width=(.34+.66*sin(pi*(t*.73+.25)))*(1.-t*t*.73);
            double length=r(158,207)*width*(layer?.76:1.06);
            P p=curve(root,bow,top,t),b=p+ray(a+.15*sign)*(length*.62),q=p+ray(a)*length;
            double tone=r(.78,1.18)*(.78+.42*t)*(layer?1.09:.78);
            bough(p,b,q,2.3,.95,bark);
            for(int j=0;j<length/8;j++){
                double f=(j+r(.08,.95))/(length/8),l=r(28,67)*(1.-.67*f)*(.65+.46*width);
                double ang=a+sign*((j%2?-.98:.87)*r(.54,1.1)-.31*f);
                P s=curve(p,b,q,f);
                spray(s,ang,l,tone*(.8+.45*f));
            }
            spray(q,a*.64,r(23,39),tone*1.2);
        }
        for(int i=0;i<26;i++){
            double t=(i+r(.1,.91))/26;
            spray(curve(root,bow,top,.12+.85*t),r(-.67,.67),r(19,57)*(1-t*.35),(.69+t*.39)*r(.87,1.31));
        }
    }
}
void leaf(P stem,double a,double length,double width,Color c,double curl){
    P d=ray(a),n=d.perp();
    P b=stem+d*(length*.51)+n*(curl*length*.14),q=stem+d*length;
    double light=r(.56,1.45);
    for(int i=0;i<length*3;i++){
        double t=i/(length*3);
        double radius=width*pow(1.-t,.95)*pow(t,.42)*(1.+.06*sin(t*49));
        P p=curve(stem,b,q,t);
        stroke(p,p+n*radius,.99,.66,c*.77,c*light);
        stroke(p,p-n*radius,.99,.66,c*1.04,c*(1.71-light*.68));
    }
    Color mid=c*1.39;
    stroke(stem,b,.68,.42,mid,mid);stroke(b,q,.42,.22,mid,c);
    for(int i=1;i<=3;i++){
        double t=.17*i;
        P p=curve(stem,b,q,t);
        double span=width*pow(1.-t-.14,.95)*pow(t+.14,.42);
        for(int sign:{-1,1})stroke(p,p+d*(length*.18)+n*(span*sign),.46,.18,mid,c*.88);
    }
}
void birchStem(P p,double angle,double len,double tone,int depth){
    P b=p+ray(angle+r(-.25,.25))*len*.57,q=p+ray(angle)*len;
    Color bark={93,69,41};
    double w=.24*depth*depth+1.;
    bough(p,b,q,w,w*.41,bark*tone);
    if(depth>0){
        int k=depth==3?11:depth==2?6:3;
        for(int i=0;i<k;i++){
            double t=.18+.81*(i+r(.02,1.))/k;
            double an=angle*(depth==3?.6:.86)+(i%2?-1:1)*r(.43,1.26)*(1.-.37*t);
            double l=len*r(.36,.63)*(1.-.30*t);
            if(depth==3){an=(i%2?1:-1)*r(.84,1.39)*(1.-t*.63);l=r(140,210)*(1.-.49*t*t);}
            P start=curve(p,b,q,t);
            if(abs(start.x+sin(an)*l-256)>211 || start.y+l*cos(an)>457)l*=.59;
            birchStem(start,an,l,tone*r(.94,1.12)*(.92+.14*t),depth-1);
        }
    }
    if(depth<2){
        Color base={116,149,53};
        double groupLight=tone*r(.64,1.27);
        double hue=r(-1,1);
        for(int j=0;j<7;j++){
            double t=(j+r(.2,1.))/7;
            double a=angle+r(.3,1.5)*(j%2?1:-1)-.26;
            P start=curve(p,b,q,t),stem=start+ray(a)*r(2,7);
            Color c=(base+Color{16,9,1}*hue)*(groupLight*(.75+.4*t)*r(.72,1.25));
            line(start,stem,.73,bark);
            double L=r(14,28);
            leaf(stem,a,L,L*r(.35,.93),c,r(-1,1));
        }
    }
}
void birch(){
    birchStem({258,5},-.02,393,1.,3);
    uint32_t saved=key;
    birchStem({251,132},.25,117,1.14,2);
    key=saved;
}
void blade(P a,P b,P end,double w,Color color){
    P past=a;
    double twist=r(-1,1);
    int count=22;
    for(int i=1;i<=count;i++){
        double t=double(i)/count;
        P p=curve(a,b,end,t);
        double thick=w*pow(1.-t,.49)*(.82+.2*sin(t*6+twist*2));
        Color c=color*(.44+.87*t);
        P v=p-past;
        P n=v.perp()*(1./max(.1,v.len()));
        line(past,p,thick,c*.82);
        line(past+n*(.21*thick),p+n*(.21*thick),thick*.5,c*1.31);
        past=p;
    }
}
void daisy(P center,double len, double light){
    double tilt=r(.34,1),ang=r(-.7,.7);
    P v=ray(ang),h=v.perp();
    int n=int(r(13,22));
    for(int i=0;i<n;i++){
        double a=(i+r(0,.19))*2*pi/n;
        P d=v*(cos(a)*tilt)+h*sin(a);
        double l=len*r(.76,1.11);
        P tip=center+d*l-v*r(.04,.18)*l;
        Color c=(cos(a)>0?Color{232,234,226}:Color{244,236,208})*(r(.89,1.07)*light);
        stroke(center,tip,len*.05,len*r(.18,.3),c*.73,c);
        stroke(center,tip,.44,.67,c,c*1.16);
    }
    for(int k=0;k<92;k++){
        double a=r(0,6.29),f=sqrt(r())*.286;
        P d=v*(cos(a)*tilt)+h*sin(a);
        P p=center+d*(len*f)+P{0,len*.1};
        line(p,p,len*.13,Color{236,166,24}*(r(.67,1.14)*light*(1.06+.24*cos(a))));
    }
}
void plants(bool flowers){
    const Color green={138,159,58};
    int num=flowers?78:144;
    for(int i=0;i<num;i++){
        double h=r(115,flowers?220:414)*(1.-.41*i/num);
        double spread=r(-1,1),x=r(-121,121);
        P p={256+x,4.};
        P b={p.x+spread*r(5,47),h*r(.73,1.43)};
        P tip={clamp(p.x+spread*r(33,179),8.,504.),h*r(.42,1.1)};
        Color tint=mix(green,Color{186,151,66},r(-.37,.74));
        blade(p,b,tip,r(2.2,6.4),tint*r(.66,1.28));
    }
    int stems=flowers?15:14;
    for(int i=0;i<stems;i++){
        const double h=flowers?r(185,390):r(268,418);
        double x=flowers?58+(i+r())*383/stems:r(78,435);
        P p={r(151,355),4.},q={x,h},b={mix(p,q,.57).x+r(-32,34),h*.62};
        if(flowers&&i==6)q.y=470;
        if(!flowers&&i==4)q.y=415;
        P past=p;
        Color c=mix(green,Color{158,151,63},r())*r(.68,1.21);
        double width=flowers?r(2.3,3.9):r(1.2,2.8);
        for(int k=1;k<=22;k++){
            P tip=curve(p,b,q,double(k)/22);
            line(past,tip,width*(1.-k*.021),c*(.6+.026*k));past=tip;
        }
        for(int j=0;j<7;j++){
            P a=curve(p,b,q,r(.09,.82));
            int sign=j%2?1:-1;
            double l=r(25,95)*(flowers?.65:1);
            P end=a+P{sign*r(.25,1)*l,r(.16,.91)*l};
            if(end.x<6||end.x>504)continue;
            blade(a,a+P{sign*.24*l,l*.66},end,flowers?r(5,15):r(3,6),c*.85);
        }
        if(flowers){
            daisy(q,r(12,25),r(.89,1.13));
        }else{
            double angle=atan2(q.x-b.x,q.y-b.y)+r(-.22,.22);
            double length=r(33,77);
            Color head=Color{180,137,70}*r(.82,1.28);
            stroke(q,q+ray(angle)*length,width*.64,.33,c,head);
            for(int j=0;j<26;j++){
                double t=r();
                P start=q+ray(angle)*(length*t);
                double a=angle+r(-.62,.62)*(1.-.49*t);
                P tip=start+ray(a)*r(6,14)*(1.-.6*t);
                stroke(start,tip,1.2,1.8,c,head*r(.82,1.18));
                line(tip,tip+ray(a)*r(5,13),.55,head);
            }
        }
    }
}
void publish(int n, Color gain){
    double s=0,R=0,G=0,B=0;int clipped=0;
    for(int y=0;y<res;y++)for(int x=0;x<res;x++){
        Color col={0,0,0};int hits=0;
        for(int j=0;j<S;j++)for(int i=0;i<S;i++){
            Pixel& p=draft[y*S+j][x*S+i];
            if(p.A){
                col=col+Color{double(p.R),double(p.G),double(p.B)};
                hits++;p={};
            }
        }
        if(!hits)continue;
        if(x<3||x>508||y<3||y>508){clipped++;continue;}
        col=col*(1./hits);
        col={col.R*gain.R,col.G*gain.G,col.B*gain.B};
        int a=(hits*3+S*S/2)/(S*S)*85;
        if(a>0){
            atlas[res*(n/2)+511-y][res*(n%2)+x]=pix(col,a);
            s+=a;R+=a*col.R;G+=a*col.G;B+=a*col.B;
        }
    }
    fprintf(stderr,"cell %d rgb %.1f %.1f %.1f, coverage %.3f, clipped %d\n",n,R/s,G/s,B/s,s/(255.*res*res),clipped);
}
#ifdef WHITE_GROVE
// Japanese white birch. Each card spans ~1.25 m. Leaf tips face away from
// the shoot, with occasional turned leaves showing a paler underside.
void birchBlade(P stem,double angle,double length,Color c){
    P d=ray(angle),n=d.perp(),tip=stem+d*length;
    double width=length*r(.219,.454),curl=r(-.15,.15),fold=r(-.38,.38);
    P bend=mix(stem,tip,.5)+n*(length*curl);
    auto edge=[&](double t){
        return width*pow(1-t,1.02)*pow(t,.24)*1.88*(1+.06*sin(72*t));
    };
    for(int i=0;i<length*3;i++){
        double t=i/(length*3);
        P p=curve(stem,bend,tip,t);
        Color base=c*(.89+.24*t);
        for(int sign:{-1,1})
            stroke(p,p+n*(edge(t)*sign),.93,.67,base*(.95+fold*sign),base*(1.03+fold*.72*sign));
    }
    Color vein=c*1.23+Color{21,9,0};
    P prev=stem;
    for(int k=1;k<=6;k++){
        double t=.115*k;
        P p=curve(stem,bend,tip,t),q=curve(stem,bend,tip,t+.17);
        line(prev,p,.7-.062*k,vein);prev=p;
        for(int sign:{-1,1})
            stroke(p,q+n*(edge(t+.17)*sign*.92),.40,.18,vein,c*(1+fold*sign));
    }
    stroke(prev,tip,.33,.06,vein,c);
}
void whiteBirch(bool narrow){
    Color bark={86,59,38};
    P root={256,6},bow=narrow?P{206,280}:P{332,224},top=narrow?P{304,465}:P{227,467};
    bough(root,bow,top,5.1,.78,bark);
    auto shoot=[&](P base,P ctrl,P tip,double light){
        bough(base,ctrl,tip,1.68,.46,bark);
        Color green=mix(Color{76,127,50},Color{137,159,42},r(.1,.91));
        for(int i=0;i<5;i++){
            double t=.19+.81*(i+r(.23,1.))/5;
            P p=curve(base,ctrl,tip,t);
            P v=mix(ctrl-base,tip-ctrl,t);
            double a=atan2(v.x,v.y)+(i==4?r(-.52,.52):(i%2?-1:1)*r(.29,1.93));
            P stem=p+ray(a)*r(4,9);
            line(p,stem,.88,green*.79);
            Color c=green*(light*(.69+.46*t)*r(.75,1.27));
            birchBlade(stem,a,r(25,33),c);
        }
    };
    for(int i=0;i<8;i++){
        double t=.076+i*.087+r(-.038,.038);
        int sign=(i%2==narrow)?1:-1;
        P base=curve(root,bow,top,t);
        double reach=(narrow?161:199)*sin(1.89*t+1.04);
        P tip={256+sign*reach*r(.65,1.075),min(459.,base.y+r(50,159))};
        P ctrl=mix(base,tip,.55)+P{sign*r(-39,45),r(-46,54)};
        double light=.9+.22*t;
        bough(base,ctrl,tip,3,.67,bark);
        P joint=curve(base,ctrl,tip,.44);
        shoot(joint,mix(ctrl,tip,.44),tip,light);
        P fork=curve(base,ctrl,tip,.63);
        P end={fork.x+sign*r(-96,30),min(459.,fork.y+r(66,135))};
        double tone=light*r(.83,1.19);
        shoot(fork,mix(fork,end,.44)+P{sign*r(-35,18),0},end,tone);
    }
    for(int i=0;i<7;i++){
        double t=.146+i*.102;
        P base=curve(root,bow,top,t);
        P end={base.x+(i%2?1:-1)*r(22,89),min(463.,base.y+r(79,154))};
        double tone=r(.79,1.22);
        shoot(base,mix(base,end,.62)+P{r(-35,35),0},end,tone);
    }
    shoot(curve(root,bow,top,.72),mix(bow,top,.72),top,1.2);
}
#endif
// Pad cutout edges so alpha-tested mipmaps do not average in black.
// Keep the padding below the material alpha threshold.
void bleed(){
    for(int pass=0;pass<3;pass++){
        for(int y=3;y<2*res-3;y++)for(int x=3;x<2*res-3;x++){
            if(x%res<3||x%res>508||y%res<3||y%res>508)continue;
            if(atlas[y][x].A)continue;
            Color sum={}; int n=0;
            for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
                Pixel p=atlas[y+j][x+i];
                if(p.A<=10-pass)continue;
                sum=sum+Color{double(p.R),double(p.G),double(p.B)};
                n++;
            }
            if(n)atlas[y][x]=pix(sum*(1./n),10-pass);
        }
    }
}

int main(){
#ifdef WHITE_GROVE
    whiteBirch(false); publish(0,{1,1,1});
    whiteBirch(true); publish(1,{1,1,1});
    key=2552889053u; // Resume the original grass / meadow sequence.
#else
    fir(); publish(0,{1.16,1.18,1.10});
    birch(); publish(1,{1.03,1.02,1.045});
#endif
    plants(false); publish(2,{1.175,1.29,1.37});
    plants(true); publish(3,{1.08,1.17,1.15});
    bleed();
    for(auto& row:atlas)for(auto& p:row)if(p.A>0&&p.A<16)p.A=8;
    fwrite(atlas,1,sizeof(atlas),stdout);
}
