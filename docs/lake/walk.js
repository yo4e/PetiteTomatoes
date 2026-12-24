// Separate walking, seating and distance hysteresis from the browser controls.
globalThis.LakeWalk=function(w,changeDetail,reduced=false,changeTree=()=>{}){
  const {sin:S,cos:C,hypot:H,PI,atan2}=Math,tau=2*PI;
  const clamp=(a,x,b)=>Math.max(a,Math.min(b,x));
  const ease=x=>x*x*(3-2*x),mix=(a,b,t)=>a+(b-a)*t;
  const wrap=a=>atan2(S(a),C(a));
  const cam={...w.start,time:0,waves:[0,0,-99,0,0,-99,0,0,-99]};
  let seated=false,returnHere,transition,angle=null,pace=0,stride=0,offset=0,pitchOffset=0,wanted=false;
  let walked=0,treeWanted=false,view=-1;
  const b=w.bench,r=w.specimen;
  const distance=()=>H(cam.x-r.x,cam.z-r.z);
  const trunkDistance=()=>H(cam.x-w.birch.x,cam.z-w.birch.z);
  function check(){
    const t=trunkDistance();
    if(!treeWanted&&t<=6){treeWanted=true;changeTree(true);}
    else if(treeWanted&&t>8){treeWanted=false;changeTree(false);}
    const d=distance();
    if(!wanted&&d<=6){wanted=true;changeDetail(true);}
    else if(wanted&&d>8){wanted=false;changeDetail(false);}
  }
  function look(dx,dy){
    if(transition)return;
    dx/=cam.zoom||1;dy/=cam.zoom||1;
    cam.yaw+=dx;
    const p=clamp(-1.4,cam.pitch+dy,1.36);
    if(angle!==null){offset+=dx;pitchOffset+=p-cam.pitch;}
    cam.pitch=p;
  }
  function unfocus(){
    view=-1;
    cam.zoom=1;cam.focus=0;
  }
  function jump(i){
    unfocus();view=i;
    seated=false;transition=null;angle=null;pace=0;stride=0;
    Object.assign(cam,w.views[i]);
    check();
  }
  function lap(){
    if(angle!==null){angle=null;return;}
    jump(0);offset=pitchOffset=0;angle=0;walked=0;
  }
  function canSit(){return seated||H(cam.x-b.x,cam.z-b.z)<4.26;}
  function sit(){
    if(transition||!canSit())return;
    angle=null;
    unfocus();
    if(!seated)returnHere={x:cam.x,y:w.height(cam.x,cam.z)+1.57,z:cam.z,yaw:cam.yaw,pitch:cam.pitch};
    seated=!seated;
    const target=seated?{x:b.x,y:b.y+1.17,z:b.z,yaw:b.yaw,pitch:-.084}:returnHere;
    transition={from:{...cam},to:{...target,yaw:cam.yaw+wrap(target.yaw-cam.yaw)},elapsed:0};
    pace=0;
  }
  function update(dt,forward=0,right=0,fast=false){
    cam.time+=dt;
    let step=false,finished=false;
    if(transition){
      const a=transition;
      a.elapsed+=dt;
      const t=reduced?1:Math.min(1,a.elapsed/.92);
      for(const k of ['x','z','y','pitch','yaw'])cam[k]=mix(a.from[k],a.to[k],ease(t));
      if(t>=1)transition=null;
    }else if(!seated){
      const x=cam.x,z=cam.z;
      if(forward||right){angle=null;unfocus();}
      if(angle!==null){
        // Advance by arc length, so the pace remains even through tight turns.
        const [X,Z]=w.point(angle+.002);
        angle=Math.min(tau,angle+.002*dt*1.84/Math.max(.001,H(X-x,Z-z)));
        const p=w.cameraAt(angle);
        const start=ease(Math.min(1,angle/.34)),end=ease(Math.min(1,(tau-angle)/.51));
        const turn=(.78+.37*S(2*angle+.8)-.34*C(4*angle))*start*end;
        Object.assign(cam,p,{yaw:p.yaw+turn+offset,pitch:clamp(-1.4,p.pitch+pitchOffset,1.36)});
        if(angle>=tau){
          angle=null;finished=true;
          cam.x=w.start.x;cam.z=w.start.z;cam.yaw=wrap(cam.yaw);
        }
      }else if(forward||right){
        const d=(fast?3.45:1.81)*dt/Math.max(1,H(forward,right));
        const dx=d*(S(cam.yaw)*forward+C(cam.yaw)*right),dz=d*(-C(cam.yaw)*forward+S(cam.yaw)*right);
        const parts=Math.ceil(H(dx,dz)/.066);
        for(let i=0;i<parts;i++){
          if(w.canStand(cam.x+dx/parts,cam.z))cam.x+=dx/parts;
          if(w.canStand(cam.x,cam.z+dz/parts))cam.z+=dz/parts;
        }
      }
      const d=H(cam.x-x,cam.z-z);
      if(d>0){
        walked+=d;stride+=d;
        if(stride>=.78){
          stride%=.78;step=true;
          if(w.height(cam.x,cam.z)<=.015){
            cam.waves.splice(0,3);
            cam.waves.push(cam.x,cam.z,cam.time);
          }
        }
      }
      pace=mix(pace,d>0?1:0,1-Math.exp(-dt*13));
      const target=w.height(cam.x,cam.z)+1.57;
      const bob=reduced?0:.017*pace*S(stride*tau/.78);
      cam.y=mix(cam.y,target+Math.max(-.03,bob),1-Math.exp(-dt*21));
    }
    check();
    return {step,finished};
  }
  return {cam,update,check,distance,trunkDistance,get view(){return view;},lap,jump,look,sit,canSit,get seated(){return seated;},
    get moving(){return angle!==null;},get walkingDistance(){return walked;}};
};
globalThis.LakeDetail=function(renderer,makeWorker,request=true,build=()=>makeSpecimen(true)){
  let want=false,working=false,worker,first='',hash='',runs=0,released=0,failed=false;
  function accept(m){
    working=false;
    if(!want)return;
    renderer.detail(m);
    hash=m.signature;if(!first)first=hash;runs++;
    if(first!==hash)failed=true;
  }
  function fallback(){
    if(worker)worker.terminate();
    worker=null;
    if(working)setTimeout(()=>{if(want)accept(build());else working=false;},0);
  }
  function change(near){
    want=near;
    if(!want){
      if(hash){renderer.detail(null);hash='';released++;}
      return;
    }
    if(working||hash)return;
    working=true;
    if(worker===undefined){
      try{
        worker=makeWorker();worker.onmessage=e=>accept(e.data);worker.onerror=fallback;
      }catch{fallback();return;}
    }
    if(worker)worker.postMessage(request);else fallback();
  }
  function report(){
    const count=failOrCount();
    return {hash:hash||'—',state:hash?'表示中':want?'生成中':'解放済み',count};
  }
  function failOrCount(){
    if(failed)return '不一致あり';
    if(runs>1)return '一致（再生成 '+(runs-1)+' 回）';
    return released?'戻ると再生成':'再訪待ち';
  }
  return {change,report};
};
if(typeof document!=='undefined') (async()=>{
  const el=id=>document.getElementById(id);
  const canvas=el('lake'),panel=el('info'),btn=el('lap'),seat=el('sit'),audio=el('audio');
  const {body}=document,keys=new Set(),touch=matchMedia('(pointer: coarse)').matches;
  let hideTimer,stopped=false;
  function say(message,ms=2500){
    el('note').textContent=message;el('note').classList.add('show');
    clearTimeout(hideTimer);hideTimer=setTimeout(()=>el('note').classList.remove('show'),ms);
  }
  function fail(err){
    stopped=true;console.error(err);
    el('loader').hidden=false;body.classList.add('loading');
    el('loader').textContent='湖畔を表示できませんでした。'+(err.message||'')+'　再読み込みをお試しください。';
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(Error('描画が中断されました。'));});
  canvas.addEventListener('webglcontextrestored',()=>location.reload());
  function readImage(file){
    const im=new Image();im.src=file+'.webp';
    return im.decode().then(()=>im);
  }
  try{
    const white=new URLSearchParams(location.search).get('forest')!=='mixed';
    const images=await Promise.all(['sky',white?'birches':'atlas','bark','leaf'].map(readImage));
    const world=LakeWorld(20261224,white),renderer=LakeRenderer(canvas,world,...images);
    images.length=0;
    const detail=LakeDetail(renderer,()=>new Worker('../generator.js?v=2'));
    const tree=LakeDetail({detail:renderer.birch},()=>new Worker('birch.js?v=4'),
      {seed:world.seed,tree:world.birch},()=>birchSpecimen(world.seed,world.birch));
    const neighbor=white?LakeNeighbor(world,renderer):null;
    el('stand').textContent=white?'白樺林　'+world.trees.length+' 本・'+new Set(world.trees.map(t=>t.seed)).size+' シード':'混交林　'+world.trees.length+' 本';
    el('swap').textContent=white?'混交林に切り替える':'白樺林に切り替える';
    const walk=LakeWalk(world,detail.change,matchMedia('(prefers-reduced-motion: reduce)').matches,tree.change);
    const {cam}=walk,sound=LakeAmbience(world);
    const names=['start','grove','across','rock','birch','bark','leaf'];
    const inspectButtons=document.querySelectorAll('#study [data-view]');
    function controls(){
      const studying=walk.view>=3;
      el('study').hidden=!studying;
      el('dock').hidden=studying;
      el('observe').hidden=walk.moving||walk.seated;
      for(const b of inspectButtons)b.setAttribute('aria-pressed',String(+b.dataset.view===walk.view));
      btn.hidden=walk.seated;
      seat.hidden=!walk.canSit();
      btn.setAttribute('aria-pressed',String(walk.moving));
      btn.querySelector('span').textContent=walk.moving?'立ち止まる':'一周する';
      seat.querySelector('span').textContent=walk.seated?'立つ':'座る';
      seat.title=walk.seated?'立つ（E）':'ベンチに座る（E）';
    }
    function stats(){
      const r=detail.report(),t=tree.report(),nearby=neighbor?.report();
      el('treeBytes').textContent='木の形状データ　'+(renderer.treeBytes()/1e6).toFixed(2)+' MB（描画用・画像を除く）';
      el('seed').textContent=nearby?'近くの白樺のシード　'+nearby.seed:
        white?'近くの一本を選んで、枝先まで生成します。':'ベンチのそばに観察用の白樺があります。';
      el('swap').href='?forest='+(white?'mixed':'birch')+'#'+names[Math.max(0,walk.view)];
      el('treeState').textContent=walk.trunkDistance().toFixed(1)+' m　'+t.state;
      el('treeMatch').textContent=t.count;
      el('distance').textContent=walk.distance().toFixed(1)+' m';
      el('state').textContent=r.state;el('hash').textContent=r.hash;el('match').textContent=r.count;
    }
    function jump(i){
      walk.jump(i);controls();panel.close();canvas.focus();
      clearTimeout(hideTimer);el('note').classList.remove('show');
    }
    function fromLink(){
      const n=names.indexOf(location.hash.slice(1));
      if(n>=0)jump(n);
    }
    window.addEventListener('hashchange',fromLink);
    fromLink();
    function sit(){if(!walk.canSit())say('ベンチは出発点のそばにあります');walk.sit();controls();}
    function quiet(){body.classList.toggle('quiet');panel.close();canvas.focus();}
    btn.onclick=()=>{walk.lap();controls();};
    seat.onclick=sit;
    el('help').onclick=()=>{keys.clear();stats();panel.showModal();};
    el('close').onclick=()=>panel.close();
    panel.onclick=e=>{
      const box=panel.getBoundingClientRect();
      if(e.target===panel&&(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom))panel.close();
    };
    el('hide').onclick=quiet;
    for(const button of document.querySelectorAll('[data-view]'))button.onclick=()=>jump(+button.dataset.view);
    el('expand').hidden=!document.fullscreenEnabled;
    el('expand').onclick=async()=>{
      try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
      catch{say('この画面では全画面表示を利用できません');}
    };
    audio.onclick=async()=>{
      audio.disabled=true;
      if(!sound.enabled)say('環境音を読み込み中…',25000);
      try{
        const on=await sound.toggle(),label=on?'音を消す':'音を入れる';
        audio.setAttribute('aria-pressed',String(on));audio.setAttribute('aria-label',label);audio.title=label;
        say(on?'環境音 オン':'環境音 オフ',1300);
      }catch{say('環境音を読み込めませんでした。もう一度お試しください。',3900);}
      finally{audio.disabled=false;}
    };
    window.addEventListener('keydown',e=>{
      if(e.ctrlKey||e.altKey||e.metaKey)return;
      const k=e.key.toLowerCase();
      if(/^[1-7]$/.test(k)){jump(Number(k)-1);return;}
      if(panel.open)return;
      if(k.startsWith('arrow'))e.preventDefault();
      if(e.repeat)return;
      if(k==='e')sit();
      else if(k==='h')quiet();
      else if(k==='escape'&&walk.view>=3)jump(0);
      else if(k==='escape'&&walk.moving){walk.lap();controls();}
      else keys.add(k);
    });
    window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
    let drag=null,pad=null,lastTap=null;
    const stick=el('stick');
    canvas.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      canvas.setPointerCapture(e.pointerId);
      const p={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,total:0};
      if(e.pointerType==='touch'&&!walk.seated&&p.x<innerWidth*.43&&!pad){
        pad=p;stick.style.left=p.x-50+'px';stick.style.top=p.y-50+'px';
      }else if(!drag)drag=p;
    });
    canvas.addEventListener('pointermove',e=>{
      if(pad?.id===e.pointerId){
        const dx=e.clientX-pad.x,dy=e.clientY-pad.y;
        const d=Math.hypot(dx,dy),m=Math.max(41,d);
        pad.total=Math.max(pad.total,d);
        if(d>5){
          stick.hidden=false;pad.dx=dx/m;pad.dy=dy/m;
          stick.firstChild.style.transform='translate('+pad.dx*38+'px,'+pad.dy*38+'px)';
        }else{stick.hidden=true;pad.dx=pad.dy=0;}
      }
      if(drag?.id===e.pointerId){
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        const gain=2.3/Math.max(440,Math.min(innerWidth,innerHeight));
        drag.x=e.clientX;drag.y=e.clientY;drag.total+=Math.hypot(dx,dy);walk.look(-dx*gain,dy*gain);
      }
    });
    function release(e){
      const p=pad?.id===e.pointerId?pad:drag?.id===e.pointerId?drag:null;
      if(!p)return;
      if(e.type==='pointerup'&&p.total<7){
        if(lastTap&&e.timeStamp-lastTap.t<325&&Math.hypot(p.x-lastTap.x,p.y-lastTap.y)<34){quiet();lastTap=null;}
        else lastTap={t:e.timeStamp,x:p.x,y:p.y};
      }
      if(p===drag)drag=null;
      if(p===pad){pad=null;stick.hidden=true;}
    }
    for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,release);
    function blur(){keys.clear();pad=drag=null;stick.hidden=true;}
    window.addEventListener('blur',blur);
    let previous=0,ready=false,near=false,stamp=0,frames=0,elapsed=0;
    document.addEventListener('visibilitychange',()=>{blur();previous=0;});
    const pressed=k=>Number(keys.has(k));
    let budget=touch?870000:1770000;
    function resize(){
      const scale=Math.min(devicePixelRatio,Math.sqrt(budget/(innerWidth*innerHeight)));
      const width=Math.max(1,Math.round(innerWidth*scale)),height=Math.max(1,Math.round(innerHeight*scale));
      if(width!==canvas.width||height!==canvas.height){canvas.width=width;canvas.height=height;}
    }
    function tick(now){
      if(stopped)return;
      if(document.hidden){requestAnimationFrame(tick);return;}
      const seconds=previous?(now-previous)*.001:0,dt=Math.min(.125,seconds);
      previous=now;
      try{
        const active=walk.moving,prior=walk.view;
        const f=pressed('w')+pressed('arrowup')-pressed('s')-pressed('arrowdown')-(pad?.dy||0);
        const r=pressed('d')-pressed('a')+(pad?.dx||0);
        const yaw=pressed('arrowright')-pressed('arrowleft');
        if(yaw)walk.look(1.6*dt*yaw,0);
        const {step,finished}=walk.update(dt,f,r,keys.has('shift'));
        neighbor?.update(cam);
        if(finished)say('湖を一周しました　約'+Math.round(walk.walkingDistance)+' m',3300);
        if(near!==walk.canSit()||active!==walk.moving||prior!==walk.view){controls();near=walk.canSit();}
        if(panel.open&&now-stamp>200){stats();stamp=now;}
        sound.update(cam,dt,step);
        if(!ready&&walk.view>=5&&tree.report().state==='生成中'){
          requestAnimationFrame(tick);return;
        }
        resize();
        renderer.draw(cam);
        if(!ready){
          ready=true;controls();body.classList.remove('loading');el('loader').hidden=true;
          if(walk.view<3)say(touch?'左で歩く　右で見回す':'W A S D で歩く　ドラッグで見回す',4100);
        }else if(seconds>0&&budget>500000){
          elapsed+=seconds;frames++;
          if(frames===50){
            if(elapsed>2.2)budget=Math.max(490000,budget*.73);
            frames=elapsed=0;
          }
        }
        requestAnimationFrame(tick);
      }catch(e){fail(e);}
    }
    requestAnimationFrame(tick);
  }catch(e){fail(e);}
})();
