'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../docs/lake/neighbor.js');

const birch = {x: 0, z: -.1, seed: 0};
const front = {x: 0, z: -3.5, seed: 1};
const behind = {x: 0, z: 1, seed: 2};
const next = {x: 10, z: -2, seed: 3};
const world = {trees: [birch, behind, front, next], birch};
const model = {batches: [{kind: 7}, {kind: 8}], signature: 'test'};
const camera = (x = 0, z = 0, yaw = 0) => ({x, z, yaw});

function setup() {
  const calls = [], requests = [];
  let created = 0, terminated = 0;
  const worker = {
    postMessage(msg) { requests.push(msg); },
    terminate() { terminated++; }
  };
  const stream = LakeNeighbor(world, {neighbor: (...args) => calls.push(args)}, () => {
    created++;
    return worker;
  });
  return {stream, calls, requests, worker, created: () => created, terminated: () => terminated};
}

test('The observation tree is excluded and a visible neighbor is preferred', () => {
  const {stream, calls, requests, worker, created} = setup();
  stream.update(camera(30));
  assert.equal(created(), 0);
  stream.update(camera());
  assert.deepEqual(requests, [{seed: front.seed, tree: front}]);
  assert.equal(stream.report(), null);
  worker.onmessage({data: model});
  assert.equal(stream.report(), front);
  assert.deepEqual(calls, [[front, model]]);
});

test('Keep a selected tree across turns and the 3.5–4.6 m band, release once outside', () => {
  const {stream, calls, requests, worker, created} = setup();
  stream.update(camera(0, 0, Math.PI));
  assert.equal(requests[0].tree, behind);
  stream.update(camera(0, -1.6));
  worker.onmessage({data: model});
  for (let i = 0; i < 20; i++) stream.update(camera(0, -1.6, i));
  assert.equal(stream.report(), behind);
  assert.equal(requests.length, 1);
  stream.update(camera(0, -3.7));
  assert.equal(stream.report(), null);
  assert.equal(requests[1].tree, front);
  assert.equal(created(), 1);
  assert.deepEqual(calls, [[behind, model], [null, null]]);
});

test('A much closer trunk can take over inside the retention band', () => {
  const {stream, calls, requests, worker} = setup();
  stream.update(camera());
  worker.onmessage({data: model});
  stream.update(camera(0, 0, Math.PI));
  assert.deepEqual(calls.at(-1), [null, null]);
  assert.equal(requests.at(-1).tree, behind);
  worker.onmessage({data: model});
  assert.equal(stream.report(), behind);
});

test('Only the latest candidate runs after an obsolete job finishes', () => {
  const {stream, calls, requests, worker} = setup();
  stream.update(camera());
  stream.update(camera(10));
  stream.update(camera(0, 2));
  assert.equal(requests.length, 1);
  worker.onmessage({data: model});
  assert.deepEqual(requests.map(r => r.tree), [front, behind]);
  assert.equal(calls.length, 0);
  stream.update(camera(30));
  worker.onmessage({data: model});
  assert.equal(calls.length, 0);
  assert.equal(stream.report(), null);
  assert.equal(requests.length, 2);
});

test('Worker failures leave distant trees in place without retrying each frame', () => {
  let attempts = 0;
  const unavailable = LakeNeighbor(world, {neighbor: assert.fail}, () => {
    attempts++;
    throw new Error('unavailable');
  });
  unavailable.update(camera());
  unavailable.update(camera());
  assert.equal(attempts, 1);
  for (const fail of ['onerror', 'onmessageerror', 'onmessage']) {
    const {stream, calls, requests, worker, terminated} = setup();
    stream.update(camera());
    worker[fail]({data: null});
    stream.update(camera(10));
    worker.onmessage({data: model});
    assert.equal(stream.report(), null);
    assert.equal(terminated(), 1);
    assert.equal(requests.length, 1);
    assert.equal(calls.length, 0);
  }
});

test('An idle worker error also releases the active tree', () => {
  const {stream, calls, worker} = setup();
  stream.update(camera());
  worker.onmessage({data: model});
  worker.onerror();
  assert.equal(stream.report(), null);
  assert.deepEqual(calls, [[front, model], [null, null]]);
});
