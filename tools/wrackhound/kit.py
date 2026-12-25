# creature kit: tapered capsules melted together into one skin (numba), turned into a mesh. 1 unit = 10 cm
import numpy as np, math, sys, os, time
from numba import njit, prange
from skimage.measure import marching_cubes
def V(*a): return np.array(a,float)
class Body:
    """prims: ax ay az ar  bx by bz br  k group sign ; ellipsoids: kind=1, a=centre, b=radii, rotation rows"""
    def __init__(s): s.p=[];s.tag=[]
    def cone(s,a,b,ra,rb,k=.15,g=0,sub=False,tag=0,u0=0,u1=1): s.p.append([0,*a,ra,*b,rb,k,g,-1 if sub else 1,*([0]*9)]);s.tag.append((tag,u0,u1));return s
    def ell(s,c,r,k=.15,g=0,sub=False,rot=None,tag=0,u=0):
        R=np.eye(3) if rot is None else np.asarray(rot);s.p.append([1,*c,0,*r,0,k,g,-1 if sub else 1,*R.T.ravel()]);s.tag.append((tag,u,u));return s
    def chain(s,pts,rad,k=.12,g=0,tag=0,sub=False,u0=0,u1=1):
        n=len(pts)
        for i in range(n-1): s.cone(pts[i],pts[i+1],rad[i],rad[i+1],k,g,sub,tag,u0+(u1-u0)*i/(n-1),u0+(u1-u0)*(i+1)/(n-1))
        return s
def rot(ax=0,ay=0,az=0):
    cx,sx,cy,sy,cz,sz=math.cos(ax),math.sin(ax),math.cos(ay),math.sin(ay),math.cos(az),math.sin(az)
    return np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])@np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])
def spline(P,n):  # Catmull-Rom through P
    P=np.asarray(P,float);Q=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]);m=len(P)-1;o=[]
    for t in np.linspace(0,m,n):
        i=min(int(t),m-1);f=t-i;a,b,c,d=Q[i],Q[i+1],Q[i+2],Q[i+3];o.append(.5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f*f+(3*b-a-3*c+d)*f**3))
    return np.array(o)
@njit(fastmath=True,cache=True)
def prim(q,x,y,z):
    if q[0]==0:
        bax,bay,baz=q[5]-q[1],q[6]-q[2],q[7]-q[3];l2=bax*bax+bay*bay+baz*baz;px,py,pz=x-q[1],y-q[2],z-q[3]
        if l2<1e-12: return math.sqrt(px*px+py*py+pz*pz)-q[4]
        r1,r2=q[4],q[8];rr=r1-r2;a2=l2-rr*rr;il2=1/l2;yy=px*bax+py*bay+pz*baz;zz=yy-l2
        vx,vy,vz=px*l2-bax*yy,py*l2-bay*yy,pz*l2-baz*yy;x2=vx*vx+vy*vy+vz*vz;y2=yy*yy*l2;z2=zz*zz*l2
        k=(1 if rr>0 else -1 if rr<0 else 0)*rr*rr*x2
        if (1 if zz>0 else -1 if zz<0 else 0)*a2*z2>k: return math.sqrt(x2+z2)*il2-r2
        if (1 if yy>0 else -1 if yy<0 else 0)*a2*y2<k: return math.sqrt(x2+y2)*il2-r1
        return (math.sqrt(x2*a2*il2)+yy*rr)*il2-r1
    px,py,pz=x-q[1],y-q[2],z-q[3]
    X=q[12]*px+q[13]*py+q[14]*pz;Y=q[15]*px+q[16]*py+q[17]*pz;Z=q[18]*px+q[19]*py+q[20]*pz
    a,b,c=X/q[5],Y/q[6],Z/q[7];k0=math.sqrt(a*a+b*b+c*c);a/=q[5];b/=q[6];c/=q[7];k1=math.sqrt(a*a+b*b+c*c)
    if k1<1e-9: return -min(q[5],q[6],q[7])
    return k0*(k0-1)/k1
@njit(fastmath=True,cache=True)
def field(P,idx,n,ng,gk,x,y,z):
    tot=1e9;cur=-1;d=1e9
    # prims come sorted by group; subtractions carry the group they cut
    for j in range(n):
        q=P[idx[j]];g=int(q[10])
        if g!=cur:
            if cur>=0:
                k=gk[cur];h=max(k-abs(tot-d),0)/k;tot=min(tot,d)-h*h*k*.25
            cur=g;d=1e9
        e=prim(q,x,y,z);k=q[9]
        if q[11]>0: h=max(k-abs(d-e),0)/k;d=min(d,e)-h*h*k*.25
        else: h=max(k-abs(d+e),0)/k;d=max(d,-e)+h*h*k*.25
    if cur>=0: k=gk[cur];h=max(k-abs(tot-d),0)/k;tot=min(tot,d)-h*h*k*.25
    return tot
