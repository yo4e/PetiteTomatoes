'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {build,choose,plan,sepal,surface} = require('../ptsg/tomato.cjs');
const standard = {variant:'B',pixels:320};
const specimens = [{seed:20261224},{seed:265},{seed:0},{seed:4294967295},
  {seed:20261224,cell:[-4,8],id:'second-fruit'}];

test('T1: level selection includes dead bands, skips and offscreen removal', () => {
  let stage = 'none';
  const route = [0,2,4,63,64,255,256,192,191,48,47,3,2,512,0];
  const expected = 'none group far far mid mid near near mid mid far far group near none';
  assert.equal(route.map(px=>stage=choose(px,stage)).join(' '),expected);
  assert.equal(choose(2,'near'),'group');
  const group = build({variant:'B',pixels:2});
  assert.deepEqual(group.plan.contribution,{key:plan(standard).key,area:Math.PI});
  assert.equal(group.data.length+group.faces.length,0);
  assert.equal(plan({...standard,pixels:0}).contribution,null);
});

test('T1: dimensions, ordering and variation for a known specimen', () => {
  const p = plan(standard);
  assert.equal(p.key,'PTSG/0.1|T1|20261224|0|0|left');
  assert.equal(p.profile.n,6);
  assert.ok(Math.abs(p.profile.H-1.0052840390149504)<1e-12);
  const first = build(standard);
  assert.deepEqual([...first.faces.slice(0,3)],[0,2,1]);
  const tip = [0.121782062,0.922904488,-0.804906300];
  for (const [pixels,v,t,bytes] of [[8,114,224,2712],[120,524,1008,12336],[320,3178,6232,75528]]) {
    const input = {...standard,pixels};
    assert.throws(()=>build(input,bytes-1),RangeError);
    const {plan:q,data,faces} = build(input,bytes);
    assert.deepEqual([data.length/3,faces.length/3,data.byteLength+faces.byteLength],[v,t,bytes]);
    assert.ok(faces.every(k=>k<v));
    assert.ok(data.every(Number.isFinite));
    assert.deepEqual(q.profile,p.profile);
    if (q.J) {
      const last = 2+q.M*(q.N-1)+(3*q.J-2)-1;
      tip.forEach((x,k)=>assert.ok(Math.abs(data[3*last+k]-x)<1e-6));
    }
  }
  const other = plan({...standard, id:'right'});
  assert.notDeepEqual(other.profile,p.profile);
  assert.notDeepEqual(plan({...standard,cell:[1,0]}).profile,p.profile);
  assert.equal(plan({...standard,seed:265}).profile.n,5);
  assert.deepEqual(build(standard).data,first.data);
  assert.deepEqual(build(standard).faces,first.faces);
});

test('T1: only the collar height changes between A and B, all tips stay fixed', () => {
  const a = build({...standard,variant:'A'}), b = build(standard);
  assert.deepEqual(a.faces,b.faces);
  assert.ok(Math.abs(a.data[1]-b.data[1]-.045)<1e-6);
  for(let i=0;i<a.data.length;i+=3) {
    assert.equal(a.data[i],b.data[i]);
    assert.equal(a.data[i+2],b.data[i+2]);
    assert.ok(a.data[i+1]>=b.data[i+1]);
  }
  for(let j=0;j<b.plan.profile.n;j++) {
    assert.deepEqual(sepal(b.plan,j,0,0),surface(b.plan.profile,0,0));
    assert.deepEqual(sepal(a.plan,j,1,0),sepal(b.plan,j,1,0));
  }
});

test('T1: reject missing or ambiguous input', () => {
  for(const bad of [{variant:undefined},{variant:'C'},{seed:-1},{seed:4294967296},{cell:['0',1]},
                    {id:'a|b'},{id:''},{pixels:NaN},{pixels:-1},{previous:'broken'}])
    assert.throws(()=>build({...standard,...bad}),RangeError);
});

