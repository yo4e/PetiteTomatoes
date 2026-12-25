// Reproduce the counts in EXPERIMENT_04.md. No browser or GPU required.
'use strict';
const assert = require('node:assert/strict');
const {readdirSync, statSync} = require('node:fs');
const {join} = require('node:path');
const {Valley, ValleyBuild, Paths, valleyRenderer, bufferLedger} = require('./valley-view.cjs');
const dir=join(__dirname,'../docs/valley');
const files=readdirSync(dir).filter(n=>/\.(html|css|js)$/.test(n));
const bytes=files.reduce((n,file)=>n+statSync(join(dir,file)).size,0);
console.log({seed:Valley.seed, fileCount:files.length, sourceBytes:bytes, groups:Valley.groups.length});
const cameraRows=[];
for(const place of ['start','tree']){
  const ledger=bufferLedger(),view=valleyRenderer(ledger.gl);
  const cam=Paths[place];
  for(const [i,mode] of ['box','ball','skin','world'].entries()){
    view.reset(cam,i);
    view.draw(cam,i,i===3);
    const {total,bytes,tri}=view.stats();
    assert.equal(bytes,ledger.bytes());
    cameraRows.push({place,mode,total,geometryBytes:bytes,triangles:tri});
  }
}
console.table(cameraRows);
const rows=[];
for(const g of [Valley.hero, Valley.sign, Valley.gate]){
  for(let l=0;l<3;l++){
    const q=ValleyBuild.make(g,l,true);
    rows.push({object:g.kind,pitchCm:100*g.s/2**l,cells:q.count,check:q.check,
      packedXYZ:q.count*3,meshBytes:q.bytes});
  }
}
console.table(rows);
