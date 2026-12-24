// A fixed side window. All camera controls orbit the same tabletop.
globalThis.BowlRenderer=function(canvas){
  'use strict';
  const g=canvas.getContext('webgl2',{alpha:false,antialias:true});
  if(!g)throw Error('WebGL 2');
  const size=Math.min(2048,g.getParameter(g.MAX_TEXTURE_SIZE)),T=g.TEXTURE_2D,V=g.TEXTURE_3D;
  function program(v,f){
    const p=g.createProgram();
    for(const [source,type] of [[v,g.VERTEX_SHADER],[f,g.FRAGMENT_SHADER]]){
      const s=g.createShader(type);
      g.shaderSource(s,source);g.compileShader(s);
      if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));
      g.attachShader(p,s);g.deleteShader(s);
    }
    g.linkProgram(p);
    if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
    const loc={};
    for(const k of ['proj','frame','center','light','mode','fruit[0]','field','shade','anchor[0]','pixels']){
      const u=g.getUniformLocation(p,k);
      if(u!==null)loc[k]=u;
    }
    return {p,u:loc};
  }
  const S=BowlShaders,depth=program(S.pass,S.depth),art=program(S.vert,S.frag);
  const fb=g.createFramebuffer();
  function texture(i,t,mip,wrap){
    g.activeTexture(g.TEXTURE0+i);const map=g.createTexture();g.bindTexture(t,map);
    g.texParameteri(t,g.TEXTURE_MIN_FILTER,mip?g.LINEAR_MIPMAP_LINEAR:g.LINEAR);
    g.texParameteri(t,g.TEXTURE_MAG_FILTER,g.LINEAR);
    g.texParameteri(t,g.TEXTURE_WRAP_S,wrap);g.texParameteri(t,g.TEXTURE_WRAP_T,wrap);return map;
  }
  const shadow=texture(0,T,false,g.CLAMP_TO_EDGE);
  g.texImage2D(T,0,g.DEPTH_COMPONENT24,size,size,0,g.DEPTH_COMPONENT,g.UNSIGNED_INT,null);
  g.texParameteri(T,g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE);
  g.texParameteri(T,g.TEXTURE_COMPARE_FUNC,g.LEQUAL);
  g.bindFramebuffer(g.FRAMEBUFFER,fb);
  g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,T,shadow,0);
  g.drawBuffers([g.NONE]);g.readBuffer(g.NONE);
  if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('shadow');
  g.bindFramebuffer(g.FRAMEBUFFER,null);
  const noise=new Uint8Array(64**3*4);
  let seed=4429;
  for(let i=0;i<noise.length;i++){
    seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
    noise[i]=seed>>>24;
  }
  texture(1,V,true,g.REPEAT);
  g.texImage3D(V,0,g.RGBA8,64,64,64,0,g.RGBA,g.UNSIGNED_BYTE,noise);g.generateMipmap(V);
  let last=null,hit=[];
  function upload({data,faces,fruit,anchors,signature,ms,opaque,drops}){
    const vao=g.createVertexArray(),v=g.createBuffer(),e=g.createBuffer();
    g.bindVertexArray(vao);
    g.bindBuffer(g.ARRAY_BUFFER,v);g.bufferData(g.ARRAY_BUFFER,data,g.STATIC_DRAW);
    for(let i=0;i<3;i++){
      g.vertexAttribPointer(i,i===2?4:3,g.FLOAT,false,40,12*i);
      g.enableVertexAttribArray(i);
    }
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,e);g.bufferData(g.ELEMENT_ARRAY_BUFFER,faces,g.STATIC_DRAW);
    g.bindVertexArray(null);
    return {vao,v,e,fruit,anchors,count:faces.length,opaque,signature,ms,drops,bytes:faces.byteLength+data.byteLength};
  }
  function release(m){
    if(m===last)last=null;
    g.deleteVertexArray(m.vao);g.deleteBuffer(m.v);g.deleteBuffer(m.e);
  }
  function basis(a,b){
    const {cos:C,sin:S}=Math;
    return [C(a),0,-S(a),-S(a)*S(b),C(b),-C(a)*S(b),S(a)*C(b),S(b),C(a)*C(b)];
  }
  const sun=basis(-1.91,.965);
  function draw(m,mode,yaw,pitch,zoom,moving,focus=-1){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const ratio=Math.min(devicePixelRatio||1,2.5,Math.sqrt((moving?620000:3200000)/(w*h)));
    const W=Math.max(1,Math.round(w*ratio)),H=Math.max(1,Math.round(h*ratio));
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
    const portrait=w/h<.87,frame=basis(yaw,pitch);
    const scale=Math.min(w*.142,h*(h<515?.119:.124))*zoom;
    const lift=portrait?.104:.127,d=13;
    const target=[0,1.53,0];
    if(focus>=0)for(let i=0;i<3;i++)target[i]=.34*m.fruit[4*focus+i]+.66*m.anchors[3*focus+i];
    hit=[];
    for(let i=0;i<4;i++){
      const dx=m.fruit[4*i]-target[0],dy=m.fruit[4*i+1]-target[1],dz=m.fruit[4*i+2]-target[2];
      const project=j=>dx*frame[j]+dy*frame[j+1]+dz*frame[j+2];
      const depth=d-project(6),f=d*scale/depth;
      hit.push({x:.5*w+project(0)*f,y:.5*h*(1-lift)-project(3)*f,r:f*m.fruit[4*i+3],depth,i});
    }
    hit.sort((a,b)=>a.depth-b.depth);
    g.enable(g.DEPTH_TEST);g.bindVertexArray(m.vao);
    if(last!==m){
      // The drops are transparent to the shadow pass.
      g.bindFramebuffer(g.FRAMEBUFFER,fb);g.viewport(0,0,size,size);
      g.clear(g.DEPTH_BUFFER_BIT);g.useProgram(depth.p);
      g.uniformMatrix3fv(depth.u.light,false,sun);
      g.drawElements(g.TRIANGLES,m.opaque,g.UNSIGNED_INT,0);
      g.bindFramebuffer(g.FRAMEBUFFER,null);last=m;
    }
    g.viewport(0,0,W,H);g.clearColor(.17,.084,.035,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
    const {p,u}=art;g.useProgram(p);
    g.uniformMatrix3fv(u.frame,false,frame);g.uniformMatrix3fv(u.light,false,sun);
    g.uniform4f(u.proj,2*scale/w,2*scale/h,lift,d);
    g.uniform3fv(u.center,target);
    g.uniform4fv(u['fruit[0]'],m.fruit);g.uniform3fv(u['anchor[0]'],m.anchors);
    g.uniform1i(u.mode,mode);g.uniform1i(u.field,1);g.uniform1i(u.shade,0);
    g.uniform2f(u.pixels,W,H);
    g.drawElements(g.TRIANGLES,mode===2?m.count:m.opaque,g.UNSIGNED_INT,0);
    g.bindVertexArray(null);
  }
  function pick(x,y){
    return hit.find(t=>Math.hypot(x-t.x,y-t.y)<t.r*1.06)?.i??-1;
  }
  return {upload,draw,release,pick};
};
