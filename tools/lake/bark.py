# Petite Tomatoes • Japanese white birch bark, a 1.35 m × 2.70 m seamless paper-white tile.
# python3 -m pip install numpy scipy Pillow
# python3 bark.py
import numpy as np
from scipy import ndimage as nd
from PIL import Image
rng = np.random.default_rng(391443)
R = rng.uniform
W, H = 1024, 2048
y,x = np.indices((H,W),dtype=np.float32)

def warp(a, dx, dy):
    return nd.map_coordinates(a,(y+dy,x+dx),mode='grid-wrap',order=1)

def n(s,t=None):
    w,h = max(2,round(W/s)),max(2,round(H/(t or s)))
    return nd.zoom(rng.standard_normal((h,w),dtype=np.float32),(H/h,W/w),
                   mode='grid-wrap',order=1,grid_mode=True)*1.49

def cut(a):
    return np.clip(a,0,1)

def mix(a,b,q):
    return a*(1-q)+b*q

def behind(a,k=1):
    return np.roll(a,k,axis=0)

def blur(a,s):
    return nd.gaussian_filter(a,s,mode='wrap')

# Broken horizontal growth marks. The darker openings split into small
# lenticels with visible lips along the top and bottom of some scars.
def marks(count,scale,wide):
    dark,lip=np.zeros((2,H,W),np.float32)
    for m in range(count):
        cx,cy=rng.integers((W,H))
        r=R(.27,1.22)**1.95*scale
        h=R(.4,.75)+r*R(.009,.071)*wide
        v,u=np.mgrid[-int(h*3+6):int(h*3+6),-int(r+4):int(r+4)]
        row=(cy+v)%H
        col=(cx+u)%W
        q=u/r
        track=np.interp(q,np.linspace(-1,1,8),R(-.6,.6,8))
        d=v+track*.51*h+R(-.5,.5)*h*q
        a=1-np.abs(q)**R(.6,4.8)
        depth=h*np.maximum(0,a)**R(.2,1)
        edge=np.minimum(a*r+.4,depth-np.abs(d))
        strength=R(.38,1)
        dark[row,col]=np.maximum(dark[row,col],cut(.72+edge)*strength)
        lip[row,col]+=strength*(cut(edge+2.)-cut(edge+.5))*(.58+np.sign(d)*.42)
    return dark,lip

# The broad white layers change hue across growth fronts. A few sharp,
# stepped tears expose cinnamon cambium, with shadows under the torn rim.
f1,f2,f3,f4,f5,f6=(n(s) for s in (315,100,37,11,4,1.8))
speck=rng.standard_normal(x.shape,dtype=np.float32)
dx=8*n(58,131)+2.2*n(17,27)+.72*f5+.42*speck
dy=8*n(172,186)+1.25*n(37,68)+.45*f4+.26*f6+.13*speck
fib=warp(2.8*n(73,1.7)+2.8*n(34,4)+4*n(115,18),dx,dy)
weather=.54*f1+.48*f2+.29*f3+.23*f4+.20*f5+.23*f6+.31*n(15,70)
dirt=cut((weather-.63)*.79)
amber=cut((n(108,124)+.48*f3+.27*f4+.19*f6-1.09)*.7)
val=216+fib+3*f1+4*f2+3*f3+2*f4+2*f5+2*f6-36*dirt+3*speck
warm=5+f1*3+f3*2+dirt*9+amber*14
val-=amber*13

for s,d in [(230,194),(84,69),(48,22)]:
    # Rough, fractured edges rather than a single smooth contour.
    plate=n(s,d)+.39*n(s*.44,d*.37)+.11*n(29,19)+.029*n(9,7)
    plate=warp(plate,dx,dy)+.022*f5+.019*f6+.009*speck
    seam=cut((plate-R(.82,1.06))*16+.5)
    warm_delta=cut((n(113,135)+.57*f4-.27)*.73)
    val+=seam*(11-28*warm_delta+5*f3)
    warm+=seam*(1+warm_delta*17)
    rise=behind(seam,-1)-behind(seam)
    val+=rise*16-23*blur(cut(-rise),.72)
    fold=blur(cut(-rise),2.6)
    val-=66*behind(fold,2)
    val+=31*behind(fold,-4)

# A layer of irregular, torn flaps. Long sides follow the growth direction.
def flaps(count):
    paper,shadow=np.zeros((2,H,W),np.float32)
    for j in range(count):
        cx,cy=rng.integers((W,H))
        h=int(R(4,34))
        r=int(h*R(1.2,6.5))
        v,u=np.mgrid[-h*2:h*2,-r:r]
        l=(cy+v)%H
        k=(cx+u)%W
        q=u/r
        p=v/h
        b=.74-.36*np.abs(q)**R(.75,2.)+R(-.21,.21)*q
        top=np.interp(q,np.linspace(-1,1,12),R(-.6,.6,12))
        a=np.minimum((1-np.abs(q))*r,(b-np.abs(p+top*.43))*h)
        a+=.66*f5[l,k]+.33*f6[l,k]+.37*speck[l,k]
        opening=cut((a-2)*1.14)
        paper[l,k]=np.maximum(paper[l,k],opening*R(.47,1))
        shadow[l,k]=np.maximum(shadow[l,k],cut(a+1)*R(.64,1))
    return warp(paper,dx,dy),warp(shadow,dx,dy)
flap,rim=flaps(39)
val-=rim*(18+11*f4+12*f6)
val+=18*flap-54*cut(behind(rim,2)-rim)+28*cut(rim-behind(rim))
warm+=rim*13

for count,scale,wid,strength in [(71,66,1.24,1.12),(580,29,.91,1),(4400,8,.6,.69)]:
    scar,lip=marks(count,scale,wid)
    scar=warp(scar,dx,dy)
    lip=warp(lip,dx,dy)
    stain=blur(scar,(1.8,6.9))
    rough=cut(.68+.18*f4+.19*f5+.21*f6+.16*speck)
    deep=cut(scar*(.62+.98*rough)*strength)
    val-=stain*48+21*lip
    val+=35*behind(lip,1)
    val=mix(val,31+12*f5+11*f6+8*speck+6*f2,deep)
    warm=mix(warm,19+8*f3+2*f6,deep)+stain*11

# Cool grey worn patches contrast with the warmer thin strips.
lichen=cut((n(31)+.49*f4+.4*f5+.32*f6+.25*speck-1.84)*1.76)
val=mix(val,140+15*f4+11*f6+11*speck,lichen*.54)
warm=mix(warm,3,lichen)
warm*=cut((val-12)*.022)
rgb=np.stack([val+warm*.72-lichen*6,val,val-warm*1.18-lichen*11],axis=2)
out=Image.fromarray(np.clip(rgb,0,255).astype('uint8'))
out = out.resize((768,1536), Image.Resampling.LANCZOS)
out.save("bark.webp",quality=55,method=6)
