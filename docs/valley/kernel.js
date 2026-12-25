// The only source of density is this list of cell-sized balls.
const Kernel=(()=>{
  function balls(vox,s){
    const out=new Float32Array(vox.length/3*4);
    for(let j=0,k=0;j<vox.length;j+=3){
      out[k++]=(vox[j]+.5)*s; out[k++]=(vox[j+1]+.5)*s;
      out[k++]=(vox[j+2]+.5)*s; out[k++]=.5*s;
    }
    return out;
  }
  // A sphere of radius r contributes ((R²-d²)/(R²-r²))³ for d<R.
  // The level set at 1 passes through its surface when isolated.
  // R=3.10r makes tangent spheres meet and softens dimples in sheets.
  const stencils=new Map();
  function stencil(n,R){
    const key=n+100*R;
    if(stencils.has(key))return stencils.get(key);
    const shift=n%2?0:.5, R2=R**2, h=Math.ceil(n*R), a=[];
    for(let z=-h;z<=h;z++)for(let y=-h;y<=h;y++)for(let x=-h;x<=h;x++){
      const u=(x+shift)/n,v=(y+shift)/n,w=(z+shift)/n;
      const q=(R2-u*u-v*v-w*w)/(R2-.25);
      if(q<=0)continue;
      const g=6*q*q/(R2-.25);
      a.push(x,y,z,q*q*q,g*u,g*v,g*w);
    }
    stencils.set(key,a);return a;
  }
  // Input contract: centers (integer+.5)*s, common radius s/2. All lattice
  // translations use the same stencil, including across negative coordinates.
  function skin(b,s,res=3,R=1.55){
    if(!b.length)return {v:new Float32Array(0),i:new Uint32Array(0)};
    const n=res,rad=b[3],unit=2*rad, h=Math.ceil(R*n)+1,step=unit/n;
    let ax=Infinity,ay=ax,az=ax,bx=-ax,by=bx,bz=bx;
    for(let j=0;j<b.length;j+=4){
      const x=b[j],y=b[j+1],z=b[j+2];
      ax=Math.min(ax,x);ay=Math.min(ay,y);az=Math.min(az,z);
      bx=Math.max(bx,x);by=Math.max(by,y);bz=Math.max(bz,z);
    }
    const X=Math.round((bx-ax)/s)*n+2*h+1,Y=Math.round((by-ay)/s)*n+2*h+1,Z=Math.round((bz-az)/s)*n+2*h+1;
    const XY=X*Y,M=XY*Z,field=new Float32Array(4*M);
    const src=stencil(n,R),stamp=new Float32Array(src.length/7*5);
    for(let j=0,k=0;j<src.length;j+=7){
      stamp[k++]=4*(src[j]+src[j+1]*X+src[j+2]*XY);
      for(let l=3;l<7;l++)stamp[k++]=src[j+l];
    }
    for(let j=0;j<b.length;j+=4){
      const x=Math.round((b[j]-ax)/s)*n+h,y=Math.round((b[j+1]-ay)/s)*n+h,z=Math.round((b[j+2]-az)/s)*n+h;
      const start=4*(x+X*y+XY*z);
      for(let k=0;k<stamp.length;k+=5){
        const p=start+stamp[k];
        field[p]+=stamp[k+1];field[p+1]+=stamp[k+2];
        field[p+2]+=stamp[k+3];field[p+3]+=stamp[k+4];
      }
    }
    // Dual surface net. Record each sign change once; each crossed edge
    // creates exactly one oriented quad and votes for its four vertices.
    const mask=new Uint8Array(M),ids=new Int32Array(M);
    let vc=0;
    let count=0;
    for(let k=0;k<M-XY;k++){
      const a=k*4,c=field[a]>=1;
      let t=0;
      if((field[a+4]>=1)!==c){count++;t|=1}
      if((field[a+4*X]>=1)!==c){count++;t|=2}
      if((field[a+4*XY]>=1)!==c){count++;t|=4}
      mask[k]=t;
      // If the only two inside (or outside) cube corners are diagonally
      // opposite, a single dual vertex pinches two unrelated branches.
      // Compare signs relative to corner 000. Pair each bit in t
      // (100,010,001) with its diagonal counterpart (011,101,110).
      if(t===1 || t===2 || t===4 || t===7){
        const opposite=((field[a+4*(X+1)]>=1)!==c?4:0)
          |((field[a+4*(XY+1)]>=1)!==c?2:0)
          |((field[a+4*(XY+X)]>=1)!==c?1:0)
          |((field[a+4*(XY+X+1)]>=1)!==c?8:0);
        if(t===7 ? opposite===7 : opposite===t){
          // Reserve two vertices. The negative id marks a split, the
          // second high bit records whether the paired corners are inside.
          ids[k]=0x80000000 | ((t===7)===c ? 0x40000000:0) | (vc+1);
          vc+=2;
        }
      }
    }
    const i=new Uint32Array(count*6);
    // Each active cube touches at least three crossing edges.
    const max=Math.ceil(count*4/3);
    const acc=new Float32Array(max*8);
    let ic=0;
    function vote(cell,start,axis,sign,x,y,z,gx,gy,gz){
      let id=ids[cell]||(ids[cell]=++vc);
      if(id<0){
        // The two corners differ along x. For a y/z edge the x index
        // follows from its base, for an x edge use the inside/outside test.
        const right=axis ? (start-cell)%X : Number(sign!==!!(id&0x40000000));
        id=(id&0x3fffffff)+right;
      }
      const k=(id-1)*8;
      acc[k]+=x;acc[k+1]+=y;acc[k+2]+=z;
      acc[k+3]+=gx;acc[k+4]+=gy;acc[k+5]+=gz;
      acc[k+6]+=x*gx+y*gy+z*gz;acc[k+7]++;
      return id-1;
    }
    function quad(k,axis,ds,u,v,x,y,z){
      const a=k*4,b=a+ds*4,d0=field[a]-1,d1=field[b]-1,delta=d1-d0;
      // Cubic Hermite correction to linear root, using the analytic gradient.
      const t=-d0/delta,r=1-t;
      const dt=t*r*((-field[a+1+axis]/n-delta)*r+(delta+field[b+1+axis]/n)*t);
      const f=Math.max(.0001,Math.min(.9999,t-dt/delta)),g=1-f;
      const dx=g*field[a+1]+f*field[b+1],dy=g*field[a+2]+f*field[b+2],dz=g*field[a+3]+f*field[b+3];
      const scale=1/Math.sqrt(dx*dx+dy*dy+dz*dz+1e-20),gx=dx*scale,gy=dy*scale,gz=dz*scale;
      if(axis===0)x+=f;else if(axis===1)y+=f;else z+=f;
      if(d0<0){const t=u;u=v;v=t}
      const p=vote(k,k,axis,d0>=0,x,y,z,gx,gy,gz),q=vote(k-u,k,axis,d0>=0,x,y,z,gx,gy,gz);
      const l=vote(k-u-v,k,axis,d0>=0,x,y,z,gx,gy,gz),m=vote(k-v,k,axis,d0>=0,x,y,z,gx,gy,gz);
      i[ic++]=p;i[ic++]=q;i[ic++]=l;i[ic++]=p;i[ic++]=l;i[ic++]=m;
    }
    for(let k=0;k<M-XY;k++){
      const t=mask[k];if(!t)continue;
      const z=(k/XY)|0,y=((k-z*XY)/X)|0,x=k-z*XY-y*X;
      if(t&1)quad(k,0,1,X,XY,x,y,z);
      if(t&2)quad(k,1,X,XY,1,x,y,z);
      if(t&4)quad(k,2,XY,1,X,x,y,z);
    }
    // Keep dual vertices inside their own cubes even at sharp bends.
    function fix(x,d){
      const u=Math.floor(x);
      return u+Math.min(.98,Math.max(.02,x-u+d));
    }
    const v=new Float32Array(vc*7),off=(n%2?0:.5)-h;
    for(let j=0,k=0;j<vc*8;j+=8){
      const w=1/acc[j+7],x=acc[j]*w,y=acc[j+1]*w,z=acc[j+2]*w;
      const nx=acc[j+3],ny=acc[j+4],nz=acc[j+5],l=1/Math.sqrt(nx*nx+ny*ny+nz*nz+1e-20);
      // A bounded curvature correction keeps thin branches from shrinking.
      const d=Math.max(-.21,Math.min(.21,(acc[j+6]-x*nx-y*ny-z*nz)*l*.45));
      v[k++]=ax+(fix(x,nx*l*d)+off)*step;v[k++]=ay+(fix(y,ny*l*d)+off)*step;v[k++]=az+(fix(z,nz*l*d)+off)*step;
      v[k++]=nx*l;v[k++]=ny*l;v[k++]=nz*l;
      v[k++]=1+Math.max(-.33,Math.min(0,d*1.2));
    }
    return {v,i};
  }
  return {balls,skin};
})();
