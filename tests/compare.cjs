// CPU-only silhouette check for the landscape viewer's default camera.
// Coverage is the union of projected triangles sampled at pixel centres.
'use strict';
require('../docs/generator.js');
const { mesh, seed } = globalThis.RockRecipe;
const width=1400, height=946, radius=Math.min(width*.218,height*.347);
const yaw=-.105, pitch=.247;
function coverage({data,faces}, rotation) {
  const c=Math.cos(rotation),s=Math.sin(rotation);
  const u=Math.cos(pitch),v=Math.sin(pitch);
  const x=new Float64Array(data.length/6), y=new Float64Array(x.length);
  for(let i=0;i<x.length;i++){
    const a=data[i*6],b=data[i*6+1],d=data[i*6+2],k=s*a+c*d;
    const r=radius/(1-.128*(u*k+v*b));
    x[i]=width*.5+r*(c*a-s*d)-.5;
    y[i]=height*.5325+r*(u*b-v*k)-.5;
  }
  const mask=new Uint8Array(width*height);
  for(let i=0;i<faces.length;i+=3){
    const a=faces[i],b=faces[i+1],c=faces[i+2];
    const l=Math.ceil(Math.min(x[a],x[b],x[c])), r=Math.floor(Math.max(x[a],x[b],x[c]));
    const bot=Math.ceil(Math.min(y[a],y[b],y[c])), top=Math.floor(Math.max(y[a],y[b],y[c]));
    for(let j=bot;j<=top;j++)for(let k=l;k<=r;k++){
      const ab=(x[b]-x[a])*(j-y[a])-(y[b]-y[a])*(k-x[a]);
      const bc=(x[c]-x[b])*(j-y[b])-(y[c]-y[b])*(k-x[b]);
      const ca=(x[a]-x[c])*(j-y[c])-(y[a]-y[c])*(k-x[c]);
      if((ab>=0&&bc>=0&&ca>=0)||(ab<=0&&bc<=0&&ca<=0)) mask[j*width+k]=1;
    }
  }
  return mask;
}
const angles=[yaw,yaw+Math.PI/2,yaw+Math.PI,yaw+3*Math.PI/2];
const ref=mesh(seed,true,144);
const targets=angles.map(a=>coverage(ref,a));
function difference(a,b){
  let change=0,union=0;
  for(let i=0;i<a.length;i++) {change+=a[i]^b[i];union+=a[i]|b[i];}
  return (100*change/union).toFixed(3)+'%';
}
const rows=[144,96,72,42].map(n=>{
  const model=n===144?ref:mesh(seed,n!==42,n);
  const diffs=angles.map((a,i)=>difference(coverage(model,a),targets[i]));
  return {n,vertices:model.data.length/6,triangles:model.faces.length/3,
    bytes:model.data.byteLength+model.faces.byteLength,
    front:diffs[0],right:diffs[1],back:diffs[2],left:diffs[3]};
});
console.table(rows);
