// All scene colours use the same display-referred palette as the two WebP atlases.
globalThis.LakeShaders=(()=>{
  const pre=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;
precision highp sampler2DShadow;
uniform vec3 eye;
uniform mat3 basis;
uniform vec2 lens;
uniform float clock;
const vec3 sun=vec3(.5026,.43837,-.7451);
float sat(float x){return clamp(x,0.,1.);}
vec3 lightSpace(vec3 p){
  vec3 right=vec3(.82904,0,.55919);
  return vec3(dot(p,right)/38.,dot(p,cross(right,sun))/24.,-dot(p,sun)/83.);
}
vec4 project(vec3 p){
  vec3 v=(p-eye)*basis;
  return vec4(v.xy*lens,v.z*1.0006-.069,v.z);
}
`;
  const vert=pre+`
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 param;
layout(location=3) in vec4 origin;
layout(location=4) in vec4 size;
uniform int kind;
uniform bool bake;
out vec3 P,N,local;
out vec4 info;
out float tint;
void main(){
  mat2 R=mat2(size.x,size.y,-size.y,size.x);
  local=point;
  P=point*size.zwz;
  P.xz=R*P.xz;
  P+=origin.xyz;
  N=normal/size.zwz;
  N.xz=R*N.xz;
  info=param;
  if(kind==5)info.xy=size.xy;
  tint=origin.w;
  if(kind==9){
    local=vec3(point.x*origin.w+param.y+size.x*param.w,point.y*size.y,point.z*origin.w+param.z);
    P=origin.xyz+local;
    N=normal;
    tint=size.z;
    info=vec4(param.x,point.y,-1.,0.);
  }
  if(kind==10||kind==11){
    vec3 dir=kind==10?size.xyz-origin.xyz:size.xyz;
    vec3 Y=normalize(dir);
    vec3 X=normalize(cross(Y,abs(Y.y)<.98?vec3(0.,1.,0.):vec3(1.,0.,0.)));
    vec3 Z=cross(X,Y);
    vec3 offset=X*point.x+Z*point.z;
    P=origin.xyz+dir*point.y;
    if(kind==10){
      float r=mix(origin.w,size.w,point.y);
      N=offset;
      P+=offset*r;
      local=P;
      info=vec4(param.x,point.y*length(dir),r,1.);
    }else{
      P+=offset*length(dir);
      N=normalize(vec3(0.,.74,0.)+offset+.37*Y);
      info.xy=(vec2(param.x,1.-param.y)*.98+.01+vec2(abs(size.w-param.z),0.))*.5;
      float wind=sin(clock*1.85+P.z*.74-P.x*1.01)+.39*sin(clock*3.6+P.y*5.4);
      P.xz+=vec2(-.038,.02)*param.y*wind;
    }
  }
  if(kind==7||kind==8){
    // Branches and leaf bases follow the same breeze. Only the tips flutter.
    float gust=.64+.24*sin(clock*.64)+.12*cos(clock*1.43);
    float wave=sin(clock*1.85+P.z*.74-P.x*1.01)+.39*sin(clock*3.6+P.x*2.91+P.y*5.4);
    float sway=.017*smoothstep(.19,2.33,length(local.xz))+.036*smoothstep(2.,8.,local.y);
    P.xz+=vec2(-.94,.47)*sway*gust*wave;
    if(kind==8){
      float flutter=sin(clock*4.9+param.z*28.+P.z*3.3)*gust*(1.-param.y);
      P+=normal*flutter*.011;
      N=normalize(N+vec3(.3,.23,.12)*flutter);
    }
  }
  if(kind==2||kind==3){
    float gust=.64+.24*sin(clock*.64)+.12*cos(clock*1.43);
    float wave=sin(clock*1.85+P.z*.74-P.x*1.01)+.39*sin(clock*3.6+P.x*2.91+P.y*5.4);
    float d=kind==3?.12*size.w*param.y*param.y:.0043*size.w*point.y+.016*param.y;
    P.xz+=vec2(-.94,.47)*d*gust*wave;
    info.xy=(vec2(param.x,1.-param.y)*.98+.01+vec2(mod(param.z,2.),floor(.5*param.z)))*.5;
  }
  gl_Position=bake?vec4(lightSpace(P),1.):project(P);
}`;
  const depth=pre+`
uniform int kind;
uniform sampler2D leaves,blade;
in vec4 info;
void main(){
  if(kind==11&&texture(leaves,info.xy).a<.22)discard;
  if(kind==8&&texture(blade,info.xy).a<.43)discard;
  if((kind==2||kind==3)&&texture(leaves,info.xy).a<.30)discard;
}`;
  const common=pre+`
uniform sampler2D panorama,soil;
uniform sampler3D field;
uniform sampler2DShadow shade;
vec3 noise3(vec3 p){return texture(field,p/64.).rgb*2.-1.;}
vec2 earth(vec2 p){return texture(soil,p/64.+.5).rg;}
float light(vec3 p){
  vec3 a=.5+.5*lightSpace(p);
  if(any(lessThan(a.xy,vec2(0)))||any(greaterThan(a.xy,vec2(1))))return 1.;
  a.z-=.00049;
  vec2 e=vec2(.47,.47)/vec2(textureSize(shade,0));
  return .25*(texture(shade,vec3(a.xy+e,a.z))+texture(shade,vec3(a.xy-e,a.z))
    +texture(shade,vec3(a.xy+vec2(e.x,-e.y),a.z))+texture(shade,vec3(a.xy+vec2(-e.x,e.y),a.z)));
}
vec3 sky(vec3 d){
  float u=atan(d.x,-d.z)*.159154943+.5;
  float v=1.-asin(clamp(d.y,0.,1.))*.63661977;
  vec3 c=textureLod(panorama,vec2(u,v),.02).rgb;
  float glow=max(0.,dot(d,sun));
  return c+vec3(.15,.132,.093)*pow(glow,55.);
}
vec3 air(vec3 c,vec3 d,float t){
  float a=pow(max(0.,dot(sun,d)),7.);
  float fog=1.-exp(-.0052*t-.000047*t*t);
  return mix(c,vec3(.57,.72,.84)+a*vec3(.49,.29,.11),fog)
    +(.039+.095*fog)*vec3(1.,.86,.59)*pow(max(0.,dot(sun,d)),41.);
}`;
  const frag=common+`
uniform sampler2D leaves,bark,blade;
uniform bool mirror;
uniform int kind;
in vec3 P,N,local;
in vec4 info;
in float tint;
out vec4 outColor;
vec3 soilColor(inout vec3 n){
  vec3 g=vec3(P.x,P.y*.66,P.z);
  vec3 a=noise3(g*.91), b=noise3(g*3.9+a*.39),c=noise3(g*16.+b*.55);
  vec3 d=noise3(g*52.+c*.41),e=noise3(g*141.),f=noise3(g*372.);
  float s=a.x+.45*b.x+.33*c.x+.14*d.x+.10*e.x;
  float gravel=smoothstep(.04,.59,d.y*.68+c.y*.44+e.z*.36);
  float trail=abs(info.y)+.14*a.g+.09*b.x+.08*c.y+.067*d.x;
  float mud=1.-smoothstep(.51,1.24,trail);
  float bank=1.-smoothstep(.03,.43,P.y-.117*s);
  vec3 moss=mix(vec3(.207,.255,.115),vec3(.51,.533,.209),sat(.49+s*.64));
  vec3 dirt=mix(vec3(.463,.362,.247),vec3(.752,.637,.48),sat(.51+s*.4));
  dirt+=vec3(.065,.081,.095)*gravel;
  vec3 base=mix(moss,dirt,max(mud,smoothstep(.44,.76,s)*.58));
  base=mix(base,vec3(.59,.54,.418)+s*.10+gravel*.10,bank);
  base*=1.-.34*(1.-smoothstep(0.,.166,P.y+.031*c.x));
  base*=.94+.105*b.y+.119*c.x+.18*d.z+.23*e.y+.21*f.r;
  n=normalize(n+.12*c+.16*d+.16*e+.16*f);
  return base;
}
${StoneShaders.mineral.joint}
vec3 quartzRock(vec3 p,vec3 n,vec3 ray,float visibility){
  // Resolve microrelief in the original coordinate system, then rotate
  // the perturbed normal back into the lakeside light.
  mat3 R=mat3(info.x,0.,info.y,0.,1.,0.,-info.y,0.,info.x);
  vec3 N=n*R;
  const int stage=2;
${StoneShaders.mineral.surface}
  M=R*M;
  float wet=1.-smoothstep(-.02,.14,P.y);
  float gap=P.y-(earth(P.xz).r*255.-210.)/45.;
  float occ=smoothstep(-.41,.49,p.y);
  float diffuse=.82*sat(dot(M,sun))+.18*sat(dot(n,sun));
  float skyward=sat(.5+.42*n.y+.08*M.y);
  // Broad cool light from the open sky, warm bounce from the near bank.
  vec3 env=mix(vec3(.13,.12,.095),vec3(.62,.751,.92),skyward);
  env+=vec3(1.09,1.03,.895)*sat(dot(M,vec3(-.72,.61,.32)));
  env+=vec3(.152,.244,.282)*sat(dot(M,vec3(.78,.38,-.49)));
  vec3 sunColor=vec3(1.,.93,.8);
  vec3 illum=env*(.41+.59*occ)+sunColor*1.73*diffuse*visibility;
  float fres=pow(1.-sat(dot(-ray,M)),4.);
  rgh*=1.-.54*wet;
  float spec=pow(sat(dot(M,normalize(sun-ray))),mix(130.,14.,rgh))*(1.-rgh);
  vec3 result=pow(max(base,.025),vec3(2.2))*illum*(1.-wet*.52);
  result+=sunColor*spec*visibility*.128+(.005+.021*fres)*skyward*(1.+wet);
  result*=ao*mix(.19,1.,smoothstep(-.74,-.34,p.y));
  result*=mix(.21,1.,smoothstep(.0,.26,gap));
  result=1.074*pow(result,vec3(.454545))-.039;
  return mix(result,1.-.17*exp(-max(result-.83,0.)/.17),step(.83,result));
}
vec3 silverBirch(vec3 n,vec3 ray,float lit){
  float limb=info.z;
  bool trunk=limb<-.5;
  bool peel=limb< -1.5;
  vec2 uv=vec2(info.x,-info.y/2.7);
  if(trunk)uv.x+=tint-1.;
  if(!trunk)uv.x*=max(.05,limb*5.5);
  vec3 paper=texture(bark,uv,-.31).rgb;
  vec3 a=noise3(local*vec3(13.,6.,13.)),b=noise3(local*vec3(36.,111.,36.));
  vec3 c=noise3(local*vec3(110.,492.,110.)),d=noise3(local*816.);
  float lenticel=paper.g+.075*b.g+.048*c.b;
  vec3 twig=vec3(.265,.139,.091)+.084*b.r+.047*c.g+.089*smoothstep(.3,.64,d.x);
  if(info.w< -3.5)twig=vec3(.446,.424,.161)+.066*b;
  if(info.w< -4.5)twig=vec3(.352,.187,.070)+.098*b+.123*d.r;
  if(info.w< -5.5)twig=vec3(.503,.429,.141)+.095*b+.068*d.r;
  float age=trunk?1.:smoothstep(.004,.029,limb+.004*a.x);
  vec3 flake=noise3(local*vec3(137.,1260.,137.));
  paper+=.043*flake.r+.034*d.b+.025*c.y+.04*b.x;
  float grain=smoothstep(.45,.79,flake.x+.41*c.g+.29*d.y);
  paper*=1.-.109*grain;
  paper=mix(twig,paper,age);
  if(trunk&&!peel){
    float scar=smoothstep(.015,.28,info.w+.078*b.x+.047*c.z+.041*d.z-.04);
    if(tint<1.){
      // Dark arches where a branch was lost. Vary height and aspect per stem.
      float band=info.y*(2.+tint*.89)+tint*11.;
      float row=floor(band);
      float u=abs(fract(uv.x+.382*row)-.5);
      float scale=fract(.618*row+4.4*tint);
      float v=fract(band)-.42-.14*scale;
      float x=u*(10.+3.5*sin(13.*tint+row));
      float arch=abs(v-.076+x*x*.28);
      float trace=.04+.061*scale-arch-.087*x+.05*b.x+.035*c.y;
      scar=max(scar,smoothstep(-.026,.037,max(trace,.21+.19*scale-length(vec2(x,v*5.)))*1.1-.037*(1.-scale)));
    }
    paper=mix(paper,vec3(.145,.112,.084)+.076*b.x+.052*d.y+.069*c.g+.032*flake.r,scar);
    lenticel-=scar*.55;
  }
  if(peel)paper=mix(paper*vec3(.76,.62,.43),paper*1.12,info.w);
  float root=1.-smoothstep(-.12,.51,local.y+.10*a.b+.057*b.z);
  vec3 dark=mix(vec3(.247,.174,.13),vec3(.403,.446,.155),sat(.5+a.g+.51*c.g));
  paper=mix(paper,dark+.097*d.g,.81*root);
  vec3 dx=dFdx(P),dy=dFdy(P),U=cross(dy,n),V=cross(n,dx);
  float det=dot(dx,U);
  vec3 grad=sign(det)*(dFdx(lenticel)*U+dFdy(lenticel)*V)/max(abs(det),1.e-10);
  vec3 m=normalize(n-.00121*grad*age+.056*c+.069*d+.045*flake.r);
  float up=sat(.65+.35*m.y);
  vec3 env=mix(vec3(.61,.54,.441),vec3(.809,.895,.975),up);
  float rim=sat(dot(m,vec3(-.42,.58,.7)));
  vec3 illum=env+vec3(.69,.56,.39)*sat(dot(m,sun))*lit+vec3(.22,.193,.154)*rim;
  if(kind==9||kind==10||tint<1.){
    float sky=smoothstep(.15,5.7,local.y);
    illum*=mix(vec3(.61,.68,.72),vec3(.88,.91,.95),max(sky,lit))*(.9+.12*tint);
  }
  float gloss=pow(sat(dot(normalize(sun-ray),m)),23.)*lit;
  vec3 col=(paper*illum+.09*gloss)*(.55+.45*smoothstep(-.03,.34,local.y));
  return mix(col,1.-.183*exp(-max(col-.817,0.)/.183),step(.817,col));
}
vec4 foliage(vec3 n,vec3 ray,float lit,float dist){
  vec4 tex=texture(blade,info.xy,-.47);
  float threshold=mix(.48,.22,smoothstep(2.,16.,dist));
  if(tex.a<threshold)discard;
  float back=step(0.,dot(n,ray));
  vec3 N=back>.5?-n:n;
  float direct=dot(N,sun);
  float through=sat(-direct)*(.56+.44*sat(dot(sun,ray)));
  vec3 green=tex.rgb*info.z;
  green=mix(green,green*vec3(.97,1.,1.24)+vec3(.046,.064,.059),back);
  float skyLight=sat(.47+.37*n.y);
  vec3 env=mix(vec3(.49,.56,.64),vec3(.746,.84,.87),skyLight);
  float edge=pow(1.-sat(dot(N,-ray)),4.);
  vec3 sunlit=vec3(1.,.884,.57)*sat(direct)+vec3(1.21,1.02,.32)*through;
  float sunAmount=.29+.71*lit;
  vec3 color=green*(env+sunlit*sunAmount);
  float reflection=pow(sat(dot(normalize(sun-ray),N)),33.);
  color+=vec3(.235,.259,.216)*(reflection*lit+edge*.22);
  return vec4(air(color,ray,dist),smoothstep(threshold-.01,threshold+.13,tex.a));
}
vec3 timber(inout vec3 n){
  vec3 p=vec3(info.x*2.6,info.y*28.,info.w*18.);
  float warp=noise3(p*vec3(1.,.18,1.)).x;
  p.y+=.62*warp;
  vec3 a=noise3(p),b=noise3(p*vec3(1.6,4.,1.2)),c=noise3(p*vec3(5.,13.,1.));
  float ring=sin(p.y*9.+a.g*3.+b.y*.65);
  float grain=.5+.33*a.y+.18*b.x+.12*ring+.12*c.g+.13*warp;
  vec3 oak=mix(vec3(.36,.172,.077),vec3(.91,.682,.412),sat(grain));
  n=normalize(n+.025*b+.04*c);
  if(info.z<2.5)return oak+.085*noise3(local*180.);
  return info.z<3.5?vec3(.149,.174,.165):vec3(.48,.492,.46);
}
void main(){
  if(mirror&&P.y<-.03)discard;
  vec3 v=P-eye,n=normalize(N),ray=normalize(v);
  float dist=length(v),ao=1.,sunlit=light(P),spec=0.,alpha=1.;
  vec3 c;
  bool green=kind==2||kind==3||kind==11;
  if(kind==7||kind==9||kind==10){outColor=vec4(air(silverBirch(n,ray,sunlit),ray,dist),1.);return;}
  if(kind==8){outColor=foliage(n,ray,sunlit,dist);return;}
  if(green){
    vec4 t=texture(leaves,info.xy,-.43);
    float threshold=mix(.34,.147,smoothstep(1.5,22.,dist));
    if(t.a<threshold)discard;
    alpha=smoothstep(threshold-.015,threshold+.17,t.a);
    c=t.rgb*info.w;
    if(kind==11)c*=vec3(.97,1.02,1.03)+.105*sin(P.y*.84+P.z*.51);
    if(kind==3)c*=mix(vec3(.86,.91,.83),vec3(1.01,.96,.90),sat(tint*2.5-1.83));
    if(kind==2&&info.z<.5)c*=vec3(.737,.835,.88);
    float rim=pow(sat(dot(ray,sun)),4.);
    c+=vec3(.129,.122,.023)*rim*sunlit*info.w;
  }else if(kind==0){
    c=soilColor(n);
    ao=earth(P.xz).g;
  }else if(kind==1){
    vec3 a=noise3(P*vec3(32.,3.,32.)),b=noise3(P*vec3(87.,12.,87.));
    c=vec3(.293,.221,.168)+.076*a.y+.086*b.r;
    if(info.z>.5){
      float m=noise3(P*vec3(10.,66.,10.)).y;
      c=mix(vec3(.76,.74,.67)+.078*a.g,vec3(.15,.139,.116),smoothstep(.47,.77,m+.24*b.x+.24*a.x));
    }
    c*=info.w;
    n=normalize(n+.19*a+.16*b);
    ao=.50+.5*smoothstep(0.,.12,local.y);
  }else if(kind==6){
    c=timber(n)*info.w*1.12;
    ao=.62+.38*smoothstep(.02,.49,local.y);
    spec=info.z>2.5?.32:.165;
  }else if(kind==5){
    outColor=vec4(air(quartzRock(local,n,ray,sunlit),ray,dist),1.);
    return;
  }else{
    vec3 a=noise3(P*4.),b=noise3(P*34.),d=noise3(P*157.);
    c=mix(vec3(.41,.436,.451),vec3(.61,.531,.40),sat(a.y+.43*b.x+.04))+.088*b.g+.115*d.g;
    n=normalize(n+.088*b+.09*d);
    ao=.49+.51*smoothstep(-.13,.52,local.y);
    float wet=1.-smoothstep(.0,.145,P.y);
    spec=.12+.52*wet;
    c*=1.-.35*wet;
  }
  float diffuse=green?.57+.36*dot(n,sun):max(0.,dot(n,sun));
  vec3 ambient=vec3(.599,.674,.758)*(.8+.20*n.y);
  if(green)ambient=vec3(.512,.602,.677);
  vec3 direct=vec3(.859,.77,.584)*diffuse*sunlit;
  c*=tint*ao*(ambient+direct);
  c+=spec*sunlit*pow(sat(dot(n,normalize(sun-ray))),34.);
  if(P.y<0.){
    vec2 p=P.xz;
    float j=abs(noise3(vec3(p*4.,clock*.42)).x+.41*noise3(vec3(p*8.,-clock*.46)).g);
    c*=vec3(.84,1.18,1.09)*(.91+.29*(1.-smoothstep(.021,.144,j)));
  }
  c=air(c,ray,dist);
  c+=vec3(.18,.161,.123)*smoothstep(21.,47.,dist)*(1.-smoothstep(.0,4.,P.y))*.46;
  outColor=vec4(c,alpha);
}`;
  const screen=pre+`
out vec2 clip;
void main(){
  clip=2.*vec2((gl_VertexID<<1)&2,gl_VertexID&2)-1.;
  gl_Position=vec4(clip,.999999,1.);
}`;
  const horizon=common+`
in vec2 clip;
out vec4 outColor;
void main(){outColor=vec4(sky(normalize(basis*vec3(clip/lens,1.))),1.);}
`;
  const surface=pre+`
out vec3 P;
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  P=vec3(p.x-.5,0,p.y-.5)*54.;
  gl_Position=project(P);
}`;
  const water=common+`
in vec3 P;
uniform sampler2D reflection;
uniform vec2 resolution;
uniform vec3 waves[3];
out vec4 outColor;
void main(){
  vec2 p=P.xz;
  vec3 view=P-eye,ray=normalize(view);
  float t=clock,dist=length(view);
  float depth=max(.0,(210.-earth(p).r*255.)/45.);
  vec2 drift=vec2(.59,-.24)*t;
  vec2 shift=noise3(vec3(p*.59+drift*.23,t*.104)).xy;
  vec2 slope=noise3(vec3(p*vec2(1.36,4.83)+drift+shift*.72,t*.31)).xy*.025;
  slope+=noise3(vec3(p*vec2(3.82,12.28)-drift*1.55+shift,t*.49)).xy*.017;
  slope+=noise3(vec3(p*vec2(14.,32.)+drift*3.71,t*.86)).xy*.012;
  slope+=.008*shift;
  for(int i=0;i<3;i++){
    vec2 q=p-waves[i].xy;
    float age=t-waves[i].z,r=length(q),front=r-age*.77;
    slope+=q/(r+.01)*sin(front*37.)*.098*exp(-abs(front)*6.2)*sat(1.-age*.53);
  }
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  vec3 d=reflect(ray,n);
  float ndv=sat(dot(n,-ray)),lit=light(P);
  float f=.052+.877*pow(1.-ndv,4.);
  vec2 uv=gl_FragCoord.xy/resolution;
  vec2 refl=vec2(uv.x,1.-uv.y)+vec2(dot(slope,basis[0].xz)*.43,d.y+ray.y)*vec2(.83,.77);
  vec3 skyColor=texture(reflection,clamp(refl,.001,.999)).rgb;
  float thick=1.-exp(-depth*(.74+.65/(.25+ndv)));
  vec3 base=mix(vec3(.10,.574,.516),vec3(.024,.24,.261),smoothstep(.41,3.6,depth+shift.x*.39));
  base*=.62+.38*lit;
  base=air(base,ray,dist*.6);
  float spark=dot(d,sun);
  float glitter=(pow(max(0.,spark),850.)*.57+pow(max(0.,spark),7200.)*2.)*lit;
  float a=f+(1.-f)*thick;
  vec3 c=mix(base,skyColor*vec3(.92,.978,1.),f/a);
  c+=glitter*vec3(1.,.87,.66)+.064*pow(max(0.,spark),49.);
  float fringe=1.-smoothstep(.004,.027,abs(depth-.023-.024*shift.x-.46*slope.y));
  c+=.124*fringe;
  outColor=vec4(c,a);
}`;
  // A shallow depth of field for specimen views only. Far samples cannot
  // gather near colour and paint a green halo over the lake behind the twig.
  const lensBlur=pre+`
in vec2 clip;
uniform sampler2D photograph;
uniform highp sampler2D distances;
uniform vec2 resolution;
uniform float focus;
out vec4 outColor;
float blurAt(vec2 uv){
  float invZ=(1.0003-texture(distances,uv).r)/.0345;
  return smoothstep(.055,.97,abs(1.-focus*invZ));
}
void main(){
  vec2 uv=clip*.5+.5;
  float b=blurAt(uv);
  float aperture=focus<.51?.031:focus<1.?.016:.009;
  vec3 sum=texture(photograph,uv).rgb;float mass=1.;
  if(b>.003){
    vec2 radius=aperture*b*resolution.y/resolution;
    vec2 d=vec2(.62,.7846);
    for(int i=0;i<22;i++){
      d=mat2(-.73737,.67549,-.67549,-.73737)*d;
      vec2 q=uv+d*radius*sqrt((float(i)+.5)/22.);
      float weight=smoothstep(-.43,.02,blurAt(q)-b);
      vec3 color=textureLod(photograph,q,max(0.,log2(radius.y*resolution.y*.23))).rgb;
      sum+=color*weight;mass+=weight;
    }
  }
  outColor=vec4(sum/mass,1.);
}`;
  return {vert,depth,frag,screen,horizon,surface,water,lensBlur};
})();
