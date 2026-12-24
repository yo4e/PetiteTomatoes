globalThis.LakeRenderer=function(canvas,world,sky,atlas,bark,blade){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true,powerPreference:'high-performance'});
  if(!gl)throw Error('WebGL 2 を利用できません。ブラウザのグラフィック設定をご確認ください。');
  const g=gl, T=g.TEXTURE_2D,V=g.TEXTURE_3D,F=g.FRAMEBUFFER;
  const map=LakeMeshes(world),S=LakeShaders,max=g.getParameter(g.MAX_TEXTURE_SIZE);
  function program(vert,frag){
    const p=g.createProgram();
    for(const [code,type] of [[vert,g.VERTEX_SHADER],[frag,g.FRAGMENT_SHADER]]){
      const s=g.createShader(type);
      g.shaderSource(s,code);g.compileShader(s);
      if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));
      g.attachShader(p,s);g.deleteShader(s);
    }
    g.linkProgram(p);
    if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
    g.useProgram(p);
    const loc={};
    for(const name of ['eye','basis','lens','clock','bake','kind','mirror','waves[0]','resolution','focus',
      'panorama','leaves','soil','field','shade','reflection','bark','blade','photograph','distances']){
      const u=g.getUniformLocation(p,name);
      if(u!==null)loc[name]=u;
    }
    ['panorama','leaves','soil','field','shade','reflection','bark','blade','photograph','distances'].forEach((name,i)=>{
      if(name in loc)g.uniform1i(loc[name],i);
    });
    return {p,loc};
  }
  const scene=program(S.vert,S.frag),caster=program(S.vert,S.depth),
        horizon=program(S.screen,S.horizon),water=program(S.surface,S.water),lensBlur=program(S.screen,S.lensBlur);
  function upload({kind,data,faces,instances,group,roots}){
    const vao=g.createVertexArray(),buffers=[];
    g.bindVertexArray(vao);
    function bind(t,d){
      const b=g.createBuffer();buffers.push(b);g.bindBuffer(t,b);g.bufferData(t,d,g.STATIC_DRAW);
    }
    function attr(i,n,stride,off,div=0){
      g.enableVertexAttribArray(i);
      g.vertexAttribPointer(i,n,g.FLOAT,false,stride*4,off*4);
      if(div)g.vertexAttribDivisor(i,div);
    }
    const stride=kind===4||kind===5?6:10;
    bind(g.ARRAY_BUFFER,data);attr(0,3,stride,0);attr(1,3,stride,3);
    if(stride>6)attr(2,4,10,6);
    bind(g.ELEMENT_ARRAY_BUFFER,faces);
    bind(g.ARRAY_BUFFER,instances);attr(3,4,8,0,1);attr(4,4,8,4,1);
    g.bindVertexArray(null);
    const type=faces.BYTES_PER_ELEMENT===2?g.UNSIGNED_SHORT:g.UNSIGNED_INT;
    const bytes=data.byteLength+faces.byteLength+instances.byteLength;
    return {kind,vao,buffers,instances,group,roots,bytes,visible:new Float32Array(instances.length),n:faces.length,count:instances.length/8,type};
  }
  const batches=map.batches.map(upload);
  map.batches.length=0;
  const base=batches.find(b=>b.kind===5);
  let fine,branch,nearest=null,extra=[],changed=true;
  function neighbor(tree,model){
    extra.forEach(release);
    nearest=tree;
    extra=model?model.batches.map(upload):[];
    changed=true;
  }
  function release(b){
    g.deleteVertexArray(b.vao);
    for(const buf of b.buffers)g.deleteBuffer(buf);
  }
  function birch(model){
    if(branch)branch.forEach(release);
    branch=model?model.batches.map(upload):null;
    changed=true;
  }
  function detail(m){
    if(fine)release(fine);
    fine=m?upload(map.specimen(m)):null;changed=true;
  }
  function tex(i,t=T,mip=false,wrapX=g.CLAMP_TO_EDGE,wrapY=wrapX){
    const u=g.createTexture();g.activeTexture(g.TEXTURE0+i);g.bindTexture(t,u);
    g.texParameteri(t,g.TEXTURE_MIN_FILTER,mip?g.LINEAR_MIPMAP_LINEAR:g.LINEAR);
    g.texParameteri(t,g.TEXTURE_MAG_FILTER,g.LINEAR);
    g.texParameteri(t,g.TEXTURE_WRAP_S,wrapX);g.texParameteri(t,g.TEXTURE_WRAP_T,wrapY);
    return u;
  }
  if(sky.width>max){
    const scaled=document.createElement('canvas');
    scaled.width=max;scaled.height=max/4;
    scaled.getContext('2d').drawImage(sky,0,0,max,max/4);sky=scaled;
  }
  tex(0,T,false,g.REPEAT,g.CLAMP_TO_EDGE);
  g.texImage2D(T,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,sky);
  tex(1,T,true);
  g.texImage2D(T,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,atlas);g.generateMipmap(T);
  tex(6,T,true,g.REPEAT);
  g.texImage2D(T,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,bark);g.generateMipmap(T);
  tex(7,T,true);
  g.texImage2D(T,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,blade);g.generateMipmap(T);
  tex(2);
  g.texImage2D(T,0,g.RGBA,512,512,0,g.RGBA,g.UNSIGNED_BYTE,map.soil);
  map.soil=null;
  const volume=new Uint8Array(64**3*4);
  for(let i=0;i<volume.length;i++)volume[i]=RockRecipe.sample(RockRecipe.seed,50000+i)*256;
  tex(3,V,true,g.REPEAT);
  g.texImage3D(V,0,g.RGBA8,64,64,64,0,g.RGBA,g.UNSIGNED_BYTE,volume);g.generateMipmap(V);
  const D=Math.min(max,devicePixelRatio>=2&&innerWidth<1000?2048:3072);
  const shadow=tex(4);
  g.texImage2D(T,0,g.DEPTH_COMPONENT24,D,D,0,g.DEPTH_COMPONENT,g.UNSIGNED_INT,null);
  g.texParameteri(T,g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE);
  g.texParameteri(T,g.TEXTURE_COMPARE_FUNC,g.LEQUAL);
  const light=g.createFramebuffer();
  g.bindFramebuffer(F,light);
  g.framebufferTexture2D(F,g.DEPTH_ATTACHMENT,T,shadow,0);
  g.drawBuffers([g.NONE]);g.readBuffer(g.NONE);
  function check(){
    if(g.checkFramebufferStatus(F)!==g.FRAMEBUFFER_COMPLETE)throw Error('描画バッファを用意できませんでした。');
  }
  check();
  const reflected=tex(5),lake=g.createFramebuffer(),depth=g.createRenderbuffer();
  function resize(w,h){
    g.bindFramebuffer(F,lake);g.activeTexture(g.TEXTURE5);g.bindTexture(T,reflected);
    g.texImage2D(T,0,g.RGBA,w,h,0,g.RGBA,g.UNSIGNED_BYTE,null);
    g.framebufferTexture2D(F,g.COLOR_ATTACHMENT0,T,reflected,0);
    g.bindRenderbuffer(g.RENDERBUFFER,depth);
    g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT24,w,h);
    g.framebufferRenderbuffer(F,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,depth);check();
  }
  let closeup=null;
  function lensTarget(w,h){
    if(closeup&&w===closeup.w&&h===closeup.h)return;
    if(closeup){
      g.deleteFramebuffer(closeup.fb);
      g.deleteTexture(closeup.color);
      g.deleteTexture(closeup.z);
      closeup=null;
    }
    if(!w)return;
    const fb=g.createFramebuffer();
    g.bindFramebuffer(F,fb);
    const color=tex(8,T,true);
    g.texImage2D(T,0,g.RGBA,w,h,0,g.RGBA,g.UNSIGNED_BYTE,null);
    g.framebufferTexture2D(F,g.COLOR_ATTACHMENT0,T,color,0);
    const z=tex(9);
    g.texParameteri(T,g.TEXTURE_MIN_FILTER,g.NEAREST);
    g.texParameteri(T,g.TEXTURE_MAG_FILTER,g.NEAREST);
    g.texImage2D(T,0,g.DEPTH_COMPONENT24,w,h,0,g.DEPTH_COMPONENT,g.UNSIGNED_INT,null);
    g.framebufferTexture2D(F,g.DEPTH_ATTACHMENT,T,z,0);check();
    closeup={w,h,fb,color,z};
  }
  // Cull whole instances against the side planes of both real and reflected
  // frusta. A vertical allowance keeps tree tops even during steep pitches.
  function cull(cam,lens){
    const {sin,cos,abs,hypot}=Math;
    const sn=sin(cam.yaw),cs=cos(cam.yaw),ct=cos(cam.pitch),st=abs(sin(cam.pitch)),edge=hypot(lens,1);
    for(const b of batches){
      const {instances:src,visible:dst,kind}=b;
      if(src.length<=8)continue;
      let n=0;
      if(b.group){
        const stride=8*b.group;
        for(let i=0;i<b.roots.length;i++){
          const t=b.roots[i];
          if(t===nearest)continue;
          const x=t.x-cam.x,z=t.z-cam.z,y=abs(t.y)+cam.y+Math.max(9,t.h*1.4);
          if((x*sn-z*cs)*ct+y*st+6.5*edge<abs(x*cs+z*sn)*lens)continue;
          dst.set(src.subarray(i*stride,(i+1)*stride),n);
          n+=stride;
        }
      }else for(let i=0;i<src.length;i+=8){
        const x=src[i]-cam.x,z=src[i+2]-cam.z,y=abs(src[i+1])+cam.y;
        const h=src[i+7],r=src[i+6]*(kind<=2?.40:kind===3?.74:1.47)+.09;
        if((x*sn-z*cs)*ct+(y+h)*st+r*edge<abs(x*cs+z*sn)*lens)continue;
        for(let j=0;j<8;j++)dst[n++]=src[i+j];
      }
      b.count=n/8;
      if(n){
        g.bindBuffer(g.ARRAY_BUFFER,b.buffers[2]);
        g.bufferSubData(g.ARRAY_BUFFER,0,dst.subarray(0,n));
      }
    }
  }
  function terrain(program,mirror,bake){
    const u=program.loc;
    g.uniform1i(u.bake,bake?1:0);
    if('mirror' in u)g.uniform1i(u.mirror,mirror?1:0);
    for(let i=0;i<batches.length+extra.length;i++){
      const regular=i<batches.length;
      let b=regular?batches[i]:extra[i-batches.length];
      if(regular&&(b.kind===7||b.kind===8)&&branch&&!mirror&&!bake)b=branch[b.kind-7];
      if(b===base&&fine&&!mirror&&!bake)b=fine;
      if(!b.count||mirror&&(b.kind===3||b.kind===4&&b.instances.length>4000))continue;
      g.uniform1i(u.kind,b.kind);g.bindVertexArray(b.vao);
      g.drawElementsInstanced(g.TRIANGLES,b.n,b.type,0,b.count);
    }
    g.bindVertexArray(null);
  }
  g.enable(g.DEPTH_TEST);
  g.viewport(0,0,D,D);g.clear(g.DEPTH_BUFFER_BIT);
  g.useProgram(caster.p);
  terrain(caster,false,true);
  g.bindFramebuffer(F,null);
  let rw=0,rh=0,last='',stamp=-10;
  function draw(cam){
    const {cos:C,sin:S}=Math,{x,y,z,time,yaw:a,pitch:b}=cam;
    const W=canvas.width,H=canvas.height,aspect=W/H;
    const zoom=cam.zoom||1;
    const f=Math.min(1.52,.94+aspect*.45)*(zoom===1?1:zoom*Math.min(1,aspect*1.14));
    if(cam.focus)lensTarget(W,H);else lensTarget(0,0);
    const w=Math.max(1,Math.round(W*.6)),h=Math.max(1,Math.round(H*.6));
    const pose=[x,y,z,a,b,aspect,f].join('/');
    function use({p,loc:u},mirror=false){
      g.useProgram(p);
      const pitch=mirror?-b:b;
      if('clock' in u)g.uniform1f(u.clock,time);
      if('eye' in u)g.uniform3f(u.eye,x,mirror?-y:y,z);
      if('basis' in u)g.uniformMatrix3fv(u.basis,false,[C(a),0,S(a),-S(a)*S(pitch),C(pitch),C(a)*S(pitch),
        S(a)*C(pitch),S(pitch),-C(a)*C(pitch)]);
      if('lens' in u)g.uniform2f(u.lens,f/aspect,f);
    }
    function view(mirror){
      g.bindFramebuffer(F,mirror?lake:closeup?closeup.fb:null);
      g.viewport(0,0,mirror?w:W,mirror?h:H);
      g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
      use(scene,mirror);
      if(!mirror&&!closeup)g.enable(g.SAMPLE_ALPHA_TO_COVERAGE);
      terrain(scene,mirror,false);
      if(!mirror)g.disable(g.SAMPLE_ALPHA_TO_COVERAGE);
      use(horizon,mirror);g.drawArrays(g.TRIANGLES,0,3);
    }
    if(w!==rw||h!==rh){resize(w,h);rw=w;rh=h;changed=true;}
    if(changed||pose!==last)cull(cam,f/aspect);
    if(changed||pose!==last||time-stamp>.24){
      view(true);stamp=time;last=pose;changed=false;
    }
    view(false);
    use(water);
    g.uniform2f(water.loc.resolution,W,H);
    g.uniform3fv(water.loc['waves[0]'],cam.waves);
    g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);
    g.drawArrays(g.TRIANGLES,0,3);g.disable(g.BLEND);
    if(closeup){
      g.bindFramebuffer(F,null);
      g.activeTexture(g.TEXTURE8);g.bindTexture(T,closeup.color);g.generateMipmap(T);
      g.disable(g.DEPTH_TEST);use(lensBlur);
      g.uniform2f(lensBlur.loc.resolution,W,H);
      g.uniform1f(lensBlur.loc.focus,cam.focus);
      g.drawArrays(g.TRIANGLES,0,3);g.enable(g.DEPTH_TEST);
    }
  }
  // Logical WebGL buffer sizes only (including the always resident low LOD).
  const baseTrees=batches.filter(b=>b.kind===1||b.kind===2||b.kind>=7);
  function treeBytes(){
    return baseTrees.concat(branch||[],extra).reduce((n,b)=>n+b.bytes,0);
  }
  return {draw,detail,birch,neighbor,treeBytes};
};