@njit(parallel=True,fastmath=True,cache=True)
def grid(P,ng,gk,o,st,nx,ny,nz,B,km):
    out=np.full((nx,ny,nz),1.0,np.float32);bx,by,bz=nx//B+1,ny//B+1,nz//B+1;R=st*B*.87
    for b in prange(bx*by*bz):
        i0=(b//(by*bz))*B;j0=((b//bz)%by)*B;k0=(b%bz)*B
        if i0>=nx or j0>=ny or k0>=nz: continue
        cx,cy,cz=o[0]+(i0+B/2)*st,o[1]+(j0+B/2)*st,o[2]+(k0+B/2)*st
        idx=np.empty(len(P),np.int64);n=0;dm=1e9
        ds=np.empty(len(P))
        for j in range(len(P)):
            ds[j]=prim(P[j],cx,cy,cz)
            if P[j][11]>0 and ds[j]<dm: dm=ds[j]
        if dm>R+km: continue
        for j in range(len(P)):
            if ds[j]<R*2.2+km+max(dm,0): idx[n]=j;n+=1
        for i in range(i0,min(i0+B,nx)):
            for j in range(j0,min(j0+B,ny)):
                for k in range(k0,min(k0+B,nz)): out[i,j,k]=field(P,idx,n,ng,gk,o[0]+i*st,o[1]+j*st,o[2]+k*st)
    return out
@njit(parallel=True,fastmath=True,cache=True)
def near(P,T,v):   # for each vertex: tag, u along its chain, and the side of the bone it lies on
    n=len(v);o=np.zeros((n,6),np.float32)
    for i in prange(n):
        x,y,z=v[i];b=1e9
        for j in range(len(P)):
            q=P[j]
            if q[11]<0: continue
            d=prim(q,x,y,z)
            if d<b:
                b=d;t=0.
                if q[0]==0:
                    X,Y,Z=q[5]-q[1],q[6]-q[2],q[7]-q[3];l=X*X+Y*Y+Z*Z;t=0. if l<1e-12 else min(1,max(0,((x-q[1])*X+(y-q[2])*Y+(z-q[3])*Z)/l));cx,cy,cz=q[1]+X*t,q[2]+Y*t,q[3]+Z*t
                else: cx,cy,cz=q[1],q[2],q[3]
                o[i,0]=T[j,0];o[i,1]=T[j,1]+(T[j,2]-T[j,1])*t;o[i,2]=x-cx;o[i,3]=y-cy;o[i,4]=z-cz;o[i,5]=q[10]
    return o
def mesh(B,st=.03,gk=None,pad=.3):
    """-> verts, faces, info(tag,u,dx,dy,dz,group)"""
    t0=time.time();P=np.array(B.p,float);T=np.array(B.tag,float);o=np.argsort(P[:,10],kind='stable');P=P[o];T=T[o];ng=int(P[:,10].max())+1
    GK=np.full(ng,.02);
    if gk: 
        for g,k in gk.items(): GK[g]=k
    pos=P[P[:,11]>0];lo=np.full(3,1e9);hi=-lo
    for q in pos:
        if q[0]==0: pts=[(q[1:4],q[4]),(q[5:8],q[8])]
        else: pts=[(q[1:4],max(q[5:8]))]
        for c,r in pts: lo=np.minimum(lo,c-r);hi=np.maximum(hi,c+r)
    lo-=pad;hi+=pad;n=np.ceil((hi-lo)/st).astype(int)+1
    F=grid(P,ng,GK,lo,st,*n,12,max(P[:,9].max(),GK.max()))
    v,f,_,_=marching_cubes(F,0.0);v=v*st+lo
    inf=near(P,T,v);print('mesh',n,len(v),'verts',round(time.time()-t0,1),'s',flush=True);return v.astype(np.float32),f.astype(np.int32),inf
# ---- noise on points
def hash3(i): 
    s=np.sin(i@np.array([127.1,311.7,74.7]))*43758.5453;return s-np.floor(s)
def noise(p):
    i=np.floor(p);f=p-i;f=f*f*(3-2*f);r=0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1): r=r+hash3(i+np.array([a,b,c]))*(f[:,0] if a else 1-f[:,0])*(f[:,1] if b else 1-f[:,1])*(f[:,2] if c else 1-f[:,2])
    return r
def fbm(p,o=4):
    a,s=.5,0
    for _ in range(o): s=s+a*noise(p);p=p*2.03+7.1;a*=.5
    return s
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def smooth(f,x,it=20):
    """spread a per-vertex value over the skin so parts blend instead of ending in a line"""
    n=len(x);a=np.r_[f[:,0],f[:,1],f[:,2]];b=np.r_[f[:,1],f[:,2],f[:,0]];d=np.bincount(a,minlength=n)+1e-9
    for _ in range(it): x=np.bincount(a,weights=x[b],minlength=n)/d
    return x
