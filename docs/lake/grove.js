// One draw each for the trunks, branch segments and leaf sprays. Each buffer
// stores a contiguous group per root so we can omit a whole tree at once.
globalThis.BirchGrove=function(w){
  const roots=w.trees.filter(t=>t!==w.birch);
  const {PI,sin,cos,hypot}=Math;
  function template(kind,group){
    const v=[],f=[],instances=new Float32Array(roots.length*group*8);
    const quad=(i,k=2)=>f.push(i,i+1,i+k,i+k,i+1,i+k+1);
    const finish=()=>({kind,roots,group,instances,data:Float32Array.from(v),faces:Uint16Array.from(f)});
    return {v,quad,finish,instances};
  }
  const trunks=template(9,1),twigs=template(10,90),sprays=template(11,60);
  const ref=BirchForm(w.seed,w.birch);
  const rings=[-.25,0,.16,.39,.76,1.13,1.62,2.05,2.78,3.67,4.93,5.82,6.95,7.56,8.337];
  for(const [i,y] of rings.entries()){
    const [x,,z]=ref.axis(y),r=ref.radius(y);
    for(let j=0;j<=10;j++){
      const a=2*PI*j/10,c=cos(a),s=sin(a);
      if(i&&j)trunks.quad(trunks.v.length/10-12,11);
      trunks.v.push(r*c,y,r*s,c,.025,s,j/10,x,z,y*(.64+.41*y/8.38));
    }
  }
  for(let k=0;k<2;k++)for(let j=0;j<=3;j++){
    const a=2*PI*j/3;
    if(k&&j)twigs.quad(twigs.v.length/10-5,4);
    twigs.v.push(cos(a),k,sin(a),0,1,0,j/3,0,0,0);
  }
  // Cross two planes along each twig. The second view is slightly foreshortened.
  for(let k=0;k<2;k++){
    sprays.quad(sprays.v.length/10);
    for(let j=0;j<=1;j++)for(let i=0;i<=1;i++){
      const d=(i-.5)*(k?.81:1.04);
      sprays.v.push(k?0:d,j*(k?.93:1),k?d:0,0,1,0,i,j,k,.93+.11*j);
    }
  }
  let a=0,b=0;
  for(const [i,t] of roots.entries()){
    const form=BirchForm(t.seed,t),{stature,taper,lean,main,bough}=form;
    const y=t.y+.1;
    trunks.instances.set([t.x,y,t.z,taper,lean,stature,t.a/(2*PI),1],8*i);
    function segment(p,q,r,R){
      twigs.instances.set([t.x+p[0],y+p[1],t.z+p[2],r,t.x+q[0],y+q[1],t.z+q[2],R],a);
      a+=8;
    }
    function spray(p,q,j){
      const x=q[0]-p[0],h=q[1]-p[1],z=q[2]-p[2],d=hypot(x,h,z)||1;
      const u=RockRecipe.sample(t.seed,j+7000);
      const k=(.74+.21*u)/d+.66;
      sprays.instances.set([t.x+p[0],y+p[1],t.z+p[2],t.tint*(.87+.23*u),x*k,h*k+.19,z*k,u<.5?0:1],b);
      b+=8;
    }
    for(let j=0;j<30;j++){
      const {points:p,extent}=j===29?{points:main,extent:1.72}:bough(j);
      const q=p[p.length-1],r=.025*extent;
      segment(p[0],p[2],r,.74*r);
      segment(p[2],p[4],.74*r,.45*r);
      segment(p[4],q,.45*r,.002);
      spray(p[1],p[4],2*j);
      spray(p[4],q,2*j+1);
    }
  }
  return [trunks.finish(),twigs.finish(),sprays.finish()];
};
