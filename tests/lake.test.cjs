// Run from the repository root with node --test tests/lake.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../docs/generator.js');
require('../docs/lake/world.js');
require('../docs/lake/birch.js');
require('../docs/lake/grove.js');
require('../docs/lake/forest.js');
const { LakeWorld, LakeMeshes } = globalThis;
const world = LakeWorld();

test('Revisiting a seed restores terrain, scenery and collision geometry', () => {
  const other = LakeWorld(world.seed + 1);
  const again = LakeWorld(world.seed);
  assert.notDeepStrictEqual(world.trees, other.trees);
  for (const key of ['trees', 'stones', 'tufts', 'bench', 'specimen', 'obstacles', 'views'])
    assert.deepStrictEqual(again[key], world[key], key);
  const sample = w => world.trees.map(({x, z}) => w.height(x, z));
  const original = sample(world);
  assert.deepStrictEqual(sample(again), original);
  assert.notDeepStrictEqual(sample(other), original);
});

test('All seven viewpoints are walkable, with obstacles and deep water excluded', () => {
  assert.equal(world.views.length, 7);
  for (const [i, {x, y, z, yaw, pitch}] of world.views.entries()) {
    assert.ok([x, y, z, yaw, pitch].every(Number.isFinite));
    assert.ok(y > world.height(x, z));
    assert.ok(world.canStand(x, z), 'blocked viewpoint ' + i);
  }
  for (const {x, z} of [world.bench, world.specimen, {x: 0, z: 0}])
    assert.equal(world.canStand(x, z), false);
});

test('A full lap stays dry and unobstructed at 4,096 points', t => {
  const count = 4096;
  const first = world.cameraAt(0);
  let prev = first, prevHeight = world.height(first.x, first.z);
  let length = 0, horizontal = 0, grade = 0, low = Infinity, high = -Infinity;
  for (let i = 1; i <= count; i++) {
    const p = world.cameraAt(2 * Math.PI * i / count);
    const h = world.height(p.x, p.z);
    assert.ok(h > 0 && world.canStand(p.x, p.z), 'blocked or wet trail at sample ' + i);
    const run = Math.hypot(p.x - prev.x, p.z - prev.z);
    const rise = h - prevHeight;
    assert.ok(run > 0 && Number.isFinite(run) && Number.isFinite(rise));
    horizontal += run;
    length += Math.hypot(run, rise);
    grade = Math.max(grade, Math.abs(rise) / run);
    low = Math.min(low, h);
    high = Math.max(high, h);
    prev = p;
    prevHeight = h;
  }
  assert.ok(Math.hypot(prev.x - first.x, prev.z - first.z) < 1e-6);
  t.diagnostic(`Lap ${length.toFixed(2)} m (${horizontal.toFixed(2)} m horizontal), ` +
    `ground ${low.toFixed(3)}–${high.toFixed(3)} m, maximum along-trail grade ${(100 * grade).toFixed(2)}%`);
});

test('Mesh indices, normals and instance transforms match the lake renderer', () => {
  const { batches, soil } = LakeMeshes(world);
  assert.equal(soil.byteLength, 512 * 512 * 4);
  const counts = Array(9).fill(0);
  for (const {kind, data, faces, instances} of batches) {
    const stride = kind === 4 || kind === 5 ? 6 : 10;
    const n = data.length / stride;
    assert.ok(data instanceof Float32Array && Number.isInteger(n) && n > 0);
    assert.ok(data.every(Number.isFinite));
    assert.ok(faces instanceof Uint16Array || faces instanceof Uint32Array);
    assert.ok(faces.length > 0 && faces.length % 3 === 0 && faces.every(j => j < n));
    for (let i = 0; i < data.length; i += stride) {
      assert.ok(Math.abs(data[i]) <= 50 && Math.abs(data[i + 2]) <= 50);
      const norm = Math.hypot(data[i + 3], data[i + 4], data[i + 5]);
      // Ground gradients and foliage directions are normalized in the shader.
      if (kind === 0 || kind === 2) assert.ok(norm > 1e-6);
      else assert.ok(Math.abs(norm - 1) < 1e-5);
      if (kind === 0) assert.ok(data[i + 4] > 0);
    }
    assert.ok(instances instanceof Float32Array && instances.length % 8 === 0);
    assert.ok(instances.every(Number.isFinite));
    for (let i = 0; i < instances.length; i += 8) {
      assert.ok(Math.abs(instances[i]) <= 50 && Math.abs(instances[i + 2]) <= 50);
      assert.ok(Math.abs(Math.hypot(instances[i + 4], instances[i + 5]) - 1) < 1e-5);
      assert.ok(instances[i + 6] > 0 && instances[i + 7] > 0);
    }
    counts[kind] += instances.length / 8;
  }
  assert.deepStrictEqual(counts, [1, world.trees.length-1, world.trees.length-1,
    world.tufts.length, world.stones.length, 1, 1, 1, 1]);
});

