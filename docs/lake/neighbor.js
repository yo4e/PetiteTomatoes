// Keep at most one full-resolution tree beside the observation birch.
globalThis.LakeNeighbor=function(world,renderer,makeWorker=()=>new Worker('birch.js?v=4')){
  let target=null,pending=null,active=null,worker=null,disabled=false;
  function pick(cam){
    const fx=Math.sin(cam.yaw),fz=-Math.cos(cam.yaw);
    let best=null,score=Infinity;
    for(const tree of world.trees){
      if(tree===world.birch)continue;
      const dx=tree.x-cam.x,dz=tree.z-cam.z,d2=dx*dx+dz*dz;
      if(d2>3.5**2)continue;
      // Prefer a trunk ahead, then the closer of similarly placed trunks.
      const distance=Math.sqrt(d2),forward=dx*fx+dz*fz;
      const cost=distance+(forward<0?3.5:0)-.5*forward/(distance||1);
      if(cost<score){best=tree;score=cost;}
    }
    return best;
  }
  function release(){
    if(active){renderer.neighbor(null,null);active=null;}
  }
  function stop(){
    release();
    disabled=true;
    target=pending=null;
    worker?.terminate?.();
    worker=null;
  }
  function receive({data}){
    if(!pending)return;
    const tree=pending;
    pending=null;
    // A jump or a fast walk may have changed the target during generation.
    if(tree!==target){request();return;}
    if(!data?.batches?.length){stop();return;}
    renderer.neighbor(tree,data);
    active=tree;
  }
  function request(){
    if(!target||pending)return;
    try{
      if(!worker){
        worker=makeWorker();
        worker.onmessage=receive;
        worker.onerror=worker.onmessageerror=stop;
      }
      pending=target;
      worker.postMessage({seed:target.seed,tree:target});
    }catch{stop();} // Workers unavailable. Keep the existing distant geometry.
  }
  function update(cam){
    // Keep the selection through small changes in distance or viewing angle.
    if(disabled)return;
    const distance=t=>(t.x-cam.x)**2+(t.z-cam.z)**2;
    const current=target?distance(target):Infinity;
    if(current<1.5**2)return;
    const next=pick(cam);
    // Also promote a tree right in front of a walker before the previous
    // trunk leaves the retention band. Do not switch for a small difference.
    if(current<=4.6**2&&(!next||distance(next)>1.45**2||distance(next)>.55*current))return;
    release();
    target=next;
    request();
  }
  return {update,report:()=>active};
};
