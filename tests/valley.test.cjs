'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Valley, ValleyBuild, Paths, valleyRenderer, bufferLedger} = require('./valley-view.cjs');

test('04 · The sign keeps the original five cells as 5, 40 and 320 balls', () => {
  for (const [level, count] of [5, 40, 320].entries()) {
    const sign = ValleyBuild.make(Valley.sign, level, false);
    const {b} = sign.parts.find(p => p.m === 12); // amber cross, excluding the post and base
    assert.equal(b.length / 4, count);
    const parents = new Map(), coarse = Valley.sign.s;
    for (let i = 0; i < b.length; i += 4) {
      assert.equal(b[i+3], Math.fround(coarse / 2 ** (level + 1)));
      const key = Array.from(b.subarray(i, i+3), x => Math.floor(x / coarse)).join(',');
      parents.set(key, (parents.get(key) || 0) + 1);
    }
    for (const key of ['0,2,0','0,3,0','0,4,0','-1,3,0','1,3,0'])
      assert.equal(parents.get(key), 8 ** level);
  }
});

test('04 · Out and back, the same tree regenerates from either direction', () => {
  const tree = Valley.hero, levels = [], first = [];
  // A second approach verifies that the finest branches also come back.
  for (let step = 0; step <= 150; ++step) {
    const {x,z} = Paths.tour((step % 100) / 100);
    const level = Valley.level(tree, x, z, levels.at(-1));
    if (level === levels.at(-1)) continue;
    levels.push(level);
    const raw = ValleyBuild.make(tree, level, false);
    const smooth = ValleyBuild.make(tree, level, true);
    assert.equal(smooth.check, raw.check);
    assert.equal(smooth.count, raw.count);
    const data = {count:raw.count, balls:raw.parts, mesh:smooth.parts};
    if (first[level]) assert.deepEqual(data, first[level]);
    else first[level] = data;
  }
  assert.deepEqual(levels, [0,1,2,1,0,1,2]);
  assert.ok(first[0].count < first[1].count && first[1].count < first[2].count);
});

test('04 · Replacing detail frees old buffers and counts shared ground only once', () => {
  const ledger = bufferLedger(), view = valleyRenderer(ledger.gl);
  const id = Valley.hero.id;
  for (const stage of [1, 3, 0]) {
    view.reset(Paths.start, stage);
    const initial = ledger.bytes();
    assert.equal(initial, view.stats().bytes);
    for (const level of [2, 0]) {
      const old = view.models[id];
      view.build(id, level, stage);
      for (const {v,i} of old.parts) {
        assert.ok(!ledger.live.has(v));
        if (i) assert.ok(!ledger.live.has(i));
      }
      assert.equal(ledger.bytes(), view.stats().bytes);
    }
    assert.equal(ledger.bytes(), initial);
  }
});

test('04 · All materials on each local grid share a single set of occupied cells', () => {
  for (const g of Valley.groups) for (let l=0; l<3; l++) {
    const source=Valley.cells(g,l), raw=ValleyBuild.make(g,l,false), seen=new Set();
    assert.equal(source.s,g.s/2**l);
    assert.equal(raw.parts.length,source.parts.length);
    for (const [i,{vox,m}] of source.parts.entries()) {
      const balls=raw.parts[i].b;
      assert.equal(m,raw.parts[i].m);
      assert.equal(balls.length/4,vox.length/3);
      for(let j=0,k=0;j<vox.length;j+=3,k+=4) {
        seen.add(vox[j]+256*vox[j+1]+65536*vox[j+2]);
        assert.equal(balls[k+3],Math.fround(source.s/2));
        for(let a=0;a<3;a++) {
          const n=vox[j+a];
          assert.ok(n>=-128&&n<=127);
          assert.equal(balls[k+a],Math.fround((n+.5)*source.s));
          assert.equal(Math.round(balls[k+a]/(2*balls[k+3])-.5) || 0,n);
        }
      }
    }
    assert.equal(raw.count,seen.size);
  }
});
