// The Nightmantle: a manta 7 units (70 cm) across. +z is ahead, y up. pose: bend(s, c) the slope of the wing at s (0 body, 1 tip) and chord c (1 front, 0 back)
import { THREE } from './studio.js'; import { V, grid, merge, tube, sweep, frames, curve, ball, place, M4, rng, clamp, mix, ss, vn, fbm, TAU, bell } from './lib.js';
const { sin, cos, PI, pow, abs, max, min, sqrt, exp, sign } = Math;
const K = [0, .06, .12, .155, .22, .35, .5, .65, .8, .9, .96, 1], LE = [1.40, 1.39, 1.33, 1.12, 1.00, 0.97, 0.78, 0.40, -0.14, -0.60, -0.93, -1.20], TE = [-1.42, -1.36, -1.26, -1.19, -1.02, -0.74, -0.55, -0.52, -0.66, -0.88, -1.05, -1.22], TH = [.60, .60, .57, .52, .42, .27, .175, .11, .066, .042, .026, .004];
const ip = (L, s) => { let i = 0; while (i < K.length - 2 && s > K[i + 1]) i++; const a = K[i], b = K[i + 1], t = clamp((s - a) / (b - a)), h = b - a, m = (j) => j <= 0 ? 0 : j >= K.length - 1 ? (L[j] - L[j - 1]) / (K[j] - K[j - 1]) : (L[j + 1] - L[j - 1]) / (K[j + 1] - K[j - 1]); const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * L[i] + (t3 - 2 * t2 + t) * h * m(i) + (-2 * t3 + 3 * t2) * L[i + 1] + (t3 - t2) * h * m(i + 1); };
const foil = (q) => 2 * 5 * (0.2969 * sqrt(q) - 0.1260 * q - 0.3516 * q * q + 0.2843 * q * q * q - 0.1036 * q * q * q * q) / 1.0;
export const HALF = 3.5;
export function wingPoint(pose, sx, c, up) { // a point of it in its own space, and how it stands there
  const s = abs(sx), n = 28; let x = 0, y = 0, a = 0; const ds = s / n; for (let i = 0; i < n; i++) { a = pose.bend((i + 0.5) * ds, c, sign(sx) || 1); x += cos(a) * ds; y += sin(a) * ds; } a = pose.bend(s, c, sign(sx) || 1);
  const le = ip(LE, s), te = ip(TE, s), z = mix(te, le, c) + (pose.sweep ? pose.sweep(s) : 0), q = 1 - c, th = ip(TH, s) * foil(clamp(q)) * (up > 0 ? 0.62 : 0.50) * up; const X = x * HALF - sin(a) * th, Y = y * HALF + cos(a) * th; return [(sign(sx) || 1) * X, Y + 0.05 * bell(s, 0.2) * up * 0, z];
}
export function manta(S, pose = {}) {
  pose = { bend: (s) => 0.25 * s, mouth: 1, lobe: 0, tail: [[0, 0, 0], [0.1, 0.1, -1], [-0.1, 0.3, -2.1], [0.2, 0.2, -3.2]], gill: 1, stars: 1, ...pose }; const G = new THREE.Group(); S.scene.add(G);
  const skin = S.mat(/* glsl */`
    float x=vAux.x, z=vAux.y, up=vAux.z, sp=abs(vAux.w); vec2 q=vec2(x,z); float dors=ss(-0.25,0.25,up);
    float ang=atan(z+2.6,abs(x)+0.4); float ray=fbm(vec3(ang*26.0,abs(x)*0.8,sign(x)*3.0),4);
    vec3 top=mix(vec3(0.0065,0.0085,0.018),vec3(0.018,0.022,0.045),fbm(vec3(q*1.6,2.0),4)); 
    vec3 bot=mix(vec3(0.035,0.040,0.062),vec3(0.085,0.090,0.120),fbm(vec3(q*0.9,8.0),4)); bot*=mix(1.0,0.35,ss(0.35,0.95,sp)); 
    float sm=fbm(vec3(q*vec2(1.6,1.6)+9.0,1.0),5); bot=mix(bot,vec3(0.010,0.012,0.022),ss(0.56,0.64,sm));
    vec3 vs=voro(vec3(q*3.2,0.5)); bot=mix(bot,vec3(0.006,0.007,0.014),ss(0.24,0.18,vs.x)*step(0.55,vs.z));
    s.alb=mix(bot,top,dors); s.rough=mix(0.42,0.36,dors)+0.12*(ray-0.5); s.f0=0.045; s.spec=1.25;
    // the shoulder marks and the streaks: mother-of-pearl
    float ax=abs(x); float hw=0.9*(fbm(vec3(q*2.6,5.0),4)-0.5); float hook=ss(0.20,0.62,ax+hw)*ss(1.75,0.75,ax+0.5*max(0.55-z,0.0))*ss(0.12,0.46,z-0.12*ax+hw)*ss(1.02,0.62,z+0.10*ax+0.6*hw); 
    float st=rid(vec3(ang*9.0,ax*0.55,sign(x)*2.0+4.0),4); float streak=ss(0.70,0.90,st)*ss(0.10,0.35,sp)*ss(1.02,0.70,sp)*0.9; streak*=ss(0.40,0.62,fbm(vec3(q*1.1,6.0),3));
    float pearl=clamp(max(hook*ss(0.30,0.55,fbm(vec3(q*4.0,1.0),4)+0.12),streak),0.0,1.0)*mix(0.9,1.0,dors); vec3 nc=nacre(vec3(q*1.2,up*0.2),Ng);
    s.alb=mix(s.alb,nc*0.46,pearl); s.rough=mix(s.rough,0.20,pearl); s.f0=mix(s.f0,0.10,pearl); s.f0c=mix(vec3(1),nc,pearl); s.emit+=nc*pearl*0.022;
    // the night it keeps on its back
    for(int k=0;k<3;k++){ float d=k==0?5.5:k==1?11.0:21.0; vec3 v=voro(vec3(q*d+float(k)*31.0,0.5)); float band=0.35+0.9*ss(0.42,0.70,fbm(vec3(q*vec2(0.8,1.5)+3.0,4.0),4)); float on=step(1.0-(k==0?0.10:k==1?0.22:0.34)*band,v.z); float r=(k==0?0.085:k==1?0.10:0.13); vec3 sc=mix(vec3(0.75,0.88,1.25),vec3(1.2,0.95,0.85),h11(uint(v.z*9999.0))); s.emit+=sc*on*exp(-v.x*v.x/(r*r))*(k==0?3.2:k==1?1.5:0.7)*dors*ss(1.0,0.85,sp)*STARS; }
    // the dawn it has swallowed, showing through its gills and down its throat
    float gx=ax-(0.40+0.10*sin(z*2.2)); float gl=0.0; for(int k=0;k<5;k++){ float cz=0.62-0.21*float(k); float dz=z-cz-0.55*gx*gx-0.10*gx; float w=0.026*(1.0-ss(0.10,0.21,abs(gx))); float cut=ss(w,w*0.25,abs(dz)); gl=max(gl,cut*ss(0.22,0.17,abs(gx))); s.n=bump(s.n,-0.035*ss(0.07,0.0,abs(dz))*ss(0.24,0.16,abs(gx))*(1.0-dors)); }
    gl*=1.0-dors; s.alb*=1.0-0.85*gl; s.emit+=mix(vec3(1.9,0.42,0.26),vec3(2.4,1.0,0.42),fbm(vec3(q*7.0,1.0),2))*gl*GILL;
    float cav=ss(1.4,2.6,up); if(cav>0.0){ float dp=ss(1.8,5.0,up); float k=abs(fract(x*9.0)-0.5)*2.0; vec3 gum=mix(vec3(0.05,0.022,0.030),vec3(0.015,0.006,0.008),dp); s.alb=mix(s.alb,gum,cav); s.rough=mix(s.rough,0.30,cav); s.emit=mix(s.emit,(vec3(2.6,0.70,0.30)*pow(dp,1.6)*(0.25+0.75*ss(0.25,0.8,k)))*GILL,cav); s.n=bump(s.n,0.02*k*cav); pearl*=1.0-cav; } 
    s.n=bump(s.n,0.0035*fbm(vec3(q*46.0,up),2)+0.022*ray*ss(0.12,0.4,sp)+0.006*pearl); s.trans=vec3(0.17,0.09,0.19)*mix(0.6,1.0,sp); s.sigma=3.2;
  `.replaceAll('STARS', pose.stars.toFixed(3)).replaceAll('GILL', pose.gill.toFixed(3)));
  const mouthMat = S.mat(/* glsl */`float t=vUv.y; float k=abs(fract(vUv.x*22.0)-0.5)*2.0; s.alb=mix(vec3(0.05,0.025,0.03),vec3(0.02,0.008,0.01),t); s.rough=0.35; s.emit=vec3(2.4,0.62,0.28)*pow(t,2.2)*0.9*GILL*(0.35+0.65*k)+vec3(0.5,0.08,0.06)*0.10*t; s.n=bump(Ng,0.02*k);`.replaceAll('GILL', pose.gill.toFixed(3)));
  const NA = 220, NS = 380, body = grid(NA, NS, (u, v) => { const A = u * TAU, sx = (v * 2 - 1), s0 = abs(sx), s = pow(s0, 1.12) * sign(sx), as = abs(s), c = 0.5 * (1 + cos(A)), up = sin(A) >= 0 ? 1 : -1; const p = wingPoint(pose, s, c, up); const m = ss(0.135, 0.10, as) * pose.mouth, k = A > PI ? A - TAU : A; if (m > 0) { const lip = 0.17 * m * (1 - 0.35 * pow(as / 0.12, 2)); const f = exp(-pow(k / 0.62, 2)); p[1] += (up > 0 ? 0.55 : -1.0) * lip * f * ss(0, 0.16, abs(k)); p[2] -= 1.15 * m * exp(-pow(k / 0.20, 2)) + (up < 0 ? 0.10 * m * f : 0); } return p; }, { wrapU: true, flip: false, aux: (u, v, p) => { const A = u * TAU, sx = v * 2 - 1, s = pow(abs(sx), 1.12) * sign(sx), c = 0.5 * (1 + cos(A)); const k = A > PI ? A - TAU : A, m = ss(0.135, 0.10, abs(s)) * pose.mouth; return [s * HALF, mix(ip(TE, abs(s)), ip(LE, abs(s)), c), sin(A) + 5 * m * exp(-pow(k / 0.20, 2)), s]; } }); S.add(body, skin, G);
  // down its throat
  if (false) S.add(grid(90, 30, (u, v) => { const a = u * TAU, r = 1 - 0.35 * v; return [cos(a) * 0.40 * r, sin(a) * 0.115 * r * (1 + 0.6 * v) - 0.02, 1.24 - 0.12 * pow(abs(cos(a)), 3) - v * 0.95 - (sin(a) < 0 ? 0.08 * (1 - v) : 0)]; }, { wrapU: true, flip: true }), mouthMat, G);
  // the horns: two flat fins it folds beside its mouth
  const lobe = []; for (const d of [-1, 1]) { const cl = pose.lobe, c = curve([V(d * 0.36, -0.01, 0.80), V(d * 0.47, -0.005, 1.14), V(d * (0.53 + 0.02 * cl), -0.03, 1.46), V(d * (0.50 - 0.05 * cl), -0.09 - 0.05 * cl, 1.74), V(d * (0.40 - 0.12 * cl), -0.17 - 0.10 * cl, 1.98), V(d * (0.27 - 0.16 * cl), -0.24 - 0.14 * cl, 2.10)]); const F = frames((t) => c.getPoint(t), 70, V(0, 1, 0), true); lobe.push(sweep(F, 40, (u, a) => { const w = (0.20 + 0.03 * sin(u * 4)) * pow(1 - pow(u, 3.2), 0.5) * mix(1.15, 0.80, u), t = 0.060 * mix(1.7, 0.6, u) * pow(1 - pow(u, 4), 0.5), tw = 0.35 * u * d; const x = cos(a) * t, y = sin(a) * w; return [x * cos(tw) - y * sin(tw), x * sin(tw) + y * cos(tw)]; }, { flip: true, aux: (a, u, p) => [d * 2.6 + p[1], p[2] - 3.2, 0.55, d * 0.6] })); } S.add(merge(lobe), skin, G);
  // eyes, out at the corners of its head, and the brow over them
  const eyeSkin = [], eye = []; for (const d of [-1, 1]) { const p = wingPoint(pose, d * 0.150, 0.955, 1); const at = V(d * 0.575, 0.045, 1.08); eyeSkin.push(place(ball(0.150, 36, 24, [0.85, 0.80, 1.25]), M4(at.clone().add(V(-d * 0.055, 0.0, -0.02)), [0, d * 0.15, 0]))); eye.push(place(ball(0.085, 40, 28), M4(at.clone().add(V(d * 0.030, 0.012, 0.05)), [0, 0, -d * PI / 2 + d * 0.15]))); }
  const es = merge(eyeSkin); { const a = es.attributes.aux.array, q = es.attributes.position.array; for (let i = 0; i < q.length / 3; i++) { a[i * 4] = q[i * 3] + 7; a[i * 4 + 1] = q[i * 3 + 2]; a[i * 4 + 2] = 1; a[i * 4 + 3] = 0.05; } } S.add(es, skin, G);
  S.add(merge(eye), S.mat(/* glsl */`float t=vUv.y; float a=vUv.x*6.2832; float slit=length(vec2(sin(t*3.1416)*cos(a)*0.55,sin(t*3.1416)*sin(a)*1.6)); float ir=ss(0.62,0.40,sin(t*3.1416))*step(t,0.5); float fib=vn(vec3(vUv.x*60.0,t*20.0,0.0)); s.alb=vec3(0.012,0.014,0.022); float ring=ss(0.16,0.24,t)*ss(0.40,0.30,t); s.emit=mix(vec3(0.55,0.75,1.1),vec3(1.1,0.75,0.6),fib)*ring*(0.35+0.9*fib)*0.22; s.alb=mix(s.alb,vec3(0.30,0.36,0.42)*fib,ring); s.rough=0.04; s.f0=0.05; s.spec=2.4;`), G);
  // tail and the small fin at its root
  const c = curve(pose.tail.map((p) => V(p[0], p[1] + 0.02, p[2] - 1.22))); S.add(tube((t) => c.getPoint(t), 120, 14, (t) => 0.078 * pow(1 - t, 0.8) + 0.007, { flip: true, aux: (a, u, p) => [p[0] + 3, p[2], 0.5, 0.05] }), skin, G);
  S.add(grid(24, 20, (u, v) => { const a = u * TAU, h = v, x = cos(a) * 0.028 * (1 - h), z = sin(a) * 0.17 * pow(1 - h, 0.7); return [x, 0.10 + h * 0.26, -1.12 + z - h * 0.20]; }, { wrapU: true, aux: () => [5, 0, 0.6, 0.05] }), skin, G);
  return G;
}
