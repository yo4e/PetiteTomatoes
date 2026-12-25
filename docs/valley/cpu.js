// Canvas 2D fallback. The camera, occupied cells, balls and surface meshes
// are identical to the WebGL version. Only rasterisation and lighting differ.
function valleySoftware(canvas){
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw Error('Canvas 2D を利用できません。');
  const V=Valley,models=[],tiles=new Map(),{abs,max,min,floor,sqrt}=Math;
  let W=0,H=0,image,pixels,zbuf,ids,nx,ny,nz,tmp=new Float32Array(0);
  let previous=-1,calls,tri;
  const [noise,shadowGround]=ValleyArt.textures(V.groups);
  // The fallback approximates sunlight by projected coarse cells.
  const S=640,shade=new Float32Array(S*S);
  for(const g of V.groups){
    if(g.kind==='ridge'||g.kind==='soil')continue;
    const {parts,at,s}=V.cells(g,0);
    for(const part of parts){
      const balls=Kernel.balls(part.vox,s);
      for(let k=0;k<balls.length;k+=4){
        const h=balls[k+1],r=s*.7*S/48;
        const x=(at[0]+balls[k]+.91*h+24)*S/48,z=(at[2]+balls[k+2]-.41*h+24)*S/48;
        for(let j=max(0,floor(z-r));j<=min(z+r,S-1);j++)for(let i=max(0,floor(x-r));i<=min(x+r,S-1);i++){
          if((j-z)**2+(i-x)**2<=r*r)shade[j*S+i]=max(shade[j*S+i],h);
        }
      }
    }
  }
  function install(q){
    const id=q.id,g=V.groups[id],old=models[id];
    if(g.kind==='soil'){
      if(old&&--old.tile.users===0)tiles.delete(old.l);
      const tile=tiles.get(q.l)||{parts:q.parts,users:0};
      tile.users++;tiles.set(q.l,tile);q.parts=tile.parts;q.tile=tile
    }
    models[id]=q;return q
  }
  function build(id,l,stage){
    const g=V.groups[id];
    if(g.kind==='soil'&&tiles.has(l)){
      const src=models.find(m=>m&&m.tile&&m.l===l);
      if(src)return install({...src,id,at:[g.x,0,g.z],ms:0})
    }
    return install(ValleyBuild.make(g,l,stage>=2))
  }
  function reset(cam,stage,select){
    const next=Number(stage>=2);
    if(previous===next)return;
    const levels=V.groups.map(g=>select?select(g):V.level(g,cam.x,cam.z,models[g.id]?.l));
    models.length=0;tiles.clear();previous=next;
    for(const g of V.groups)build(g.id,levels[g.id],stage)
  }
  // A compact depth/normal/material buffer, with inverse-depth comparison.
  function resize(){
    W=canvas.width;H=canvas.height;image=ctx.createImageData(W,H);
    pixels=new Uint32Array(image.data.buffer);
    zbuf=new Float32Array(W*H);ids=new Uint8Array(W*H);
    nx=new Float32Array(W*H);ny=new Float32Array(W*H);nz=new Float32Array(W*H)
  }
  let fx,fy,fz,ux,uy,uz,rx,rz,F,X,Y,Z;
  const screen=(i,x,y,z)=>{
    const d=x*fx+y*fy+z*fz,b=1/max(.025,d);
    tmp[i]=W*.5+F*b*(x*rx+z*rz);tmp[i+1]=H*.5-F*b*(x*ux+y*uy+z*uz);
    tmp[i+2]=d>.025?b:0
  };
  // CCW in space. Screen coordinates have a downwards Y axis.
  function triangle(a,b,c,m,xn,yn,zn,flat){
    const ax=tmp[a],ay=tmp[a+1],bx=tmp[b],by=tmp[b+1],cx=tmp[c],cy=tmp[c+1];
    const ex=bx-ax,ey=by-ay,dx=cx-ax,dy=cy-ay;
    const area=dx*ey-dy*ex;
    if(max(ax,bx,cx)<0||min(ax,bx,cx)>=W||max(ay,by,cy)<0||min(ay,by,cy)>=H)return;
    if(area<=.0001||(!tmp[a+2]&&!tmp[b+2]&&!tmp[c+2]))return;
    const left=max(0,Math.ceil(min(ax,bx,cx))),right=min(W-1,max(ax,bx,cx)|0);
    const top=max(0,Math.ceil(min(ay,by,cy))),bottom=min(H-1,max(ay,by,cy)|0);
    if(left>right||top>bottom)return;
    const da=tmp[a+2],db=tmp[b+2]-da,dc=tmp[c+2]-da;
    const du=-dy/area,dv=ey/area;
    for(let y=top;y<=bottom;y++){
      let u=((y-ay)*dx-(left-ax)*dy)/area,v=((left-ax)*ey-(y-ay)*ex)/area;
      let i=y*W+left;
      for(let x=left;x<=right;x++,i++,u+=du,v+=dv){
        if(u<-.00001||v<-.00001||u+v>1.00001)continue;
        const d=da+db*u+dc*v;
        if(d<=zbuf[i])continue;
        zbuf[i]=d;ids[i]=m;
        if(flat){nx[i]=xn;ny[i]=yn;nz[i]=zn}
        else{
          const w=1-u-v;
          nx[i]=tmp[a+3]*w+tmp[b+3]*u+tmp[c+3]*v;
          ny[i]=tmp[a+4]*w+tmp[b+4]*u+tmp[c+4]*v;
          nz[i]=tmp[a+5]*w+tmp[b+5]*u+tmp[c+5]*v
        }
      }
    }
  }
  function mesh(p,x,y,z){
    const v=p.vertices,i=p.indices,m=p.m;
    if(tmp.length<v.length)tmp=new Float32Array(v.length+128);
    for(let j=0;j<v.length;j+=7){
      screen(j,v[j]/512+x,v[j+1]/512+y,v[j+2]/512+z);
      tmp[j+3]=v[j+3]/32767;tmp[j+4]=v[j+4]/32767;tmp[j+5]=v[j+5]/32767
    }
    for(let k=0;k<i.length;k+=3)triangle(i[k]*7,i[k+1]*7,i[k+2]*7,m,0,0,0,false);
    tri+=i.length/3
  }
  const faces=[[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]];
  function box(x,y,z,r,m){
    if(tmp.length<56)tmp=new Float32Array(56);
    for(let k=0;k<8;k++)screen(k*7,x+(k&1?r:-r),y+(k&2?r:-r),z+(k&4?r:-r));
    for(let f=0;f<6;f++){
      const s=f&1?1:-1;
      if((f<2?x:f<4?y:z)*s>-r)continue;
      const a=faces[f],u=f<2?s:0,v=f>=2&&f<4?s:0,w=f>=4?s:0;
      triangle(a[0]*7,a[1]*7,a[2]*7,m,u,v,w,true);
      triangle(a[0]*7,a[2]*7,a[3]*7,m,u,v,w,true)
    }
    tri+=12
  }
  function sphere(x,y,z,r,m,depth){
    if(depth<.01)return;
    const u=x*rx+z*rz,v=x*ux+y*uy+z*uz;
    if(abs(v)*F>depth*H*.5+r*(F+H*.5))return;
    const a=W*.5+u*F/depth,b=H*.5-v*F/depth;
    const R=max(.7,F*r*(1+max(abs(u),abs(v))/depth)/max(.01,depth-r));
    const l=max(0,Math.ceil(a-R)),e=min(W-1,floor(a+R)),t=max(0,Math.ceil(b-R)),o=min(H-1,floor(b+R));
    const q=x*x+y*y+z*z-r*r;
    for(let j=t;j<=o;j++){
      const ty=(H*.5-j)/F;
      let k=j*W+l;
      for(let i=l;i<=e;i++,k++){
        const tx=(i-W*.5)/F,d=1+tx*tx+ty*ty,f=depth+tx*u+ty*v,h=f*f-d*q;
        if(h<0)continue;
        const p=(f-sqrt(h))/d;
        if(p<.075||1/p<=zbuf[k])continue;
        zbuf[k]=1/p;ids[k]=m;
        nx[k]=((fx+tx*rx+ty*ux)*p-x)/r;ny[k]=((fy+ty*uy)*p-y)/r;nz[k]=((fz+tx*rz+ty*uz)*p-z)/r
      }
    }
  }
  const clamp=x=>min(1,max(0,x));
  const byte=x=>max(0,min(255,x))|0;
  const rgb=(r,g,b)=>0xff000000|byte(r)|(byte(g)<<8)|(byte(b)<<16);
  const sample=(x,y,c)=>noise[4*((x&255)+256*(y&255))+c]/255;
  function colorize(stage,pattern){
    const k1=V.mat.map(q=>q[0]),colors=V.mat.map(q=>q[1]);
    for(let j=0;j<H;j++){
      const ty=(H*.5-j)/F;
      const tx0=fx+ty*ux,dy=fy+ty*uy,tz0=fz+ty*uz;
      const tint=clamp(dy*1.54);
      for(let i=0,l=j*W;i<W;i++,l++){
        const tx=(i-W*.5)/F,dx=tx0+tx*rx,dz=tz0+tx*rz;
        if(zbuf[l]===0){
          const cloud=16*(sample(90*dx,98*dy+74*dz,2)-.5);
          pixels[l]=rgb(229-136*tint+cloud,240-63*tint+cloud,220-8*tint+cloud);continue
        }
        const dist=1/zbuf[l],x=X+dist*dx,y=Y+dist*dy,z=Z+dist*dz;
        const a=nx[l],b=ny[l],c=nz[l],m=ids[l],kind=k1[m],base=colors[m];
        const shx=floor((x+.91*y+24)*S/48),shz=floor((z-.41*y+24)*S/48);
        const occ=(shx>=0&&shx<S&&shz>=0&&shz<S&&shade[shz*S+shx]>y+.64);
        const dot=max(0,-.64*a+.706*b+.29*c);
        const direct=occ?0:.17+.68*dot;
        let bright=1,r=base>>16,g=base>>8&255,h=base&255;
        if(pattern){
          const u=x-.63*z,v=y+.78*z;
          const fine=sample(u*60,v*60,2),coarse=sample(u*12,v*12,2);
          if(kind===0){
            const e=abs(x-V.route(z))+(fine-.5)*.67;
            const s=clamp((1.095-e)*4);
            r=130+(coarse-.5)*138+s*95;g=182+s*6;h=63+s*64;
            const index=4*(((x+24)*256/48|0)+256*((z+24)*256/48|0));
            bright*=(.84+.31*fine)*(1-.0023*(shadowGround[index]||0))
          }else if(kind===1)bright*=.71+sample(u*178+fine*13,y*26,2)*.56;
          else if(kind===2||kind===4)bright*=.6+.36*coarse+.33*fine+.17*b;
          else if(kind===3)bright*=.84+.3*fine;
          else if(kind===6)bright*=.91+.19*Math.sin(y*45+7*fine);
          bright+=.093*(sample(u*104,v*104,3)-.5)
        }else if(stage===2){r=95+r*.25;g=141+g*.25;h=130+h*.25}
        const mist=1-Math.exp(-.00148*max(0,dist-5)**2*(1+tx*tx+ty*ty));
        let spec=kind===5?44:kind===6?31:0;
        if(stage===1){
          const nd=clamp(-(a*dx+b*dy+c*dz)/sqrt(1+tx*tx+ty*ty));
          bright*=.47+.53*sqrt(nd);const t=clamp(.87*nd+.27*dot),p=t*t*t*t,p2=p*p;spec+=104*p2*p2*p*t
        }
        const amb=.53+.214*b;
        const red=r*(amb+direct*.94)*bright+spec+(occ?12:3);
        const green=g*(amb+.016+direct*.74)*bright+spec+(occ?19:6);
        const blue=h*(amb+.12+direct*.49)*bright+spec*.76+(occ?33:10);
        pixels[l]=rgb(red+(147-red)*mist,green+(190-green)*mist,blue+(205-blue)*mist)
      }
    }
    ctx.putImageData(image,0,0)
  }
  function draw(cam,stage,paint){
    if(W!==canvas.width||H!==canvas.height)resize();
    calls=tri=0;zbuf.fill(0);
    X=cam.x;Y=cam.y;Z=cam.z;
    rx=Math.cos(cam.yaw);rz=Math.sin(cam.yaw);
    fy=Math.sin(cam.pitch);uy=Math.cos(cam.pitch);
    fx=rz*uy;fz=-rx*uy;ux=-rz*fy;uz=rx*fy;
    F=H*.5/Math.tan(cam.fov*.5);
    const tangent=W/(2*F),bound=sqrt(1+tangent*tangent);
    for(const q of models){
      const g=V.groups[q.id],x=q.at[0]-X,z=q.at[2]-Z;
      const depth=(g.x-X)*fx+(g.z-Z)*fz+((g.kind==='tree'?g.s*5:g.kind==='arch'?3:0)-Y)*fy;
      const radius=g.kind==='ridge'?28:g.kind==='rock'?5*g.s+.35:g.r+1.05;
      if(depth< -radius||abs((g.x-X)*rx+(g.z-Z)*rz)>depth*tangent+radius*bound)continue;
      for(const p of q.parts){
        calls++;
        if(!p.b){mesh(p,x,-Y,z);continue}
        const v=p.b;
        for(let k=0;k<v.length;k+=4){
          const a=x+v[k],b=v[k+1]-Y,c=z+v[k+2],r=v[k+3],d=a*fx+b*fy+c*fz;
          if(d< -2*r||abs(a*rx+c*rz)>d*tangent+2*r*bound)continue;
          if(stage===0)box(a,b,c,r,p.m);else sphere(a,b,c,r,p.m,d)
        }
      }
    }
    colorize(stage,paint)
  }
  function stats(){
    const seen=new Set();let total=0,bytes=0;
    for(const q of models){total+=q.count;if(q.tile){if(seen.has(q.l))continue;seen.add(q.l)}bytes+=q.bytes}
    return {bytes,total,tri,calls}
  }
  return {models,install,build,reset,draw,stats}
}
