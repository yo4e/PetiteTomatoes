// Coordinates and procedural textures live on the specimen, lighting in the studio.
globalThis.StoneShaders = (() => {
  const pass = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 position;
  uniform mat3 lightFrame;
  void main(){
    gl_Position=vec4((lightFrame*position)*vec3(.48,.48,-.48),1.);
  }`;
  const depth = `#version 300 es
  precision highp float;
  void main(){}`;
  const vert = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 position;
  layout(location=1) in vec3 normal;
  uniform mat3 camera;
  uniform vec2 scale;
  uniform float lift;
  out vec3 pos, norm;
  void main(){
    pos=position;
    norm=normal;
    vec3 v=camera*position;
    float w=1.-v.z*.128;
    gl_Position=vec4(v.xy*scale+vec2(0.,lift)*w,-v.z*.25,w);
  }`;
  const full = `#version 300 es
  void main(){
    vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
    gl_Position=vec4(p*2.-1.,0.99999,1.);
  }`;
  const shared = `#version 300 es
  precision highp float;
  precision highp sampler3D;
  precision highp sampler2DShadow;
  uniform mat3 camera,lightFrame;
  uniform vec2 resolution,scale;
  uniform float lift;
  uniform sampler2DShadow shadowMap;
  uniform sampler3D field;
  uniform int stage;
  out vec4 color;
  float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))))-.5;}
  vec3 noise3(vec3 p){return texture(field,p/64.).rgb*2.-1.;}

  float shade(vec3 p,float blur,float bias){
    vec3 coord=(lightFrame*p)*vec3(.24,.24,-.24)+.5;
    coord.z=clamp(coord.z-bias,.001,.999);
    float lit=0.;
    vec2 dir=vec2(0.,1.);
    for(int i=0;i<12;i++){
      dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
      vec2 uv=coord.xy+dir*blur*sqrt((float(i)+.5)/12.);
      lit+=texture(shadowMap,vec3(uv,coord.z));
    }
    return lit/12.;
  }`;
  const floor = shared + `
  void main(){
    vec2 uv=gl_FragCoord.xy/resolution;
    vec2 q=(uv*2.-1.-vec2(0.,lift))/scale;
    vec3 ro=transpose(camera)*vec3(0.,0.,7.8125);
    vec3 rd=transpose(camera)*vec3(q,-7.8125);
    vec3 p=ro+rd*((-ro.y-.716)/min(rd.y,-.0001));
    float dist=length(p.xz*vec2(.77,1.));
    float light=.935+.036*uv.y-.039*uv.x-.038*dot(uv-.5,uv-.5);
    float floorGrain=noise3(vec3(q*4.,.1)).r*.004+noise3(vec3(q*63.,.3)).g*.007;
    vec3 rgb=vec3(1.,.994,.968)*light+floorGrain;
    float alpha=smoothstep(.01,.22, -rd.y)*smoothstep(.2,.38,ro.y);
    if(alpha>0.&&dist<3.5){
      float edge=1.-smoothstep(2.,3.,dist);
      float occ=1.-shade(p,.014+.047*smoothstep(.78,2.1,dist),.0009);
      float pool=exp(-dot(p.xz*vec2(.68,1.),p.xz*vec2(.68,1.))*.73);
      float contact=exp(-pow(max(.0,dist-.38),1.44)*8.);
      float dark=pool*.35+contact*.36+occ*(.063+.19*pool);
      rgb*=1.-vec3(1.01,.99,.96)*edge*alpha*min(.92,dark);
    }
    color=vec4(rgb+grain(gl_FragCoord.xy)*.014,1.);
  }`;
  // The studio and lake share the exact same specimen-space material.
  // It reads p, N, stage, field and noise3, and yields base, M, rgh, ao.
  const mineral = Object.freeze({
    joint: `  // Approximate cell borders serve as intermittent hairline fractures.
  float joint(vec3 p){
    vec3 i=floor(p), f=fract(p);
    vec2 d=vec2(9.);
    for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec3 cell=vec3(x,y,z);
      vec3 n=texelFetch(field,ivec3(i+cell)&ivec3(63),0).rgb;
      vec3 v=cell+.14+.72*n-f;
      float r=dot(v,v);
      if(r<d.x)d=vec2(r,d.x);else d.y=min(d.y,r);
    }
    return sqrt(d.y)-sqrt(d.x);
  }
`,
    surface: `    float quartz=0., rgh=.7, ao=1., height=0.;
    vec3 base=vec3(.55,.565,.57);
    vec3 dx=dFdx(p),dy=dFdy(p);
    float footprint=max(length(dx),length(dy));
    if(stage>0){
      vec3 a=noise3(p*2.17+.3),b=noise3(p*5.79+a*.59);
      vec3 c=noise3(p*14.4+b*.54),d=noise3(p*37.2+c*.74);
      vec3 e=noise3(p*99.+d*.39),f=noise3(p*242.);
      vec3 g=noise3(p*490.),h=noise3(p*1105.);
      float cloud=a.x*.54+b.x*.32+c.x*.21+d.x*.15;
      float band=p.y+.174*p.x-.23*p.z+.023*b.g+.009*c.r;
      vec3 slate=noise3(vec3(p.x*6.,band*77.,p.z*6.)+d*.46);
      vec3 schist=noise3(vec3(p.x*19.,band*256.,p.z*17.)+d*.55+e*.55);
      float layers=slate.r*.57+schist.x*.55;
      vec3 warp=.09*a+.04*b+.021*c+.009*d+.003*e;
      float j=joint((p+warp)*vec3(2.8,3.2,2.9));
      float fissure=1.-smoothstep(.004,.014+footprint*1.6,j);
      float crack=fissure*smoothstep(-.45,.24,c.y+cloud*.36+b.z*.74);
      float dust=dot(e,vec3(.28,.45,.18))+f.x*.62+g.y*.68+h.x*.61;
      float mica=smoothstep(.47,.88,dust+.47*d.g);
      float pits=1.-smoothstep(-.85,-.38,dust+.47*e.b);
      // Intersect a thin, faulted quartz bed with the actual 3D surface.
      float seam=p.x+.79*p.y+.145*p.z-.225;
      seam+=.084*a.y+.048*b.y+.019*c.x+.009*d.y+.004*e.g;
      seam+=.031*smoothstep(.0,.011,band-.207);
      float width=.036+.023*b.b+.011*d.r+.008*e.g;
      float delta=abs(seam)-width;
      float bleached=1.-smoothstep(-.005,.032,delta);
      quartz=1.-smoothstep(-.004,.006+footprint,delta+.004*f.z);
      float split=abs(seam+.117+.14*p.y+.041*a.z+.017*c.r);
      float thread=abs(seam-.083-.12*b.x+.024*c.g);
      float lode=1.-smoothstep(.002,.012+footprint,min(split,thread));
      quartz=max(quartz,lode*smoothstep(-.21,.45,a.b+.5*c.b));
      float oxide=smoothstep(.18,.59,a.z*.56+b.x*.48+c.z*.37+d.y*.33+e.z*.34+f.r*.21+.16*bleached);
      float tint=.381+.166*cloud+.066*layers+.061*d.z+.11*dust+.14*mica-.122*pits;
      base=vec3(.935,.976,1.004)*tint+vec3(.034,.022,.011)*b.y;
      base=mix(base,vec3(.535,.391,.264)+dust*.14+cloud*.12,oxide*.83);
      base+=vec3(.11,.085,.049)*bleached;
      vec3 mineral=vec3(.78,.767,.727)+.085*c.b+.106*dust-.092*pits+.066*mica;
      base=mix(base,min(vec3(.95),mineral),quartz*.93);
      base*=1.-crack*.67;
      ao=1.-.14*pits-.28*crack-.13*(1.-smoothstep(.002,.068,j));
      height=.007*layers+.008*d.z+.006*e.r+.004*f.x+.0025*g.z+.0015*h.y;
      height+=.0045*mica-.004*pits-.009*crack+.006*quartz+.012*c.b;
      height*=.63-.22*quartz;
      rgh=.72-.21*quartz-.22*mica;
    }
    // Screen derivatives resolve sub-triangle mineral grains at the current scale.
    vec3 U=cross(dy,N),W=cross(N,dx);
    float det=dot(dx,U);
    vec3 grad=sign(det)*(dFdx(height)*U+dFdy(height)*W);
    vec3 M=normalize(N-grad/max(abs(det),1.e-9));
`
  });
  const frag = shared + `
  in vec3 pos, norm;
${mineral.joint}  void main(){
    vec3 p=pos;
    vec3 V=normalize(transpose(camera)*vec3(0.,0.,7.8125)-p);
    vec3 L=transpose(lightFrame)*vec3(0.,0.,1.);
    vec3 N=normalize(norm);
${mineral.surface}    float visibility=shade(p+N*.004,.0033,.0014);
    float diffuse=max(0.,dot(M,L))*.82+max(0.,dot(N,L))*.18;
    float bounce=clamp(N.y*.5+.5,0.,1.);
    float occ=smoothstep(-.83,-.17,p.y);
    float fres=pow(1.-max(0.,dot(V,M)),4.);
    vec3 H=normalize(V+L);
    float highlight=pow(max(0.,dot(M,H)),mix(130.,14.,rgh))*(1.-rgh);
    vec3 env=mix(vec3(.19,.16,.13),vec3(.52,.63,.75),bounce);
    env*=.42+.58*occ;
    vec3 rimdir=transpose(camera)*normalize(vec3(.87,.63,-.68));
    float rim=max(0.,dot(rimdir,M));
    vec3 illum=env + vec3(1.,.927,.81)*1.7*diffuse*visibility + vec3(.58,.71,.91)*rim*.68;
    vec3 result=pow(max(base,.025),vec3(2.2))*illum;
    result+=vec3(1.,.944,.86)*highlight*visibility*.117+(.008+.035*fres)*bounce+.024*rim*rim;
    result*=ao*mix(.18,1.,smoothstep(-.74,-.34,p.y));
    result=pow(result,vec3(.454545));
    result=1.074*result-.039;
    result=mix(result,1.-.17*exp(-max(result-.83,0.)/.17),step(.83,result));
    color=vec4(result+grain(gl_FragCoord.xy)*.008,1.);
  }`;
  return {pass,depth,vert,full,floor,frag,mineral};
})();
