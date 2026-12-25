'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {Script} = require('node:vm');
const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
require('../experiments/03b/union.test.cjs');

test('The standalone 03B page embeds the library and both example recipes', () => {
  const src = read('docs/bowl-lab/union.html').match(/<script>([\s\S]*?)<\/script>/)[1];
  new Script(src, {filename: 'union.html'});
  assert.ok(src.includes(read('experiments/03b/petite-union.js')), 'petite-union.js');
  for (const name of ['tomato', 'untitled']) {
    const recipe = JSON.parse(read(`experiments/03b/examples/${name}.json`));
    assert.ok(src.includes(`const ${name}=${JSON.stringify(recipe)};`), name);
  }
});

test('The gallery links directly to the 03B experiment', () => {
  assert.ok(/<a\b[^>]*\shref=["']bowl-lab\/union\.html["']/.test(read('docs/index.html')));
});
