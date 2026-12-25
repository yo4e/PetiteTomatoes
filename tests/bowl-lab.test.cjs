'use strict';
// Run the model code embedded in each standalone comparison, without the UI.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Script } = require('node:vm');
const seed = 20261224;
const size = m => m.data.byteLength + m.faces.byteLength;

function load(name) {
  const html = fs.readFileSync(path.join(__dirname, '../docs/bowl-lab', name + '.html'), 'utf8');
  const src = html.split('<script>')[1].split('</script>')[0];
  new Script(src, {filename: name + '.html'});
  const end = src.indexOf(name === 'balls' ? 'function project(' : 'globalThis.BowlShaders');
  assert.ok(end > 0);
  const scope = {};
  const six = Function('globalThis', 'BowlModel', src.slice(0, end) +
    (name === 'balls' ? '\nreturn six;' : ''))(scope, (...args) => scope.BowlModel(...args));
  const body = scope.BowlModel(seed);
  const levels = [0,1,2].map(i => scope.BowlModel(seed, i, body.heights));
  const bytes = Buffer.byteLength(html);
  if (!six) assert.equal(Number(src.match(/htmlBytes=(\d+)/)[1]), bytes);
  return {body, levels, bytes, six};
}
const mesh = load('mesh'), direct = load('direct'), inspector = load('balls');

test('All three views use the same fruit, five offsets, anchors and three calyx levels', () => {
  for (const view of [mesh, inspector]) {
    for (const k of ['fruit', 'lobes', 'anchors']) assert.deepEqual(view.body[k], direct.body[k]);
    for (const [i, level] of view.levels.entries()) {
      for (const k of ['faces', 'data']) assert.deepEqual(level[k], direct.levels[i][k]);
    }
  }
  assert.deepEqual(direct.levels.map(m => m.faces.length/3), [336,588,924]);
});

test('Submitted triangles and byte counts for four fruits, including shared geometry', t => {
  for (const [name, view, copies, peelBytes, tris, totals] of [
    ['mesh', mesh, 128, 3368, 23850, [384274,389566,396622]],
    ['direct', direct, 4, 92, 7474, [382738,388030,395086]]
  ]) {
    const {body, levels, bytes} = view;
    const peel = vertex => body.data[10*vertex+6] === 2;
    const indices = body.faces.filter(peel).length;
    const vertices = body.data.filter((_,i) => i%10 === 0 && peel(i/10)).length;
    assert.equal(20*vertices + 2*indices, peelBytes);
    const submitted = (body.faces.length+95*body.arc+(copies-1)*indices+levels[2].faces.length)/3;
    assert.equal(submitted, tris);
    const measured = levels.map(m => bytes+size(body)+size(m)+18724+1024+384*384*2);
    assert.deepEqual(measured, totals);
    t.diagnostic(name+' HTML '+bytes+' B, near '+submitted+' triangles, '+measured.join(' / ')+' B');
  }
});

test('A support volume can sit inside the central support and still move the skin', t => {
  const threshold = (1-1/1.61**2)**3;
  for (let i=0; i<4; ++i) {
    const [base,...others] = inspector.six(i);
    assert.equal(others.length,5);
    for (const b of others) {
      const end = Math.hypot(...b.point)+b.r;
      assert.ok(end > 1 && end < base.r);
      assert.ok(b.w < threshold);
    }
  }
  const [a,b] = inspector.six(0), d = Math.hypot(...b.point);
  const field = (s,r) => s.w*Math.max(0,1-(r/s.r)**2)**3;
  let lo=1, hi=1.2;
  for (let j=0;j<40;j++) {
    const r=(lo+hi)/2;
    if (field(a,r)+field(b,r-d)>threshold) lo=r;
    else hi=r;
  }
  assert.ok(Math.abs(lo-1.049701)<1e-6);
  t.diagnostic('Left fruit, core + shoulder A along its axis, radius '+lo.toFixed(6));
});