test('The two selectable lake payloads each fit within 1,000,000 bytes', t => {
  const docs = path.join(__dirname, '..', 'docs');
  function bytes(file) {
    const stat = fs.statSync(file);
    if (!stat.isDirectory()) return stat.size;
    return fs.readdirSync(file).reduce((sum, name) => sum + bytes(path.join(file, name)), 0);
  }
  const total = bytes(path.join(docs, 'lake')) + bytes(path.join(docs, 'generator.js')) + bytes(path.join(docs, 'shaders.js'));
  // Each route fetches exactly one of the two mutually exclusive atlases.
  const walk = fs.readFileSync(path.join(docs, 'lake', 'walk.js'), 'utf8');
  assert.ok(walk.includes("white?'birches':'atlas'"));
  for (const [mode,unused] of [['birch','atlas.webp'],['mixed','birches.webp']]) {
    const size = total - bytes(path.join(docs, 'lake', unused));
    t.diagnostic(mode+' '+size+' bytes');
    assert.ok(size <= 1_000_000);
  }
});

require('../docs/lake/walk.js');
const {LakeWalk, LakeDetail} = globalThis;
test('One lap disposes and regenerates the actual specimen once, with identical data', t => {
  const signatures = [];
  const worker = {postMessage(fine) { this.onmessage({data: makeSpecimen(fine)}); }};
  const display = {detail(mesh){signatures.push(mesh && mesh.signature);}};
  const detail = LakeDetail(display, () => worker);
  const walk = LakeWalk(world,detail.change);
  const dt = 1/60;
  walk.check();
  walk.lap();
  let steps = 0, tick = 0, complete = false;
  while (walk.moving && tick++ < 6000) {
    const {step,finished} = walk.update(dt);
    if (step) steps++;
    assert.ok(world.canStand(walk.cam.x,walk.cam.z));
    complete = finished;
  }
  assert.ok(complete);
  assert.equal(walk.cam.x,world.start.x);
  assert.equal(walk.cam.z,world.start.z);
  assert.ok(Math.abs(walk.cam.yaw) < 1e-9);
  assert.ok(steps > 150 && steps < 185);
  assert.ok(signatures[0]);
  assert.deepStrictEqual(signatures,[signatures[0],null,signatures[0]]);
  assert.match(detail.report().count,/^一致/);
  t.diagnostic([walk.walkingDistance.toFixed(2)+' m',(tick*dt).toFixed(2)+' s',steps+' steps',signatures[0]].join(' / '));
});

test('Seat lowers the eye, allows looking around and returns to the starting point', () => {
  const walk=LakeWalk(world,()=>{});
  assert.equal(walk.canSit(),true);
  walk.sit();
  for(let i=0;i<65;i++)walk.update(1/60);
  assert.equal(walk.seated,true);
  assert.equal(walk.cam.y,world.bench.y+1.17);
  walk.look(.45,-.1);
  walk.update(1/60,1,1);
  assert.equal(walk.cam.z,world.bench.z);
  assert.ok(Math.abs(walk.cam.yaw-world.bench.yaw-.45)<1e-6);
  walk.sit();
  for(let i=0;i<65;i++)walk.update(1/60);
  for(const key in world.start)assert.ok(Math.abs(walk.cam[key]-world.start[key])<1e-6);
  walk.jump(2);walk.sit();
  assert.equal(walk.seated,false);
  walk.lap();walk.update(.04,1);
  assert.ok(!walk.moving && walk.cam.z<world.start.z);
});

