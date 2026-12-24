// Optional soundscape. The 20 clips stay in Stillwater (2,335,249 bytes).
globalThis.LakeAmbience = function LakeAmbience(world) {
  const base='https://raw.githubusercontent.com/yo4e/stillwater/98d3603da0bfd45dfdded6b6d1e3cb87657ee22a/src/';
  const dry=[], wet=[], calls=[];
  let ctx, master, air, waves, leaves, bird, perch, pending;
  let enabled=false, clock=0, nextCall=3, foot=1;
  const slide=(param,target,t=.12)=>param.setTargetAtTime(target,ctx.currentTime,t);
  function volume(){
    const audible=enabled&&!document.hidden;
    slide(master.gain,audible ? .92 : 0,audible ? .23 : .014);
    if(audible&&ctx.state!=='running')ctx.resume().catch(()=>{});
  }
  async function load(file){
    const response=await fetch(base+file,{signal:AbortSignal.timeout(25000)});
    if(!response.ok)throw new Error(file+' HTTP '+response.status);
    return ctx.decodeAudioData(await response.arrayBuffer());
  }
  function play(buffer,gain=0,pan=0,loop=false){
    const src=ctx.createBufferSource(), level=ctx.createGain(), stereo=ctx.createStereoPanner();
    src.buffer=buffer;
    src.loop=loop;
    if(!loop)src.playbackRate.value=.967+Math.random()*.066;
    level.gain.value=gain;
    stereo.pan.value=pan;
    src.connect(level).connect(stereo).connect(master);
    src.start();
    return {src,gain:level.gain,pan:stereo.pan};
  }
  function extras(){
    // A missing individual take should leave the rest of the mix intact.
    const add=(file,ready)=>load(file).then(ready).catch(()=>{});
    add('water.ogg',b=>waves=play(b,0,0,true));
    add('canopy.ogg',b=>leaves=play(b,0,0,true));
    for(let i=0;i<3;i++)add('call'+i+'.ogg',b=>calls.push(b));
    for(let i=1;i<=8;i++)add('step'+i+'.wav',b=>dry.push(b));
    for(let i=1;i<=6;i++)add('wade'+i+'.wav',b=>wet.push(b));
  }
  async function toggle(){
    if(pending)return pending;
    if(enabled){enabled=false;volume();return false;}
    if(!ctx){
      ctx=new AudioContext();
      master=ctx.createGain();
      master.gain.value=0;
      master.connect(ctx.destination);
      document.addEventListener('visibilitychange',volume);
    }
    pending=(async()=>{
      await ctx.resume();
      if(!air){
        air=play(await load('lake.ogg'),.60,0,true);
        extras();
      }
      enabled=true;
      volume();
      return true;
    })();
    try{return await pending;}finally{pending=null;}
  }
  // Each new take goes to the back of its pool, away from the next draw.
  function take(pool){
    const i=Math.floor(Math.random()*Math.max(1,pool.length-(pool.length>=4?2:1)));
    const [clip]=pool.splice(i,1);
    pool.push(clip);
    return clip;
  }
  function update(camera,dt,step){
    if(!enabled||document.hidden)return;
    clock+=dt;
    const {x,z,yaw,time=clock}=camera, rightX=Math.cos(yaw), rightZ=Math.sin(yaw);
    const side=(a,b)=>(a*rightX+b*rightZ)/Math.max(.1,Math.hypot(a,b));
    // Use the same clock as the trees. Emphasize the peaks of the breeze.
    const wind=.64+.24*Math.sin(time*.64)+.12*Math.cos(time*1.43);
    const gust=((wind-.28)/.72)**2;
    if(leaves){
      slide(leaves.gain,.025+.68*gust,.28);
      slide(leaves.pan,.24*Math.sin(time*.31)*side(.96,-.28));
    }
    if(waves){
      // Use the shore curve for distance and keep the broad stereo image facing the lake.
      const distance=Math.max(0,Math.abs(world.polar(x,z)[0])-.45);
      slide(waves.gain,(.49+.06*gust)/(1+.52*distance)**1.3,.19);
      slide(waves.pan,.43*side(-x,-z));
    }
    if(step){
      const pool=world.height(x,z)<=.015?wet:dry;
      if(pool.length)play(take(pool),.41+.06*Math.random(),.105*(foot=-foot));
    }
    nextCall-=dt;
    if(!bird&&nextCall<=0&&calls.length&&gust<.65){
      const trees=world.trees.filter(t=>{
        const d=Math.hypot(t.x-x,t.z-z);
        return t!==perch&&d>5&&d<23;
      });
      perch=trees[Math.floor(Math.random()*trees.length)];
      if(perch){
        bird=play(take(calls),0,.80*side(perch.x-x,perch.z-z));
        bird.src.onended=()=>{bird=null;};
      }
      nextCall=9.5+Math.random()*9.5;
    }
    if(bird){
      const a=perch.x-x,b=perch.z-z;
      slide(bird.pan,.80*side(a,b),.08);
      slide(bird.gain,Math.min(.28,1.94/Math.hypot(a,b,4)),.035);
    }
  }
  return {toggle,update,get enabled(){return enabled;}};
};
