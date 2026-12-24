'use strict';
// Coordinates in units of a typical fruit radius. The fourth component
// of a control point is a radius. Use one, two, or all three distinct sites.
globalThis.BowlModel=function BowlModel(seed=20261224,fine=true){
  const {sin:S,cos:C,PI,abs,exp,sqrt,hypot,max,min}=Math,tau=PI*2,up=[0,1,0];
  const add=(p,q,k=1)=>[p[0]+k*q[0],p[1]+k*q[1],p[2]+k*q[2]];
  const sub=(p,q)=>add(p,q,-1),mul=(p,k)=>[p[0]*k,p[1]*k,p[2]*k];
  const unit=p=>mul(p,1/(hypot(...p)||1));
  const dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
  const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
  const radial=(u,v,a)=>add(mul(u,C(a)),v,S(a));
  const side=n=>unit(cross(n,abs(n[2])<.87?[0,0,1]:up));
  const point=(p,r)=>[...p,r];
  function simplex(a,b=a,c=b){
    return (u,v,n)=>{
      const w=1-u-v,r=w*a[3]+u*b[3]+v*c[3];
      return [w*a[0]+u*b[0]+v*c[0]+r*n[0],w*a[1]+u*b[1]+v*c[1]+r*n[1],w*a[2]+u*b[2]+v*c[2]+r*n[2]];
    };
  }
  // Each part has a private sequence. A cheaper tessellation or a new drop
  // on fruit #2 must not change a single sepal on fruit #3.
  function stream(index){
    let s=(seed^Math.imul(index+1,0x9e3779b9))>>>0;
    return (a=0,b=1)=>{
      let v=s=(s+0x6D2B79F5)>>>0;
      v=Math.imul(v^v>>>15,v|1);
      v^=v+Math.imul(v^v>>>7,v|61);
      return a+(b-a)*((v^v>>>14)>>>0)/4294967296;
    };
  }
  const raw=[],idx=[],fruit=new Float32Array(16),anchors=new Float32Array(12);
  const vertex=(p,n,u,v)=>raw.push(...p,...n,kind,id,u,v);
  const quad=(a,b,c,d)=>idx.push(a,b,c,c,b,d);
  let kind=0,id=0;
  // Estimate smooth normals from adjacent rows, including the periodic seam.
  function grid(nx,ny,fn,wrap=false,poles=0){
    const w=nx+1,base=raw.length/10;
    let prev,row,next;
    const sample=j=>Array.from({length:w},(_,i)=>fn(i/nx,j/ny));
    for(let j=0;j<=ny;j++){
      prev=row;row=next||sample(0);next=j===ny?null:sample(j+1);
      for(let i=0;i<=nx;i++){
        const [p,hint,u,v]=row[i];
        const a=row[i?i-1:wrap?nx-1:0][0],b=row[i<nx?i+1:wrap?1:nx][0];
        const du=sub(b,a),dv=sub((next||row)[i][0],(prev||row)[i][0]);
        let n=cross(du,dv);
        if(dot(n,n)<1e-23)n=hint;
        vertex(p,unit(dot(n,hint)<0?mul(n,-1):n),u,v);
        if(i&&j){
          const d=base+j*w+i;
          if(!(j===1&&(poles&1)))idx.push(d-w-1,d-w,d-1);
          if(!(j===ny&&(poles&2)))idx.push(d-1,d-w,d);
        }
      }
    }
  }
  // Wood table and a thrown bowl. The lip is a semicircular continuation
  // of the inside profile, with a narrow foot ring contacting the table.
  for(const z of [-120,120])for(const x of [-120,120])vertex([x,0,z],up,0,0);
  quad(0,1,2,3);
  kind=1;
  const inside=r=>.31+.045*r*r+.0129*r**4, slope=r=>.09*r+.0516*r**3;
  const lip=3.11,wall=.068,profile=[];
  function ring(r,y,dr,dy){profile.push([r,y,dr,dy]);}
  const steps=fine?54:24;
  for(let j=0;j<=steps;j++){
    const r=lip*j/steps;
    ring(r,inside(r),-slope(r),1);
  }
  const phi=Math.atan(slope(lip));
  const rc=lip+wall*S(phi),yc=inside(lip)-wall*C(phi);
  for(let j=1;j<=18;j++){
    const a=phi-PI*j/18;
    ring(rc-wall*S(a),yc+wall*C(a),-S(a),C(a));
  }
  for(let j=steps-1;j>0;j--){
    const r=lip*j/steps,a=Math.atan(slope(r));
    if(r<1.24)break;
    ring(r+2*wall*S(a),inside(r)-2*wall*C(a),slope(r),-1);
  }
  for(const args of [[1.24,.249,.40,-1],[1.19,.197,.9,-1],[1.17,.043,1,-.17],[1.14,.008,1,-1],[1.11,0,0,-1],
    [1.036,0,0,-1],[1.012,.021,-1,-1],[1.005,.073,-1,0],[.97,.116,-.4,-1],[.83,.132,-.05,-1],[0,.137,0,-1]])ring(...args);
  grid(fine?224:96,profile.length-1,(u,v)=>{
    const [r,y,x,h]=profile[Math.round(v*(profile.length-1))],a=tau*u;
    return [[r*C(a),y,r*S(a)],[x*C(a),h,x*S(a)],r,v];
  },true,3);
  // Four distinct poses. The left sepal curls away from its neighbors.
  const layout=[
    [-1.442,-.224,.960,[-.48,.84,.25],6,.02],
    [.089,-1.338,.914,[.098,.023,.99],5,.23],
    [1.407,.107,.975,[.527,.83,-.19],6,-.49],
    [-.184,1.352,1.027,[-.214,.91,.39],5,.41]
  ];
  const beads=[];
  for(const [i,[x,z,r,pole,arms,phase]] of layout.entries()){
    id=i;kind=2;
    const rand=stream(10+i),n=unit(pole),U=side(n),V=cross(U,n);
    const lobes=arms,offset=rand(.1,6.24),stretch=rand(-.054,.022);
    const center=[x,0,z];
    let ball=simplex(point(center,r));
    function direction(a,b){return add(mul(n,C(b)),radial(U,V,a),S(b));}
    // The point case gives a sphere. Depress the pedicel, lift the shoulders,
    // then add faint radial lobes. All leaf bases follow this same surface.
    function skin(a,b){
      const dir=direction(a,b),h=C(b),s=S(b);
      const rib=C(a*lobes+phase+.32*S(b*3));
      const size=1+.016*s*s*S(2*a+offset)+.009*s*S(3*a-offset)
        +(.014+.022*max(0,h))*s*(.5+.5*h)*rib+.02*h*s;
      const dent=.137*exp(-51*b*b)+.019*exp(-6*b*b)-.019*exp(-80*(b-PI)**2);
      const q=ball(0,0,add(mul(dir,size),n,h*stretch-dent));
      return q;
    }
    // Rest the lower envelope against the curved porcelain, independently
    // of the display resolution. This also fixes the position of its shadow.
    let support=0;
    for(let j=0;j<49;j++)for(let k=0;k<72;k++){
      const p=skin(k*tau/72,j*PI/48);
      support=max(support,inside(hypot(p[0],p[2]))-p[1]);
    }
    center[1]=support-.002;
    ball=simplex(point(center,r));
    fruit.set([...center,r],4*i);
    anchors.set(skin(0,0),3*i);
    grid(fine?156:48,fine?104:32,(u,v)=>{
      const a=tau*u,b=PI*v;
      return [skin(a,b),direction(a,b),u,v];
    },true,3);
    // A tapered sweep is a two-site simplex. The cross-section radius
    // changes continuously along each span of the bent stalk.
    kind=4;
    const tilt=radial(U,V,phase+i*1.6),length=[.401,.225,.365,.241][i];
    const base=skin(0,0),nodes=[];
    for(const [t,w] of [[-.11,.088],[.07,.153],[.18,.117],[.33,.067],[.55,.053],[.78,.049],[.99,.046]]){
      nodes.push(point(add(add(base,n,t*length+.015),tilt,length*(t*.13+t*t*.35)),w*r));
    }
    const tangent=j=>unit(sub(nodes[min(nodes.length-1,j+1)],nodes[max(0,j-1)]));
    const spans=nodes.slice(0,-1).map((p,j)=>simplex(p,nodes[j+1]));
    const end=nodes.length-1;
    grid(fine?34:14,end*3,(u,v)=>{
      const t=v*end,j=min(end-1,Math.floor(t)),d=t-j;
      const axis=unit(add(mul(tangent(j),1-d),tangent(j+1),d)),b=cross(n,tilt);
      const q=radial(b,cross(axis,b),tau*u),f=1+.052*S(7*tau*u+.64*v)+.034*S(11*tau*u-1.3*v);
      return [spans[j](d,0,mul(q,f)),q,u,v];
    },true);
    const cut=tangent(end),axis=cross(n,tilt);
    grid(fine?34:14,3,(u,v)=>{
      const dir=radial(axis,cross(cut,axis),u*tau);
      return [add(nodes[end],dir,v*.046*r*(1+.048*S(7*tau*u))),cut,v,2];
    },true,1);
    // Two thin shells over a bent triangular strip. Each half of a cell
    // interpolates centre and thickness with barycentric weights.
    kind=3;
    for(let k=0;k<arms;k++){
      const g=stream(50+10*i+k);
      const long=i===0&&k===3;
      const start=phase+k*tau/arms+g(-.22,.22),sweep=g(-.53,.66);
      const length=long?1.088:g(.61,1.02),curl=long?.456:g(.02,.364);
      const width=g(.055,.094),twist=g(-1.68,1.68),wave=g(1,6);
      const across=fine?10:4,along=fine?26:11;
      function section(t,h){
        const a=start+sweep*t*t+.104*S(5*t+wave)+.22*t**4*S(wave);
        const b=.05+length*(t-.12*t**4);
        const rise=.015+.069*(1-t)**4+.049*S(PI*t)**2+curl*t**3+.089*S(wave)*t**4;
        const w=width*(1.04+.23*S(t*2*PI+.2))*(1-t)**1.41+.0033;
        const f=twist*t*t+.31*S(10*t+wave);
        const normal=direction(a,b),tangent=radial(U,V,a+PI/2);
        const edge=w*h*(1+.058*S(39*t+h*4+wave));
        const mid=add(skin(a,b),normal,rise+.018*S(t*8+wave)*t);
        const q=add(add(mid,tangent,edge*C(f)),normal,edge*S(f)-.66*w*abs(h)+.27*w*h*h);
        return point(q,.0019+.012*(1-.88*t)*(1-.66*abs(h)));
      }
      const rows=Array.from({length:along+1},(_,j)=>Array.from({length:across+1},(_,l)=>section(j/along,2*l/across-1)));
      const origin=raw.length/10;
      for(const sign of [1,-1]){
        grid(across*2,along*2,(u,v)=>{
          const x=u*across,z=v*along,a=min(across-1,Math.floor(x)),b=min(along-1,Math.floor(z)),s=x-a,t=z-b;
          const A=rows[b][a],B=rows[b][a+1],D=rows[b+1][a],E=rows[b+1][a+1];
          const normal=mul(unit(cross(sub(D,A),sub(B,A))),sign);
          const q=s+t<=1?simplex(A,B,D)(s,t,normal):simplex(E,D,B)(1-s,1-t,normal);
          return [q,normal,2*u-1,v];
        });
      }
      const stride=across*2+1,back=(along*2+1)*stride;
      for(let j=0;j<2*along;j++)for(const side of [0,2*across]){
        const a=origin+j*stride+side;
        quad(a,a+stride,a+back,a+back+stride);
      }
      for(let j=0;j<2*across;j++)for(const side of [0,2*along*stride]){
        const a=origin+j+side;
        quad(a,a+1,a+back,a+1+back);
      }
    }
    if(!fine)continue;
    // Place small spherical caps on the actual skin, avoiding the calyx.
    const water=stream(250+i),placed=[];
    for(let j=0;j<46;j++){
      const a=water(0,tau),b=Math.acos(water(-1,.9)),p=skin(a,b);
      if(b<.61||p[1]<center[1]-.41*r)continue;
      const R=.01+.051*water()**2.45;
      if(placed.some(v=>hypot(...sub(v,p))<R+v[3]+.016))continue;
      placed.push(point(p,R));
      const normal=unit(cross(sub(skin(a+.001,b),p),sub(skin(a,b+.001),p)));
      const out=dot(normal,sub(p,center))>0?normal:mul(normal,-1);
      beads.push([i,p,out,R]);
    }
  }
  const opaque=idx.length;
  kind=5;
  for(const [i,p,n,r] of beads){
    id=i;
    const U=side(n),V=cross(n,U);
    const bead=simplex(point(add(p,n,-.39*r),r));
    grid(r>.023?18:10,r>.023?9:5,(u,v)=>{
      const d=add(mul(n,C(1.42*v)),radial(U,V,tau*u),S(1.42*v));
      return [bead(0,0,d),d,u,v];
    },true,1);
  }
  const data=Float32Array.from(raw),faces=Uint32Array.from(idx);
  let hash=2166136261;
  for(const a of [data,faces])for(const v of new Uint8Array(a.buffer))hash=Math.imul(hash^v,16777619);
  const signature=(hash>>>0).toString(16).padStart(8,'0').toUpperCase();
  return {data,faces,fruit,anchors,signature,opaque,drops:beads.length};
};
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  self.onmessage=({data:seed})=>{
    const t=performance.now(),m=BowlModel(seed,true);
    m.ms=performance.now()-t;
    self.postMessage(m,[m.data.buffer,m.faces.buffer]);
  };
}
