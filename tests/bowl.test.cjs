// Run from the repository root with node --test tests/bowl.test.cjs
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../docs/bowl/index.html'), 'utf8');
// Use the shipped generator and constants without starting the WebGL viewer.
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const model = script.slice(0, script.indexOf('globalThis.BowlShaders'));
const { BowlModel, sectors, shadowSide, smallShadow, noiseSide } = Function('globalThis',
  model + '\nreturn {BowlModel: globalThis.BowlModel, sectors, shadowSide, smallShadow, noiseSide};')({});
const seed = 20261224;
const bytes = mesh => mesh.data.byteLength + mesh.faces.byteLength;
function build(key) {
  const body = BowlModel(key);
  const levels = [0, 1, 2].map(level => BowlModel(key, level, body.heights));
  return { body, levels };
}
const { body, levels } = build(seed);

test('The bowl loads without external assets and reports its actual HTML size', () => {
  new (require('node:vm').Script)(script, {filename: 'bowl/index.html'});
  const resources = /<(?:script|img|audio|video|source|iframe|link)\b[^>]*\b(?:src|href)\s*=\s*["']?([^\s"'>]+)/gi;
  for (const [, url] of html.matchAll(resources)) assert.match(url, /^data:/i);
  assert.ok(!/@import\b|\b(?:url|fetch|import)\s*\(/i.test(html), 'runtime asset request');
  assert.equal(Number(script.match(/\bhtmlBytes\s*=\s*(\d+)/)[1]), Buffer.byteLength(html));
});

// Decode the vertex shader's sector edge and billboard corner before testing area.
// Without expansion all four proxy vertices coincide at the fruit or drop center.
function position(data, index, instance = 0) {
  const i = index * 10;
  const [x, y, z, , , , kind, id, radius, corner] = data.subarray(i, i + 10);
  if (kind === 1) {
    const angle = 2 * Math.PI * ((instance + id) % sectors) / sectors;
    return [x * Math.cos(angle), y, x * Math.sin(angle)];
  }
  if (kind === 2 || kind === 5) {
    assert.ok(radius > 0 && [0, 1, 2, 3].includes(corner / 8192));
    const c = corner / 8192;
    return [x + (c % 2 ? radius : -radius), y + (c >= 2 ? radius : -radius), z];
  }
  return [x, y, z];
}

test('Packed meshes retain valid normals, nonzero triangle areas and four complete fruit', () => {
  const parts = Array.from({ length: 4 }, () => new Set());
  assert.ok(body.fruit.length === 16 && body.fruit.every(Number.isFinite));
  assert.ok(body.anchors.length === 12 && body.anchors.every(Number.isFinite));
  assert.equal(body.drops, 111);
  assert.equal(body.faces.length - body.opaque, body.drops * 6);
  for (const mesh of [body, ...levels]) {
    const { data, faces, arc, opaque } = mesh;
    assert.ok(data instanceof Int16Array && data.length > 0 && data.length % 10 === 0);
    assert.ok(faces instanceof Uint16Array && faces.length > 0 && faces.length % 3 === 0);
    assert.ok(faces.every(i => i < data.length / 10));
    for (let i = 0; i < data.length; i += 10) {
      const kind = data[i + 6], id = data[i + 7];
      assert.ok(Math.abs(Math.hypot(data[i+3], data[i+4], data[i+5]) - 32767) < 1);
      assert.ok(kind >= 0 && kind <= 5 && (kind === 3) === (mesh !== body));
      if (kind >= 2) {
        assert.ok(id >= 0 && id < 4);
        parts[id].add(kind);
      }
    }
    for (let i = 0; i < faces.length; i += 3) {
      const [a, b, c] = faces.subarray(i, i + 3);
      const kind = data[10*a + 6];
      assert.equal(kind, data[10*b + 6]);
      assert.equal(kind, data[10*c + 6]);
      assert.equal(kind === 1, i < arc);
      assert.equal(kind === 5, i >= opaque);
      const p = position(data, a);
      const [x, y, z] = position(data, b).map((v, j) => v - p[j]);
      const [u, v, w] = position(data, c).map((v, j) => v - p[j]);
      assert.ok(y*w !== z*v || z*u !== x*w || x*v !== y*u, 'collapsed triangle ' + i / 3);
    }
  }
  for (const kinds of parts) assert.deepEqual(kinds, new Set([2, 3, 4, 5]));
});

test('A single stored ceramic sector tiles a closed bowl, including the wraparound seam', () => {
  assert.ok(body.arc > 0 && body.arc % 3 === 0 && sectors > 2);
  assert.match(script, /\bdrawElementsInstanced\([^)]*\bsectors\s*\)/);
  const edges = new Map();
  for (let s = 0; s < sectors; s++) {
    for (let i = 0; i < body.arc; i += 3) {
      const corners = Array.from(body.faces.subarray(i, i + 3), j => position(body.data, j, s).join(','));
      for (let k = 0; k < 3; k++) {
        const edge = [corners[k], corners[(k + 1) % 3]].sort().join('|');
        edges.set(edge, (edges.get(edge) || 0) + 1);
      }
    }
  }
  for (const [edge, count] of edges) assert.equal(count, 2, edge);
});

test('Switching detail or seed preserves contact points and reproduces each original mesh', () => {
  const other = build(seed + 1);
  assert.notEqual(body.signature, other.body.signature);
  assert.deepEqual(BowlModel(seed), body);
  for (const i of [2, 1, 0]) {
    const mesh = levels[i];
    assert.deepEqual(mesh.fruit, body.fruit);
    assert.deepEqual(mesh.anchors, body.anchors);
    assert.notEqual(mesh.signature, other.levels[i].signature);
    assert.deepEqual(BowlModel(seed, i, body.heights), mesh);
    if (i) assert.ok(bytes(mesh) > bytes(levels[i - 1]));
  }
});

test('Both shadow profiles meet their byte limits at every detail level across sampled seeds', t => {
  assert.match(script, /\buniformAllowance\s*=\s*1024\b/);
  assert.match(script, /\bDEPTH_COMPONENT16\b/);
  assert.match(script, /\bRGBA8\b/);
  let noise = 0;
  for (let n = noiseSide; n > 0; n = Math.floor(n / 2)) noise += 4 * n ** 3;
  const fixed = Buffer.byteLength(html) + 1024 + noise;
  for (const key of [seed, seed + 1, 0, 0xffffffff]) {
    const scene = build(key);
    for (const [limit, side] of [[500000, shadowSide], [250000, smallShadow]]) {
      // Each frame uses one stored sector and just one active sepal mesh.
      const shared = fixed + bytes(scene.body) + 2 * side ** 2;
      const totals = scene.levels.map(mesh => shared + bytes(mesh));
      for (const total of totals) assert.ok(total <= limit, 'seed ' + key + ': ' + total + ' > ' + limit);
      if (key === seed) t.diagnostic(limit + ' B, far to near: ' + totals.join(', '));
    }
  }
});
