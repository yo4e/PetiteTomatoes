function valleyRenderer(gl,shadowSize=2048){

  const G=gl,A=G.ARRAY_BUFFER,E=G.ELEMENT_ARRAY_BUFFER,T=G.TEXTURE_2D;
  const art=ValleyArt,groups=Valley.groups;
  function program(vs,fs){
    const p=G.createProgram();
    for(const [type,src] of [[G.VERTEX_SHADER,vs],[G.FRAGMENT_SHADER,fs]]){
      const a=G.createShader(type);
      G.shaderSource(a,src);G.compileShader(a);
      if(!G.getShaderParameter(a,G.COMPILE_STATUS))throw Error(G.getShaderInfoLog(a));
      G.attachShader(p,a);G.deleteShader(a)
    }
    G.linkProgram(p);
    if(!G.getProgramParameter(p,G.LINK_STATUS))throw Error(G.getProgramInfoLog(p));
    const u={};
    for(const key of ['origin','pitch','paint','eye','rt','up','fw','lens','grain','garden','depthMap','stage','pattern','texel'])
      u[key]=G.getUniformLocation(p,key);
    G.useProgram(p);
    return {...u,use:()=>G.useProgram(p)}
  }
  const variant=(src,flags)=>src.replace('300 es','300 es\n'+flags);
  const shadow=program(variant(art.vertex,'#define LIGHT'),art.header+'void main(){}');
  const shadowBall=program(variant(art.vertex,'#define LIGHT\n#define BALL'),art.ballDepth);
  const sky=program(art.quad,art.sky);
  G.uniform1i(sky.grain,0);
  const scene=program(art.vertex,art.surface);
  const spheres=program(variant(art.vertex,'#define BALL'),variant(art.surface,'#define BALL'));
  for(const main of [scene,spheres]){
    main.use();
    G.uniform1i(main.grain,0);G.uniform1i(main.garden,1);G.uniform1i(main.depthMap,2);G.uniform1f(main.texel,1/shadowSize);
  }
  function tex(unit,wrap,low){
    const t=G.createTexture();G.activeTexture(G.TEXTURE0+unit);G.bindTexture(T,t);
    for(const [key,value] of [[G.TEXTURE_WRAP_S,wrap],[G.TEXTURE_WRAP_T,wrap],[G.TEXTURE_MIN_FILTER,low],[G.TEXTURE_MAG_FILTER,G.LINEAR]])
      G.texParameteri(T,key,value);
    return t
  }
  art.textures(groups).forEach((data,j)=>{
    tex(j,j?G.CLAMP_TO_EDGE:G.REPEAT,G.LINEAR_MIPMAP_LINEAR);
    G.texImage2D(T,0,G.RGBA8,256,256,0,G.RGBA,G.UNSIGNED_BYTE,data);G.generateMipmap(T)
  });
  const depth=tex(2,G.CLAMP_TO_EDGE,G.LINEAR);
  G.texParameteri(T,G.TEXTURE_COMPARE_MODE,G.COMPARE_REF_TO_TEXTURE);G.texParameteri(T,G.TEXTURE_COMPARE_FUNC,G.LEQUAL);
  G.texImage2D(T,0,G.DEPTH_COMPONENT24,shadowSize,shadowSize,0,G.DEPTH_COMPONENT,G.UNSIGNED_INT,null);
  const fb=G.createFramebuffer();G.bindFramebuffer(G.FRAMEBUFFER,fb);
  G.framebufferTexture2D(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,T,depth,0);
  G.drawBuffers([G.NONE]);G.readBuffer(G.NONE);
  if(G.checkFramebufferStatus(G.FRAMEBUFFER)!==G.FRAMEBUFFER_COMPLETE)throw Error('影の描画領域を作れません');
  G.bindFramebuffer(G.FRAMEBUFFER,null);
  const materials=Valley.mat.map(([kind,c])=>new Float32Array([(c>>16)/255,((c>>8)&255)/255,(c&255)/255,kind]));
  const models=[],tiles=new Map();
  const buf=(type,data)=>{
    const b=G.createBuffer();G.bindBuffer(type,b);G.bufferData(type,data,G.STATIC_DRAW);return b
  };
  function attribute(id,n,typ,norm,stride,off){
    G.enableVertexAttribArray(id);G.vertexAttribPointer(id,n,typ,norm,stride,off)
  }
  function primitive(round){
    const vs=[],ix=[];
    if(round){
      // Two triangles bound each sphere. The shader finds its exact
      // surface along the view ray and writes the true depth.
      for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]])vs.push(x,y,0,0,0,1,1);
      ix.push(0,1,2,0,2,3)
    }else{
      for(let axis=0;axis<3;axis++)for(let dir of [-1,1]){
        const v=vs.length/7;
        for(const [u,w] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
          const p=[0,0,0];p[axis]=dir;
          const n=p.slice();p[(axis+1)%3]=dir*u;p[(axis+2)%3]=w;
          vs.push(...p,...n,1)
        }
        ix.push(v,v+1,v+2,v,v+2,v+3)
      }
    }
    const v=buf(A,new Float32Array(vs)),i=buf(E,new Uint16Array(ix));
    return {v,i,n:ix.length,bytes:4*vs.length+2*ix.length}
  }
  let prim=null,dirty=true,prev=-1;
  function upload(p){
    const vao=G.createVertexArray();G.bindVertexArray(vao);
    let v,i,n,type=G.UNSIGNED_SHORT,instances=0;
    if(p.b){
      G.bindBuffer(A,prim.v);G.bindBuffer(E,prim.i);
      attribute(0,3,G.FLOAT,false,28,0);attribute(1,4,G.FLOAT,false,28,12);
      // All balls in a draw have the same diameter. Send just three
      // signed lattice coordinates per instance, shared by cubes and balls.
      const cells=new Int8Array(p.b.length/4*3),pitch=2*p.b[3];
      for(let j=0,k=0;j<p.b.length;j+=4){
        for(let axis=0;axis<3;axis++){
          const x=Math.round(p.b[j+axis]/pitch-.5);
          if(x< -128||x>127)throw Error('格子の座標が範囲外です');
          cells[k++]=x
        }
      }
      v=buf(A,cells);attribute(2,3,G.BYTE,false,3,0);G.vertexAttribDivisor(2,1);
      n=prim.n;instances=p.b.length/4
    }else{
      v=buf(A,p.vertices);i=buf(E,p.indices);
      if(p.indices.BYTES_PER_ELEMENT===4)type=G.UNSIGNED_INT;
      attribute(0,3,G.SHORT,false,14,0);attribute(1,4,G.SHORT,true,14,6);
      n=p.indices.length
    }
    G.bindVertexArray(null);
    return {v,i,vao,n,type,m:p.m,instances}
  }
  function release(parts){
    for(const p of parts){G.deleteVertexArray(p.vao);G.deleteBuffer(p.v);if(p.i)G.deleteBuffer(p.i)}
  }
  function drop(q){
    if(!q)return;
    if(q.tile){if(--q.tile.users===0){release(q.parts);tiles.delete(q.l)}}else release(q.parts)
  }
  // At most one GPU representation for each object. Soil patches share a
  // single buffer per spacing while any patch at that spacing is in use.
  function install(data){
    const id=data.id,old=models[id],g=groups[id];drop(old);
    const q={...data};
    if(g.kind==='soil'){
      const t=tiles.get(q.l)||{users:0,parts:q.parts.map(upload)};
      t.users++;tiles.set(q.l,t);q.tile=t;q.parts=t.parts
    }else q.parts=data.parts.map(upload);
    if(!q.smooth)q.bytes=q.count*3;
    models[id]=q;dirty=true;
    return q
  }
  function build(i,l,stage){
    const g=groups[i];
    if(g.kind==='soil'&&tiles.has(l)){
      const src=models.find(m=>m&&m.tile&&m.l===l);
      if(src) return install({...src,id:i,at:[g.x,0,g.z],ms:0})
    }
    return install(ValleyBuild.make(g,l,stage>=2))
  }
  function reset(cam,stage,choose){
    const next=Math.min(2,stage);
    if(prev===next)return;
    for(const q of models)drop(q);
    const old=models.splice(0);
    if(prim){G.deleteBuffer(prim.i);G.deleteBuffer(prim.v);prim=null}
    if(next<2)prim=primitive(next===1);
    prev=next;
    for(const g of groups){
      const l=choose?choose(g):Valley.level(g,cam.x,cam.z,old[g.id]?.l);
      build(g.id,l,stage)
    }
  }
  G.enable(G.DEPTH_TEST);
  const states={calls:0,tri:0};
  function draw(cam,stage,texture=true){
    const main=stage===1?spheres:scene,light=stage===1?shadowBall:shadow;
    const w=G.canvas.width,h=G.canvas.height;
    const a=cam.yaw,b=cam.pitch,sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b);
    const right=[ca,0,sa],up=[-sa*sb,cb,ca*sb],fw=[sa*cb,sb,-ca*cb];
    const lensY=Math.tan(cam.fov*.5),lensX=lensY*w/h;
    function camera(p){
      p.use();
      G.uniform3f(p.eye,cam.x,cam.y,cam.z);G.uniform3fv(p.fw,fw);G.uniform3fv(p.rt,right);
      G.uniform3fv(p.up,up);G.uniform2f(p.lens,lensX,lensY)
    }
    function render(p,isDepth){
      G.uniform1i(p.stage,stage);
      const f1=Math.sqrt(1+lensX*lensX);
      for(const q of models){
        const g=groups[q.id];
        if(isDepth){
          if(g.kind==='ridge'||g.kind==='soil')continue
        }else{
          const x=g.x-cam.x,z=g.z-cam.z,y=g.kind==='tree'?g.s*5:g.kind==='arch'?3:0;
          const depth=x*fw[0]+(y-cam.y)*fw[1]+z*fw[2];
          const r=g.kind==='ridge'?28:g.kind==='rock'?5*g.s+.35:g.r+1.05;
          if(depth < -r||Math.abs(x*ca+z*sa)>depth*lensX+r*f1)continue
        }
        G.uniform3fv(p.origin,q.at);
        if(stage<2)G.uniform1f(p.pitch,g.s/(1<<q.l));
        for(const b of q.parts){
          if(!isDepth)G.uniform4fv(p.paint,materials[b.m]);
          G.bindVertexArray(b.vao);
          if(b.instances)G.drawElementsInstanced(G.TRIANGLES,b.n,b.type,0,b.instances);
          else G.drawElements(G.TRIANGLES,b.n,b.type,0);
          if(!isDepth){states.calls++;states.tri+=b.n/3*(b.instances||1)}
        }
      }
      G.bindVertexArray(null)
    }
    if(dirty){
      G.bindFramebuffer(G.FRAMEBUFFER,fb);G.viewport(0,0,shadowSize,shadowSize);
      light.use();G.clear(G.DEPTH_BUFFER_BIT);G.enable(G.POLYGON_OFFSET_FILL);
      G.polygonOffset(1.35,1.4);render(light,true);
      G.disable(G.POLYGON_OFFSET_FILL);G.bindFramebuffer(G.FRAMEBUFFER,null);dirty=false;
    }
    G.viewport(0,0,w,h);G.clear(G.DEPTH_BUFFER_BIT);
    camera(sky);G.disable(G.DEPTH_TEST);G.drawArrays(G.TRIANGLES,0,3);
    G.enable(G.DEPTH_TEST);if(stage!==1)G.enable(G.CULL_FACE);camera(main);
    G.uniform1i(main.pattern,texture?1:0);
    states.calls=0;states.tri=0;render(main,false);G.disable(G.CULL_FACE);
    return states
  }
  function stats(){
    const seen=new Set(),counts=[0,0,0];
    let bytes=prim?prim.bytes:0,total=0;
    for(const q of models){
      counts[q.l]+=q.count;total+=q.count;
      if(q.tile){if(seen.has(q.l))continue;seen.add(q.l)}
      bytes+=q.bytes
    }
    return {bytes,counts,total,...states}
  }
  return {draw,models,stats,reset,install,build,shadowSize}
}
