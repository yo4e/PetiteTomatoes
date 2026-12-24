// PTSG 0.1 / T1. Offline geometry probe, independent of the WebGL sample.
'use strict';

const levels = ['none', 'group', 'far', 'mid', 'near'];
const layout = {far: [16,8,0], mid: [32,16,3], near: [64,48,10]};
const enter = [0,0,4,64,256], leave = [0,0,3,48,192];

function choose(pixels, previous = 'none') {
  let i = levels.indexOf(previous);
  if (i < 0 || !Number.isFinite(pixels) || pixels < 0) throw RangeError('pixels / previous');
  if (pixels === 0) return 'none';
  i = Math.max(1, i);
  while (i + 1 < levels.length && pixels >= enter[i + 1]) i++;
  while (i > 1 && pixels < leave[i]) i--;
  return levels[i];
}

function plan({seed = 20261224, cell = [0,0], id = 'left', variant, pixels, previous}) {
  const int32 = x => Number.isInteger(x) && x >= -2147483648 && x <= 2147483647;
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295 ||
      !Array.isArray(cell) || cell.length !== 2 || !int32(cell[0]) || !int32(cell[1]) ||
      typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(id) ||
      (variant !== 'A' && variant !== 'B')) throw RangeError('invalid T1 specimen');
  const key = ['PTSG/0.1','T1',seed,...cell,id].join('|');
  function U(name) {
    let h = 2166136261;
    for (const c of key + '|' + name) h = Math.imul(h ^ c.charCodeAt(0),16777619) >>> 0;
    return h / 4294967296;
  }
  const n = 5 + Math.floor(2 * U('count'));
  const profile = {
    H: .94 + .12*U('height'), B: .95 + .08*U('breadth'),
    K: .10*(U('shoulder')-.5), L: .08*(U('lean')-.5),
    D: variant === 'A' ? 0 : .045, n, phase: 2*Math.PI*U('phase')
  };
  const level = choose(pixels,previous);
  const [M,N,J] = layout[level] || [0,0,0];
  const vertices = M ? 2 + M*(N-1) + (J ? n*(3*J-2) : 0) : 0;
  const triangles = M ? 2*M*(N-1) + (J ? n*4*(J-1) : 0) : 0;
  const contribution = level === 'group' ? {key, area: Math.PI*(pixels/2)**2} : null;
  return {key,variant,level,M,N,J,vertices,triangles,bytes:12*vertices+6*triangles,
    contribution,profile,U};
}

function surface({H,B,K,L,D},theta,phi) {
  if (theta === 0) return [L,H-D,0];
  if (theta === Math.PI) return [-L,-H,0];
  const t = Math.cos(theta), r = Math.sin(theta)*(1+K*t);
  const q = Math.max(0,1-(1-t)*(1+.22*Math.cos(2*phi))/.09);
  return [L*t+r*Math.cos(phi), H*t-D*q**3, B*r*Math.sin(phi)];
}

function sepal({profile,U},j,u,v) {
  const a = profile.phase + 2*Math.PI*j/profile.n;
  const length = j === 0 ? .94 : .48+.24*U('sepal/'+j+'/length');
  const curl = j === 0 ? .33 : .05+.14*U('sepal/'+j+'/curl');
  const sweep = .50*(U('sepal/'+j+'/sweep')-.5);
  const point = surface(profile,length*u,a+sweep*u*u+.36*v*(1-u));
  point[1] += curl*u**3 + (.04+.08*(1-v*v))*u*(1-u);
  return point;
}

function build(request, availableBytes = Infinity) {
  const p = plan(request);
  // This guard only covers the two retained arrays of one specimen.
  if (!(availableBytes >= p.bytes)) throw RangeError('insufficient geometry budget');
  const data = new Float32Array(3*p.vertices), faces = new Uint16Array(3*p.triangles);
  if (!p.vertices) return {plan:p,data,faces};
  let cursor = 0, index = 0;
  function vertex(xyz) {
    data.set(xyz,3*cursor);
    return cursor++;
  }
  function join(row,next,closed) {
    for (let k=0;k<row.length-(closed ? 0 : 1);k++) {
      const l = (k+1)%row.length;
      const a = row[k], b = row[l], c = next[k], d = next[l];
      if (a !== b) { faces.set([a,b,c],index); index+=3; }
      if (c !== d) { faces.set([b,d,c],index); index+=3; }
    }
  }
  const {M,N,J,profile} = p;
  const north = vertex(surface(profile,0,0));
  let row = Array(M).fill(north);
  for (let i=1;i<=N;i++) {
    const next = i===N ? Array(M).fill(vertex(surface(profile,Math.PI,0))) :
      Array.from({length:M},(_,k)=>vertex(surface(profile,Math.PI*i/N,2*Math.PI*k/M)));
    join(row,next,true);
    row = next;
  }
  if (J) for (let j=0;j<profile.n;j++) {
    row = Array(3).fill(north);
    for (let i=1;i<=J;i++) {
      const next = i===J ? Array(3).fill(vertex(sepal(p,j,1,0))) :
        [-1,0,1].map(v=>vertex(sepal(p,j,i/J,v)));
      join(row,next,false);
      row = next;
    }
  }
  if (cursor !== p.vertices || index !== faces.length) throw Error('size mismatch');
  return {plan:p,data,faces};
}

module.exports = {choose,plan,surface,sepal,build};

if (require.main === module) {
  const args = process.argv.slice(2);
  const request = args[0] ? JSON.parse(args[0]) : {variant:'B',pixels:320};
  const {plan:p,data,faces} = build(request);
  if (args[1] === '--obj') {
    let obj = '# ' + p.key + ' ' + p.variant + ' ' + p.level + '\n';
    for (let i=0;i<data.length;i+=3) obj += 'v ' + data.subarray(i,i+3).join(' ') + '\n';
    for (let i=0;i<faces.length;i+=3) obj += 'f ' + Array.from(faces.subarray(i,i+3),x=>x+1).join(' ') + '\n';
    process.stdout.write(obj);
  } else {
    const anchors = {root:surface(p.profile,0,0),tip:sepal(p,0,1,0)};
    console.log(JSON.stringify({...p,anchors},null,2));
  }
}
