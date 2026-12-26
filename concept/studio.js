// A small offline renderer on three.js: every frame draws the scene once with a jittered camera, lens and two sky lights with
// real shadow maps, and hundreds of frames are averaged. That gives soft sky light, depth of field, see-through layers and lit fog.
import * as THREE from 'three';
export { THREE };

export const NOISE = /* glsl */`
uint pcg(uint v){ uint s=v*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; }
float h11(uint n){ return float(pcg(n))*(1.0/4294967295.0); }
float h31(ivec3 p){ return float(pcg(uint(p.x)+pcg(uint(p.y)+pcg(uint(p.z)))))*(1.0/4294967295.0); }
vec3 h33(ivec3 p){ uint a=pcg(uint(p.x)+pcg(uint(p.y)+pcg(uint(p.z)))); uint b=pcg(a),c=pcg(b); return vec3(a,b,c)*(1.0/4294967295.0); }
float vn(vec3 p){ vec3 f=fract(p); ivec3 i=ivec3(floor(p)); f=f*f*f*(f*(f*6.0-15.0)+10.0);
  return mix(mix(mix(h31(i),h31(i+ivec3(1,0,0)),f.x),mix(h31(i+ivec3(0,1,0)),h31(i+ivec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+ivec3(0,0,1)),h31(i+ivec3(1,0,1)),f.x),mix(h31(i+ivec3(0,1,1)),h31(i+ivec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p,int o){ float a=0.5,s=0.0,n=0.0; for(int i=0;i<o;i++){ s+=a*vn(p); n+=a; p=mat3(0.0,1.6,1.2,-1.6,0.72,-0.96,-1.2,-0.96,1.28)*p+7.3; a*=0.5; } return s/n; }
float rid(vec3 p,int o){ float a=0.5,s=0.0,n=0.0; for(int i=0;i<o;i++){ float v=1.0-abs(2.0*vn(p)-1.0); s+=a*v*v; n+=a; p=mat3(0.0,1.6,1.2,-1.6,0.72,-0.96,-1.2,-0.96,1.28)*p+3.1; a*=0.5; } return s/n; }
vec3 voro(vec3 p){ ivec3 b=ivec3(floor(p)); vec3 f=fract(p); float d1=9.0,d2=9.0,id=0.0; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ ivec3 o=ivec3(x,y,z); vec3 r=vec3(o)+h33(b+o)-f; float d=dot(r,r); if(d<d1){d2=d1;d1=d;id=h31(b+o+91);} else if(d<d2) d2=d; } return vec3(sqrt(d1),sqrt(d2),id); }
float sat(float x){ return clamp(x,0.0,1.0); }
float ss(float a,float b,float x){ return smoothstep(a,b,x); }
float lum(vec3 c){ return dot(c,vec3(0.2126,0.7152,0.0722)); }
`;

// The sky just before sunrise. uSun: which way the sun is; uDawn 0..1: how far it has come up
export const SKY = /* glsl */`
uniform vec3 uSun; uniform float uDawn, uCloud, uStars, uSkyGain; uniform vec4 uBand;
vec3 skyBase(vec3 d){
  float y=max(d.y,0.0); vec2 h=normalize(d.xz+1e-6); float a=dot(h,normalize(uSun.xz)); float s=0.5+0.5*a; float near=pow(s,3.0);
  vec3 zen=vec3(0.0075,0.017,0.048), mid=vec3(0.017,0.041,0.092), far=vec3(0.034,0.052,0.092);
  vec3 c=mix(mid,zen,ss(0.05,0.75,y)); c=mix(c,far,exp(-y*7.0)*(1.0-near*0.7));
  c+=vec3(0.036,0.030,0.055)*near*exp(-y*4.0)*(0.7+0.6*uDawn);
  c+=vec3(0.46,0.150,0.158)*pow(s,5.0)*exp(-y*12.5)*(0.55+0.9*uDawn)*uBand.x;
  c+=vec3(1.45,0.60,0.24)*pow(s,20.0)*exp(-y*27.0)*(0.35+1.4*uDawn)*uBand.y;
  c+=vec3(2.2,1.15,0.50)*pow(s,160.0)*exp(-y*46.0)*(0.15+2.2*uDawn)*uBand.z;
  return c; }
float cloudAt(vec3 d){ float y=max(d.y,0.0)+0.055; vec2 q=d.xz/y; float e=0.0; vec3 p=vec3(q.x*0.23+1.7,q.y*0.62,3.0); vec2 sd=normalize(uSun.xz); vec2 r=vec2(dot(q,vec2(-sd.y,sd.x)),dot(q,sd)); p=vec3(r.x*0.16,r.y*0.55,2.0);
  float n=fbm(p+1.6*vec3(vn(p*0.7),vn(p*0.7+9.0),0.0),6); return ss(0.50,0.78,n)*ss(0.0,0.06,d.y)*(1.0-ss(0.45,0.9,d.y)); }
vec3 skyDir(vec3 d){
  vec3 c=skyBase(vec3(d.x,abs(d.y),d.z)); if(d.y<0.0) return c*0.6;
  if(uCloud>0.0){ float k=cloudAt(d)*uCloud; vec2 h=normalize(d.xz+1e-6); float s=0.5+0.5*dot(h,normalize(uSun.xz));
    vec3 lit=vec3(0.040,0.040,0.080)+vec3(0.62,0.20,0.22)*pow(s,4.0)*(0.35+0.9*uDawn)*exp(-d.y*3.2)+vec3(0.9,0.40,0.18)*pow(s,22.0)*exp(-d.y*8.0)*uDawn;
    c=mix(c,lit,k*0.72); }
  return c*uSkyGain; }
vec3 stars(vec3 d){ if(uStars<=0.0||d.y<0.02) return vec3(0); vec3 p=d*110.0; ivec3 i=ivec3(floor(p)); vec3 f=fract(p); vec3 r=h33(i); float on=step(0.975,r.x); float m=length(f-0.25-0.5*h33(i+17)); float b=on*pow(r.y,3.0)*exp(-m*m*60.0);
  vec2 h=normalize(d.xz+1e-6); float s=0.5+0.5*dot(h,normalize(uSun.xz)); return vec3(0.8,0.9,1.15)*b*4.0*uStars*ss(0.05,0.35,d.y)*(1.0-0.92*pow(s,3.0)*exp(-d.y*1.5)); }
`;

