// Betula platyphylla var. japonica. All coordinates in metres relative to the root collar.
// Keep the branching decisions independent of mesh resolution, including the terminal shoots.
// Both the distant stand and the specimen use the very same trunk and boughs.
// The reference tree beside the bench retains the exact original measurements.
globalThis.BirchForm=function BirchForm(seed,tree){
  const {sin:S,cos:C,PI}=Math;
  const form=(k,lo,hi,original)=>tree.individual?lo+(hi-lo)*RockRecipe.sample(seed,13000+k):original;
  const stature=tree.individual?Math.max(.61,Math.min(1.66,tree.h/8.4))*form(5,.9,1.11):1;
  const spread=form(4,.74,1.22,1)*Math.sqrt(stature);
  const taper=form(7,.78,1.15,1)*Math.sqrt(stature);
  const lean=form(1,-.147,.107,0),turn=form(9,-PI,PI,0),lift=form(3,-.32,.47,0);
  const lowHeight=form(2,2.02,3.36,2.03),first=form(6,1.97,3.38,2.23);
  function axis(y){
    return [lean*y*(.64+.41*y/8.38)+.031*y-.046*S(y*1.58)+.061*S(y*.47),y*stature,.019*S(2.9*y)+.026*S(y*1.3)-.019*y];
  }
  function radius(y){
    return taper*(.175*Math.pow(Math.max(.001,1-y/8.38),.75)+.106*Math.exp(-Math.max(0,y)*4.4));
  }
  function habit(p){
    if(!tree.individual)return p;
    const x=p[0]-.101,z=p[2]+.073,o=axis(lowHeight);
    return [o[0]+(x*C(turn)-z*S(turn))*spread,o[1]+(p[1]-2.03)*stature+lift*x*.63,
      o[2]+(z*C(turn)+x*S(turn))*spread];
  }
  const main=[axis(lowHeight),...[[.25,2.15,.125],[.46,2.21,.23],[.69,2.25,.41],[.88,2.22,.48],[1.07,2.15,.59],[1.32,2.12,.61]].map(habit)];
  function bough(j){
    // The original sequence used 15 × 59 samples for the low sprays, then
    // 18 for each bough and 6 × (3 + 6 × 59) for its terminal shoots.
    let cursor=885+2160*j;
    const rand=(a,b)=>a+(b-a)*RockRecipe.sample(seed^36992,cursor++);
    const y=tree.individual?first+(7.97-first)*j/28:2.23+.205*j;
    const a=2.4*j+1.94+turn+rand(-.36,.36);
    const extent=spread*(.32+1.81*(1-((y-3.52)/5.13)**2))*rand(.68,1.12);
    const rise=rand(.52,1.32)*(j>23?.72:1)*stature+lift*extent;
    const p=axis(y),points=[p],dir=rand(-.4,.4);
    for(let k=1;k<=7;k++){
      const t=k/7,angle=a+t*dir+rand(-.043,.043);
      points.push([p[0]+extent*t*C(angle),p[1]+(rise*t+S(t*PI)*.154+rand(-.06,.06)),p[2]+extent*t*S(angle)]);
    }
    return {points,a,dir,extent,cursor};
  }
  return {axis,radius,habit,main,bough,stature,taper,lean};
};
globalThis.Birch=function Birch(seed,tree,fine){
  const {sin:S,cos:C,hypot:H,abs:A,PI,pow}=Math,tau=2*PI;
  const {axis,radius,habit,main,bough}=BirchForm(seed,tree);
  let cursor=0;
  const rand=(a=0,b=1)=>a+(b-a)*RockRecipe.sample(seed^36992,cursor++);
  const plus=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]];
  const sub=(a,b)=>plus(a,b,-1);
  const len=a=>H(...a);
  const unit=a=>{const d=len(a)||1;return [a[0]/d,a[1]/d,a[2]/d];};
  const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
  const mix=(a,b,t)=>plus(a,sub(b,a),t);
  const rad=(a,l,h=0)=>[l*C(a),h,l*S(a)];
  const up=[0,1,0],front=[0,0,1];
  const batches=[],instances=Float32Array.of(tree.x,tree.y+.1,tree.z,tree.individual?tree.a/tau:1,1,0,1,1);
  // Write directly into packed arrays. In particular don't retain a second,
  // double-precision copy of the whole crown while uploading a nearby tree.
  function stream(Type,capacity){
    let data=new Type(capacity),size=0;
    return {
      push(...args){
        if(size+args.length>data.length){
          const next=new Type(data.length*2);next.set(data);data=next;
        }
        data.set(args,size);size+=args.length;
      },
      get length(){return size;},
      result(){return data.subarray(0,size);}
    };
  }
  const batch=(vertices,triangles)=>({
    v:stream(Float32Array,vertices*10),f:stream(fine?Uint32Array:Uint16Array,triangles*3)
  });
  const wood=fine?batch(160000,180000):batch(11000,15000);
  const leaves=fine?batch(68000,47000):batch(44000,22000);
  let leafCount=0;
  function connect({f},n,w){
    f.push(n,n+1,n+w,n+w,n+1,n+w+1);
  }
  // Round a node while retaining its exact point of attachment.
  function curve(path){
    const result=[path[0]];
    for(let i=1;i<path.length;i++){
      const x=path[i-1],y=path[i],p=path[Math.max(0,i-2)],q=path[Math.min(path.length-1,i+1)];
      for(let j=1;j<=4;j++){
        const t=j/4;
        const b=plus(mix(x,y,t*t*(3-2*t)),sub(y,p),.5*t*(1-t)*(1-t));
        result.push(plus(b,sub(x,q),.5*t*t*(1-t)));
      }
    }
    return result;
  }
  // Parallel transport along a tapered branch. Keep bark coordinates continuous.
  function tube(path,r,R,sides,material=1,tone=1){
    const {v}=wood;
    const first=unit(sub(path[1],path[0]));
    let V=unit(cross(first,A(first[2])<.8?front:up)),distance=0;
    for(let i=0;i<path.length;i++){
      const p=path[i],t=i/(path.length-1);
      if(i)distance+=len(sub(p,path[i-1]));
      const axis=unit(sub(path[Math.min(i+1,path.length-1)],path[Math.max(i-1,0)]));
      const U=unit(cross(V,axis));
      V=cross(axis,U);
      const width=r+(R-r)*t;
      for(let j=0;j<=sides;j++){
        const a=tau*j/sides;
        const N=plus(plus([0,0,0],U,C(a)),V,S(a));
        if(i&&j)connect(wood,v.length/10-sides-2,sides+1);
        v.push(...plus(p,N,width),...N,j/sides,distance,width,material===1?tone:-material);
      }
    }
  }
  // Fluted base, a slight sweep towards the opening in the canopy, and old branch collars.
  const scars=[[.224,1.39,.071],[.365,1.78,.051],[.127,.72,.056],[.52,1.05,.045],
    [.77,1.62,.058],[.59,2.56,.067],[.295,2.88,.086],[.82,.63,.075],[.003,1.88,.032]];
  function trunk(u,y){
    const p=axis(y),a=tau*u,root=Math.exp(-Math.max(0,y)*3.1);
    let r=radius(y)*(1+(.04+.11*root)*C(a*5+.32*y)+.024*S(8*a-y)+.016*C(3*a+.3*y));
    let stain=0;
    if(y<3.12)for(const [U,Y,size] of scars){
      const q=A(u-U),x=Math.min(q,1-q)*1.05/size,z=(y-Y)/size;
      if(x>2.25||A(z)>2.1)continue;
      const d=H(x,z*1.35);
      r+=.013*Math.exp(-d*d*.87)+.006*Math.exp(-((d-.58)**2)*16);
      const arch=z+pow(x,1.23)*.68-.34;
      const mark=Math.max(1-d*2.48,1-A(arch)*3.85-x*.46);
      stain=Math.max(stain,mark);
    }
    return [plus(p,rad(a,r)),stain];
  }
  const cols=fine?104:18,rows=fine?273:44;
  for(let i=0;i<=rows;i++){
    const t=i/rows,y=-.16+(t<.78?t*4.35:3.393+(t-.78)*23.2);
    for(let j=0;j<=cols;j++){
      const u=j/cols,[p,s]=trunk(u,y);
      const n=unit(cross(sub(trunk(u,y+.008)[0],trunk(u,y-.008)[0]),
        sub(trunk(u+.003,y)[0],trunk(u-.003,y)[0])));
      if(i&&j)connect(wood,wood.v.length/10-cols-2,cols+1);
      wood.v.push(...p,...n,u,y,-1,s);
    }
  }
  // Small, curled bark strips with their free edges lifted off the trunk.
  if(fine)for(let i=0;i<75;i++){
    const r=j=>RockRecipe.sample(seed^9411,10*i+j);
    const U=r(0),Y=.26+2.7*r(1),w=.013+.095*r(2)**2,h=.002+.010*r(3);
    const sign=r(4)<.5?-1:1;
    for(let k=0;k<=4;k++)for(let j=0;j<=10;j++){
      const u=U+j*w/10,t=k/4,f=.12+.88*S(j*PI/10)**.52,theta=t*(1.55+1.26*r(5));
      const y=Y+.0017*S(j*.8)+sign*f*h*(S(theta)+.057*S(j*2.77)*t);
      const [p]=trunk(u,y);
      const n=rad(u*tau,C(theta),sign*S(theta));
      if(k&&j)connect(wood,wood.v.length/10-12,11);
      wood.v.push(...plus(p,rad(u*tau,f*h*(1-C(theta))-.0007)),...n,u,y,-2,t);
    }
  }
  for(let i=0;i<9;i++){
    const a=tau*i/9;
    tube([rad(a,.121,.28),rad(a+.12,.215,.091),rad(a,.32,.039),rad(a-.17,.54,-.024),
      rad(a-.29,.76,-.16)],.092,.009,fine?12:5,3);
  }
  // Petioles, folds along the midrib, and bending of the blade towards its tip.
  function blade(p,vec,normal,L,W,tint,close=false){
    const tip=unit(vec),side=unit(cross(tip,normal)),n=unit(cross(side,tip));
    const base=plus(p,tip,L*(close?.309:.278));
    if(fine&&(close||base[1]<2.56))tube(close?curve([p,plus(mix(p,base,.5),up,.00084),plus(base,tip,.0012)]):[p,plus(base,tip,.0012)],.00073,.00046,close?6:3,4);
    else if(fine){
      const i=wood.v.length/10;
      for(const point of [p,plus(base,tip,.002)])for(const k of [-1,1]){
        wood.v.push(...plus(point,side,k*.0013),...n,0,0,.001,-4);
      }
      connect(wood,i,2);
    }
    const sx=fine?(close?12:2):1,sy=fine?(close?16:1):1;
    const {v}=leaves;
    for(let i=0;i<=sy;i++)for(let j=0;j<=sx;j++){
      const u=j/sx,t=i/sy,x=2*u-1;
      const fold=.086*A(x)+.038*x*S(t*5.5+tint*7)-.114*t*t;
      const P=plus(plus(plus(base,tip,L*t),side,W*x*.5),n,L*fold);
      const N=unit(plus(plus(n,side,-.244*x),tip,.24*t));
      if(i&&j)connect(leaves,v.length/10-sx-2,sx+1);
      v.push(...P,...N,u,1-t,tint,close?1:0);
    }
    leafCount++;
  }
  // A fruiting-age tree with a low, sun-seeking lateral. Short spur shoots
  // bear two leaves. On elongating shoots the nodes alternate left and right.
  function spray(p,angle,tilt,L,number){
    const a=rad(angle,1),b=rad(angle+PI*.5,1);

    const nodes=[p],phase=rand(-.18,.18),hue=rand(.86,1.13);
    for(let i=1;i<=number;i++){
      const t=i/number,sign=i%2?1:-1;
      const q=plus(plus(p,a,t*L),b,L*(t*t*phase+.013*sign));
      q[1]+=L*t*(tilt+.28*(1-t));
      nodes.push(q);
      const pair=i%3===1;
      const start=pair?plus(q,b,.009*sign):q;
      if(fine&&pair)tube([q,start],.0014,.001,3);
      for(let j=0;j<(pair?2:1);j++){
        const ang=angle+sign*(pair?(j?.52:1.94):rand(.52,1.77));
        const leafDir=rad(ang,1,rand(-.88,.36));
        const normal=rad(ang+PI/2,rand(-1.22,1.22),1);
        const length=rand(.052,.079);
        const width=length*rand(.72,.89),tint=hue*rand(.84,1.09);
        blade(start,leafDir,normal,length,width,tint);
      }

    }
    if(fine||p[1]<2.5)tube(nodes,.0024,.00056,3);
  }

  tube(curve(main),.043,.004,fine?16:6);
  const low=[[.88,2.22,.48],[1.02,2.10,.73],[1.09,1.98,.81],[1.15,1.80,.95],[1.21,1.718,.97]].map(habit);
  tube(curve(low),.012,.0029,fine?11:4);
  for(let j=0;j<15;j++){
    const p=j<10?main[2+j%5]:low[j%3];
    spray(p,rand(-1.15,1.68),rand(-.79,.56),rand(.19,.39),7);
  }
  // Offshoots of the first main bough, behind the observation twig.
  cursor=1000000;
  for(let i=0;i<6;i++){
    const p=main[2+i%4],angle=rand(-1.68,.51),q=plus(p,rad(angle,rand(.3,.49),rand(-.17,.25)));
    tube([p,plus(mix(p,q,.5),up,.048),q],.006,.0018,5);
    for(let j=0;j<5;j++)spray(q,angle+rand(-1.6,1.5),rand(-.86,.88),rand(.21,.46),7);
  }
  // End of the low lateral, within arm's reach of the path.
  const node=[1.254,1.636,1.009];
  const end=[low[4],...[[1.231,1.68,.99],[1.227,1.654,1.001],node,[1.287,1.65,1.008],[1.327,1.623,1.002],[1.368,1.61,.997]].map(habit)];
  tube(curve(end),.00265,.0007,fine?10:3);
  const shoot=habit([1.255,1.628,1.014]);
  tube([end[3],shoot],.0018,.0012,fine?9:3);
  // Enlarged nodes, axillary buds and bud scales on this year's brown twig.
  for(let i=1;i<end.length;i++){
    const p=end[i],j=i%2?1:-1;
    const direction=unit([.74,j*.74,.47]);
    const joint=plus(p,direction,.0027);
    tube([plus(p,direction,-.001),p,joint],.0026,.0021,8,5);
    tube([joint,plus(joint,direction,.0017),plus(joint,direction,.0043)],.00215,.00007,8,6);
    for(let s=0;s<3;s++){
      const q=plus(joint,rad(s*2.1,.0016,.0002));
      tube([mix(p,q,.57),q,plus(q,direction,.0024)],.00102,.00007,5,5);
    }
  }
  blade(shoot,[-.64,-.86,.034],[.07,.01,1],.071,.057,1.05,true);
  blade(shoot,[.73,-.57,-.161],[.23,.03,1],.063,.051,.93,true);
  blade(end[1],[-.87,-.51,-.4],[.19,.57,1],.068,.057,.98,true);
  blade(end[2],[-.56,.43,-.59],[.2,.31,1],.054,.041,.81,true);
  blade(end[4],[.63,.73,-.45],[.03,.32,1],.058,.048,1.09,true);
  blade(end[5],[.37,-.96,.33],[.73,.33,.8],.066,.055,.92,true);
  blade(end[6],[.71,.15,-.5],[.68,.73,.3],.064,.049,.83,true);
  // Asymmetric lateral crowns, on gently curving whips with dark terminal wood.
  for(let j=0;j<29;j++){
    const {points,extent,a,dir,cursor:shoots}=bough(j);
    cursor=shoots;
    tube(curve(points),.025*extent,.002,fine?9:4);
    for(let k=2;k<=7;k++){
      const p=points[k],A=a+dir*k/7+rand(.49,1.54)*(k%2?1:-1);
      const length=rand(.23,.66)*Math.min(1,extent),lift=rand(.12,.59);
      const path=[p,plus(p,rad(A,length*.37,lift*.53)),plus(p,rad(A+.14,length*.71,lift*.81)),
        plus(p,rad(A-.04,length,lift))];
      tube(path,.009,.0019,fine?5:3);
      for(let l=0;l<6;l++){
        const q=path[1+l%3];
        spray(q,A+rand(-1.77,1.77),rand(-1.23,1.02),rand(.24,.49),7);
      }
    }
  }
  for(const [kind,{v,f}] of [[7,wood],[8,leaves]]){
    const data=v.result(),faces=f.result();
    batches.push({kind,data,faces,instances});
  }
  return {batches,leafCount};
};
globalThis.birchSpecimen=function(seed,tree){
  const m=Birch(seed,tree,true);
  const signature=m.batches.map(b=>RockRecipe.fingerprint(b.data)+'·'+RockRecipe.fingerprint(b.faces)).join('/');
  return {...m,signature};
};
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  importScripts('../generator.js?v=2');
  self.onmessage=({data:{seed,tree}})=>{
    const m=birchSpecimen(seed,tree);
    self.postMessage(m,m.batches.flatMap(b=>[b.data.buffer,b.faces.buffer]));
  };
}
