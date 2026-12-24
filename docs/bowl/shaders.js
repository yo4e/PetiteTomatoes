globalThis.BowlShaders=(()=>{
  const head=`#version 300 es
precision highp float;
precision highp int;
uniform mat3 light;
vec3 sunSpace(vec3 p){return (p*light)*vec3(.304,.304,-.18);}
`;
  const pass=head+`
layout(location=0) in vec3 point;
void main(){gl_Position=vec4(sunSpace(point),1.);}
`;
  const depth=head+'void main(){}';
  const vert=head+`
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 attr;
uniform mat3 frame;
uniform vec3 center;
uniform vec4 proj;
out vec3 P,N,eye;
out vec4 tag;
void main(){
  P=point;N=normal;tag=attr;
  eye=center+proj.w*frame[2];
  vec3 p=(point-center)*frame;
  float z=proj.w-p.z;
  gl_Position=vec4(p.xy*proj.xy*proj.w+vec2(0.,z*proj.z),z*1.001-.15,z);
}
`;
  const frag=head+`
precision highp sampler2DShadow;
precision highp sampler3D;
uniform sampler2DShadow shade;
uniform sampler3D field;
uniform vec4 fruit[4];
uniform vec3 anchor[4];
uniform int mode;
uniform vec2 pixels;
in vec3 P,N,eye;
in vec4 tag;
out vec4 color;
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
vec3 noise3(vec3 q){return texture(field,q/64.).rgb*2.-1.;}
vec3 noise2(vec2 q){return noise3(vec3(q,1.5));}
float dither(){return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));}
// A contact shadow for the stalks and thin sepals. Wide penumbrae on the
// porcelain and table are estimated separately from the bowl and fruit.
float shadow(vec3 n,float radius){
  vec3 p=.5+.5*sunSpace(P+.004*n);
  p.z-=.00044;
  float a=dither()*6.283,vis=0.;
  vec2 D=vec2(cos(a),sin(a))*radius;
  for(int i=0;i<16;i++){
    vis+=texture(shade,p+vec3(sqrt(float(i)+.5)*D,0.));
    D=mat2(-.73737,.67549,-.67549,-.73737)*D;
  }
  return vis*.0625;
}
// A diffused window, a transom and a narrow secondary light.
float pane(vec3 ray,float width){
  vec3 d=ray*light;
  vec2 p=d.xy/max(.18,d.z);
  float a=1.-smoothstep(.41-width,.41+width,abs(p.x));
  float b=1.-smoothstep(.275-width,.275+width,abs(p.y));
  float bar=1.-smoothstep(.008,.017+width*.6,abs(p.x+.084));
  float top=1.-smoothstep(.004,.012+width*.5,abs(p.y-.117));
  return a*b*sat(5.*d.z)*(1.-.51*bar)*(1.-.29*top);
}
float strip(vec3 d,float width){
  vec3 q=d-vec3(.863,.416,-.289);
  return exp(-dot(q*q,vec3(51.,150.,7.))*width);
}
float gloss(vec3 r,vec3 d,float power){
  return pow(sat(dot(r,d)),power);
}
vec3 table(vec3 v){
  vec2 p=mat2(.985,.173,-.173,.985)*P.xz;
  vec3 g=noise2(p*vec2(.32,1.15));
  vec3 h=noise2(p*vec2(.58,4.1));
  p.y+=.118*g.r+.043*h.g+.029*sin(p.x*.84+p.y*.5);
  vec3 a=noise2(p*vec2(1.25,16.));
  vec3 b=noise2(p*vec2(1.97,89.));
  vec3 c=noise2(p*vec2(7.,184.));
  vec3 d=noise2(p*vec2(57.,417.));
  float pore=smoothstep(.23,.71,b.b*.45+c.g*.86+d.b*.24);
  float rings=sin(47.*p.y+2.*a.r+4.*g.b+1.4*b.g);
  vec3 swirls=noise2(p*vec2(.28,2.7)+vec2(.13*h.g,.16*g.r));
  float band=abs(sin(12.*p.y+1.83*swirls.x+.26*a.b+1.2*sin(.53*p.x-1.2*p.y)));
  float t=.525+.18*g.g+.12*h.g+.048*rings+.139*a.r+.13*b.y+.15*c.x+.10*d.g-.28*pore;
  t-=.104*(1.-smoothstep(.0,.48,band))+.046*(1.-smoothstep(.0,.22,band));
  vec3 wood=mix(vec3(.163,.069,.047),vec3(.566,.294,.172),t);
  float radius=length(P.xz);
  float umbra=length(P.xz+light[2].xz*(1.74/light[2].y));
  float clear=smoothstep(2.43,4.15,umbra);
  float ao=smoothstep(1.08,4.45,radius);
  vec3 r=reflect(-v,normalize(vec3(.035*d.g+.018*a.r,1.,.092*b.b+.087*c.r)));
  float spec=gloss(r,light[2],4.)*.107+pane(r,.25)*.085;
  wood=wood*(.38+.62*ao)*(.49+.51*clear)+vec3(1.,.99,.96)*(spec*clear+.028*ao);
  return wood*(1.-.32*smoothstep(3.,11.,radius));
}
// Diffuse occlusion and red bounce from the four nearby fruits.
vec3 porcelain(vec3 n,vec3 v){
  float direct=sat(dot(n,light[2])),ao=1.,lit=1.,bounce=0.,mirror=0.;
  vec3 grain=noise3(P*146.);
  vec3 r=reflect(-v,normalize(n+.0039*grain+.005*noise3(P*4.)));
  for(int j=0;j<4;j++){
    vec3 q=fruit[j].xyz-P;
    float R=fruit[j].w,d=length(q),z=dot(q,light[2]);
    float gap=max(0.,d-R),cone=sat(dot(n,q)/d+.08);
    float mask=cone*sq(sat(R/d));
    ao*=1.-mask*(.32+.63*exp(-gap*6.));
    ao*=1.-.315*exp(-gap*2.95);
    float shadowDistance=length(q-z*light[2]);
    ao*=1.-.105*smoothstep(.0,.32,z)*(1.-smoothstep(.4,1.4,shadowDistance));
    bounce+=mask;
    float pen=.034+.32*max(.05,z);
    lit*=1.-smoothstep(.05,.52,z)*(1.-smoothstep(R-pen,R+pen,length(q-z*light[2])));
    mirror+=smoothstep(.25,.98,dot(r,q)/d)*mask;
  }
  float radius=length(P.xz),inner=smoothstep(.17,.27,tag.w)*(1.-smoothstep(.46,.6,tag.w));
  float wall=sat((2.-P.y)*.59);
  float rim=smoothstep(2.95,3.24,radius);
  float cavity=1.-.11*wall;
  vec3 diffuse=vec3(.85,.849,.841)*(.78+.19*n.y)+vec3(.375,.339,.289)*direct*lit;
  diffuse*=cavity*(.177+.823*pow(ao,.84))*(.59+.41*smoothstep(.02,.95,P.y));
  diffuse*=vec3(1.,1.-.041*bounce,1.-.061*bounce);
  diffuse+=vec3(.127,.012,.004)*bounce*ao+vec3(.098,.013,.009)*mirror;
  float refl=pane(r,.023)*.54+strip(r,3.7)*.46+gloss(r,light[2],14.)*.069;
  refl+=.23*gloss(r,normalize(vec3(-.99,.25,-.12)),86.)+.13*gloss(r,normalize(vec3(.8,.54,-.1)),59.);
  float facing=sat(dot(n,v));
  diffuse+=vec3(.06,.067,.079)*pow(1.-facing,3.);
  diffuse+=vec3(.026,.019,.016)*smoothstep(1.6,1.97,P.y);
  diffuse+=.008*grain.g+.0026*sin(radius*136.)*inner;
  return diffuse+vec3(1.,.984,.948)*refl*ao+vec3(.06,.048,.038)*rim;
}
vec3 skin(int i,vec3 n,vec3 v,bool wet){
  vec3 pos=fruit[i].xyz;
  vec3 f=normalize(P-pos);
  vec3 a=noise3(P*4.7),b=noise3(P*17.6),g=noise3(P*69.);
  vec3 c=noise3(P*136.),d=noise3(P*279.);
  float pigment=.244*a.x+.177*b.y+.21*g.y+.26*c.g+.19*d.r;
  float speck=smoothstep(.48,1.04,g.x+.61*c.y+.35*d.z);
  vec3 fine=.005*g+.012*c+.009*d;
  vec3 N=normalize(n+.012*a+.006*b+fine);
  vec3 r=reflect(-v,N),sun=light[2];
  float facing=sat(dot(N,v)),rim=pow(1.-facing,3.);
  float shadowing=shadow(n,.00061);
  float lambert=dot(N,sun),wrap=sat(.54+.495*lambert);
  float collar=length(P-anchor[i]);
  float occlusion=.69+.31*smoothstep(.09,.45,collar);
  float visible=1.;
  for(int j=0;j<4;j++){
    if(i==j)continue;
    vec3 q=fruit[j].xyz-P;
    float R=fruit[j].w,dist=length(q),weight=sat(dot(n,q)/dist+.14);
    occlusion*=1.-.65*weight*pow(sat(R/dist),3.7);
    visible*=1.-.78*smoothstep(.54,1.,dot(q,r)/dist)*sq(sat(R/dist));
  }
  float floorY=.31+.045*dot(P.xz,P.xz)+.0129*sq(dot(P.xz,P.xz));
  occlusion*=.55+.45*smoothstep(.0,.47,P.y-floorY);
  float orange=i==0?.74:i==1?.16:i==2?.49:.29;
  vec3 pulp=mix(vec3(.882,.052,.026),vec3(1.,.229,.028),orange);
  pulp+=vec3(.063,.051,.017)*pigment+vec3(.092,.093,.025)*speck;
  float fleck=smoothstep(.69,.98,g.z+.31*c.b);
  pulp+=vec3(.111,.118,.03)*fleck;
  pulp+=vec3(.005,.169,.004)*(1.-smoothstep(.12,.49,collar+.038*a.r+.021*b.r));
  float sky=.73+.26*f.y;
  vec3 scattered=pulp*vec3(.407+.614*wrap,.215+.76*wrap,.254+.75*wrap);
  scattered*=vec3(.78+.22*sky,.61+.39*sky,.56+.44*sky);
  scattered*=vec3(.79,.65,.72)+vec3(.21,.35,.28)*shadowing;
  scattered+=vec3(.115,.013,.002)*(1.-sat(f.y+.79));
  scattered*=occlusion;
  scattered+=vec3(.067,.015,.003)*pow(1.-facing,2.)*visible;
  scattered+=vec3(.028,.025,.019)*gloss(r,normalize(vec3(-.18,.74,.64)),6.);
  float fres=.64+1.16*rim;
  float glossiness=.92+.095*b.z+.069*c.y;
  vec3 window=vec3(1.,.988,.952)*(gloss(r,sun,13.)*.137+gloss(r,sun,72.)*.195+pane(r,.174)*.603);
  window+=vec3(.92,.955,1.)*(.34*strip(r,.73)+.104*gloss(r,normalize(vec3(.7,.66,.04)),36.)+.063*gloss(r,vec3(.72,.62,-.31),10.));
  vec3 refl=window*(.31+.69*shadowing)*visible*glossiness*fres;
  refl+=vec3(1.,.81,.68)*(.141*rim+.046*smoothstep(.23,.8,-r.y))*visible;
  vec3 tomato=scattered+refl;
  if(!wet)return tomato;
  // A clear bead with a dark lip, a red caustic and a sharp window glint.
  vec3 R=reflect(-v,N);
  float edge=1.-sat(dot(n,v));
  float bottom=pow(sat(dot(n,normalize(v-.66*sun))),7.);
  vec3 base=scattered+refl*.64;
  base*=.78+.17*facing-.48*edge;
  base+=vec3(.38,.21,.11)*bottom+.16*sq(edge);
  return base+vec3(.98,.99,1.)*(pane(R,.046)*.96+.46*strip(R,1.5)+.52*gloss(R,sun,35.));
}
vec3 calyx(vec3 n,vec3 v,bool stem){
  vec3 a=noise3(P*16.),b=noise3(P*79.),c=noise3(P*224.);
  vec3 m=normalize(n+.085*b+.065*c);
  float u=tag.z,t=tag.w;
  float lit=shadow(m,.00069);
  float leaf=stem?.36+.205*sin(38.*u+1.7*a.g):.53+.17*t-.15*abs(u);
  float mid=stem?0.:1.-smoothstep(.012,.126,abs(u+.019*b.g));
  float fibers=stem?.0:sin(37.*u+4.*sin(t*5.)+1.4*b.y+.92*c.g);
  leaf+=.27*a.g+.19*b.x+.19*c.y+.078*fibers+.212*mid;
  vec3 green=mix(vec3(.052,.119,.023),vec3(.366,.477,.104),sat(leaf));
  if(stem&&t>1.5)green=mix(vec3(.51,.469,.222),vec3(.324,.325,.089),smoothstep(.4,.98,u))+.11*b.b+.1*c.r;
  if(!stem)green=mix(green,vec3(.49,.315,.088),smoothstep(.92,1.,t)*.41);
  float diff=dot(m,light[2]);
  float spec=gloss(reflect(-v,m),light[2],19.);
  green*=vec3(.52,.57,.48)+vec3(.62,.59,.37)*(max(0.,diff)+.36*max(0.,-diff))*(.31+.69*lit);
  green+=vec3(.12,.02,.006)*sat(-m.y);
  return green+.14*spec*lit+.063*pow(1.-sat(dot(m,v)),4.);
}
void main(){
  int k=int(tag.x+.5),i=int(tag.y+.5);
  vec3 n=normalize(N),v=normalize(eye-P);
  vec3 c;
  if(k==0)c=table(v);
  else if(k==1)c=porcelain(n,v);
  else if(mode==0){
    vec2 uv=k==2?tag.zw*vec2(48,32):k==3?tag.zw*vec2(4,22):tag.zw*vec2(14,18);
    vec3 g=vec3(uv,uv.x+uv.y);
    vec3 line=abs(fract(g-.5)-.5)/max(fwidth(g),vec3(.0001));
    float edge=1.-smoothstep(.35,1.,min(min(line.x,line.y),line.z));
    c=(k==2?vec3(.782,.33,.194):vec3(.25,.432,.217))*(.63+.37*sat(dot(n,light[2]))*shadow(n,.00072));
    c=mix(c,vec3(1.,.94,.76),.55*edge);
  }else if(k==2||k==5)c=skin(i,n,v,k==5);
  else c=calyx(n,v,k==4);
  vec2 screen=gl_FragCoord.xy/pixels-.5;
  c*=1.-.39*dot(screen,screen);
  c+=vec3((dither()-.5)*.009);
  c=mix(c,1.-.107*exp(-(c-.893)/.107),step(.893,c));
  color=vec4(c,1.);
}`;
  return {pass,depth,vert,frag};
})();
