// Instanced geometry. Local axes X (across), Y (up), Z (toward the visitor).
globalThis.LakeMeshes = function(w) {
  const {cos:C,sin:S,PI,hypot:H}=Math, batches=[];
  const unit=[0,0,0,1,1,0,1,1];
  function add(kind,v,f,instances=unit){
    const data=new Float32Array(v),faces=v.length/10>65535?new Uint32Array(f):new Uint16Array(f);
    batches.push({kind,data,faces,instances:Float32Array.from(instances)});
  }
  const pack=items=>items.flatMap(o=>[o.x,o.y,o.z,o.tint,C(o.a),S(o.a),o.w,o.h]);
  const quad=(f,i)=>f.push(i,i+1,i+2,i+2,i+1,i+3);
  const n=384,k=n+1,span=100/n;
  const ground=new Float32Array(k*k*10),index=new Uint32Array(n*n*6);
  for(let j=0,m=0;j<=n;j++)for(let i=0;i<=n;i++){
    const x=i*span-50,z=j*span-50,p=i+j*k;
    ground.set([x,w.height(x,z),z,0,1,0,...w.polar(x,z),1],p*10);
    if(i&&j){
      index.set([p-k-1,p-1,p-k,p-k,p-1,p],m);
      m+=6;
    }
  }
  for(let j=1;j<n;j++)for(let i=1;i<n;i++){
    const p=(j*k+i)*10+1;
    ground[p+2]=(ground[p-10]-ground[p+10])/(2*span);
    ground[p+4]=(ground[p-k*10]-ground[p+k*10])/(2*span);
  }
  batches.push({kind:0,data:ground,faces:index,instances:new Float32Array(unit)});
  // Shore depth and diffuse ambient occlusion. The stamps include the root
  // flares, small stones, the bench feet and the contact patch of specimen 01.
  const L=512, scale=L/64, soil=new Uint8Array(L*L*4);
  for(let j=0;j<L;j++)for(let i=0;i<L;i++){
    const h=w.height((i+.5)/scale-32,(j+.5)/scale-32),p=(j*L+i)*4;
    soil[p]=Math.min(255,Math.max(0,Math.round(210+h*45)));soil[p+1]=255;soil[p+3]=255;
  }
  function stamp(x,z,r,strength){
    const u=L/2+x*scale-.5,v=L/2+z*scale-.5,d=r*scale;
    for(let j=Math.max(0,Math.ceil(v-d));j<=v+d&&j<L;j++)
      for(let i=Math.max(0,Math.ceil(u-d));i<=u+d&&i<L;i++){
        const m=Math.max(0,1-((i-u)**2+(j-v)**2)/(d*d));
        soil[(j*L+i)*4+1]*=1-strength*m*m;
      }
  }
  for(const t of w.trees)stamp(t.x,t.z,t.w*.21,.72);
  for(const t of w.stones)stamp(t.x,t.z,t.w*1.82+.08,.74);
  for(const t of w.tufts)stamp(t.x,t.z,t.w*.56,.14);
  stamp(w.specimen.x,w.specimen.z,1.56,.84);
  stamp(w.bench.x,w.bench.z,1.42,.40);
  // From a small number of families, grow independently rotated crowns.
  function branch(v,f,base,tip,cross,normal,cell,shade,root=.65){
    const i=v.length/10;
    for(const b of [0,1])for(const a of [0,1]){
      const p=b?tip:base,d=a-.5;
      v.push(p[0]+d*cross[0],p[1]+d*cross[1],p[2]+d*cross[2],...normal,
        a,b,cell,shade*(b?1:root));
    }
    quad(f,i);
  }
  function stem(v,f,a,b,r,R,sides,style,color=1){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=H(dx,dy,dz);
    const x=dx/len,y=dy/len,z=dz/len, q=H(x,z)||1;
    const ux=x||z?z/q:1,uz=-x/q,base=v.length/10;
    for(let j=0;j<=sides;j++){
      const t=j*PI*2/sides,c=C(t),s=S(t);
      const X=ux*c+y*uz*s,Y=(z*ux-x*uz)*s,Z=uz*c-y*ux*s;
      for(const h of [0,1]){
        const p=h?b:a,rad=h?R:r;
        v.push(p[0]+X*rad,p[1]+Y*rad,p[2]+Z*rad,X,Y,Z,t*r,h*len,style,color);
      }
      if(j)quad(f,base+2*(j-1));
    }
  }
  if(w.allBirch)batches.push(...BirchGrove(w));
  else for(let type=0;type<6;type++){
    const rand=w.stream(100+type),trees=w.trees.filter(t=>t.type===type&&t!==w.birch);
    const ins=pack(trees),v=[],f=[],b=[],g=[],birch=type>=4;
    const lean=rand(-.048,.048),root=birch?.012:.017;
    stem(b,g,[0,-.05,0],[lean,.88,0],root,.0028,10,birch?1:0);
    if(!birch){
      const breadth=[.18,.218,.165,.227][type],low=[.11,.18,.32,.24][type];
      for(let j=0;j<119;j++){
        const h=low+(.987-low)*j/119,a=j*2.399+rand(-.23,.23),c=C(a),s=S(a);
        const len=breadth*(.13+1.07*(1-h)**.81)*rand(.68,1.15);
        const dy=len*rand(-.54,.18)+.036*h,wd=len*rand(.66,1.14);
        const base=[lean*h,h,0],tip=[lean*h+c*len,h+dy,s*len];
        const normal=[c,.56,s],shade=rand(.78,1.17)*(.81+.28*h);
        branch(v,f,base,tip,[-s*wd,wd*rand(-.37,.37),c*wd],normal,0,shade,.42);
        branch(v,f,base,tip,[-s*wd*.25,wd*.7,c*wd*.25],normal,0,shade*.95,.44);
        if(j%4===0)stem(b,g,base,[lean*h+c*len*.68,h+dy*.68,s*len*.68],.003,.0005,4,0);
      }
      for(let j=0;j<3;j++)branch(v,f,[lean,.89,0],[lean,1.012,0],[.065*C(j),0,.065*S(j)],[0,1,0],0,1.09);
    }else{
      for(let j=0;j<21;j++){
        const a=2.4*j,c=C(a),s=S(a),h=.19+j*.032;
        const radius=rand(.085,.205)*(1-.41*h);
        const top=[lean*h+radius*c,h+rand(.09,.19),radius*s];
        stem(b,g,[lean*h,h,0],top,.0052,.0009,5,1,.77);
        for(let l=0;l<9;l++){
          const A=rand(0,2*PI),e=C(A),d=S(A),len=rand(.066,.152);
          const tip=[top[0]+len*(c*.36+e*.51),top[1]+len*rand(-.41,1.05),top[2]+len*(s*.36+d*.51)];
          branch(v,f,top,tip,[-d*len,len*rand(-.28,.28),e*len],[c,.74,s],1,rand(.74,1.24),.62);
        }
      }
    }
    add(1,b,g,ins);add(2,v,f,ins);
  }
  for(const cell of [2,3]){
    const v=[],f=[];
    for(let j=0;j<3;j++){
      const a=j*PI/3;
      branch(v,f,[0,0,0],[.085*S(a),1,-.085*C(a)],[C(a),0,S(a)],[0,1,0],cell,1.15,.50);
    }
    add(3,v,f,pack(w.tufts.filter(t=>t.flower===(cell===3))));
  }
  // The rock generator is shared with the single-specimen experiment.
  for(let j=0;j<8;j++){
    const stones=w.stones.filter((t,i)=>i%4+(t.s>.245?4:0)===j);
    const m=RockRecipe.mesh(w.seed+41+j,true,j<4?2:6);
    batches.push({...m,kind:4,instances:Float32Array.from(pack(stones))});
  }
  const r=w.specimen;
  const specimen=mesh=>({...mesh,kind:5,instances:new Float32Array([r.x,r.y,r.z,1,C(r.yaw),S(r.yaw),r.s,r.s])});
  batches.push(specimen(RockRecipe.mesh(RockRecipe.seed,true,16)));
  // Bench: eased slat edges, recessed supports and through-bolts.
  const v=[],f=[],a=w.bench;
  function plank(x,y,z,l,h,d,tilt,material,tone){
    const c=C(tilt),s=S(tilt),bevel=Math.min(.006,h*.17,d*.17);
    const shape=[[-h/2,-d/2+bevel],[-h/2+bevel,-d/2],[h/2-bevel,-d/2],[h/2,-d/2+bevel],
      [h/2,d/2-bevel],[h/2-bevel,d/2],[-h/2+bevel,d/2],[-h/2,d/2-bevel]];
    const vec=([Y,Z])=>[Y*c-Z*s,Y*s+Z*c];
    let u=0;
    for(let j=0;j<8;j++){
      const p=vec(shape[j]),q=vec(shape[(j+1)%8]),dy=q[0]-p[0],dz=q[1]-p[1],L=H(dy,dz);
      quad(f,v.length/10);
      for(const [Y,Z] of [p,q]){
        for(const side of [-1,1])v.push(x+l/2*side,y+Y,z+Z,0,dz/L,-dy/L,l/2*side,u+tone*17,material,tone);
        u+=L*.5;
      }
    }
    for(const side of [-1,1]){
      const b=v.length/10;
      for(const yz of shape){
        const [Y,Z]=vec(yz);
        v.push(x+l/2*side,y+Y,z+Z,side,0,0,Y,Z,material,tone*.8);
      }
      for(let j=1;j<7;j++)f.push(b,b+j,b+j+1);
    }
  }
  for(let i=0;i<5;i++)plank(0,.436,-.223+.108*i,2,.047,.098,0,2,[1,.92,.99,1.07,.95][i]);
  for(let i=0;i<3;i++)plank(0,.584+.141*i,.208+.029*i,2,.127,.043,.205,2,[.98,.89,1.06][i]);
  plank(0,.326,.168,1.57,.088,.066,0,3,.94);
  for(const side of [-1,1]){
    const x=.772*side;
    for(const sign of [-1,1]){
      plank(x,.163,.195*sign,.075,.448,.073,.14*sign,3,1);
      plank(x,.023,.218*sign,.115,.038,.155,0,3,.91);
      stamp(a.x+x,a.z+.22*sign+.158*x,.26,.74);
    }
    plank(x,.377,0,.076,.071,.531,0,3,1);
    plank(x,.657,.297,.066,.574,.065,.205,3,1);
    for(let j=0;j<3;j++){
      const y=.584+.141*j,z=.208+.029*j;
      for(const side of [-1,1]){
        const Z=z+.024*side;
        stem(v,f,[x,y,Z],[x,y-.006*side,Z+side*(side===1?.077:.009)],.013,.012,9,4);
        stem(v,f,[x,y-.006*side,Z+side*(side===1?.077:.009)],[x,y-.006*side,Z+side*(side===1?.081:.013)],.012,.0001,9,4);
      }
    }
  }
  add(6,v,f,[a.x,a.y,a.z,1,C(a.yaw),S(a.yaw),1,1]);
  batches.push(...Birch(w.seed,w.birch,false).batches);
  return {batches,specimen,soil};
};
