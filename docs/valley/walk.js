'use strict';
const Paths=(()=>{
  const start={x:.46,y:1.77,z:13.32,yaw:-.024,pitch:.112,fov:1.05};
  const tree={x:1.44,y:1.62,z:5.94,yaw:.715,pitch:.333,fov:1.15};
  const cross={x:1.35,y:1.45,z:1.68,yaw:0,pitch:-.08,fov:.89};
  const gate={x:-2.1,y:1.68,z:2.44,yaw:0,pitch:.191,fov:1.12};
  const hill={x:3.54,y:12.8,z:14.12,yaw:-.274,pitch:-.618,fov:1.04};
  function tour(t){
    const k=(1-Math.cos(2*Math.PI*t))*.5;
    const c={};
    for(const key in start)c[key]=start[key]+k*(tree[key]-start[key]);
    c.yaw=start.yaw+(tree.yaw-start.yaw)*k*k;
    return c
  }
  function move(c,dx,dz){
    let x=c.x+dx,z=c.z+dz;
    for(let pass=0;pass<3;pass++){
      const radius=Math.hypot(x,z);
      if(radius>14.9){x*=14.9/radius;z*=14.9/radius}
      for(const [i,j,r] of Valley.blocks){
        const d=Math.hypot(x-i,z-j);
        if(d<r){x=i+r*(x-i)/(d||1);z=j+r*(z-j)/(d||1)}
      }
    }
    c.x=x;c.z=z
  }
  return {start,tree,cross,gate,hill,tour,move}
})();

