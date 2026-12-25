/* Petite Union · MIT · Copyright (c) 2026 Yoshie Yamada
   A union of spheres in arbitrary coordinates. No mesh, global origin
   assumption, required sphere, object type, camera or rendering dependency. */
(function(root,api){
  if(typeof module==='object' && module.exports) module.exports=api;
  else root.PetiteUnion=api;
})(globalThis, (function(){
'use strict';
function compile({balls,k=0}={}){
  if(!Array.isArray(balls)||!balls.length||!Number.isFinite(k)||k<0)
    throw new TypeError('Expected a nonempty balls array and finite k >= 0');
  const n=balls.length,B=new Float64Array(n*4),d=new Float64Array(n);
  let lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
  for(let i=0;i<n;i++){
    const b=balls[i];
    if(!Array.isArray(b)||b.length!==4||!Array.from(b).every(Number.isFinite)||!(b[3]>0))
      throw new TypeError('Invalid [x,y,z,r] at index '+i);
    B.set(b,i*4);
    for(let j=0;j<3;j++){
      lo[j]=Math.min(lo[j],b[j]-b[3]);hi[j]=Math.max(hi[j],b[j]+b[3]);
    }
  }
  // Each additional radius needed by the smooth minimum is bounded by k/2.
  const center=lo.map((x,j)=>(x+hi[j])/2);
  let radius=0;
  for(let i=0;i<B.length;i+=4)
    radius=Math.max(radius,Math.hypot(B[i]-center[0], B[i+1]-center[1], B[i+2]-center[2])+B[i+3]);
  radius+=k*.5*(1-1/n);
  // Project the negative distances onto a simplex. The threshold decreases
  // until only active terms remain. No pairwise fold or preferred sphere.
  function distance(x,y,z){
    let m=Infinity;
    for(let i=0;i<n;i++){
      const a=x-B[4*i],b=y-B[4*i+1],c=z-B[4*i+2];
      d[i]=Math.sqrt(a*a+b*b+c*c)-B[4*i+3];
      if(d[i]<m)m=d[i];
    }
    if(k===0||n===1)return m;
    let t=k,prev=n+1;
    for(let step=0;step<n;step++){
      let sum=0,count=0;
      for(let i=0;i<n;i++){const v=d[i]-m;if(v<t){sum+=v;count++}}
      if(count===prev)break;
      prev=count;t=(k+sum)/count;
    }
    let s=0;
    for(let i=0;i<n;i++){const gap=Math.max(0,t-(d[i]-m));s+=gap*gap}
    return m+t-.5*(k+s/k);
  }
  // Trace from outside along a ray. A non-positive starting sample counts
  // as contact at t=0. Finite step counts and epsilon limit grazing accuracy.
  function trace(origin,dir,{steps=144,epsilon=radius*1e-5}={}){
    for(const p of [origin,dir]){
      if(!p||p.length!==3||!Number.isFinite(p[0])||!Number.isFinite(p[1])||!Number.isFinite(p[2]))
        throw new RangeError('Expected a finite 3-vector');
    }
    if(!Number.isInteger(steps)||steps<1||!Number.isFinite(epsilon)||epsilon<=0)
      throw new RangeError('Invalid tracing options');
    const len=Math.hypot(...dir);
    if(!Number.isFinite(len)||len===0)throw new RangeError('Invalid direction');
    const [u,v,w]=Array.from(dir,a=>a/len),[x,y,z]=origin;
    // Exact nearest sphere for a hard union. A grazing miss on one
    // sphere must never consume the step budget for all the others.
    if(k===0||n===1){
      let t=Infinity;
      for(let i=0;i<B.length;i+=4){
        const a=B[i]-x,b=B[i+1]-y,c=B[i+2]-z,r=B[i+3];
        const q=a*u+b*v+c*w;
        const h=r*r-(a-q*u)**2-(b-q*v)**2-(c-q*w)**2;
        if(h<0)continue;
        const dt=Math.sqrt(h);
        if(q+dt>=0)t=Math.min(t,Math.max(0,q-dt));
      }
      return Number.isFinite(t)?{t,point:[x+u*t,y+v*t,z+w*t],steps:1}:null;
    }
    const X=x-center[0],Y=y-center[1],Z=z-center[2];
    const q=-(X*u+Y*v+Z*w),h=q*q+radius*radius-X*X-Y*Y-Z*Z;
    if(h<0)return null;
    const end=q+Math.sqrt(h);
    let t=Math.max(0,q-Math.sqrt(h));
    for(let j=0;j<steps && t<=end+epsilon;j++){
      const e=distance(x+u*t,y+v*t,z+w*t);
      if(e<=epsilon)return {t,point:[x+u*t,y+v*t,z+w*t],steps:j+1};
      t+=e;
    }
    return null;
  }
  return {distance,trace,center,radius,count:n,k,pack:()=>Float32Array.from(B)};
}
// The WebGL variant expects contiguous vec4 tuples, xyz and physical radius.
// A zero radius marks unused uniform slots. Set the caller's own batch size.
function glsl(stride,groups=1){
  if(!Number.isSafeInteger(stride)||!Number.isSafeInteger(groups)||stride<1||groups<1)throw RangeError('Invalid capacity');
  return `
uniform vec4 lobes[${stride*groups}];
uniform float softness;
const int CAP=${stride};
float unionDistance(vec3 p,int offset,out int nearest){
  float d[CAP],m=1e20;
  nearest=-1;
  for(int j=0;j<CAP;j++){
    vec4 s=lobes[offset+j];
    d[j]=s.w>0.?length(p-s.xyz)-s.w:1e20;
    if(d[j]<m){m=d[j];nearest=j;}
  }
  if(softness<=0.||nearest<0)return m;
  float t=softness;int prev=CAP+1;
  for(int iter=0;iter<CAP;iter++){
    float sum=0.;int n=0;
    for(int j=0;j<CAP;j++){
      float a=d[j]-m;
      if(a<t){sum+=a;n++;}
    }
    if(n==prev)break;
    prev=n;t=(softness+sum)/float(n);
  }
  float sqr=0.;
  for(int j=0;j<CAP;j++){
    float a=max(t-(d[j]-m),0.);
    sqr+=a*a;
  }
  return m+t-.5*(softness+sqr/softness);
}
vec3 unionNormal(vec3 p,int offset,float e){
  int j;vec3 a=vec3(e,0.,0.);
  vec3 g=vec3(unionDistance(p+a.xyy,offset,j)-unionDistance(p-a.xyy,offset,j),
              unionDistance(p+a.yxy,offset,j)-unionDistance(p-a.yxy,offset,j),
              unionDistance(p+a.yyx,offset,j)-unionDistance(p-a.yyx,offset,j));
  return length(g)>1e-9?normalize(g):vec3(0.,1.,0.);
}
bool unionHit(vec3 start,vec3 dir,float span,int offset,float eps,out vec3 pos,out int nearest){
  if(softness<=0.){
    float best=span;
    nearest=-1;
    for(int j=0;j<CAP;j++){
      vec4 s=lobes[offset+j];
      if(s.w<=0.)continue;
      vec3 a=s.xyz-start;
      float q=dot(a,dir);
      vec3 delta=a-q*dir;
      float h=s.w*s.w-dot(delta,delta);
      if(h<0.)continue;
      float dt=sqrt(h);
      if(q+dt<0.)continue;
      float t=max(0.,q-dt);
      if(t<=best){best=t;nearest=j;}
    }
    pos=start+best*dir;
    return nearest>=0;
  }
  float t=0.;
  for(int stepNo=0;stepNo<112;stepNo++){
    pos=start+t*dir;
    float e=unionDistance(pos,offset,nearest);
    if(e<eps)return true;
    t+=e;
    if(t>span)break;
  }
  return false;
}
`;
}
return {compile,glsl};
})());
