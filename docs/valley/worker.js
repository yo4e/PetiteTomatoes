'use strict';
importScripts('kernel.js','world.js','build.js');
onmessage=({data})=>{
  const model=ValleyBuild.make(Valley.groups[data.id],data.l,data.smooth);
  postMessage(model,model.parts.flatMap(p=>p.b?[p.b.buffer]:[p.vertices.buffer,p.indices.buffer]))
};