// Input: a T1 mesh of positions in xyz, +Y up. No renderer, no images.
// Compare the linearly interpolated triangle surfaces where they overlap in XZ.
// A body's upper surface is above the sepal if bodyY - sepalY is positive.
// The affine difference attains a maximum at a vertex of the overlap polygon:
// an input vertex inside the other triangle or an intersection of two edges.
function face(data, faces, i) {
  const v = Array.from(faces.subarray(3*i,3*i+3), n=>data.subarray(3*n,3*n+3));
  const [a,b,c]=v;
  const coords=k=>v.map(p=>p[k]);
  const x=coords(0),y=coords(1),z=coords(2);
  const det=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
  return {a,b,c,v,det,edges:[[a,b],[b,c],[c,a]],
    x0:Math.min(...x),x1:Math.max(...x),y0:Math.min(...y),y1:Math.max(...y),
    z0:Math.min(...z),z1:Math.max(...z)};
}
function yAt(pt,{a,b,c,det}){
  const t=((pt[0]-a[0])*(c[2]-a[2])-(pt[2]-a[2])*(c[0]-a[0]))/det;
  const u=((b[0]-a[0])*(pt[2]-a[2])-(b[2]-a[2])*(pt[0]-a[0]))/det;
  if(Math.min(t,u,1-t-u)<-1e-9)return;
  return a[1]+t*(b[1]-a[1])+u*(c[1]-a[1]);
}
function overlap(body, sepal) {
  let d=0;
  for(const p of body.v){const h=yAt(p,sepal);if(h!==undefined)d=Math.max(d,p[1]-h);}
  for(const p of sepal.v){const h=yAt(p,body);if(h!==undefined)d=Math.max(d,h-p[1]);}
  for(const [a,b] of body.edges)for(const [p,q] of sepal.edges){
    const x1=b[0]-a[0],z1=b[2]-a[2],x2=q[0]-p[0],z2=q[2]-p[2],dx=p[0]-a[0],dz=p[2]-a[2];
    const det=x1*z2-z1*x2;
    if(!det)continue; // Collinear overlaps are already covered by endpoint checks.
    const t=(dx*z2-dz*x2)/det,u=(dx*z1-dz*x1)/det;
    if(t>=0&&t<=1&&u>=0&&u<=1)d=Math.max(d,a[1]+t*(b[1]-a[1])-p[1]-u*(q[1]-p[1]));
  }
  return d;
}
function probe({data,faces,plan:{M,N}}) {
  const bodyCount=2*M*(N-1);
  const sepals=Array.from({length:faces.length/3-bodyCount},(_,i)=>face(data,faces,i+bodyCount));
  if(!sepals.length)throw Error('Expect a T1 mesh with sepals');
  const minY=Math.min(...sepals.map(s=>s.y0));
  const body=Array.from({length:bodyCount},(_,i)=>face(data,faces,i)).filter(b=>b.y1>=minY);
  if(body.concat(sepals).some(f=>Math.abs(f.det)<1e-12))throw Error('Degenerate XZ projection, need separate check');
  let worst=0,affected=0;
  for(const s of sepals){
    let d=0;
    for(const b of body){
      if(b.x0>s.x1||s.x0>b.x1||b.z0>s.z1||s.z0>b.z1||b.y1<s.y0)continue;
      d=Math.max(d,overlap(b,s));
    }
    if(d>1e-7)affected++;
    worst=Math.max(worst,d);
  }
  return {worst,affected};
}

test('T1: sepal faces clear the fruit, including between vertices', t => {
  let checked=0;
  const extra = Array.from({length:16},(_,i)=>({seed:i+1}));
  for (const input of [...specimens,...extra]) for (const variant of ['A','B']) for (const pixels of [120,320]) {
    const mesh = build({...input,variant,pixels});
    const {worst,affected} = probe(mesh);
    assert.equal(affected,0,mesh.plan.key+' '+variant+' '+pixels+' overlap '+worst);
    checked++;
  }
  t.diagnostic('Tested '+checked+' meshes with an intrusion tolerance of 1e-7 R.');
});
