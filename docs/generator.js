// Petite Tomatoes • specimen 01. No DOM or graphics dependencies.
globalThis.RockRecipe = (() => {
  'use strict';
  const version = 1, seed = 20261224;
  // Each sample has its own stable address, independent of traversal order.
  function sample(key, i) {
    let a = (key ^ Math.imul(i + 1, 0x9e3779b9) ^ version) >>> 0;
    a = Math.imul(a ^ (a >>> 16), 0x7feb352d);
    a = Math.imul(a ^ (a >>> 15), 0x846ca68b);
    return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
  }
  function base(key) {
    const core = [
          0,  .01,   0, 1.36,
       -.72,  .06, .04, 1.16,
        .72, -.13, .09, 1.14,
       -.38,  .42,-.22, 1.01,
        .33,  .23,-.39, 1.04,
       -.33, -.25, .49,  .97,
        .35, -.34,-.52, 1.04,
        .43,  .09, .44,  .95
    ];
    return Float32Array.from(core, (a,i)=>a + (sample(key,i)-.5)*.09);
  }
  function detail(key) {
    // Small erosive tools cut through the crest, next to the quartz seam.
    const cuts = [
      -.48,.899, .03,.207, -.50,.85, .22,.187, -.51,.83,.395,.153,
      -.48,.927,-.16,.209, -.47,.896,-.33,.190, -.44,.86,-.48,.157,
      -1.31,.13,.34,.14, .99,.36,.31,.155, .34,-.11,.905,.119,
      -.867,.51,.51,.139, .95,-.47,.584,.15, .9,.24,-.65,.17
    ];
    return Float32Array.from(cuts, (a,i)=>a + (sample(key,128+i)-.5)*.028);
  }
  // Non-security, byte-order independent FNV-1a checksum of float or index data.
  function fingerprint(values) {
    const words = values instanceof Float32Array
      ? new Uint32Array(values.buffer,values.byteOffset,values.length) : values;
    const bits = 8 * words.BYTES_PER_ELEMENT;
    let h = 2166136261;
    for (const w of words) for(let i=0;i<bits;i+=8) h=Math.imul(h^((w>>>i)&255),16777619);
    return (h>>>0).toString(16).toUpperCase().padStart(8,'0');
  }
  // A small tiled noise volume for the surface relief.
  function field(key) {
    const t=new Float32Array(32768);
    for(let i=0;i<t.length;i++) t[i]=2*sample(key,i+500)-1;
    const get=(x,y,z)=>t[(x&31)+((y&31)<<5)+((z&31)<<10)];
    return (x,y,z)=>{
      const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
      x-=i;y-=j;z-=k;
      x*=x*(3-2*x);y*=y*(3-2*y);z*=z*(3-2*z);
      const a=get(i,j,k)*(1-x)+get(i+1,j,k)*x;
      const b=get(i,j+1,k)*(1-x)+get(i+1,j+1,k)*x;
      const c=get(i,j,k+1)*(1-x)+get(i+1,j,k+1)*x;
      const d=get(i,j+1,k+1)*(1-x)+get(i+1,j+1,k+1)*x;
      return (a*(1-y)+b*y)*(1-z)+(c*(1-y)+d*y)*z;
    };
  }
  // Sample the level set once per direction, then reuse it at any camera angle.
  // The fixed eight positive kernels make a single star-shaped body in this test.
  function mesh(key, fine, N=fine?96:42) {
    const balls=base(key), chips=fine?detail(key):null;
    const noise=field(key);
    if(!Number.isInteger(N)||N<2||N>256) throw RangeError('subdivision');
    const side=N+1, count=6*N*N+2;
    const Index=count<=65535?Uint16Array:Uint32Array;
    const data=new Float32Array(count*6), faces=new Index(36*N*N);
    const lookup=new Map(), grid=new Uint32Array(side*side);
    let vertexCount=0, cursor=0;
    function surface(u,v,w) {
      const unit=1/Math.hypot(u,v,w);
      const a=u*unit, b=v*unit, c=w*unit;
      let lo=0,hi=2.4;
      for(let step=0;step<17;step++){
        const r=(lo+hi)*.5;
        let sum=0;
        for(let i=0;i<balls.length;i+=4){
          const dx=a*r-balls[i],dy=b*r-balls[i+1],dz=c*r-balls[i+2];
          const q=1-(dx*dx+dy*dy+dz*dz)/(balls[i+3]*balls[i+3]);
          if(q>0)sum+=q*q*q;
        }
        if(sum>.285)lo=r;else hi=r;
      }
      let x=a*lo, y=b*lo*.827, z=c*lo*.882;
      // Intersect with weathered cleavage planes. Distances are in object space.
      let t=Math.max(1, -y/.713);
      if(fine){
        const low=noise(x*2.3,y*2.3,z*2.3);
        const mid=noise(x*5.8+4,y*5.8,z*5.8);
        const grain=noise(x*13,y*13+7,z*13);
        const band=y+.184*x-.23*z;
        const ledge=Math.abs(noise(x*1.9,band*10,z*2.2));
        const joint=band+.032*mid+.018*grain;
        const clip=Math.max(
          (y+.17*x+.122*z)/.813, (y-.18*x-.22*z)/.988,
          (.89*y+.64*x-.122*z)/.911, (.47*y+.90*x+.37*z)/1.235,
          (.68*y-.782*x+.25*z)/1.129, (.38*y-.99*x-.28*z)/1.364,
          (-.96*x+.54*z-.14*y)/1.394, (x-.225*y-.23*z)/1.384,
          (z-.22*x+.27*y)/.901, (z+.12*x+.45*y)/.927,
          (z+.36*x-.17*y)/.973, (z+.506*x-.48*y)/1.178,
          (-z-.24*y+.34*x)/.97, (-z+.33*y-.22*x)/.928,
          (z-.84*y)/1.184, (-y-.37*x-.21*z)/1.023,(.38*x-y)/1.01);
        t=Math.max(t,clip+.036*low+.017*mid);
        x/=t;y/=t;z/=t;
        let gouge=0;
        for(let i=0;i<chips.length;i+=4){
          const dx=x-chips[i],dy=y-chips[i+1],dz=z-chips[i+2];
          const d=Math.sqrt(dx*dx+dy*dy+dz*dz);
          gouge=Math.max(gouge,chips[i+3]-d);
        }
        const crack=Math.min(Math.abs(joint-.354),Math.abs(joint+.278));
        const flake=1-Math.min(1,crack*40);
        const r=1+.061*low+.035*mid+.018*grain+.026*(ledge-.45)
          +.011*noise(x*32,y*32,z*32)+.005*noise(x*71,y*71,z*71)
          -gouge*1.32-.026*flake;
        x*=r;y*=r;z*=r;
        t=Math.max(1,-y/(.719+.006*grain));
      }
      const p=vertexCount++*6;
      data[p]=x/t;data[p+1]=y/t;data[p+2]=z/t;
      return p/6;
    }
    // Weld the six cube patches, including corner normals.
    for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
      for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
        const a=sign*N,b=(2*i-N)*sign,c=2*j-N;
        const x=axis===0?a:axis===1?c:b, y=axis===0?b:axis===1?a:c, z=axis===0?c:axis===1?b:a;
        const id=((x+N)<<20)|((y+N)<<10)|(z+N);
        let k=lookup.get(id);
        if(k===undefined){k=surface(x,y,z);lookup.set(id,k);}
        const m=j*side+i;
        grid[m]=k;
        if(i&&j){
          const tl=grid[m-side-1],tr=grid[m-side],bl=grid[m-1];
          faces[cursor++]=tl;faces[cursor++]=tr;faces[cursor++]=bl;
          faces[cursor++]=bl;faces[cursor++]=tr;faces[cursor++]=k;
        }
      }
    }
    for(let i=0;i<faces.length;i+=3){
      const a=faces[i]*6,b=faces[i+1]*6,c=faces[i+2]*6;
      const ux=data[b]-data[a],uy=data[b+1]-data[a+1],uz=data[b+2]-data[a+2];
      const vx=data[c]-data[a],vy=data[c+1]-data[a+1],vz=data[c+2]-data[a+2];
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
      for(let j=0;j<3;j++){
        const p=faces[i+j]*6+3;
        data[p]+=x; data[p+1]+=y; data[p+2]+=z;
      }
    }
    for(let i=3;i<data.length;i+=6){
      const s=1/Math.hypot(data[i],data[i+1],data[i+2]);
      data[i]*=s;data[i+1]*=s;data[i+2]*=s;
    }
    return {data,faces};
  }
  return Object.freeze({seed,version,base,detail,sample,fingerprint,mesh});
})();

// Transfer the mesh once. Only the compact recipe and checksums need survive a visit.
globalThis.makeSpecimen = function(fine){
  const start=performance.now();
  const {data,faces}=RockRecipe.mesh(RockRecipe.seed,fine);
  const ms=performance.now()-start;
  return {fine,data,faces,ms,signature:RockRecipe.fingerprint(data)+'·'+RockRecipe.fingerprint(faces)};
};
if(typeof WorkerGlobalScope!=='undefined' && self instanceof WorkerGlobalScope){
  self.onmessage=({data})=>{
    const m=makeSpecimen(data);
    self.postMessage(m,[m.data.buffer,m.faces.buffer]);
  };
}
