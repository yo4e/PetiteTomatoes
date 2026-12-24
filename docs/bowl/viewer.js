(() => {
  'use strict';
  const $=s=>document.querySelector(s);
  const canvas=$('#bowl'),message=$('#message'),dialog=$('dialog');
  const modes=[...document.querySelectorAll('.modes button')];
  const initial={yaw:-.11,pitch:1.01,zoom:1,focus:-1};
  const seed=20261224;
  function generate(fine){
    const time=performance.now(),model=BowlModel(seed,fine);
    return {...model,ms:performance.now()-time};
  }
  const camera={...initial};
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const pointers=new Map();
  let renderer,base,fine,worker,busy=false,token=0,signature=null;
  let mode=2,distant=false,frame=0,settle=0,moving=false,notice=0,anim=0;
  let workerEnabled=typeof Worker!=='undefined' && location.protocol!=='file:';
  let lastCheck='初回生成';
  if(matchMedia('(pointer:coarse)').matches)$('#zoomHint').textContent='トマトをタップで拡大';
  function toast(text,duration=2200){
    clearTimeout(notice);
    message.textContent=text;
    message.hidden=!text;
    if(duration)notice=setTimeout(()=>message.hidden=true,duration);
  }
  function fail(error){
    console.error(error);
    $('#error').hidden=false;document.body.classList.add('failed');
  }
  function invalidate(interactive=false){
    if(interactive){
      moving=true;clearTimeout(settle);
      settle=setTimeout(()=>{moving=false;invalidate();},150);
    }
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      const current=mode!==0&&fine?fine:base;
      if(!current||!renderer)return;
      try{
        renderer.draw(current,mode,camera.yaw,camera.pitch,camera.zoom,moving,camera.focus);
      }catch(error){fail(error);}
    });
  }
  function describe(){
    const current=mode!==0&&fine?fine:base;
    $('#drops').textContent=mode===2?current.drops:0;
    $('#faces').textContent=((mode===2?current.count:current.opaque)/3).toLocaleString('ja-JP');
    $('#elapsed').textContent=current.ms.toFixed(1)+' ms';
    $('#checksum').textContent=current.signature;
    $('#result').textContent=busy?'生成中':fine?lastCheck:'細部を解放済み';
  }
  const upload=m=>renderer.upload(m);
  function discard(){
    token++;
    if(worker)worker.terminate();
    worker=null;busy=false;
    if(fine)renderer.release(fine);
    fine=null;
    $('#regen').disabled=false;
  }
  function build(){
    if(busy||fine||distant||mode===0)return;
    const id=++token;
    busy=true;$('#regen').disabled=true;
    describe();
    const done=m=>{
      if(id!==token)return;
      if(worker)worker.terminate();
      worker=null;
      fine=upload(m);
      busy=false;$('#regen').disabled=false;
      if(signature!==null){
        const ok=m.signature===signature;
        lastCheck=ok?'初回と一致':'初回と異なります';
        toast(ok?'再生成完了　·　初回と一致':'初回の形状と異なります');
      }else{
        signature=m.signature;
        toast('');
      }
      describe();invalidate();
    };
    const sync=()=>setTimeout(()=>{
      if(id!==token)return;
      try{done(generate(true));}catch(error){fail(error);}
    },0);
    if(!workerEnabled){sync();return;}
    try{
      worker=new Worker('model.js');
      worker.onmessage=e=>done(e.data);
      worker.onerror=e=>{
        if(id!==token)return;
        e.preventDefault();worker.terminate();worker=null;
        workerEnabled=false;sync();
      };
      worker.postMessage(seed);
    }catch(_){workerEnabled=false;sync();}
  }
  function setMode(next,announce=true){
    mode=next;
    modes.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)));
    if(mode===0){
      discard();
      if(announce)toast('形　·　実とへたの三角形',1400);
    }else{
      if(distant){camera.zoom=1;syncZoom();}
      build();
      if(announce)toast(mode===1?'質感　·　皮とへた':'水滴　·　洗いたて',1300);
    }
    describe();invalidate();
  }
  // A gap between thresholds avoids repeated regeneration on a small zoom wobble.
  function syncZoom(){
    const z=camera.zoom;
    $('#ratio').value=z.toFixed(1)+'×';
    $('#minus').disabled=z<=.3;
    $('#plus').disabled=z>=4.8;
    document.body.classList.toggle('near',z>1.26);
    if(!distant&&Number(z.toFixed(1))<=.5){
      distant=true;
      if(mode!==0){
        discard();describe();
        toast('細部を解放　·　0.7× まで寄ると再生成');
      }
    }else if(distant&&Number(z.toFixed(1))>=.7){
      distant=false;
      if(mode!==0){toast('同じ種から再生成中…',0);build();}
    }
  }
  function reset(){
    stopMotion();Object.assign(camera,initial);syncZoom();invalidate();
  }
  function zoom(value){
    camera.zoom=clamp(value,.3,4.8);
    if(camera.zoom<=1.05)camera.focus=-1;
    syncZoom();invalidate(true);
  }
  function rotate(x,y){
    camera.yaw-=x;
    camera.pitch=clamp(camera.pitch+y,.22,1.565);
    invalidate(true);
  }
  function stopMotion(){cancelAnimationFrame(anim);}
  function stepZoom(direction){
    stopMotion();
    // Snap buttons to reproducible steps, including both release thresholds.
    const levels=[.3,.4,.5,.7,.8,.9,1,1.2,1.4,1.7,2,2.4,2.9,3.4,4,4.8];
    const z=camera.zoom;
    zoom(direction>0?(levels.find(x=>x>z+.002)??4.8):([...levels].reverse().find(x=>x<z-.002)??.3));
  }
  modes.forEach((b,i)=>b.addEventListener('click',()=>setMode(i)));
  $('#reset').onclick=reset;
  $('#plus').onclick=()=>stepZoom(1);
  $('#minus').onclick=()=>stepZoom(-1);
  $('#regen').onclick=()=>{
    stopMotion();
    discard();
    if(camera.zoom<.7)camera.zoom=1;
    distant=false;syncZoom();
    toast('同じ種から再生成中…',0);
    setMode(2,false);
  };
  $('#reverse').onclick=()=>{
    stopMotion();
    const yaw=camera.yaw+Math.PI;
    Object.assign(camera,initial,{yaw});
    $('#regen').onclick();
  };
  $('#about').onclick=()=>{stopMotion();describe();dialog.showModal();};
  dialog.addEventListener('click',e=>{
    const rect=dialog.getBoundingClientRect();
    if(e.target===dialog&&(e.clientX<rect.left||e.clientY<rect.top||e.clientX>rect.right||e.clientY>rect.bottom))dialog.close();
  });
  const fullscreen=$('#expand');
  if(document.fullscreenEnabled){
    fullscreen.hidden=false;
    fullscreen.onclick=async()=>{
      try{
        if(document.fullscreenElement)await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      }catch(_){toast('全画面に切り替えられませんでした');}
    };
    document.addEventListener('fullscreenchange',()=>{
      const expanded=!!document.fullscreenElement;
      const title=expanded?'全画面を終了':'全画面';
      fullscreen.setAttribute('aria-label',title);fullscreen.title=title+'（F）';
      fullscreen.querySelector('path').setAttribute('d',expanded?'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4':'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5');
      invalidate();
    });
  }

  let press=null;
  let vx=0,vy=0,previous=0;
  const point=e=>[e.clientX,e.clientY];
  function span(){
    const [a,b]=pointers.values();
    return Math.max(3,Math.hypot(a[0]-b[0],a[1]-b[1]));
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||pointers.size>=2)return;
    stopMotion();
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,point(e));
    press=pointers.size===1?point(e):null;
    previous=e.timeStamp;vx=vy=0;
  });
  canvas.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    if(press&&Math.hypot(press[0]-e.clientX,press[1]-e.clientY)>5)press=null;
    if(pointers.size===2){
      const d=span();pointers.set(e.pointerId,point(e));
      zoom(camera.zoom*span()/d);vx=vy=0;
    }else{
      const [x,y]=pointers.get(e.pointerId);
      const k=3.7/Math.min(canvas.clientWidth,canvas.clientHeight)/Math.max(1,camera.zoom*.8);
      const dx=(e.clientX-x)*k,dy=(e.clientY-y)*k;
      const dt=Math.max(8,e.timeStamp-previous);
      vx=dx/dt;vy=dy/dt;
      rotate(dx,dy);pointers.set(e.pointerId,point(e));
    }
    previous=e.timeStamp;
  });
  function release(e){
    if(!pointers.delete(e.pointerId)||pointers.size||e.type!=='pointerup')return;
    if(press&&Math.hypot(press[0]-e.clientX,press[1]-e.clientY)<=5){
      press=null;
      const id=renderer.pick(e.clientX,e.clientY);
      if(camera.focus!==-1||id<0){
        if(camera.focus!==-1||camera.zoom>1.05)zoom(1);
        else if(document.body.classList.contains('quiet'))document.body.classList.remove('quiet');
      }else{
        camera.focus=id;
        zoom(innerWidth/innerHeight<.87?2.33:3.2);
      }
      return;
    }
    if(reduced.matches||e.timeStamp-previous>70)return;
    let last=performance.now();
    const glide=time=>{
      const dt=clamp(time-last,0,40);last=time;
      const drag=Math.exp(-dt/95);vx*=drag;vy*=drag;
      if(Math.abs(vx)+Math.abs(vy)<.00015)return;
      rotate(clamp(vx*dt,-.14,.14),clamp(vy*dt,-.1,.1));
      anim=requestAnimationFrame(glide);
    };
    anim=requestAnimationFrame(glide);
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,release);
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();stopMotion();
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1);
    zoom(camera.zoom*Math.exp(-clamp(delta*(e.ctrlKey?.009:.0016),-.4,.4)));
  },{passive:false});
  document.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||dialog.open)return;
    const actions={
      ArrowRight:()=>rotate(.115,0),ArrowLeft:()=>rotate(-.115,0),
      ArrowUp:()=>rotate(0,.065),ArrowDown:()=>rotate(0,-.065),
      '+':()=>stepZoom(1),'=':()=>stepZoom(1),'-':()=>stepZoom(-1),'0':reset,
      '1':()=>setMode(0),'2':()=>setMode(1),'3':()=>setMode(2),
      r:()=>$('#regen').click(),b:()=>$('#reverse').click(),f:()=>fullscreen.click(),
      h:()=>document.body.classList.toggle('quiet'),escape:()=>document.body.classList.remove('quiet')
    };
    const key=e.key.toLowerCase();
    if(Object.hasOwn(actions,key)){e.preventDefault();stopMotion();actions[key]();}
  });
  window.addEventListener('resize',()=>invalidate());
  window.addEventListener('pageshow',()=>invalidate());
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();stopMotion();toast('描画を復旧中…',0);});
  canvas.addEventListener('webglcontextrestored',()=>location.reload());
  try{
    renderer=BowlRenderer(canvas);
    base=upload(generate(false));
    if(location.hash==='#left')Object.assign(camera,{focus:0,zoom:innerWidth/innerHeight<.87?2.33:3.2});
    if(location.hash==='#reverse')camera.yaw+=Math.PI;
    syncZoom();setMode(2,false);
  }catch(e){fail(e);}
})();
