'use strict';
// From this directory: node --test union.test.cjs (no dependencies).
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {compile, glsl} = require('./petite-union.js');
const tomato = require('./examples/tomato.json');
const untitled = require('./examples/untitled.json');
const close = (a,b,eps=1e-11) => assert.ok(Math.abs(a-b)<=eps, a+' != '+b);

test('One sphere keeps its radius. Two reduce to the polynomial smooth minimum.', () => {
  const a = [2,4,-1,.8], b = [3,4,-1,.6];
  for (const k of [0,.12,.4]) {
    const one = compile({balls:[a],k}), two = compile({balls:[a,b],k});
    for (let i=0; i<=100; i++) {
      const x = 1+i*.04, u = Math.abs(x-2)-a[3], v = Math.abs(x-3)-b[3];
      close(one.distance(x,4,-1),u);
      close(two.distance(x,4,-1),Math.min(u,v)-(k ? Math.max(0,k-Math.abs(u-v))**2/(4*k) : 0));
    }
  }
});

test('Names, translations and the order of the input spheres do not affect the local field', () => {
  for (const spec of [tomato,untitled]) {
    const a = compile(spec);
    const b = compile({...spec,name:'arbitrary',balls:spec.balls.slice().reverse()});
    const c = compile({k:spec.k,balls:spec.balls.map(([x,y,z,r])=>[x+3,y-7,z+2,r])});
    for (let j=0;j<300;j++) {
      const x=Math.cos(j*.8), y=Math.sin(j*.9), z=j/150-1;
      close(a.distance(x,y,z),b.distance(x,y,z));
      close(a.distance(x,y,z),c.distance(x+3,y-7,z+2));
    }
  }
});

test('Every tomato sphere contributes to the exterior (512 sampled directions)', t => {
  const {balls,k}=tomato;
  assert.equal(balls.length,10);
  for (const [x,y,z,r] of balls) {
    const offset=Math.hypot(x,y,z);
    assert.ok(offset>0 && offset<r);
  }
  // Only this fixture encloses the origin in every sphere. Approach from outside.
  const rays = Array.from({length:512},(_,i)=>{
    const y=1-(2*i+1)/512, a=i*Math.PI*(3-Math.sqrt(5)), h=Math.sqrt(1-y*y);
    const dir=[h*Math.cos(a),y,h*Math.sin(a)];
    return [dir.map(x=>-3*x),dir];
  });
  const depths = shape => rays.map(([o,d])=>shape.trace(o,d,{epsilon:1e-9}).t);
  const full=depths(compile(tomato));
  const changes=balls.map((_,i)=>{
    const less=depths(compile({k,balls:balls.filter((_,j)=>j!==i)}));
    return Math.max(...less.map((v,j)=>v-full[j]));
  });
  assert.ok(changes.every(d=>d>1e-5));
  t.diagnostic('Max inward motion after omitting each sphere (model units), min to max: '+
    Math.min(...changes).toFixed(6)+' to '+Math.max(...changes).toFixed(6));
});

test('The unnamed shape lets the central +Z ray through but blocks a nearby ray', () => {
  const shape=compile(untitled);
  assert.equal(shape.trace([0,0,-2],[0,0,1]),null);
  const hit=shape.trace([-.57,.03,-2],[0,0,1]);
  assert.ok(hit && hit.t<2);
  close(shape.distance(...hit.point),0,2e-5);
});

test('One connected arch has four crossings on the same line', () => {
  const balls=[[-1,0],[-1,1],[0,1],[1,1],[1,0]].map(([x,y])=>[x,y,0,.6]);
  const arch=compile({k:.15,balls});
  const inside=x=>arch.distance(x,0,0)<0;
  let crossings=0;
  for (let i=-200;i<200;i++) if (inside(i/100)!==inside((i+1)/100)) crossings++;
  assert.equal(crossings,4);
});

test('An isolated sphere is still present and the nearest hit depends on the ray', () => {
  const shape=compile({k:.25,balls:[[6,2,0,1],[-4,2,0,1]]});
  close(shape.trace([-8,2,0],[2,0,0]).point[0],-5);
  close(shape.trace([8,2,0],[-1,0,0]).point[0],7);
  assert.equal(shape.trace([0,2,-3],[0,0,1]),null);
});

test('Invalid shapes, zero direction and invalid shader capacities are rejected', () => {
  for (const balls of [[],[[1,2,3]],[[0,0,0,0]],[[0,0,Infinity,1]],[[NaN,1,2,3]],[[0,,0,1]]])
    assert.throws(()=>compile({balls}),TypeError);
  for (const k of [-1,NaN,Infinity]) assert.throws(()=>compile({...tomato,k}),TypeError);
  assert.throws(()=>compile(tomato).trace([0,0,2],[0,0,0]),RangeError);
  assert.throws(()=>compile(tomato).trace([0,0,2],[0,1]),RangeError);
  assert.throws(()=>compile(tomato).trace([0,0,2],[0,1,0],{epsilon:0}),RangeError);
  assert.throws(()=>glsl(0),RangeError);
});

test('Changing k alone fills the central cross section of the second sample', () => {
  const filled=compile({...untitled,k:.8});
  const hit=filled.trace([0,0,2],[0,0,-1]);
  assert.ok(hit);
  // A 0.01 grid over the central disk, including the rim of each touching
  // cell. The field is 1-Lipschitz, so a 0.01 interior margin covers gaps.
  for(let i=-51;i<=51;i++)for(let j=-51;j<=51;j++){
    if(i*i+j*j<=51*51)assert.ok(filled.distance(i*.01,j*.01,0)<-.01);
  }
});

test('A near-tangent miss does not hide a second sphere in a hard union',()=>{
  const s=compile({k:0,balls:[[1.0000001,0,0,1],[0,0,-2,.5]]});
  close(s.trace([0,0,3],[0,0,-1],{steps:1}).t,4.5);
  close(s.trace([0,0,-2],[0,0,1]).t,0);
  assert.equal(s.trace([0,0,-3],[0,0,-1]),null);
});
