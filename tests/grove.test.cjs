'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
for (const name of ['generator','lake/world','lake/birch','lake/grove','lake/forest','lake/walk','lake/neighbor']) {
  require('../docs/'+name+'.js');
}
const world=LakeWorld(20261224,true);
const trees=world.trees;
const bytes=bs=>bs.reduce((sum,b)=>sum+b.data.byteLength+b.faces.byteLength+b.instances.byteLength,0);

test('One unique, repeatable seed per occupied root. The original specimen stays put', () => {
  const mixed=LakeWorld(world.seed,false);
  const xyz=({x,y,z})=>[x,y,z];
  assert.deepEqual(trees.map(xyz),mixed.trees.map(xyz));
  assert.equal(world.birch.seed,world.seed);
  assert.equal(trees.length,476);
  assert.equal(new Set(trees.map(t=>t.seed)).size,trees.length);
  assert.ok(trees.every(t=>t.type===6 && t.seed===(t.seed>>>0)));
  assert.deepEqual(trees,LakeWorld(world.seed,true).trees);
  assert.deepEqual(Birch(world.seed,world.birch,false),Birch(world.seed,mixed.birch,false));
  for(const p of world.views)assert.ok(world.canStand(p.x,p.z));
});

test('The stand follows the same seeded branch points as the detailed trees', t => {
  const forest=LakeMeshes(world).batches.filter(b=>[1,2,7,8,9,10,11].includes(b.kind));
  assert.deepEqual(forest.map(b=>b.kind),[9,10,11,7,8]);
  const groups=forest.filter(b=>b.group);
  const roots=trees.filter(t=>t!==world.birch);
  for(const b of groups){
    assert.deepEqual(b.roots,roots);
    assert.equal(b.instances.length,8*roots.length*b.group);
    assert.ok(b.instances.every(Number.isFinite)&&b.data.every(Number.isFinite));
    assert.ok(b.faces.every(i=>i<b.data.length/10));
  }
  for(const [i,root] of roots.entries()){
    const {bough,main}=BirchForm(root.seed,root);
    for(let j=0;j<30;j++){
      const p=j===29?main:bough(j).points;
      const k=(i*90+j*3)*8;
      for (const [offset,v] of [[0,p[0]],[4,p[2]],[12,p[4]],[20,p.at(-1)]]) {
        const position=Float32Array.of(root.x+v[0],root.y+.1+v[1],root.z+v[2]);
        assert.deepEqual(groups[1].instances.subarray(k+offset,k+offset+3),position);
      }
    }
  }
  t.diagnostic('stand buffers '+bytes(groups)+' B, with landmark '+bytes(forest)+' B');
  assert.ok(bytes(forest)<5e6);
});

test('Visiting the path, the far bank, and the path again restores the same nearby tree', t => {
  const visits=[];
  const worker={postMessage({seed,tree}){this.onmessage({data:birchSpecimen(seed,tree)});}};
  const neighbor=LakeNeighbor(world,{neighbor(tree,mesh){
    if(mesh)visits.push([tree.seed,mesh.signature,bytes(mesh.batches)]);
  }},()=>worker);
  for(const view of [1,2,1,0])neighbor.update(world.views[view]);
  assert.equal(neighbor.report(),null);
  assert.equal(visits.length,3);
  assert.deepEqual(visits[0],visits[2]);
  assert.notEqual(visits[0][1],visits[1][1]);
  t.diagnostic('grove and far bank details '+visits[0][2]+' B / '+visits[1][2]+' B');
});

test('The path never waits for a tree and no more than one neighbor is retained', t => {
  const walk=LakeWalk(world,()=>{});
  const seen=new Set();
  let count=0;
  const worker={postMessage({seed}){seen.add(seed);this.onmessage({data:{batches:[{}]}});}};
  const neighbor=LakeNeighbor(world,{neighbor(tree){count+=tree?1:-1;assert.ok(count===0||count===1);}},()=>worker);
  walk.lap();
  for(let i=0;walk.moving&&i<3000;i++){
    walk.update(1/30);
    neighbor.update(walk.cam);
    assert.ok(world.canStand(walk.cam.x,walk.cam.z));
  }
  assert.ok(!walk.moving&&seen.size>10);
  t.diagnostic(seen.size+' neighboring trees selected in a simulated lap with immediate worker replies');
});
