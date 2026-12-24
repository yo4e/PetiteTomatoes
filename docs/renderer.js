globalThis.StoneRenderer=function(canvas) {
  'use strict';
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:false});
  if(!gl)throw Error('WebGL 2');
  const size=1024, S=StoneShaders;
  function program(vertex,fragment){
    const p=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
      gl.attachShader(p,s);gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(p)+' '+gl.getAttachedShaders(p).map(s=>gl.getShaderInfoLog(s)).join(' '));
    const u={};
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const key=gl.getActiveUniform(p,i).name;
      u[key]=gl.getUniformLocation(p,key);
    }
    return {p,u};
  }
  const depth=program(S.pass,S.depth), ground=program(S.full,S.floor), rock=program(S.vert,S.frag);
  const fb=gl.createFramebuffer(), map=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D,map);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);
  for(const [key,value] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],
    [gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]])
      gl.texParameteri(gl.TEXTURE_2D,key,value);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,map,0);
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('depth buffer');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  // Generated at startup, no texture file. Mip maps suppress flickering on distant grains.
  const tex=gl.createTexture(), noise=new Uint8Array(64**3*4);
  for(let i=0;i<noise.length;i++)noise[i]=RockRecipe.sample(RockRecipe.seed,i+50000)*256;
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_3D,tex);
  gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,64,64,64,0,gl.RGBA,gl.UNSIGNED_BYTE,noise);
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_3D);

  function upload(mesh){
    const vao=gl.createVertexArray(),v=gl.createBuffer(),e=gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,v);gl.bufferData(gl.ARRAY_BUFFER,mesh.data,gl.STATIC_DRAW);
    for(let i=0;i<2;i++){
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,12*i);
      gl.enableVertexAttribArray(i);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,e);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.faces,gl.STATIC_DRAW);
    gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);
    return {vao,v,e,count:mesh.faces.length,format:mesh.faces.BYTES_PER_ELEMENT===2?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT};
  }
  function release(m){
    gl.bindVertexArray(null);
    gl.deleteVertexArray(m.vao);gl.deleteBuffer(m.v);gl.deleteBuffer(m.e);
  }
  function basis(yaw,pitch){
    const c=Math.cos(yaw),s=Math.sin(yaw),t=Math.sin(pitch),h=Math.cos(pitch);
    return [c,-s*t,s*h,0,h,t,-s,-c*t,c*h];
  }
  function draw(m,mode,yaw,angle,zoom,moving){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const factor=Math.min(devicePixelRatio||1,2.5,Math.sqrt((moving?700000:3500000)/(w*h)));
    const W=Math.max(1,Math.round(w*factor)),H=Math.max(1,Math.round(h*factor));
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
    const cam=basis(yaw,angle), light=basis(yaw-.99,.87);
    const portrait=w/h<.95;
    const radius=Math.min(w*(portrait?.291:.218),h*(h<530?.298:.347))*zoom;
    const lift=portrait?.097:.065;
    const drawSurface=()=>{gl.bindVertexArray(m.vao);gl.drawElements(gl.TRIANGLES,m.count,m.format,0);};
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.viewport(0,0,size,size);gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depth.p);
    gl.uniformMatrix3fv(depth.u.lightFrame,false,light);
    drawSurface();
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,W,H);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    for(const {p,u} of [rock,ground]){
      gl.useProgram(p);
      gl.uniformMatrix3fv(u.camera,false,cam);gl.uniformMatrix3fv(u.lightFrame,false,light);
      gl.uniform2f(u.scale,2*radius/w,2*radius/h);
      gl.uniform1f(u.lift,lift);
      if(u.resolution)gl.uniform2f(u.resolution,W,H);
      gl.uniform1i(u.shadowMap,0);gl.uniform1i(u.field,1);
      if(u.stage)gl.uniform1i(u.stage,mode);
      if(p===rock.p)drawSurface();
      else{gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);}
    }
  }
  return {upload,release,draw};
};