const COMMON = /* glsl */`
uniform vec3 uEye; uniform float uFrame, uPass; uniform vec2 uRes; uniform float uTime;
float rnd(int k){ uvec2 p=uvec2(gl_FragCoord.xy); float b=h11(pcg(p.x+pcg(p.y+pcg(uint(k)*7919u)))); float al=fract(0.7548776662*float(k+1)+0.5698402909*float((k*k)%7)); return fract(b+uFrame*fract(al+0.6180339887)); }
`;

const VERT = /* glsl */`
in vec4 aux; out vec3 vO,vW,vNg; out vec2 vUv; out vec4 vAux; out float vInst;
void main(){ vec4 p=vec4(position,1.0); vec3 n=normal; vO=position; vUv=uv; vAux=aux; vInst=0.0;
#ifdef USE_INSTANCING
  vInst=fract(sin(dot(instanceMatrix[3].xyz,vec3(12.9898,78.233,37.719)))*43758.5453); p=instanceMatrix*p; mat3 im=mat3(instanceMatrix); n=im*(n/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2])));
#endif
  vec4 w=modelMatrix*p; vW=w.xyz; vNg=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*w; }`;

const FRAG_HEAD = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube;
in vec3 vO,vW,vNg; in vec2 vUv; in vec4 vAux; in float vInst; layout(location=0) out vec4 outColor;
${NOISE}${SKY}${COMMON}
struct Surf{ vec3 alb; float rough; float f0; vec3 emit; float alpha; vec3 trans; float sigma; vec3 n; float wrap; float spec; float refl; vec3 f0c; float iso; };
vec3 V; vec3 Ng;
vec3 bump(vec3 n, float h){ vec3 dx=dFdx(vW),dy=dFdy(vW); vec3 r1=cross(dy,n),r2=cross(n,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); vec3 q=abs(det)*n-g; float l=length(q); return l>0.0?q/l:n; }
// mother-of-pearl: ivory, with rose and sea green sliding over it by angle
vec3 nacre(vec3 p, vec3 n){ float a=dot(n,V); float w=fbm(p*2.2,3); float t=a*2.3+w*2.6; vec3 rose=vec3(1.0,0.66,0.70), sea=vec3(0.58,0.95,0.82), ivory=vec3(1.0,0.93,0.82); float k=0.5+0.5*sin(t*6.2832); float j=0.5+0.5*sin(t*6.2832+2.4); return mix(mix(ivory,rose,k*0.62),sea,j*j*0.55); }
`;
const FRAG_MAIN = /* glsl */`
uniform sampler2D uSh0,uSh1,uRefl,uPrev; uniform mat4 uLm0,uLm1; uniform vec3 uLd0,uLd1,uLc0,uLc1; uniform float uLr0,uLr1,uShSoft,uShBias; uniform float uClipY;
uniform vec3 uGround, uKeyDir, uKeyCol; uniform float uKeyK;
#define NP 6
uniform vec4 uPp[NP]; uniform vec3 uPc[NP]; uniform samplerCube uCube0,uCube1;
vec3 skySpec(vec3 d){ vec3 c=skyDir(d); float k=max(dot(d,uKeyDir),0.0); c+=uKeyCol*exp((k-1.0)*uKeyK); if(d.y<0.0) c=mix(c,uGround*2.0,ss(0.0,-0.25,d.y)); return c; }
float ggxD(float nh,float a){ float a2=a*a; float d=nh*nh*(a2-1.0)+1.0; return a2/(3.14159*d*d); }
float gauss2(vec2 u){ return 0.0; }
void light(sampler2D sh, mat4 M, vec3 L, vec3 C, float range, Surf s, vec3 n, vec2 j, inout vec3 dif, inout vec3 tr, inout float vis){
  vec3 q=(M*vec4(vW+Ng*uShBias*2.0*sign(dot(Ng,L)+0.0001),1.0)).xyz*0.5+0.5; float v=1.0,d=0.0;
  if(all(greaterThan(q.xy,vec2(0.002)))&&all(lessThan(q.xy,vec2(0.998)))){ float z=texture(sh,q.xy+j*uShSoft).r; d=q.z*range-z; v=d<uShBias?1.0:0.0; }
  float nl=dot(n,L); dif+=s.iso>0.5?C*0.45*v*(0.7+3.2*pow(max(dot(-V,L),0.0),8.0)*s.iso):C*max(nl,0.0)*v*(dot(Ng,L)>0.0?1.0:0.35);
  if(s.sigma>0.0){ float th=exp(-max(d,0.0)*s.sigma); tr+=C*th*(0.30+0.70*max(-nl,0.0)+0.35*max(1.0-abs(nl),0.0)); }
  vis+=v; }
