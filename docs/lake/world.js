// World-space metres. +Y up, the first view faces north (-Z).
globalThis.LakeWorld = function LakeWorld(seed=20261224,allBirch=false) {
  const {cos:C,sin:S,hypot:H,PI}=Math;
  const tau=2*PI, clamp=x=>Math.min(1,Math.max(0,x));
  const ramp=(l,h,x)=>{const t=clamp((x-l)/(h-l));return t*t*(3-2*t);};
  const stream=id=>{let n=0;return (lo=0,hi=1)=>lo+(hi-lo)*RockRecipe.sample(seed^id,n++);};
  const lattice=new Float32Array(65536);
  const value=(a,b)=>lattice[(a&255)+((b&255)<<8)];
  for(let i=0;i<lattice.length;i++)lattice[i]=2*RockRecipe.sample(seed^512,i)-1;
  function noise(x,z){
    const a=Math.floor(x),b=Math.floor(z);
    const f=x-a,g=z-b,i=f*f*(3-2*f),j=g*g*(3-2*g);
    return (1-j)*((1-i)*value(a,b)+i*value(a+1,b))+j*((1-i)*value(a,b+1)+i*value(a+1,b+1));
  }
  // Two independent periodic curves keep a dry ribbon around the lake.
  function shore(t){
    return 14.1+1.08*S(3*t)+.74*S(5*t+.6)+.65*S(8*t-.25)+.38*C(11*t)+.22*S(17*t);
  }
  function trail(t){return 18.85+.60*Math.pow(Math.max(0,C(t)),12)+.75*S(3*t)+.58*S(5*t+.6)+.34*S(8*t-.25)-.49*C(2*t);}
  function point(t,r=trail(t)){return [S(t)*r*1.17,C(t)*r];}
  function polar(x,z){
    const t=Math.atan2(x/1.17,z),r=H(x/1.17,z);
    return [r-shore(t),r-trail(t),r];
  }
  function height(x,z){
    const [d,walk]=polar(x,z), path=1-ramp(.58,1.72,Math.abs(walk));
    const n=noise(x*.38,z*.38),m=noise(x*.121-6,z*.121+9);
    let y=d<0?d*.35-.028*d*d:.61*(1-Math.exp(-d*.79))+.048*d;
    y+=.095*n+.17*m+.045*noise(x*1.28,z*1.28)+.016*noise(x*3.76,z*3.76);
    y+=ramp(4,15,d)*(d-4)*(.27+.22*m+.10*S(z*.12-x*.27));
    y+=Math.max(d-13,0)*(.13+.1*S(z*.15));
    if(d>5&&z<0)y*=1-.61*ramp(5,17,d)*(1-ramp(2,21,Math.abs(x+3)));
    y+=path*(.745+m*.135+.04*n-y);
    // A submerged shelf leaves a walkable way around the seam on the water side.
    const ledge=1-ramp(1.73,2.64,H(x-2.29,z-15.29));
    y+=ledge*Math.max(0,-.215+.032*n-y);
    const seat=1-ramp(.97,1.74,H((x+1.90)*.75,z-15.72));
    return Math.max(-4.6,y+(.575-y)*seat);
  }
  const bench={x:-1.90,z:15.72,y:.575,yaw:.158};
  const specimen={x:2.29,z:15.29,y:height(2.29,15.29)+.493,s:.756,yaw:-.34};
  const trees=[],stones=[],tufts=[],obstacles=[];
  const near=(x,z,p)=>H(x-p.x,z-p.z);
  const clear=(x,z)=>near(x,z,bench)<1.55||near(x,z,specimen)<1.26;
  const walkOK=(x,z,margin)=>Math.abs(polar(x,z)[1])>margin;
  function tree(x,z,h,type){
    const y=height(x,z);
    const k=trees.length;
    const r=stream(70000+k);
    const w=h*r(.77,1.18);
    trees.push({x,y:y-.1,z,h,type,w,a:r(0,tau),tint:r(.82,1.13)});
    if(H(x,z)<37)obstacles.push([x,z,.20+w*(type>=4?.012:.017)]);
  }
  // A small number of framing trees keeps the initial sightline open.
  for(const args of [[-7.06,12.6,11.8,1],[-4.44,15.54,8.0,4],[5.25,15.02,9.8,5],[7.95,15.3,12,0],
    [-9.9,10.74,7.1,5],[7.3,9.82,10.4,0],[11.9,8,11,4],[-15,2.2,11,3],[-14.2,-7.5,7.9,4]]){
    if(height(args[0],args[1])>.04&&walkOK(args[0],args[1],1.26))tree(...args);
  }
  const birch=trees.find(t=>t.x===-4.44&&t.z===15.54);
  obstacles.push([birch.x,birch.z,.41]);
  const pine=stream(8000);
  for(let i=0;i<4300;i++){
    const x=pine(-48,48),z=pine(-48,48),[d,path,r]=polar(x,z);
    if(r>44||d<.45||Math.abs(path)<1.35||clear(x,z))continue;
    if(z>10&&Math.abs(x)<5.4&&z<21)continue;
    const gap=d<4?2.08:d<12?2.23:2.72;
    if(trees.some(t=>(t.x-x)**2+(t.z-z)**2<gap**2))continue;
    const rear=ramp(5,15,-z)*(1-ramp(3,18,Math.abs(x)));
    let h=(d<4?pine(3.4,9.8):pine(5.5,14))*(1-.48*rear);
    if(z<0&&x>-11&&x<8&&d<3)h*=.73;
    const type=d<10&&pine()<.25?(pine()<.55?4:5):Math.floor(pine(0,4));
    tree(x,z,h,type);
  }
  const rocks=stream(9000);
  for(let i=0;i<5500;i++){
    const t=rocks(0,tau),d=rocks(-6,11),[x,z]=point(t,shore(t)+d);
    if(d>1.7&&rocks()<.61)continue;
    const path=Math.abs(polar(x,z)[1]);
    let size=.024+rocks()**4*(d<1.38?.415:.26);
    if(i<165)size*=3.4;
    if(path<1.8)size*=.13;
    if(z>11&&Math.abs(x)<5&&size>.23)size*=.42;
    const y=height(x,z);
    if(y< -2.7||near(x,z,bench)<1.3||near(x,z,specimen)<1.1)continue;
    if(size>.32&&stones.some(k=>k.s>.28&&near(x,z,k)<.91*(size+k.s)))continue;
    stones.push({x,y:y-.08*size,z,s:size,w:rocks(.82,1.15)*size,h:size*rocks(.35,.94),a:rocks(0,tau),tint:rocks(.73,1.26)});
    if(size>.46&&y>-.1)obstacles.push([x,z,size*.94+.12]);
  }
  obstacles.push([specimen.x,specimen.z,1.08]);
  // Clusters break up the far waterline. A low line of exposed boulders
  // gives the eye a scale cue for the distance across the water.
  const outcrop=stream(980);
  for(const anchor of [1.07,1.85,2.04,2.76,3.28,3.43,3.97,4.91,5.49,5.72]){
    for(let i=0;i<19;i++){
      const t=anchor+outcrop(-.12,.12),[x,z]=point(t,shore(t)+outcrop(-1.14,.65));
      const size=outcrop(.16,.85)*(1-.52*i/19),y=height(x,z);
      if(y<-.57||stones.some(k=>k.s>.22&&near(x,z,k)<.79*(size+k.s)))continue;
      stones.push({x,y:y-.12*size,z,s:size,w:size*outcrop(.89,1.22),h:size*outcrop(.59,1.16),a:outcrop(0,tau),tint:outcrop(.96,1.38)});
      if(size>.29)obstacles.push([x,z,size*1.02+.13]);
    }
  }
  const herb=stream(10000);
  for(let i=0;i<36200;i++){
    const t=herb(0,tau),d=herb(-.8,12),[x,z]=point(t,shore(t)+d);
    const path=Math.abs(polar(x,z)[1]);
    const richness=noise(x*.51,z*.51)+.38*noise(x*1.9,z*1.9);
    if(path<.69+.19*richness||herb()>.67+.51*richness)continue;
    const y=height(x,z);
    if(y<-.185||near(x,z,bench)<1.03||near(x,z,specimen)<.87)continue;
    const shoreGrass=y<.17, flower=!shoreGrass&&noise(x*.81+7.1,z*.81)>.34&&herb()<.35;
    const h=(shoreGrass?herb(.32,.82):flower?herb(.24,.47):herb(.135,.41))*(path<1.1?.61:1);
    tufts.push({x,y:y-.039,z,h,w:h*herb(.72,1.48),a:herb(0,tau),flower,tint:herb(.72,1.13)});
  }
  for(let i=0;i<58;i++){
    const x=herb(.15,1.49),z=herb(15.32,16.79);
    tufts.push({x,y:height(x,z)-.03,z,h:herb(.18,.39),w:herb(.22,.53),a:herb(0,tau),flower:i%4===0,tint:herb(.85,1.22)});
  }
  function onBench(x,z,extra=0){
    const dx=x-bench.x,dz=z-bench.z;
    return Math.abs(dx*C(bench.yaw)+dz*S(bench.yaw))<1.012+extra&&
      Math.abs(-dx*S(bench.yaw)+dz*C(bench.yaw))<.374+extra;
  }
  function canStand(x,z){
    if(polar(x,z)[2]>30||height(x,z)<-.31||onBench(x,z,.18))return false;
    return !obstacles.some(([a,b,r])=>(a-x)**2+(b-z)**2<r*r);
  }
  // Both sides of a closed lap use the same trail centreline.
  function cameraAt(t){
    const [x,z]=point(t);
    return {x,z,y:height(x,z)+1.57,yaw:-t,pitch:-.103};
  }
  function observe(x,z,yaw,pitch,zoom=1,focus=0){
    return {x,z,y:height(x,z)+1.57,yaw,pitch,zoom,focus};
  }
  const start=cameraAt(0),views=[start,cameraAt(-1.36),cameraAt(Math.PI),
    observe(1.79,16.38,.43,-.94,1.12,1.52),
    observe(-4.87,18.06,.415,.287),
    observe(-4.48,16.34,.254,-.204,1.42,.677),
    observe(-3.185,16.95,0,-.078,3.74,.40)];
  // Root coordinates in centimetres. XOR with the landmark keeps the original
  // tree exactly as it was. An odd multiplier permutes the 32-bit keys.
  if(allBirch){
    views[1].yaw=.73;
    const key=t=>(Math.round(t.x*100)<<16)|(Math.round(t.z*100)&65535);
    const base=key(birch);
    for(const t of trees){
      t.type=6;
      t.seed=(seed^Math.imul(key(t)^base,0x9e3779b9))>>>0;
      t.individual=t!==birch;
    }
  }
  return {allBirch,height,polar,point,trail,shore,noise,seed,stream,trees,stones,tufts,bench,specimen,birch,
    onBench,canStand,obstacles,views,start,cameraAt};
};
