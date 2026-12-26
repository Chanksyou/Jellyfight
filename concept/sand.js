// sand, wet sand and the film of water on it
import { THREE } from './studio.js'; import { V, clamp, ss } from './lib.js';
export function sandMat(S, { wetTo = 0.0, wetSoft = 0.25, tint = [0.30, 0.275, 0.25], extra = '' } = {}) {
  return S.mat(/* glsl */`
    float wet=1.0-ss(${wetTo.toFixed(3)},${(wetTo + wetSoft).toFixed(3)},vW.y+0.10*(fbm(vW*1.3,3)-0.5)); vec3 p=vW; float big=fbm(p*0.9+4.0,4);
    vec3 a=vec3(${tint.join(',')}); a*=mix(vec3(0.80,0.84,0.95),vec3(1.12,1.04,0.96),big); float g=vn(p*95.0),g2=vn(p*190.0+7.0); a*=0.72+0.42*g+0.25*(g2-0.5); vec3 hv=h33(ivec3(floor(p*70.0))); a=mix(a,vec3(0.045,0.040,0.045),step(0.955,hv.x)*0.75); a=mix(a,vec3(0.42,0.38,0.34),step(0.972,hv.y)*0.6);
    float hgt=0.0045*g+0.0026*g2; s.n=bump(Ng,hgt*mix(1.0,0.28,wet)); s.rough=mix(0.88,0.30,wet); s.f0=mix(0.03,0.035,wet); s.spec=mix(0.35,1.0,wet); s.alb=a*mix(1.0,0.34,wet);
    float gl=step(0.9955,h31(ivec3(floor(p*60.0))+77)); s.rough=mix(s.rough,0.14,gl*(1.0-wet)*0.6); s.spec=mix(s.spec,2.2,gl); ${extra}
  `);
}
// flat water lying on it: the sky comes back off it
export function filmMat(S, { rip = 0.02, tint = [0.95, 0.97, 1.0], extra = '' } = {}) {
  return S.mat(/* glsl */`
    vec3 p=vW; float h=${rip.toFixed(4)}*(fbm(vec3(p.x*1.7,p.z*3.1,0.0),3)-0.5)+${(rip * 0.35).toFixed(4)}*vn(vec3(p.x*7.0,p.z*11.0,2.0)); vec3 n=bump(vec3(0,1,0),h); s.n=n; float nv=max(dot(n,V),0.0); float F=0.03+0.97*pow(1.0-nv,5.0); F=mix(F,1.0,0.10); s.refl=1.0; s.rough=0.03; s.f0c=vec3(${tint.join(',')}); s.alpha=clamp(F*1.35+0.04,0.0,1.0); ${extra}
  `, { alpha: true, shadow: false });
}
export function film(S, y, R, mat, cx = 0, cz = 0) { const g = new THREE.PlaneGeometry(R * 2, R * 2, 1, 1); g.rotateX(-Math.PI / 2); g.translate(cx, y, cz); const m = S.add(g, mat); m.userData.water = true; S.water = y; S.hasWater = true; return m; }