function explore(){
  const $=id=>document.getElementById(id);
  const query=new URLSearchParams(location.search);
  const small=matchMedia('(pointer: coarse)').matches;
  let canvas=$('scene'),G=null,R;
  if(!query.has('cpu')){
    try{
      G=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
      if(G)R=valleyRenderer(G,small?1024:2048)
    }catch(e){
      console.warn('WebGL 2 の初期化に失敗。CPU 描画で続けます。',e);
      const next=canvas.cloneNode(false);
      canvas.replaceWith(next);canvas=next;G=null
    }
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail('描画が中断されました。画面の復帰を待っています。')});
  canvas.addEventListener('webglcontextrestored',()=>location.reload());
  if(!G){
    R=valleySoftware(canvas);
    $('memLabel').textContent='形状配列（CPU）';
    $('cost').textContent='CPU で描画中。形状は頂点と索引、または中心と半径の合計。画面・影・模様・生成中のメモリは別です。球は直接描くので三角形は使いません。'
  }
  const all=Valley.groups,objects=[Valley.hero,Valley.sign,Valley.gate],names=['赤い木','十字','石の門'];
  let stage=({box:0,ball:1,skin:2,world:3})[query.get('mode')]??3;
  if(!Number.isInteger(stage))stage=3;
  const cam={...Paths.start},keys=new Set(),fingers=new Map(),stick=$('stick');
  let target=0,forced=-1,panel='',anim=0,worker=null,busy=false,pending=null,paint=false,need=true;
  let nowTour=0,paused=false,showHill=false,frameTime=0,lastPress=null,toast;
  const memory=new Map();
  function log(q){
    if(!objects.includes(all[q.id]))return;
    const seen=memory.get(q.id)||{last:-1,levels:[],state:[]};
    if(q.l!==seen.last){
      const m=seen.levels[q.l];
      seen.state[q.l]=!m?'初回の配置を記録':m===q.check?'再生成した配置が初回と一致':'初回と配置が異なります';
      if(!m)seen.levels[q.l]=q.check;
      seen.last=q.l;memory.set(q.id,seen)
    }
  }
  function say(str){
    $('notice').textContent=str;$('notice').hidden=false;
    clearTimeout(toast);toast=setTimeout(()=>$('notice').hidden=true,2100)
  }
  function press(key,x){
    for(const el of document.querySelectorAll('[data-'+key+']'))el.setAttribute('aria-pressed',el.dataset[key]===String(x))
  }
  function note(){
    const q=R.models[objects[target].id],d=Valley.distance(objects[target],cam.x,cam.z);
    const size=+(objects[target].s*100/(1<<q.l)).toFixed(2)+' cm';
    const count=(q.cross||q.count).toLocaleString('ja-JP');
    $('who').textContent=names[target]+(forced<0?'':'・固定');
    $('range').textContent=d.toFixed(1)+' m';
    $('width').textContent='球径 '+size;
    $('amount').textContent=count+' 個';
    if(panel!=='stats')return;
    const v=R.stats();
    $('scope').textContent=forced<0?'距離に応じて自動で変更。粗・中・細を選ぶと対象だけ固定します。':
      'この対象だけ格子を固定中。ほかの物は距離に合わせて変わります。';
    $('spacing').textContent=size;
    $('nballs').textContent=q.count.toLocaleString('ja-JP')+' 個';
    $('signature').textContent=q.check;
    $('elapsed').textContent=q.ms.toFixed(1)+' ms';
    $('repro').textContent=memory.get(q.id).state[q.l]+(target===1?'。台座込みで計測。画面下には十字本体の '+q.cross+' 個を表示。':'。');
    $('mem').textContent=(v.bytes/1e6).toFixed(2)+' MB';
    $('total').textContent=v.total.toLocaleString('ja-JP')+' 個';
    $('tris').textContent=Math.round(v.tri).toLocaleString('ja-JP');
  }
  function wake(){need=true;if(!anim)anim=requestAnimationFrame(tick)}
  function desired(g){return forced>=0&&objects[target]===g?forced:Valley.level(g,cam.x,cam.z,R.models[g.id]?.l)}
  function watch(t,f){
    target=t;forced=f;press('target',t);press('lod',f);wake()
  }
  // One generation job at a time. Check it again on arrival: an old result
  // must never overwrite a new level, view mode or camera position.
  if('Worker' in window && location.protocol!=='file:'){
    try{
      worker=new Worker('worker.js');
      worker.onmessage=ev=>{pending=ev.data;busy=false;wake()};
      worker.onerror=e=>{e.preventDefault();worker.terminate();worker=null;busy=false;wake()}
    }catch(e){worker=null}
  }
  function refresh(){
    if(pending){
      if(pending.smooth===(stage>=2)&&desired(all[pending.id])===pending.l&&R.models[pending.id].l!==pending.l){
        log(R.install(pending));need=true
      }
      pending=null
    }
    if(busy)return;
    let which=null,best=Infinity;
    for(const g of all){
      if(desired(g)===R.models[g.id].l)continue;
      const rank=g===objects[target]?-1:Valley.distance(g,cam.x,cam.z);
      if(rank<best){best=rank;which=g}
    }
    if(!which)return;
    const id=which.id,l=desired(which);
    if(!worker||stage<2||which.kind==='soil'){
      log(R.build(id,l,stage));need=true;wake();
      // During a jump, avoid drawing dozens of partially updated frames.
      if(stage<2||which.kind==='soil'){
        const deadline=performance.now()+7;
        for(const g of all){
          if(performance.now()>deadline)break;
          if(stage>=2&&g.kind!=='soil')continue;
          const next=desired(g);
          if(next!==R.models[g.id].l)log(R.build(g.id,next,stage))
        }
      }
    }else{
      busy=true;worker.postMessage({id,l,smooth:stage>=2})
    }
  }
  function mode(j){
    stage=j;press('mode',j);
    const levels=all.map(desired);
    R.reset(cam,j,g=>levels[g.id]);
    for(const g of objects)log(R.models[g.id]);
    wake()
  }
  function tourIcon(){
    const t=$('tour');
    $('playIcon').setAttribute('href',nowTour&&!paused?'#pause':'#play');
    t.querySelector('span').textContent=nowTour?(paused?'往復を再開':'一時停止'):'赤い木を往復';
    t.style.setProperty('--part',nowTour)
  }
  function stop(){
    if(nowTour){nowTour=0;paused=false;tourIcon()}
  }
  function go(place){
    stop();keys.clear();dismiss();showHill=place==='hill';
    Object.assign(cam,Paths[place]);
    if(place==='cross')watch(1,0);
    else watch(place==='gate'?2:0,-1);
    if(place==='cross')say('十字本体を5個の球に固定しました');
    if(place==='hill')say('歩き出すと地上に戻ります');
    wake()
  }
  function tour(){
    if(nowTour){paused=!paused;keys.clear()}
    else {go('start');nowTour=.000001;paused=false}
    tourIcon();wake()
  }
  function direct(){
    stop();
    if(showHill){showHill=false;Object.assign(cam,Paths.start)}
  }
  function size(moving=false){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const scale=Math.min(2,devicePixelRatio,Math.sqrt((G?(small?980000:1890000):moving?162000:642000)/Math.max(w*h,1)));
    const x=Math.max(1,Math.round(w*scale)),y=Math.max(1,Math.round(h*scale));
    if(canvas.width!==x||canvas.height!==y){canvas.width=x;canvas.height=y}
  }
  function tick(time){
    anim=0;
    const dt=frameTime?Math.min(G ? .07 : .16,(time-frameTime)/1000):0;
    frameTime=time;
    const playing=nowTour>0&&!paused;
    if(playing){
      nowTour=Math.min(1,nowTour+dt/17);
      Object.assign(cam,Paths.tour(nowTour));
      if(nowTour===1){stop();say('出発点へ戻りました')}
      tourIcon();need=true
    }
    if(keys.size||fingers.size){
      const k=code=>Number(keys.has(code));
      const speed=(k('ShiftLeft')||k('ShiftRight')?5:2.72)*dt;
      let x=k('KeyD')-k('KeyA'),z=k('KeyW')+k('ArrowUp')-k('KeyS')-k('ArrowDown');
      for(const t of fingers.values())if(t.move){x+=t.dx;z-=t.dy}
      cam.yaw+=1.55*dt*(k('ArrowRight')-k('ArrowLeft'));
      const m=speed/Math.max(1,Math.hypot(x,z)),a=cam.yaw;
      if(x||z){direct();Paths.move(cam,m*(Math.cos(a)*x+Math.sin(a)*z),m*(Math.sin(a)*x-Math.cos(a)*z))}
      need=true
    }
    refresh();
    if(need){
      size((nowTour>0&&!paused)||keys.size>0||fingers.size>0);
      const aspect=canvas.width/canvas.height;
      const vertical=cam.fov+Math.min(.57,Math.max(0,1.20-aspect)*.76);
      R.draw({...cam,fov:vertical},stage,stage===3||(stage<2&&paint));
      note();need=false
    }
    if((nowTour&&!paused)||keys.size||fingers.size)wake();
    if(!anim)frameTime=0
  }
  function dismiss(){
    $('panel').hidden=true;panel='';
    for(const b of document.querySelectorAll('[data-panel]'))b.setAttribute('aria-expanded','false')
  }
  function show(p){
    if(p===panel){dismiss();return}
    panel=p;$('panel').hidden=false;$('panel').scrollTop=0;
    for(const b of document.querySelectorAll('[data-panel]')){
      const on=b.dataset.panel===p;$(b.dataset.panel).hidden=!on;b.setAttribute('aria-expanded',String(on))
    }
    note()
  }
  function hide(){dismiss();document.body.classList.toggle('clear')}
  for(const b of document.querySelectorAll('button[data-mode]'))b.onclick=()=>mode(+b.dataset.mode);
  for(const b of document.querySelectorAll('button[data-place]'))b.onclick=()=>go(b.dataset.place);
  for(const b of document.querySelectorAll('button[data-target]'))b.onclick=()=>watch(+b.dataset.target,-1);
  for(const b of document.querySelectorAll('button[data-lod]'))b.onclick=()=>{stop();watch(target,+b.dataset.lod)};
  for(const b of document.querySelectorAll('button[data-panel]'))b.onclick=()=>show(b.dataset.panel);
  $('paintRaw').onchange=e=>{paint=e.target.checked;wake()};
  $('closeBtn').onclick=dismiss;$('hideBtn').onclick=hide;$('live').onclick=()=>show('stats');
  $('tour').onclick=tour;$('backHome').onclick=()=>go('start');
  const moves=['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftLeft','ShiftRight'];
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return;
    if(e.code==='Escape'){document.body.classList.remove('clear');dismiss();stop();wake();return}
    if(moves.includes(e.code)){if(!e.code.startsWith('Shift')){stop();if(panel==='manual')dismiss()}keys.add(e.code);e.preventDefault();wake();return}
    if(e.repeat)return;
    if(e.code==='KeyH')hide();
    else if(e.code==='KeyR')go('start');
    else if(e.code==='KeyI')show('stats');
    else if(e.code==='Space'&&!e.target.closest('button,input,a')){e.preventDefault();tour()}
    else if(/^Digit[1-4]$/.test(e.code))mode(Number(e.code[5])-1)
  });
  window.addEventListener('keyup',e=>{if(keys.delete(e.code))wake()});
  function blur(){keys.clear();fingers.clear();stick.hidden=true;frameTime=0}
  window.addEventListener('blur',blur);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)blur();else wake()});
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    canvas.focus({preventScroll:true});
    if(panel&&panel!=='stats')dismiss();
    const x=e.clientX,y=e.clientY,move=e.pointerType!=='mouse'&&x<canvas.clientWidth*.45;
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,{x,y,sx:x,sy:y,move,dx:0,dy:0,moved:false});
    wake()
  });
  canvas.addEventListener('pointermove',e=>{
    const t=fingers.get(e.pointerId);if(!t)return;
    const x=e.clientX,y=e.clientY,dx=x-t.sx,dy=y-t.sy;
    if(!t.moved&&Math.hypot(dx,dy)<4)return;
    t.moved=true;stop();
    if(t.move){
      const k=Math.max(45,Math.hypot(dx,dy));
      t.dx=dx/k;t.dy=dy/k;
      stick.hidden=false;stick.style.left=t.sx+'px';stick.style.top=t.sy+'px';
      stick.firstElementChild.style.transform='translate('+t.dx*32+'px,'+t.dy*32+'px)'
    }else{
      const sens=2.55/Math.max(515,canvas.clientHeight);
      cam.yaw-=(x-t.x)*sens;
      cam.pitch=Math.max(-1.49,Math.min(1.49,cam.pitch+(y-t.y)*sens));
    }
    t.x=x;t.y=y;wake()
  });
  function release(e){
    const t=fingers.get(e.pointerId);if(!t)return;
    fingers.delete(e.pointerId);if(t.move)stick.hidden=true;
    if(!t.moved&&e.type==='pointerup'){
      if(lastPress&&e.timeStamp-lastPress.time<350&&Math.hypot(t.x-lastPress.x,t.y-lastPress.y)<30){
        hide();lastPress=null
      }else lastPress={time:e.timeStamp,x:t.x,y:t.y}
    }
    wake()
  }
  for(const kind of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(kind,release);
  window.addEventListener('resize',wake);
  const where=location.hash.substring(1);
  go(['tree','cross','gate','hill'].includes(where)?where:'start');
  mode(stage);
  $('loading').hidden=true;
}
function fail(msg){
  document.getElementById('loading').hidden=false;
  document.getElementById('loadText').textContent=msg;
  document.getElementById('fallback').hidden=false
}
if(typeof document!=='undefined'){
  requestAnimationFrame(()=>{try{explore()}catch(e){console.error(e);fail('読み込めませんでした。'+e.message)}})
}
