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

test('Experiment 01 stays within 100,000 bytes, excluding the separate lake and bowl demos', () => {
  const fs = require('node:fs');
  const directory = require('node:path').join(__dirname, '..', 'docs');
  const bytes = path => {
    const stat = fs.statSync(path);
    return stat.isDirectory()
      ? fs.readdirSync(path).filter(file => path !== directory || !['lake','bowl'].includes(file)).reduce((sum, file) => sum + bytes(path + '/' + file), 0)
      : stat.size;
  };
  const total = bytes(directory);
  assert.ok(total <= 100000, total + ' bytes');
});
