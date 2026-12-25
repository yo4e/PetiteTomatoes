'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const src = readFileSync(join(__dirname, '../docs/valley/kernel.js'), 'utf8');
const {balls, skin} = new Function(src + '\nreturn Kernel')();
const cross = new Int16Array([0,0,0, -1,0,0, 1,0,0, 0,-1,0, 0,1,0]);

test('04 · Every occupied cell produces one tangent ball at its center', () => {
  const b = balls(cross, .5);
  assert.equal(b.length, 5 * 4);
  for (let j = 0; j < 5; ++j) {
    for (let axis = 0; axis < 3; ++axis)
      assert.equal(b[4*j+axis], (cross[3*j+axis] + .5) * .5);
    assert.equal(b[4*j+3], .25);
    if (j) assert.equal(Math.hypot(...[0,1,2].map(k => b[4*j+k]-b[k])), b[3]+b[4*j+3]);
  }
  assert.deepEqual(skin(balls([], .5), .5), {v:new Float32Array(), i:new Uint32Array()});
});

// Each undirected mesh edge must occur once in each direction. Euler
// characteristic 2 identifies the closed cross, 0 the single through hole.
function checkMesh({v, i}, euler) {
  assert.ok(v.length && v.length % 7 === 0 && i.length % 3 === 0);
  assert.ok(v.every(Number.isFinite));
  const count = v.length/7, edges = new Map();
  for (let j = 0; j < v.length; j += 7) {
    assert.ok(Math.abs(Math.hypot(v[j+3],v[j+4],v[j+5])-1) < 1e-5);
    assert.ok(v[j+6] >= .65 && v[j+6] <= 1);
  }
  for (let j = 0; j < i.length; j += 3) {
    for (let k = 0; k < 3; ++k) {
      const a = i[j+k], b = i[j+(k+1)%3];
      assert.ok(a !== b && a < count && b < count);
      const id = a*count+b;
      assert.ok(!edges.has(id), 'edge repeated with same winding');
      edges.set(id,b*count+a);
    }
  }
  for (const reverse of edges.values()) assert.ok(edges.has(reverse), 'unpaired edge');
  assert.equal(count-edges.size/2+i.length/3,euler);
}

test('04 · Five cells blend into one closed surface and regenerate identically', () => {
  for (const res of [2,3,4]) {
    const first = skin(balls(cross, .5), .5, res);
    checkMesh(first,2);
    assert.deepEqual(skin(balls(cross,.5), .5, res),first);
  }
});

test('04 · A voxel ring keeps a through hole at coarse and fine sampling', () => {
  const cells = [];
  for (let x=-3; x<=3; x++) for (let y=-3; y<=3; y++)
    if (Math.max(Math.abs(x),Math.abs(y)) === 3) cells.push(x,y,0);
  const b = balls(new Int16Array(cells), 1);
  for (const res of [2,3,4]) checkMesh(skin(b,1,res),0);
});

test('04 · Cells touching only at a 3D corner do not share a pinched vertex', () => {
  const b = balls(new Int16Array([0,0,0, 1,1,1]), 1);
  for (const res of [2,3,4]) checkMesh(skin(b,1,res),4);
});
