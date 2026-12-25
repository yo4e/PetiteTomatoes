'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');

// Run the same classic scripts as the page, without starting the DOM viewer.
const source = ['kernel','world','build','material','renderer','walk']
  .map(name => readFileSync(join(__dirname, '../docs/valley', name + '.js'), 'utf8')).join('\n');
const {Valley, ValleyBuild, Paths, valleyRenderer} = Function(source +
  '\nreturn {Valley, ValleyBuild, Paths, valleyRenderer}')();

// Account for live geometry only. No shader execution or timing assumptions.
function bufferLedger() {
  const live = new Map(), bound = new Map();
  const gl = new Proxy({
    canvas:{width:1320,height:854}, ARRAY_BUFFER:1, ELEMENT_ARRAY_BUFFER:2, FRAMEBUFFER_COMPLETE:3,
    checkFramebufferStatus:() => 3, getProgramParameter:() => true, getShaderParameter:() => true,
    createBuffer() { const id = {}; live.set(id, 0); return id; },
    bindBuffer(target, id) { assert.ok(live.has(id)); bound.set(target, id); },
    bufferData(target, data) { live.set(bound.get(target), data.byteLength); },
    deleteBuffer(id) { assert.ok(live.delete(id), 'buffer released twice'); }
  }, {
    get(obj, key) { return obj[key] ?? (/^[A-Z]/.test(key) ? 0 : () => {}); }
  });
  return {gl, live, bytes:() => [...live.values()].reduce((a,b) => a+b, 0)};
}

module.exports = {Valley, ValleyBuild, Paths, valleyRenderer, bufferLedger};
