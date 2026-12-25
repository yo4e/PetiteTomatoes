// Build only the active representation. Packed positions use units of 1/512 m.
const ValleyBuild=(()=>{
  function ground(b,s){
    // Take only the upwards-facing surface of this single layer of balls.
    // The shared boundary ring meets y=0 at all three resolutions.
    const a=Kernel.skin(b,s,2), v=[],i=[],map=new Int32Array(a.v.length/7);
    map.fill(-1);
    const half=Valley.tile*.5;
    for(let k=0;k<a.v.length;k+=7){
      const [x,y,z,nx,ny,nz,ao]=a.v.subarray(k,k+7);
      if(ny<.5 || y<-.05*s)continue;
      map[k/7]=v.length/7;
      const edge=t=>Math.abs(t)>half-.53*s?Math.sign(t)*(half+.002):t;
      const ring=edge(x)!==x||edge(z)!==z;
      v.push(edge(x),ring?0:y-.213*s,edge(z),ring?0:nx,ring?1:ny,ring?0:nz,ao)
    }
    for(let k=0;k<a.i.length;k+=3){
      const x=map[a.i[k]],y=map[a.i[k+1]],z=map[a.i[k+2]];
      if(x>=0&&y>=0&&z>=0)i.push(x,y,z)
    }
    return {v,i}
  }
  function pack(mesh){
    const vertices=new Int16Array(mesh.v.length);
    for(let j=0;j<vertices.length;j++){
      const v=Math.round(mesh.v[j]*(j%7<3?512:32767));
      if(Math.abs(v)>32767)throw Error('範囲外の頂点');
      vertices[j]=v
    }
    const Index=vertices.length/7<65536?Uint16Array:Uint32Array;
    return {vertices,indices:new Index(mesh.i)}
  }
  function make(g,l,smooth){
    const start=performance.now(),source=Valley.cells(g,l),s=source.s;
    let check=2166136261,count=0,bytes=0,cross=0;
    const parts=source.parts.map(({m,vox})=>{
      for(let j=0;j<vox.length;j++)check=Math.imul(check^vox[j],16777619);
      check=Math.imul(check^m,16777619);
      const b=Kernel.balls(vox,s);
      count+=b.length/4;
      if(g.kind==='sign'&&m===12)cross=b.length/4;
      if(!smooth){bytes+=b.byteLength;return {m,b}}
      const mesh=g.kind==='soil'?ground(b,s):Kernel.skin(b,s,g.kind==='sign'?4:2,g.kind==='sign'&&m===12?1.08:1.55);
      const p=pack(mesh);
      bytes+=p.vertices.byteLength+p.indices.byteLength;
      return {m,...p}
    });
    return {id:g.id,l,smooth,at:source.at,check:(check>>>0).toString(16).padStart(8,'0'),parts,count,cross,bytes,ms:performance.now()-start}
  }
  return {make}
})();
