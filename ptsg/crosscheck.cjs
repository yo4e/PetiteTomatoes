// Optional independent replay. No browser or third-party packages.
'use strict';
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const path = require('node:path');
const {build} = require('./tomato.cjs');

const specimens = [
  {seed:20261224}, {seed:265}, {seed:0}, {seed:4294967295},
  {seed:20261224,cell:[-4,8],id:'second-fruit'}
];
const route = [0,2,4,63,64,255,256,192,191,48,47,3,2,512,0];
const expected = 'none group far far mid mid near near mid mid far far group near none'.split(' ');
let cases = 0, vertices = 0, triangles = 0, maxError = 0;
for (const specimen of specimens) for (const variant of ['A','B']) {
  const inputs = route.map((pixels,i) => ({
    ...specimen, variant, pixels, previous: i ? expected[i-1] : 'none'
  }));
  const run = spawnSync('python3',[path.join(__dirname,'independent.py')],{
    input: JSON.stringify(inputs), encoding:'utf8', maxBuffer: 8*1024*1024
  });
  if (run.error) throw run.error;
  assert.equal(run.status,0,run.stderr);
  const reference = JSON.parse(run.stdout);
  assert.equal(reference.length,inputs.length);
  for (const [i,input] of inputs.entries()) {
    const {plan,data,faces} = build(input);
    const other = reference[i];
    const label = JSON.stringify(input);
    assert.equal(plan.level,expected[i],label);
    assert.equal(other.level,expected[i],label);
    assert.equal(plan.vertices,other.vertices.length,label);
    assert.equal(plan.triangles,other.faces.length,label);
    for (const [v,xyz] of other.vertices.entries()) {
      assert.equal(xyz.length,3,label);
      for (let k=0;k<3;k++) {
        const error = Math.abs(data[3*v+k]-xyz[k]);
        if (!(error <= 1e-6)) assert.fail(label+' vertex '+v+' axis '+k);
        maxError = Math.max(maxError,error);
      }
    }
    for (const [t,face] of other.faces.entries()) {
      assert.equal(face.length,3,label);
      for(let k=0;k<3;k++) assert.equal(faces[3*t+k],face[k],label+' face '+t);
    }
    cases++;
    vertices += plan.vertices;
    triangles += plan.triangles;
  }
}
console.log({cases,vertices,triangles,maxError});
