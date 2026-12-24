// Run from the repository root with node --test tests/rock.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
require('../docs/generator.js');
const { seed, base, detail, fingerprint } = globalThis.RockRecipe;

test('Every sphere has finite coordinates and a positive radius', () => {
  for (const make of [base, detail]) {
    for (const key of [seed, 0, 1, 0xffffffff]) {
      const data = make(key);
      assert.ok(data instanceof Float32Array);
      assert.ok(data.length > 0 && data.length % 4 === 0);
      assert.ok(data.every(Number.isFinite));
      for (let i = 3; i < data.length; i += 4) assert.ok(data[i] > 0);
    }
  }
});

test('Revisiting in reverse order reproduces both arrays exactly', () => {
  const coarse = base(seed).slice();
  const fine = detail(seed).slice();
  const other = [base(seed + 1), detail(seed + 1)];
  assert.notDeepStrictEqual(other, [coarse, fine]);
  assert.deepStrictEqual(detail(seed), fine);
  assert.deepStrictEqual(base(seed), coarse);
});

test('Changing one copy cannot damage another or a later visit', () => {
  for (const make of [base, detail]) {
    const first = make(seed);
    const expected = first.slice();
    const second = make(seed);
    assert.notStrictEqual(first.buffer, second.buffer);
    first.fill(NaN);
    assert.deepStrictEqual(second, expected);
    assert.deepStrictEqual(make(seed), expected);
  }
});

test('After discarding detail, the same seed restores its fingerprint', () => {
  const before = fingerprint(detail(seed));
  assert.ok(before != null);
  detail(seed + 1);
  const restored = detail(seed);
  assert.equal(fingerprint(restored), before);
  restored[3] *= 2;
  assert.notEqual(fingerprint(restored), before);
});

test('The actual detail mesh survives rebuilding after an intervening coarse visit', () => {
  const build = globalThis.makeSpecimen;
  const first = build(true);
  const coarse = build(false);
  const again = build(true);
  for (const { data, faces } of [first, coarse]) {
    assert.ok(data.every(Number.isFinite));
    assert.ok(faces.every(i => i < data.length / 6));
    for (let i = 3; i < data.length; i += 6)
      assert.ok(Math.abs(Math.hypot(data[i], data[i+1], data[i+2]) - 1) < 1e-5);
    // A closed genus-zero triangular mesh has two faces per vertex minus four.
    assert.equal(faces.length / 3, 2 * (data.length / 6) - 4);
  }
  assert.ok(first.faces.length > coarse.faces.length);
  assert.notEqual(first.signature, coarse.signature);
  assert.equal(first.signature, again.signature);
  assert.deepStrictEqual(first.data, again.data);
  assert.deepStrictEqual(first.faces, again.faces);
});

test('Experiment 01 assets and worker stay within 100,000 bytes', t => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '../docs');
  const entry = path.join(root, 'rock/index.html');
  const html = fs.readFileSync(entry, 'utf8');
  const files = new Set([entry]);
  const resolve = url => path.resolve(path.dirname(entry), url.split(/[?#]/)[0]);
  for (const [, url] of html.matchAll(/<(?:script|link|img)\b[^>]*\b(?:src|href)="([^"]+)"/gi)) {
    if (!url.startsWith('data:')) files.add(resolve(url));
  }
  const viewer = fs.readFileSync(path.join(root, 'viewer.js'), 'utf8');
  const worker = viewer.match(/new Worker\(['"]([^'"]+)/)[1];
  assert.equal(resolve(worker), path.join(root, 'generator.js'));
  for (const file of ['style.css','generator.js','shaders.js','renderer.js','viewer.js'])
    assert.ok(files.has(path.join(root, file)), 'Missing ' + file);
  const total = [...files].reduce((sum, file) => sum + fs.statSync(file).size, 0);
  t.diagnostic('Rock files: ' + total + ' B');
  assert.ok(total <= 100000, total + ' bytes');
});
