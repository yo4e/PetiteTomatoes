// Run from the repository root with node --test tests/bowl.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../docs/bowl/model.js');
const { BowlModel } = globalThis;
const seed = 20261224;
const fine = BowlModel(seed, true);
const coarse = BowlModel(seed, false);

test('Both meshes have valid triangles, unit normals and four complete tomatoes', () => {
  for (const { data, faces, fruit } of [fine, coarse]) {
    assert.ok(data instanceof Float32Array && data.length > 0 && data.length % 10 === 0);
    assert.ok(faces instanceof Uint32Array && faces.length > 0 && faces.length % 3 === 0);
    assert.ok(data.every(Number.isFinite));
    assert.ok(faces.every(i => i < data.length / 10));
    assert.ok(fruit instanceof Float32Array && fruit.length === 16 && fruit.every(Number.isFinite));
    const parts = Array.from({ length: 4 }, () => new Set());
    for (let i = 0; i < data.length; i += 10) {
      const length = Math.hypot(data[i + 3], data[i + 4], data[i + 5]);
      assert.ok(Math.abs(length - 1) < 1e-5);
      const kind = data[i + 6], id = data[i + 7];
      assert.ok(Number.isInteger(kind) && kind >= 0 && kind <= 5);
      if (kind >= 2) {
        assert.ok(Number.isInteger(id) && id >= 0 && id < 4);
        parts[id].add(kind);
      }
    }
    for (const p of parts) assert.ok(p.has(2) && p.has(3) && p.has(4));
  }
});

test('Detail preserves the layout and the fruit do not substantially overlap', () => {
  assert.ok(coarse.data.length < fine.data.length && coarse.faces.length < fine.faces.length);
  assert.notEqual(coarse.signature, fine.signature);
  assert.deepStrictEqual(coarse.fruit, fine.fruit);
  const f = fine.fruit;
  for (let i = 0; i < f.length; i += 4) {
    assert.ok(f[i + 3] > 0);
    for (let j = 0; j < i; j += 4) {
      const distance = Math.hypot(f[i] - f[j], f[i + 1] - f[j + 1], f[i + 2] - f[j + 2]);
      // Nominal radii allow a little slack for the irregular fruit surfaces.
      assert.ok(distance >= .9 * (f[i + 3] + f[j + 3]), `fruit ${i / 4} and ${j / 4} overlap`);
    }
  }
});

test('A different seed changes fruit geometry and returning restores the exact mesh', () => {
  const other = BowlModel(seed + 1, true);
  assert.ok(typeof fine.signature === 'string' && fine.signature.length > 0);
  assert.notEqual(other.signature, fine.signature);
  assert.ok(fine.data.some((v, i) => i % 10 === 0 && fine.data[i + 6] === 2 &&
    (v !== other.data[i] || fine.data[i + 1] !== other.data[i + 1] || fine.data[i + 2] !== other.data[i + 2])));
  const again = BowlModel(seed, true);
  assert.equal(again.signature, fine.signature);
  for (const key of ['fruit', 'data', 'faces']) assert.deepStrictEqual(again[key], fine[key]);
});

test('The bowl demo and its shared stylesheet fit within 100,000 bytes', () => {
  function bytes(file) {
    const stat = fs.statSync(file);
    if (!stat.isDirectory()) return stat.size;
    return fs.readdirSync(file).reduce((sum, name) => sum + bytes(path.join(file, name)), 0);
  }
  const total = bytes(path.join(__dirname, '..', 'docs', 'bowl')) + bytes(path.join(__dirname, '..', 'docs', 'style.css'));
  assert.ok(total <= 100000, total + ' bytes');
});

test('The four skins rest on the bowl and the beads can be hidden separately', () => {
  for (const m of [coarse, fine]) {
    const gaps = Array(4).fill(Infinity);
    for (let i = 0; i < m.data.length; i += 10) {
      if (m.data[i + 6] !== 2) continue;
      const id = m.data[i + 7], r2 = m.data[i]**2 + m.data[i + 2]**2;
      const gap = m.data[i + 1] - (.31 + .045 * r2 + .0129 * r2**2);
      gaps[id] = Math.min(gaps[id], gap);
    }
    for (const gap of gaps) assert.ok(Math.abs(gap) < .01, 'contact gap ' + gap);
    assert.equal(m.opaque % 3, 0);
    assert.ok(m.faces.subarray(0, m.opaque).every(i => m.data[i * 10 + 6] !== 5));
    assert.ok(m.faces.subarray(m.opaque).every(i => m.data[i * 10 + 6] === 5));
  }
  assert.equal(coarse.opaque, coarse.faces.length);
  assert.ok(fine.drops > 0 && fine.opaque < fine.faces.length);
  assert.deepStrictEqual(fine.anchors, coarse.anchors);
});
