// Slow, offline measurement: node tests/birch-census.cjs
// Each worker holds one detailed tree at a time and returns only its statistics.
'use strict';
const assert = require('node:assert/strict');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
require('../docs/generator.js');
require('../docs/lake/birch.js');
require('../docs/lake/world.js');

function measure(tree) {
  const { batches, leafCount, signature } = birchSpecimen(tree.seed, tree);
  let vertices = 0, triangles = 0, vertexBytes = 0, indexBytes = 0, instanceBytes = 0;
  for (const { data, faces, instances } of batches) {
    assert.equal(data.length % 10, 0);
    assert.equal(faces.length % 3, 0);
    vertices += data.length / 10;
    triangles += faces.length / 3;
    // Match renderer.js. Upload only the used views, counting the instance
    // attributes once per batch even when they share a CPU backing store.
    vertexBytes += data.byteLength;
    indexBytes += faces.byteLength;
    instanceBytes += instances.byteLength;
  }
  const geometryBytes = vertexBytes + indexBytes;
  return { seed: tree.seed, signature, vertices, triangles, leafCount,
    vertexBytes, indexBytes, instanceBytes, geometryBytes, uploadBytes: geometryBytes + instanceBytes };
}

function runWorker(trees) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, { workerData: trees });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', code => {
      if (code) reject(new Error(`Census worker exited with code ${code}`));
    });
  });
}

async function census() {
  const world = LakeWorld(20261224, true);
  const { trees, birch } = world;
  const seeds = new Set(trees.map(t => t.seed));
  assert.equal(seeds.size, trees.length);
  for (const seed of seeds) assert.equal(seed, seed >>> 0);
  const jobs = [0, 1, 2].map(i => runWorker(trees.filter((_, j) => j % 3 === i)));
  const rows = (await Promise.all(jobs)).flat();
  const signatures = new Set(rows.map(t => t.signature));
  assert.equal(signatures.size, trees.length);
  const benchmark = rows.find(t => t.seed === birch.seed);
  const largestOther = rows.filter(t => t !== benchmark).sort((a, b) => b.uploadBytes - a.uploadBytes)[0];
  const totals = {};
  for (const key of ['vertices', 'triangles', 'leafCount', 'vertexBytes', 'indexBytes',
    'instanceBytes', 'geometryBytes', 'uploadBytes']) {
    const values = rows.map(t => t[key]);
    totals[key] = { min: Math.min(...values), max: Math.max(...values),
      sum: values.reduce((a, b) => a + b, 0), pair: benchmark[key] + largestOther[key] };
  }
  console.log(JSON.stringify({ worldSeed: world.seed, trees: trees.length, uniqueSeeds: seeds.size,
    uniqueSignatures: signatures.size, benchmark, largestOther, totals }, null, 2));
}

if (isMainThread) census().catch(error => { console.error(error); process.exitCode = 1; });
else parentPort.postMessage(workerData.map(measure));