void main(){
  if(uPass>0.5&&uPass<1.5&&vW.y<uClipY) discard;
  V=normalize(uEye-vW); Ng=normalize(vNg); Surf s; s.alb=vec3(0.2); s.rough=0.6; s.f0=0.04; s.emit=vec3(0); s.alpha=1.0; s.trans=vec3(0); s.sigma=0.0; s.wrap=0.0; s.spec=1.0; s.refl=0.0; s.f0c=vec3(1.0); s.iso=0.0;
#ifdef TWOSIDE
  if(dot(Ng,V)<0.0) Ng=-Ng;
#endif
  s.n=Ng; surface(s); if(s.alpha<0.9995&&rnd(0)>=s.alpha) discard;
  vec3 n=normalize(s.n); if(dot(n,V)<0.02) n=normalize(n+V*(0.02-dot(n,V)));
  vec2 j=vec2(rnd(1),rnd(2)); float jr=sqrt(j.x),ja=j.y*6.2832; j=jr*vec2(cos(ja),sin(ja));
  vec3 dif=vec3(0),tr=vec3(0); float vis=0.0;
  light(uSh0,uLm0,uLd0,uLc0,uLr0,s,n,j,dif,tr,vis); light(uSh1,uLm1,uLd1,uLc1,uLr1,s,n,j.yx,dif,tr,vis);
  float ao=1.0; if(uPass<0.5&&uFrame>24.0) ao=sat(texture(uPrev,gl_FragCoord.xy/uRes).a/uFrame*1.35);
  vec3 col=s.alb*dif*0.3183+s.trans*tr*0.3183; col+=s.alb*uGround*(0.55-0.45*n.y)*ao;
  // the sky in it
  float a=max(s.rough*s.rough,0.002); vec2 u=vec2(rnd(3),rnd(4)); float ct=sqrt((1.0-u.x)/(1.0+(a*a-1.0)*u.x)), st=sqrt(max(0.0,1.0-ct*ct)), ph=6.2832*u.y;
  vec3 t1=normalize(abs(n.y)<0.99?cross(vec3(0,1,0),n):cross(vec3(1,0,0),n)),t2=cross(n,t1); vec3 h=normalize(t1*st*cos(ph)+t2*st*sin(ph)+n*ct); vec3 r=reflect(-V,h); float nr=dot(n,r);
  float nv=max(dot(n,V),0.001),vh=max(dot(V,h),0.0); vec3 F0=s.f0*s.f0c; vec3 F=F0+(max(vec3(1.0-s.rough),F0)-F0)*pow(1.0-vh,5.0);
  if(nr>0.0){ vec3 R=skySpec(r); float so=sat(pow(nv+ao,exp2(-16.0*s.rough-1.0))-1.0+ao); so=min(so,mix(1.0,sat(ao*1.6),0.85)); col+=R*F*s.spec*so; }
  // small lights: the jellies, a flash
  for(int i=0;i<NP;i++){ if(uPp[i].w<=0.0) continue; vec3 d=uPp[i].xyz-vW; float d2=dot(d,d),di=sqrt(d2); vec3 L=d/di; float v=1.0;
    if(i<2){ vec3 jd=vec3(rnd(5),rnd(6),rnd(7))-0.5; vec3 q=-d+jd*0.05*di; float z=i==0?texture(uCube0,q).r:texture(uCube1,q).r; float bi=0.02+0.012*di; v=di-bi>z?0.0:1.0; if(s.sigma>0.0&&v<0.5) tr*=1.0; }
    vec3 C=uPc[i]/(d2+uPp[i].w*uPp[i].w); float nl=dot(n,L); col+=s.alb*C*max((nl+s.wrap)/(1.0+s.wrap),0.0)*v*0.3183; if(s.sigma>0.0) col+=s.trans*C*(0.25+0.6*max(-nl,0.0))*mix(0.35,1.0,v)*0.3183;
    if(nl>0.0){ vec3 hh=normalize(L+V); float aa=clamp(a+uPp[i].w*0.35/di,0.0,1.0); float D=ggxD(max(dot(n,hh),0.0),aa); col+=C*D*0.25*(F0+(1.0-F0)*pow(1.0-max(dot(V,hh),0.0),5.0))*nl*v*s.spec/(max(nl,nv)*0.9+0.1); } }
  if(s.refl>0.0){ vec2 q=gl_FragCoord.xy/uRes; float ds=length(uEye-vW); vec2 o=(n.xz)*vec2(0.30,0.55)*s.refl+j*s.rough*0.10; vec3 R=texture(uRefl,clamp(q+o,0.001,0.999)).rgb; col=R*s.f0c; }
  col+=s.emit; outColor=vec4(min(col,vec3(9.0)),vis*0.5); }`;

const SHADOW_MAIN = /* glsl */`
void main(){ if(uPass>1.5&&uPass<2.5){} V=normalize(uEye-vW); Ng=normalize(vNg); Surf s; s.alpha=1.0; s.n=Ng; s.emit=vec3(0); s.alb=vec3(0); s.iso=0.0;
#ifdef HASALPHA
  surface(s); if(rnd(0)>=s.alpha*SHADOWK) discard;
#endif
  float d=uPass>2.5?length(vW-uEye):dot(vW-uEye,uShDir); outColor=vec4(d,0,0,1); }`;

export class Studio {
  constructor({ W = 1600, H = 900 } = {}) {
    this.W = W; this.H = H; const r = this.r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); r.setPixelRatio(1); r.setSize(W, H, false); r.autoClear = false; document.body.appendChild(r.domElement); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping;
    const gl = r.getContext(); gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_float_blend'); gl.getExtension('OES_texture_float_linear');
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(35, W / H, 0.05, 400); this.focus = null; this.aperture = 0.0; this.size = 4096;
    const F = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, wrapS: THREE.ClampToEdgeWrapping, ...o });
    this.main = F(W, H); this.main.depthTexture = new THREE.DepthTexture(W, H, THREE.FloatType); this.refl = F(W, H); this.acc = F(W, H, { type: THREE.FloatType, depthBuffer: false }); this.acc2 = F(W, H, { type: THREE.FloatType, depthBuffer: false });
    const S = () => new THREE.WebGLRenderTarget(this.size, this.size, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.sh = [S(), S()];
    this.cubes = [0, 1].map(() => { const c = new THREE.WebGLCubeRenderTarget(512, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); return c; });
    this.shCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.shCam.matrixWorldAutoUpdate = true; this.cubeCam = new THREE.PerspectiveCamera(90, 1, 0.01, 80);
    const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
    this.u = { uEye: { value: v3(0, 0, 0) }, uFrame: { value: 0 }, uPass: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) }, uTime: { value: 0 }, uSun: { value: v3(0, 0.02, -1) }, uDawn: { value: 0.3 }, uCloud: { value: 1 }, uStars: { value: 1 }, uSkyGain: { value: 1 }, uBand: { value: new THREE.Vector4(1, 1, 1, 1) },
      uSh0: { value: this.sh[0].texture }, uSh1: { value: this.sh[1].texture }, uRefl: { value: this.refl.texture }, uPrev: { value: this.acc.texture }, uLm0: { value: new THREE.Matrix4() }, uLm1: { value: new THREE.Matrix4() }, uLd0: { value: v3() }, uLd1: { value: v3() }, uLc0: { value: v3() }, uLc1: { value: v3() }, uLr0: { value: 1 }, uLr1: { value: 1 }, uShSoft: { value: 1.2 / this.size }, uShBias: { value: 0.012 }, uShDir: { value: v3() }, uClipY: { value: 0 },
      uGround: { value: new THREE.Color(0.02, 0.018, 0.022) }, uKeyDir: { value: v3(0, 0.2, -1).normalize() }, uKeyCol: { value: new THREE.Color(0, 0, 0) }, uKeyK: { value: 12 }, uPp: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uPc: { value: Array.from({ length: 6 }, () => v3(0, 0, 0)) }, uCube0: { value: this.cubes[0].texture }, uCube1: { value: this.cubes[1].texture },
      uFogD: { value: 0.01 }, uFogH: { value: 1.5 }, uFogC: { value: new THREE.Color(1, 1, 1) }, uFogG: { value: 0.55 }, uFogAmb: { value: 1 }, uFogFar: { value: 60 }, uFogFlat: { value: 0.002 }, uInvVP: { value: new THREE.Matrix4() }, uFogY: { value: 0 }, uFogN: { value: 0.6 }, uAmb: { value: v3() } };
    this.dummy = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.dummy.needsUpdate = true; this.R = 9; this.center = v3(0, 1, 0); this.water = 0; this.hasWater = true; this.exposure = 1; this.grade = {}; this.mats = [];
    this.fsq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fsq.frustumCulled = false; this.fscene = new THREE.Scene(); this.fscene.add(this.fsq); this.fcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    // the sky, behind everything
    this.bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, depthTest: false, depthWrite: false, vertexShader: `out vec2 q; void main(){ q=position.xy; gl_Position=vec4(position.xy,0.9999,1.0); }`, fragmentShader: `precision highp float; precision highp int; in vec2 q; out vec4 o; uniform mat4 uInvVP; ${NOISE}${SKY}${COMMON} void main(){ vec4 a=uInvVP*vec4(q,1.0,1.0),b=uInvVP*vec4(q,-1.0,1.0); vec3 d=normalize(a.xyz/a.w-b.xyz/b.w); o=vec4(skyDir(d)+stars(d),1.0); }` })); this.bg.frustumCulled = false; this.bg.renderOrder = -100; this.bg.userData.bg = true; this.scene.add(this.bg);
  }
  // a material from a piece of GLSL that fills in a Surf
  mat(surface, { two = false, alpha = false, shadow = true, shadowK = 1, uniforms = {}, depthWrite = true, noPt = false } = {}) {
    const u = { ...this.u, ...uniforms }, body = `void surface(inout Surf s){ ${surface} }`; const head = (two ? '#define TWOSIDE\n' : '') + (alpha ? '#define HASALPHA\n' : '') + `#define SHADOWK ${shadowK.toFixed(3)}\n`;
    const uni = Object.entries(uniforms).map(([k, v]) => `uniform ${v.value?.isTexture ? 'sampler2D' : v.value?.isColor || v.value?.isVector3 ? 'vec3' : v.value?.isVector4 ? 'vec4' : v.value?.isVector2 ? 'vec2' : 'float'} ${k};`).join('\n');
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: VERT, fragmentShader: head + FRAG_HEAD + uni + '\n' + body + FRAG_MAIN, side: THREE.DoubleSide, depthWrite });
    m.userData.shadow = shadow ? new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: VERT, fragmentShader: head + FRAG_HEAD + 'uniform vec3 uShDir;' + uni + '\n' + (alpha ? body : '') + SHADOW_MAIN, side: THREE.DoubleSide }) : null; m.userData.noPt = noPt; return m;
  }
  add(geo, mat, parent = this.scene) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; if (!geo.attributes.aux) geo.setAttribute('aux', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 4), 4)); if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2)); parent.add(m); return m; }
  inst(geo, mat, mats, parent = this.scene) { const m = new THREE.InstancedMesh(geo, mat, mats.length); mats.forEach((x, i) => m.setMatrixAt(i, x)); m.frustumCulled = false; if (!geo.attributes.aux) geo.setAttribute('aux', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 4), 4)); if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2)); parent.add(m); return m; }
  look(eye, at, fov, focusAt) { this.eye = new THREE.Vector3(...eye); this.at = new THREE.Vector3(...at); this.cam.fov = fov; this.cam.updateProjectionMatrix(); this.focus = focusAt ? new THREE.Vector3(...focusAt) : this.at.clone(); }
  point(i, pos, col, size) { this.u.uPp.value[i].set(...pos, size); this.u.uPc.value[i].set(...col); }

  // which way the light comes from, by how bright the sky is there
  bake() {
    const w = 128, h = 48, t = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false }); const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: `out vec2 q; void main(){ q=uv; gl_Position=vec4(position.xy,0.0,1.0); }`, fragmentShader: `precision highp float; precision highp int; in vec2 q; out vec4 o; uniform vec3 uKeyDir,uKeyCol; uniform float uKeyK; ${NOISE}${SKY}${COMMON} void main(){ float y=q.y, r=sqrt(1.0-y*y), a=q.x*6.2831853; vec3 d=vec3(cos(a)*r,y,sin(a)*r); vec3 c=skyDir(d); c+=uKeyCol*exp((max(dot(d,uKeyDir),0.0)-1.0)*uKeyK); o=vec4(c,1.0); }` });
    this.fsq.material = m; this.r.setRenderTarget(t); this.r.render(this.fscene, this.fcam); const px = new Float32Array(w * h * 4); this.r.readRenderTargetPixels(t, 0, 0, w, h, px); this.px = px; this.bw = w; this.bh = h;
    const L = new Float32Array(w * h); let sum = 0; const amb = [0, 0, 0]; for (let i = 0; i < w * h; i++) { const l = px[i * 4] * 0.4 + px[i * 4 + 1] * 0.4 + px[i * 4 + 2] * 0.2; L[i] = l; sum += l; for (let c = 0; c < 3; c++) amb[c] += px[i * 4 + c] / (w * h); }
    this.u.uAmb.value.set(...amb); const mean = sum / (w * h); this.cdf = new Float64Array(w * h); let s = 0; for (let i = 0; i < w * h; i++) { L[i] = 0.75 * L[i] / mean + 0.25; s += L[i]; this.cdf[i] = s; } for (let i = 0; i < w * h; i++) { this.cdf[i] /= s; } this.pdf = L.map((x) => x / s * w * h); t.dispose();
    this.amb = amb;
  }
  sky(u, v, w2) { let lo = 0, hi = this.cdf.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (this.cdf[m] < u) lo = m + 1; else hi = m; } const i = lo, x = i % this.bw, y = Math.floor(i / this.bw), a = (x + v) / this.bw * Math.PI * 2, yy = Math.min(0.999, Math.max(0.012, (y + w2) / this.bh)), r = Math.sqrt(1 - yy * yy); const k = 2 * Math.PI / this.pdf[i]; return { d: new THREE.Vector3(Math.cos(a) * r, yy, Math.sin(a) * r), c: [0, 1, 2].map((c) => this.px[i * 4 + c] * k) }; }

  swap(on, noPt) { for (const o of this.list) { if (on) { o.userData.m ||= o.material; const s = o.userData.m.userData?.shadow; if (!s || o.userData.bg || (noPt && o.userData.noPt)) { o.userData.v = o.visible; o.visible = false; o.userData.hid = true; } else o.material = s; } else { o.material = o.userData.m || o.material; if (o.userData.hid) { o.visible = o.userData.v; o.userData.hid = false; } } } }
  shadow(k, L) {
    const u = this.u, c = this.shCam, R = this.R, d = L.d; const far = 2 * R; const p = this.center.clone().addScaledVector(d, R); c.left = c.bottom = -R; c.right = c.top = R; c.near = 0; c.far = far; c.position.copy(p); c.up.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0); c.lookAt(this.center); c.updateMatrixWorld(); c.updateProjectionMatrix();
    u.uPass.value = 2; const eye = u.uEye.value.clone(); u.uEye.value.copy(p); u.uShDir.value.copy(d).negate(); this.r.setRenderTarget(this.sh[k]); this.r.setClearColor(0xffffff, 1); const gl = this.r.getContext(); this.r.clear(); gl.clearBufferfv(gl.COLOR, 0, [1e6, 0, 0, 0]);
    this.r.render(this.scene, c); u.uEye.value.copy(eye); u['uLm' + k].value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); u['uLd' + k].value.copy(d); u['uLc' + k].value.set(...L.c).multiplyScalar(0.5); u['uLr' + k].value = far;
  }
  cube(i) {
    const u = this.u, p = u.uPp.value[i]; if (p.w <= 0) return; const j = () => (Math.random() - 0.5) * p.w * 1.2, at = new THREE.Vector3(p.x + j(), p.y + j(), p.z + j()); const dirs = [[1, 0, 0, 0, -1, 0], [-1, 0, 0, 0, -1, 0], [0, 1, 0, 0, 0, 1], [0, -1, 0, 0, 0, -1], [0, 0, 1, 0, -1, 0], [0, 0, -1, 0, -1, 0]]; u.uPass.value = 3; const eye = u.uEye.value.clone(); u.uEye.value.copy(at); const gl = this.r.getContext(), c = this.cubeCam;
    dirs.forEach((d, f) => { c.position.copy(at); c.up.set(d[3], d[4], d[5]); c.lookAt(at.x + d[0], at.y + d[1], at.z + d[2]); c.updateMatrixWorld(); this.r.setRenderTarget(this.cubes[i], f); this.r.clear(); gl.clearBufferfv(gl.COLOR, 0, [1e6, 0, 0, 0]); this.r.render(this.scene, c); }); u.uEye.value.copy(eye);
  }
  async render(N = 128, onTick) {
    const { r, u, cam } = this; this.list = []; this.scene.traverse((o) => { if (o.isMesh) this.list.push(o); }); for (const o of this.list) if (o.userData.onlyRefl) o.visible = false; this.bake(); this.scene.updateMatrixWorld(true);
    if (!this.fogM) this.fogM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...u, tC: { value: this.main.texture }, tD: { value: this.main.depthTexture }, uShift: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, vertexShader: `out vec2 q; void main(){ q=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,
      fragmentShader: `precision highp float; precision highp int; precision highp sampler2D; in vec2 q; out vec4 o; uniform vec2 uShift; uniform sampler2D tC,tD,uSh0,uSh1; uniform mat4 uInvVP,uLm0,uLm1; uniform vec3 uLd0,uLd1,uLc0,uLc1,uAmb,uFogC; uniform float uLr0,uLr1,uFogD,uFogH,uFogG,uFogAmb,uFogFar,uFogFlat,uFogY,uFogN; uniform vec4 uPp[6]; uniform vec3 uPc[6]; ${NOISE}${COMMON}
      float hg(float c,float g){ return (1.0-g*g)/(12.566*pow(1.0+g*g-2.0*g*c,1.5)); }
      float vis(sampler2D s,mat4 M,vec3 p,float R){ vec3 k=(M*vec4(p,1.0)).xyz*0.5+0.5; if(any(lessThan(k.xy,vec2(0.002)))||any(greaterThan(k.xy,vec2(0.998)))) return 1.0; return k.z*R-texture(s,k.xy).r<0.02?1.0:0.0; }
      void main(){ vec2 qs=q+uShift; vec4 c=texture(tC,qs); float z=texture(tD,qs).r; vec4 w=uInvVP*vec4(qs*2.0-1.0,z*2.0-1.0,1.0); vec3 p=w.xyz/w.w; vec3 d=p-uEye; float L=length(d); d/=L; float skyp=z>0.99999?1.0:0.0; L=min(L,uFogFar); const int K=10; float T=1.0; vec3 S=vec3(0); float j=rnd(9); float ph0=hg(dot(d,uLd0),uFogG),ph1=hg(dot(d,uLd1),uFogG);
        float prev=0.0; for(int i=0;i<K;i++){ float t1=L*pow(float(i+1)/float(K),1.7); float dt=t1-prev; vec3 x=uEye+d*(prev+dt*j); prev=t1; float h=max(x.y-uFogY,0.0); float dn=uFogD*exp(-h/uFogH); if(uFogN>0.0) dn*=mix(1.0,2.2*ss(0.30,0.72,fbm(x*vec3(0.45,0.9,0.45)+3.0,4)),uFogN); dn+=uFogFlat; float a=exp(-dn*dt);
          vec3 l=uLc0*ph0*vis(uSh0,uLm0,x,uLr0)+uLc1*ph1*vis(uSh1,uLm1,x,uLr1)+uAmb*uFogAmb*0.35; for(int k=0;k<6;k++){ if(uPp[k].w<=0.0) continue; vec3 e=uPp[k].xyz-x; l+=uPc[k]/(dot(e,e)+uPp[k].w*uPp[k].w*2.0)*0.0796; } S+=T*(1.0-a)*l*uFogC; T*=a; }
        o=vec4(c.rgb*mix(T,mix(T,1.0,0.35),skyp)+S,skyp>0.5?1.0:c.a); if(any(isnan(o))||any(isinf(o))) o=vec4(0,0,0,1); }` });
    const gl = r.getContext(); r.setRenderTarget(this.acc); r.setClearColor(0x000000, 0); r.clear(); r.setRenderTarget(this.acc2); r.clear();
    const al = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => Math.pow(1.0579, -k * 5.3) % 1), q = [0.7548776662, 0.5698402909, 0.8191725134, 0.6710436067, 0.5497004779, 0.8566748839, 0.7338918566, 0.6287067210, 0.5385972572, 0.4613, 0.383, 0.291]; const U = (i, k) => (0.5 + (i + 1) * q[k]) % 1;
    const V0 = new THREE.Matrix4(), M = new THREE.Matrix4(), refl = new THREE.PerspectiveCamera(); refl.matrixAutoUpdate = refl.matrixWorldAutoUpdate = false; const fdist = this.focus.clone().sub(this.eye);
    for (let i = 0; i < N; i++) {
      u.uFrame.value = i; const s1 = (i + 0.5) / N; const L0 = this.sky((U(i, 0) + 0) % 1, U(i, 1), U(i, 2)), L1 = this.sky((U(i, 0) + 0.5) % 1, U(i, 3), U(i, 4));
      this.swap(true); this.shadow(0, L0); this.shadow(1, L1); this.swap(false); if (i % 12 === 0) { this.swap(true, true); this.cube(0); this.cube(1); this.swap(false); }
      cam.position.copy(this.eye); cam.up.set(this.roll || 0, 1, 0); cam.lookAt(this.at); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); const fw = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 2).negate(), f = fdist.dot(fw); const rr = Math.sqrt(U(i, 5)) * this.aperture, aa = U(i, 6) * Math.PI * 2, ox = rr * Math.cos(aa), oy = rr * Math.sin(aa); const P = cam.projectionMatrix.elements;
      const gx = (U(i, 7) + U(i, 9) - 1) * 0.9, gy = (U(i, 8) + U(i, 10) - 1) * 0.9; const px = i & 1, py = (i >> 1) & 1; this.fogM.uniforms.uShift.value.set(px / this.W, py / this.H); P[8] += -P[0] * ox / f + (gx - px) * 2 / this.W; P[9] += -P[5] * oy / f + (gy - py) * 2 / this.H; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.translateX(ox); cam.translateY(oy); cam.updateMatrixWorld(true);
      if (this.hasWater) { const h = this.water; const R = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * h, 0, 0, 1, 0, 0, 0, 0, 1); refl.matrixWorldInverse.multiplyMatrices(cam.matrixWorldInverse, R); refl.matrixWorld.copy(refl.matrixWorldInverse).invert(); refl.projectionMatrix.copy(cam.projectionMatrix); refl.projectionMatrixInverse.copy(cam.projectionMatrixInverse); u.uEye.value.copy(cam.position); u.uEye.value.y = 2 * h - cam.position.y; u.uPass.value = 1; u.uClipY.value = h - 0.002; u.uInvVP.value.multiplyMatrices(refl.projectionMatrix, refl.matrixWorldInverse).invert(); u.uRefl.value = this.dummy; r.setRenderTarget(this.refl); r.setClearColor(0, 1); r.clear(); for (const o of this.list) if (o.userData.water || o.userData.noRefl) o.visible = false; else if (o.userData.onlyRefl) o.visible = true; r.render(this.scene, refl); for (const o of this.list) if (o.userData.water || o.userData.noRefl) o.visible = true; else if (o.userData.onlyRefl) o.visible = false; }
      u.uRefl.value = this.refl.texture; u.uEye.value.copy(cam.position); u.uPass.value = 0; u.uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); r.setRenderTarget(this.main); r.setClearColor(0, 1); r.clear(); r.render(this.scene, cam);
      this.fsq.material = this.fogM; r.setRenderTarget(this.acc); r.render(this.fscene, this.fcam);
      if (i % 24 === 23) { // hand a copy back as what-is-hidden for the shine
        u.uPrev.value = this.acc2.texture; this.fsq.material = this.copyM ||= new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { t: { value: this.acc.texture }, k: { value: 1 } }, depthTest: false, vertexShader: `out vec2 q; void main(){ q=uv; gl_Position=vec4(position.xy,0.0,1.0); }`, fragmentShader: `precision highp float; in vec2 q; out vec4 o; uniform sampler2D t; uniform float k; void main(){ o=texture(t,q)*k; }` }); this.copyM.uniforms.k.value = 1 / (i + 1); r.setRenderTarget(this.acc2); r.render(this.fscene, this.fcam); await new Promise((z) => setTimeout(z)); onTick?.(i + 1); }
    }
    this.n = N; this.develop();
  }
  // from light to a picture
  develop() {
    const { r, W, H } = this, G = { bloom: 0.10, thresh: 0.9, sat: 1.06, contrast: 1.06, vig: 0.35, grain: 0.018, lift: [0.004, 0.006, 0.014], tint: [1, 1, 1], ...this.grade }; const T = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); const q = `out vec2 q; void main(){ q=uv; gl_Position=vec4(position.xy,0.0,1.0); }`; const pass = (fs, uni, to) => { const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: uni, vertexShader: q, fragmentShader: `precision highp float; precision highp int; in vec2 q; out vec4 o;` + fs, depthTest: false }); this.fsq.material = m; r.setRenderTarget(to); r.render(this.fscene, this.fcam); m.dispose(); };
    const chain = []; let src = this.acc.texture, w = W, h = H, k = 1 / this.n; for (let i = 0; i < 7; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); const t = T(w, h); pass(`uniform sampler2D t; uniform vec2 px; uniform float k,first; void main(){ vec3 c=vec3(0); float n=0.0; for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){ float g=exp(-float(x*x+y*y)*0.35); vec3 s=texture(t,q+vec2(x,y)*px).rgb*k; if(first>0.5){ s=min(s,vec3(12.0)); s/=1.0+max(s.r,max(s.g,s.b))*0.25; } c+=s*g; n+=g; } o=vec4(c/n,1.0); }`, { t: { value: src }, px: { value: new THREE.Vector2(1 / w, 1 / h).multiplyScalar(0.5) }, k: { value: i ? 1 : k }, first: { value: i ? 0 : 1 } }, t); chain.push(t); src = t.texture; }
    const uni = { t: { value: this.acc.texture }, k: { value: k }, ex: { value: this.exposure }, G: { value: new THREE.Vector4(G.bloom, G.sat, G.contrast, G.vig) }, gr: { value: G.grain }, lift: { value: new THREE.Vector3(...G.lift) }, tint: { value: new THREE.Vector3(...G.tint) }, asp: { value: W / H } }; chain.forEach((t, i) => uni['b' + i] = { value: t.texture });
    pass(`${NOISE} uniform sampler2D t,b0,b1,b2,b3,b4,b5,b6; uniform float k,ex,gr,asp; uniform vec4 G; uniform vec3 lift,tint;
      vec3 bic(sampler2D s,vec2 u){ vec2 px=1.0/vec2(textureSize(s,0)); vec3 c=vec3(0); for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++) c+=texture(s,u+vec2(x,y)*px*0.75).rgb*(x==0?2.0:1.0)*(y==0?2.0:1.0); return c/16.0; }
      vec3 aces(vec3 v){ v=mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777)*v; vec3 a=v*(v+0.0245786)-0.000090537,b=v*(0.983729*v+0.4329510)+0.238081; v=a/b; return clamp(mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602)*v,0.0,1.0); }
      void main(){ vec3 c=texture(t,q).rgb*k; vec3 b=bic(b0,q)*0.10+bic(b1,q)*0.16+bic(b2,q)*0.20+bic(b3,q)*0.20+bic(b4,q)*0.16+bic(b5,q)*0.11+bic(b6,q)*0.07; c=mix(c,b,G.x)+b*G.x*0.6; c*=ex*tint; vec2 e=(q-0.5)*vec2(min(asp,1.6),1.0); c*=1.0-G.w*smoothstep(0.25,0.95,length(e)); c+=lift*0.5; float l=lum(c); c=max(mix(vec3(l),c,G.y),0.0); c=aces(c*1.35); c=pow(c,vec3(1.0/2.2)); c=mix(vec3(0.42),c,G.z); float n=h31(ivec3(gl_FragCoord.xy,3))+h31(ivec3(gl_FragCoord.xy,8))-1.0; c+=n*gr*(0.4+0.6*(1.0-lum(clamp(c,0.0,1.0)))); o=vec4(clamp(c,0.0,1.0),1.0); }`, uni, null);
    chain.forEach((t) => t.dispose());
  }
}
