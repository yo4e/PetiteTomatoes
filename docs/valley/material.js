// Lighting and procedural textures, in metres. No texture depends on the LOD.
// Shader coordinates: +Y is up. The camera looks down -Z at yaw = pitch = 0.
const ValleyArt=(()=>{
  const header=`#version 300 es
precision highp float;
precision highp int;
uniform vec3 eye,fw,rt,up;
uniform vec2 lens;
const vec3 sun=normalize(vec3(-.84, .92,.38));
const vec3 sx=normalize(cross(vec3(0,1,0),sun));
const vec3 sy=cross(sun,sx);
vec3 projectSun(vec3 p){return vec3(dot(p,sx)/25.,dot(p,sy)/25.,-dot(p,sun)/40.);}
`;
  const vertex=header+`
layout(location=0) in vec3 position;
layout(location=1) in vec4 normalAO;
layout(location=2) in vec3 cell;
uniform float pitch;
uniform vec3 origin;
uniform int stage;
out vec3 vpos;
out vec4 normal;
#ifdef BALL
flat out vec4 sphere;
#endif
void main(){
  vec4 ball=vec4((cell+.5)*pitch,.5*pitch);
  vpos=origin+(stage<2?position*ball.w+ball.xyz:position/512.);
  normal=normalAO;
#ifdef BALL
  sphere=vec4(origin+ball.xyz,ball.w);
#ifdef LIGHT
  vpos=sphere.xyz+ball.w*(position.x*sx+position.y*sy);
#else
  vec3 c=sphere.xyz-eye;
  float d=max(.0001,length(c));
  vec3 view=c/d;
  vec3 side=normalize(cross(view,abs(view.y)>.998?vec3(1,0,0):vec3(0,1,0)));
  vec3 above=cross(side,view);
  float k=max(.0001,1.-ball.w*ball.w/(d*d));
  vpos=eye+c*k+sqrt(k)*ball.w*(position.x*side+position.y*above);
#endif
#endif
#ifdef LIGHT
  gl_Position=vec4(projectSun(vpos),1.);
#else
  vec3 v=vpos-eye;
  float z=dot(v,fw);
  gl_Position=vec4(vec2(dot(v,rt),dot(v,up))/lens,z*1.001501-.150113,z);
#endif
}`;
  const ballDepth=header+`
flat in vec4 sphere;
in vec3 vpos;
void main(){
  vec3 delta=vpos-sphere.xyz;
  float h=sphere.w*sphere.w-dot(delta,delta);
  if(h<0.)discard;
  gl_FragDepth=.5+.5*projectSun(vpos+sqrt(h)*sun).z;
}`;
  const quad=header+`
out vec2 uv;
void main(){
  uv=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  gl_Position=vec4(uv,1.,1.);
}`;
  const haze=`
uniform sampler2D grain;
float noise(vec2 p){return texture(grain,p).b;}
vec3 horizon(float g){return mix(vec3(.78,.9,.90),vec3(1.,.93,.74),g);}
float gleam(vec3 d){return pow(max(dot(d,normalize(vec3(-.59,.43,-1.))),0.),4.);}
`;
  const sky=header+haze+`
in vec2 uv;
out vec4 outColor;
void main(){
  vec3 d=normalize(fw+rt*uv.x*lens.x+up*uv.y*lens.y);
  float h=max(d.y,0.),g=gleam(d);
  vec3 color=mix(horizon(g),vec3(.205,.622,.8),smoothstep(-.05,.76,h));
  vec2 q=d.xz/(h+.09)*.08;
  float f=noise(q)+.3*noise(q*2.)+.1*noise(q*5.);
  float cloud=smoothstep(.65,.85,f)*smoothstep(.04,.33,h);
  color=mix(color,mix(vec3(.95,.962,.946),vec3(1.,.977,.86),g),cloud*.94);
  color+=g*vec3(.17,.12,.045)+pow(g,18.)*vec3(.38,.29,.096);
  outColor=vec4(color,1.);
}`;
  const surface=header+haze+`
precision highp sampler2DShadow;
uniform sampler2DShadow depthMap;
uniform sampler2D garden;
uniform vec4 paint;
uniform int stage,pattern;
uniform float texel;
in vec3 vpos;
in vec4 normal;
#ifdef BALL
flat in vec4 sphere;
#endif
out vec4 outColor;
float penumbra(vec3 p,vec3 n) {
  vec3 uv=projectSun(p+(.02+.8*texel*50.)*n);
  if(max(abs(uv.x),abs(uv.y))>.995||abs(uv.z)>.997)return 1.;
  uv=uv*.5+.5;
  uv.z-=.00032;
  vec2 v=vec2(.92,.38)*texel*1.08, w=vec2(-v.y,v.x);
  return (texture(depthMap,uv+vec3(v,0))+texture(depthMap,uv-vec3(v,0))
         +texture(depthMap,uv+vec3(w,0))+texture(depthMap,uv-vec3(w,0))
         +texture(depthMap,uv))*.20;
}
float hash(vec2 p){
  vec3 t=fract(p.xyx*vec3(.1031,.1030,.0973));
  t+=dot(t,t.yzx+33.33);return fract((t.x+t.y)*t.z);
}
// Irregular fragments of colour, aligned to the world rather than the
// camera, give the leaves and the grassy path their stipple.
float fleck(vec2 q,float size) {
  vec2 u=floor(q),b=fract(q)-.5;
  float r=hash(u),a=6.28*r;
  b=mat2(cos(a),sin(a),-sin(a),cos(a))*b;
  float k=length(b*vec2(1.,2.25));
  float feather=clamp(fwidth(q.x)+fwidth(q.y),.025,.27);
  return (1.-smoothstep(size-feather,size+feather,k))*smoothstep(.3,1.,r);
}
void main(){
#ifdef BALL
  vec3 ray=normalize(vpos-eye),c=sphere.xyz-eye;
  vec3 delta=ray*dot(c,ray)-c;
  float h2=sphere.w*sphere.w-dot(delta,delta);
  if(h2<0.)discard;
  vec3 n=(delta-ray*sqrt(h2))/sphere.w;
  vec3 p=sphere.xyz+n*sphere.w,D=p-eye;
  float z=dot(D,fw);
  if(z<.075)discard;
  gl_FragDepth=.5+.5*(1.001501-.150113/z);
#else
  vec3 n=normalize(normal.xyz),p=vpos,D=p-eye;
#endif
  vec3 d=normalize(D);float dist=length(D);
  int kind=int(paint.w+.1);
  vec3 col=paint.rgb;
  vec2 q=vec2(p.x-.63*p.z,p.y+.78*p.z);
  vec4 fine=texture(grain,q*.24);
  vec4 broad=texture(grain,q*.046);
  vec4 site=texture(garden,clamp(p.xz/48.+.5,.002,.998));
  float diffuse=dot(n,sun);
  float live=1.,shade=1.;
  if(pattern==1) {
    if(kind==0){
      vec4 a=texture(grain,p.xz*.085);
      vec4 b=texture(grain,p.xz*.48);
      vec4 c=texture(grain,p.xz*.024);
      float road=1.47*sin(p.z*.43-.25)-.48+.47*sin(p.z*.93+1.6);
      float r=abs(p.x-road+.32*(c.b-.5));
      float edge=r+(a.b-.5)*.86+(b.b-.5)*.255;
      float path=1.-smoothstep(.82,1.09,edge);
      vec3 grass=mix(vec3(.234,.528,.225),vec3(.79,.84,.288),smoothstep(.19,.84,c.b*.68+a.b*.32));
      grass=mix(grass,vec3(.078,.359,.234),.35*site.g);
      vec3 dirt=mix(vec3(.94,.803,.527),vec3(.78,.567,.34),smoothstep(.18,.82,a.b));
      col=mix(grass,dirt,path);
      col+=(b.g-.5)*.177+(c.g-.5)*.1+(a.a-.5)*.096;
      col+=mix(vec3(.32,.37,.16),vec3(.155,.103,.069),path)*fleck(p.xz*8.,.34);
      col-=.13*fleck(p.xz*5.7+.6,.39);
      if(edge>1.)col+=vec3(.29,.2,.09)*fleck(p.xz*3.5,.13)*step(.6,a.b);
      shade*=1.-site.r*.63;
    }else if(kind==1){
      vec2 t=vec2((p.x+p.z*.71)*.79,p.y*.118+.04*p.z);
      float v=.57*noise(t+vec2(.097*broad.b+.059*fine.r,0))+.43*noise(vec2(p.z-p.x*.74+.08*fine.b,.18*p.y));
      float lines=smoothstep(.26,.69,v);
      col=mix(vec3(.348,.167,.117),vec3(.654,.357,.195),lines);
      col+=.07*(fine.a-.5)+.105*(fine.g-.5);
      col=mix(col,vec3(.37,.45,.12),.7*(1.-smoothstep(0.,.56+.37*broad.b,p.y)));
    }else if(kind==2||kind==4){
      // Leaves brighten at the tips, with cooler colours underneath.
      float h=smoothstep(.13,.91,broad.b*.45+fine.b*.28+.27*(.5+n.y*.5));
      float dotLeaf=fleck(q*6.+.3*fine.r,.39);
      vec3 low=col*vec3(.54,.65,.84);
      vec3 high=col*vec3(1.08,1.08,.95)+vec3(.077,.088,.031);
      col=mix(low,high,h)+.12*(fine.g-.5)+.15*dotLeaf;
      col+=.115*(fine.a-.5);
      live=1.065;
    }else if(kind==3){
      vec4 st=texture(grain,q*.089);
      float strata=sin(p.y*10.+p.x*1.7+st.b*4.+fine.r*.47);
      col+=(broad.b-.5)*.22+(fine.b-.5)*.187+(fine.a-.5)*.088;
      col-=.063*smoothstep(.79,1.,strata);
      float lichen=smoothstep(.67,.8,st.b*.74+fine.b*.26);
      col=mix(col,vec3(.51,.648,.205),.6*lichen*smoothstep(-.1,.74,n.y));
    }else if(kind==6){
      float v=sin(p.y*48.+noise(q*vec2(.12,.71))*9.);
      col=mix(vec3(.7,.26,.092),vec3(1.,.69,.18),.5+.28*v);
    }
  }else if(stage==2){
    col=mix(vec3(.48,.757,.66),col,.26);
  }
  float light=penumbra(p,n);
  float ao=normal.w*(.79+.21*smoothstep(-.025,.62,p.y));
  if(kind==0)ao=1.;
  float skyLight=.5+.5*n.y;
  float airy=kind==2||kind==4?.145:0.;
  vec3 ambient=mix(vec3(.28,.25,.30),vec3(.68,.77,.94),skyLight);
  vec3 direct=vec3(.773,.609,.376)*light*(max(0.,diffuse)*.82+.13+airy);
  vec3 color=col*(ambient*ao+direct)*shade*live;
  color+=vec3(.035,.073,.113)*(.86-.74*light)*ao;
  if(kind==5)color+=col*.24;
  if(kind==6)color+=vec3(.38,.167,.027);
  if(stage==1){
    color*=.46+.54*pow(max(dot(n,-d),0.),.59);
    color+=.32*vec3(1.,1.,.91)*pow(max(0.,dot(n,normalize(vec3(-.45,.72,.43)-d))),17.);
  }
  float rim=pow(1.-max(0.,dot(-d,n)),3.);
  color+=clamp(rim,0.,1.)*max(0.,diffuse+.15)*vec3(.34,.255,.11)*light;
  float fog=1.-exp(-.00148*max(0.,dist-5.)*max(0.,dist-5.));
  float g=gleam(d);
  vec3 mist=mix(vec3(.44,.665,.749),horizon(g),smoothstep(6.,62.,dist)*.81);
  color=mix(color,mist,fog);
  color+=vec3(.14,.081,.014)*g*smoothstep(2.,19.,dist);
  outColor=vec4(color,1.);
}`;
  function textures(groups){
    const N=256, values=new Float32Array(N*N);
    let state=184613;
    for(let i=0;i<values.length;i++){state=Math.imul(1664525,state)+1013904223>>>0;values[i]=state/4294967296}
    const mix=(a,b,k)=>a+(b-a)*k;
    function at(x,y,s){
      const i=Math.floor(x/s),j=Math.floor(y/s),k=256/s-1;
      let u=x/s-i,v=y/s-j;u=u*u*(3-2*u);v=v*v*(3-2*v);
      return mix(mix(values[i+256*j],values[(i+1&k)+256*j],u),
        mix(values[i+256*(j+1&k)],values[(i+1&k)+256*(j+1&k)],u),v)
    }
    const noise=new Uint8Array(N*N*4),garden=new Uint8Array(N*N*4);
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      const j=4*(x+N*y),a=at(x,y,32),b=at(x,y,4);
      noise[j]=a*255;noise[j+1]=b*255;
      noise[j+2]=255*(.37*a+.27*at(x,y,16)+.19*at(x,y,8)+.115*b+.055*at(x,y,2));
      noise[j+3]=values[j/4]*255;
    }
    for(const g of groups){
      if(g.kind==='soil'||g.kind==='ridge')continue;
      const stamp=(x,z,r,c,opacity)=>{
        const u=N*(.5+x/48)-.5,v=N*(.5+z/48)-.5,R=N*r/48;
        for(let y=Math.max(0,Math.floor(v-R));y<Math.min(N,v+R+1);y++)
          for(let i=Math.max(0,Math.floor(u-R));i<Math.min(N,u+R+1);i++){
            const j=4*(i+N*y)+c,q=Math.max(0,1-((i-u)**2+(y-v)**2)/(R*R));
            garden[j]=Math.max(garden[j],255*q*q*opacity)
          }
      };
      if(g.kind==='arch'){for(const dx of [-2.94,2.94])stamp(g.x+dx,g.z,2.46,0,1)}
      else stamp(g.x,g.z,g.s*(g.kind==='bloom'?7:4),0,g.kind==='bloom'?.58:1);
      if(g.kind==='tree')stamp(g.x,g.z,6*g.s,1,1);
    }
    return [noise,garden]
  }
  return {header,vertex,quad,sky,surface,ballDepth,textures}
})();
