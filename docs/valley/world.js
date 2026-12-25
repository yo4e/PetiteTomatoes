// Petite Tomatoes — experiment 04. No drawing code in this file.
// Each object has a local cubic grid and a stable world-space origin.
// These functions only paint *occupied cells*. No authored surface vertices.
const Valley=(()=>{
  const seed=20261224,step=[1,.5,.25],tile=6.4;
  const {sin,cos,abs,hypot,round,floor,min,max,PI}=Math;
  function random(k){
    let a=(Math.imul(k,2654435761)^seed)>>>0;
    return ()=>{a=(Math.imul(1664525,a)+1013904223)>>>0;return a/4294967296}
  }
  const groups=[],blocks=[],treeX=3.45,treeZ=3.55;
  // kind of material, sRGB albedo. Stone, bark, foliage, flowers and ground
  // use a world-space texture, independent of grid or triangle density.
  const mat=[
    [0,0x98ad55], [1,0x98502f], [2,0xec5124], [2,0x8eb539],
    [2,0x3d8f62], [2,0xf1a22d], [3,0xb6b5a4], [3,0x858e80],
    [4,0x608b2b], [5,0xffcb3b], [5,0xff593e], [5,0xffffd8],
    [6,0xf1a241], [3,0x637d79], [2,0x176d60], [2,0xd6cf44],
    [3,0xc7aa77], [2,0xfd8135], [4,0x83ae35], [5,0xec82ac]
  ];
  const route=z=>1.47*sin(z*.43-.25)-.48+.47*sin(z*.93+1.6);
  const add=(kind,x,z,s,r,opts={})=>{
    const q={kind,x,z,s,r,id:groups.length,...opts};groups.push(q);return q
  };
  function tree(x,z,s,color,style=0){
    const q=add('tree',x,z,s,5.9*s,{color,style});
    blocks.push([x,z,s*1.05+.27]);return q
  }
  function rock(x,z,s,h=3,c=7){
    add('rock',x,z,s,s*2.55,{h,color:c});
    blocks.push([x,z,s*1.55+.14])
  }
  // A trail passes through the opening. The red tree is the same tree at
  // every distance; all side branches use the same seed on every visit.
  const hero=tree(treeX,treeZ,.64,2,1);
  const gate=add('arch',-2.1,-3.8,.68,4.3);
  for(const x of [-2.96,2.96])blocks.push([gate.x+x,gate.z,1.47]);
  const sign=add('sign',1.35,-.55,.39,1);
  blocks.push([sign.x,sign.z,.47]);
  for(const a of [
    [-5.65,5.6,.86,4],[-5.3,.4,.44,3],[6.9,1.1,.67,15],
    [-7,-2.8,.72,5],[6.8,-5.25,.56,4],[3.35,-8.25,.7,5],
    [-6.4,-8.6,.62,4],[-5.6,-10.15,.46,3],[.2,-14.6,.61,17,1],
    [-6.4,10.6,.7,3],[7.45,10.4,.74,4],[1.2,15,.56,5],
    [-9.3,3.2,.5,17],[9.85,-6.5,.73,2],[-9.55,9.2,.68,4]
  ])tree(...a);
  for(const a of [
    [-2.6,6.85,.35,3],[4.1,6.35,.29,2],[2.25,3,.21,2],
    [-4,3.85,.24,2],[6,3.8,.41,3],[.6,-3.1,.35,3],[-5.1,-2.45,.46,3],
    [-2.5,-7.9,.45,3],[5.2,-6.9,.35,3],[3.5,-12.2,.7,4],
    [-6.8,1.2,.65,4],[-3.35,12.3,.48,4],[5,13.2,.36,4],[-8.6,6.9,.95,4]
  ])rock(...a);
  const rng=random(82);
  // Off the path, small drifts of flowers recolonize their own cells.
  for(let j=0;j<55;j++){
    const z=12-j*.46+rng()*.31,sg=j%2?1:-1;
    const x=route(z)+sg*(1.36+rng()*2.21);
    if(hypot(x-sign.x,z-sign.z)>.82)
      add('bloom',x,z,.106+rng()*.059,.98,{color:[9,11,10,11,19][j%5]})
  }
  for(const [x,z,c] of [[-1.2,7.4,11],[-.62,7.75,9],[2.8,7.14,10],[3.35,7.64,11],[1.35,4.01,9],[-2.5,1.4,10],[-.62,-1.62,11],[4.3,4.58,9],[2.25,5.8,11]]){
    add('bloom',x,z,.13,1.1,{color:c})
  }
  for(let j=0;j<32;j++){
    const a=j*2.4, d=11.8+rng()*6.8;
    const x=sin(a)*d,z=cos(a)*d;
    if(groups.some(g=>g.kind==='tree'&&hypot(x-g.x,z-g.z)<3.2))continue;
    tree(x,z,.49+rng()*.39,[3,4,14,5,4,15][j%6]);
  }
  for(let j=0;j<27;j++){
    const a=j*2.4,d=16.8+rng()*6.6,x=sin(a)*d,z=cos(a)*d;
    rock(x,z,1+rng()*.78,1.65+rng()*2.1,13)
  }
  // These outlying ridges are beyond the walkable region.
  for(let j=0;j<39;j++){
    const a=j*2.4,d=26+rng()*26,x=sin(a)*d,z=cos(a)*d;
    add('ridge',x,z,2.1+rng()*2.7,12,{h:1.75+rng()*2.5,color:13});
  }
  for(let z=-4;z<4;z++)for(let x=-4;x<4;x++)
    add('soil',(x+.5)*tile,(z+.5)*tile,.8,tile*.707107);
  function distance(g,x,z){
    if(g.kind==='soil')return hypot(max(abs(x-g.x)-tile/2,0),max(abs(z-g.z)-tile/2,0));
    return hypot(x-g.x,z-g.z)
  }
  function level(g,x,z,old=-1){
    const d=distance(g,x,z);
    const close=g.kind==='soil'?2.1:g.kind==='bloom'?2.3:g.kind==='arch'?4.2:4;
    const mid=g.kind==='soil'?6.5:g.kind==='bloom'?5.7:g.kind==='arch'?10.6:9;
    return d<close+(old===2?.6:0)?2:d<mid+(old>0?.85:0)?1:0
  }
  // Local integer coordinates. Deduplicate before creating any balls.
  function cells(g,l){
    const f=1<<l,s=g.s/f,r=random(g.id+7),V=new Map();
    // Use the same frame for all materials in this group.
    const put=(m,x,y,z)=>V.set(x+256*y+65536*z,m);
    const off=.5*(f-1);
    function mound(m,x,y,z,a,b,c,rough=0){
      const X=x*f+off,Y=y*f-.5,Z=z*f+off,A=a*f,B=b*f,C=c*f;
      for(let k=Math.ceil(Z-C);k<=Z+C;k++)for(let j=Math.ceil(Y-B);j<=Y+B;j++){
        const radial=1-((j-Y)/B)**2-((k-Z)/C)**2;
        if(radial<0)continue;
        const dx=A*Math.sqrt(radial);
        for(let i=Math.ceil(X-dx);i<=X+dx;i++){
          if(rough && ((i-X)/A)**2>radial-rough*(1+sin((i+j)*2.3/f)*cos((k-j)*2.7/f)))continue;
          put(m,i,j,k)
        }
      }
    }
    // Digitise a polyline, then give it thickness by painting neighbours.
    // Corner crossings visit intermediate cells so even thin twigs connect.
    function branch(m,points){
      let prev;
      for(let p=1;p<points.length;p++){
        const a=points[p-1],b=points[p],n=1+Math.ceil(2*f*hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]));
        for(let j=0;j<=n;j++){
          const val=k=>a[k]+(b[k]-a[k])*j/n;
          const x=val(0),y=val(1),z=val(2),rad=val(3);
          const i=round(x*f+off),h=floor(y*f),k=round(z*f+off);
          if(prev){
            if(prev[0]!==i)put(m,i,prev[1],prev[2]);
            if(prev[2]!==k)put(m,i,prev[1],k)
          }
          put(m,i,h,k);prev=[i,h,k];
          if(rad*f>.52)mound(m,x,y,z,rad,rad,rad)
        }
      }
    }
    if(g.kind==='tree'){
      const bold=g.style===1,C=g.color,A=r()*PI*2,drift=r()*1.5-.75;
      const H=bold?7.65:6.25+r()*2.18;
      // Each tuft occupies a cloud of grid cells. These radii are in
      // coarse cells and are used only for rasterising the occupancy map.
      const tuft=(x,y,z,a,b,c)=>{
        mound(C,x,y,z,a,b,c,.033);
        for(let j=0;j<6;j++){
          const u=j*2.4+A;
          mound(C,x+a*.7*sin(u),y+(r()-.52)*b*.81,z+c*.7*cos(u),
                a*(.37+.29*r()),b*(.42+.3*r()),c*(.4+.24*r()),.05)
        }
      };
      branch(1,[[0,-.28,0,.87],[.13,1,0,.67],[drift,3.1,.1,.48],[drift-.36,H-2.5,.23,.38],[drift,H,.1,.23]]);
      for(let j=0;j<5;j++){
        const a=A+1.257*j;
        branch(1,[[.1,1.,0,.45],[sin(a)*1.34,.15,cos(a)*1.34,.33],[sin(a)*1.95,-.08,cos(a)*1.95,.21]]);
      }
      const limbs=[];
      for(let j=0;j<5;j++){
        const a=j*2.40+(bold?1.75:A),len=(bold?2.86:2.18)-.12*j+r()*.53;
        const y=H-2.6+j*.52+r()*.49, x=drift+sin(a)*len,z=cos(a)*len;
        branch(1,[[drift-.18,y-1.94,.13,.36],[drift+len*.67*sin(a),y-1.05,z*.55,.28],[x,y+.1,z,.16]]);
        limbs.push([x,y+.5,z,1.57+r()*.51,1.27+r()*.58,1.55+r()*.5])
      }
      for(const q of limbs)tuft(...q);
      tuft(drift-.18,H+.64,0,2.55,1.95,2.43);
    }else if(g.kind==='arch'){
      // A gate with a real through hole, tested as a second shape.
      for(let z=-1;z<=1;z+=2)for(let j=0;j<4;j++){
        const x=(4.27+.12*j)*z;
        mound(6,x,1.2+1.72*j,.15*sin(3*j),1.55-.11*j,2.06,1.57-j*.14,.04)
      }
      for(let j=-4;j<=4;j++){
        const y=4.65+Math.sqrt(max(0,17-j*j));
        mound(6,j,y,0,1.5,1.21+(.5-.5*cos(j*2.5))*.45,1.34,.035);
      }
      for(let j=-4;j<=4;j++){
        const y=5.77+Math.sqrt(max(0,17-j*j));
        mound(8,j,y,-.1,1.39,.73,.99);
        if(j%2)branch(8,[[j,y,.8,.26],[j+.25,y-1,1.1,.17],[j+.1,y-1.8-r(),1.19,.1]]);
      }
      mound(12,0,8.66,1.24,.8,.97,.78);
    }else if(g.kind==='rock'||g.kind==='ridge'){
      const h=g.h,c=g.color;
      mound(c,0,h*.22,0,2.4,h*.8,1.96,.073);
      mound(c,-1.6,h*.19,.85,1.65,h*.55,1.42,.075);
      mound(c,1.24,h*.4,-.63,1.18,h*.69,1.45,.08);
      if(c!==13||r()>.5)mound(8,0,h*.82,.04,1.63,.69,1.41,.045);
    }else if(g.kind==='sign'){
      // A five-cell cross, exactly as in the sketch at the coarsest tier.
      for(const [x,y] of [[0,2],[0,3],[0,4],[-1,3],[1,3]])
        for(let i=0;i<f;i++)for(let j=0;j<f;j++)for(let k=0;k<f;k++)put(12,x*f+i,y*f+j,k);
      branch(1,[[0,-.2,0,.45],[0,1.53,0,.42]]);
      mound(6,0,.29,0,1.52,.51,1.34)
    }else if(g.kind==='bloom'){
      for(let j=0;j<5;j++){
        const u=r()*6.28,L=r()*3.4,x=L*sin(u),z=L*cos(u),h=1.31+r()*1.8;
        branch(8,[[x*.82,-.1,z*.82,.15],[x,h,z,.13]]);
        mound(8,x-.32,.75,z+.1,.86,1.21,.64);
        if(j<3){
          mound(g.color,x,h+.14,z,.96,.76,.97);
          put(g.color,round(x*f+off),floor(h*f),round(z*f+off))
        }
      }
    }else if(g.kind==='soil'){
      const n=4*f;
      for(let z=-n;z<n;z++)for(let x=-n;x<n;x++)put(0,x,-1,z)
    }
    const by=new Map();
    for(const [k,m] of V){
      let a=by.get(m);
      if(!a)by.set(m,a=[]);
      const x=(k+128&255)-128,y=((k-x)/256+128&255)-128;
      a.push(x,y,(k-x-256*y)/65536)
    }
    const offset=g.kind==='soil'?0:-g.s*.5;
    return {s,at:[g.x+offset,0,g.z+offset],parts:[...by].map(([m,v])=>({m,vox:new Int16Array(v)}))}
  }
  return {groups,blocks,mat,cells,hero,gate,sign,route,seed,tile,level,distance};
})();