test('Discard late worker results while away, keep hysteresis and flag a mismatch', () => {
  const events=[],worker={postMessage(){}};
  const detail=LakeDetail({detail:m=>events.push(m?.signature)},()=>worker);
  const walk=LakeWalk(world,detail.change);
  const resolve=signature=>worker.onmessage({data:{signature}});
  walk.check();walk.jump(2);resolve('late');
  assert.deepEqual(events,[]);
  walk.jump(3);resolve('first');
  walk.cam.x=world.specimen.x+7;walk.cam.z=world.specimen.z;
  walk.check();assert.deepEqual(events,['first']);
  walk.cam.x+=1.1;walk.check();walk.cam.x-=1.1;walk.check();
  assert.equal(detail.report().state,'解放済み');
  walk.cam.x-=1.2;walk.check();resolve('different');
  assert.match(detail.report().count,/不一致/);
});

test('The submerged shelf permits a full circle around the quartz seam', () => {
  const r=world.specimen;
  let wet=0;
  for(let i=0;i<360;i++){
    const a=i*Math.PI/180,x=r.x+1.55*Math.cos(a),z=r.z+1.55*Math.sin(a);
    assert.equal(world.canStand(x,z),true);
    if(world.height(x,z)<=.015)wet++;
  }
  assert.ok(wet>0&&wet<360);
});

test('Birch and rock detail are released and rebuilt independently on one lap', t => {
  const reports=[];
  const channel={postMessage({seed,tree}) {this.onmessage({data:birchSpecimen(seed,tree)});}};
  const display={detail(m){
    reports.push(m?.signature);
    if(!m)return;
    for(const {data,faces} of m.batches){
      assert.ok(data.every(Number.isFinite));
      assert.ok(faces.every(i=>i<data.length/10));
    }
  }};
  const tree=LakeDetail(display,()=>channel,{seed:world.seed,tree:world.birch});
  const events=[];
  const walk=LakeWalk(world,on=>events.push(['rock',on]),false,on=>{
    events.push(['birch',on]);tree.change(on);
  });
  walk.lap();
  for(let i=0;walk.moving&&i<2500;i++)walk.update(1/30);
  assert.ok(!walk.moving);
  assert.deepEqual(events,[['birch',true],['rock',true],['birch',false],['rock',false],['birch',true],['rock',true]]);
  assert.ok(reports[0]);
  assert.deepEqual(reports,[reports[0],undefined,reports[0]]);
  assert.match(tree.report().count,/^一致/);
  t.diagnostic('birch vertex/index signatures '+reports[0]);
});

test('The leaf and bark cameras return to the walking lens when leaving a specimen', () => {
  const w=LakeWalk(world,()=>{});
  for(const view of [3,5,6]){
    w.jump(view);
    assert.ok(w.cam.zoom>1 && w.cam.focus>0);
    w.update(.02,0,-1);
    assert.equal(w.view,-1);assert.equal(w.cam.zoom,1);assert.equal(w.cam.focus,0);
    w.jump(view);w.jump(0);
    assert.equal(w.cam.zoom,1);assert.equal(w.cam.focus,0);
  }
});

test('Studio and lake use the same mineral surface, including fractures and quartz', () => {
  require('../docs/shaders.js');
  require('../docs/lake/scene.js');
  for(const source of [StoneShaders.mineral.surface,StoneShaders.mineral.joint]){
    assert.ok(source.length>200);
    assert.ok(StoneShaders.frag.includes(source)&&LakeShaders.frag.includes(source));
  }
});
