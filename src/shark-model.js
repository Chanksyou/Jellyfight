// Original procedural BLÅHAJ-style plush, using ZoeSmile's Sketchfab model as a visual reference:
// https://sketchfab.com/3d-models/blahaj-plush-27af14d4c2434442b3b6a969bff8d394
// Metres, nose toward +z. Separate head, hinged chin, fins and tail support the boss's poses.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { LOOK } from './look.js';
import { standOut } from './enemies.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const NECK_WEIGHTS=[0,0,.1,.3,.6];
const ellipsoid = (x, y, z, rx, ry, rz) => new THREE.SphereGeometry(1, 28, 20).scale(rx, ry, rz).translate(x, y, z);
let SHARED=null; // retain geometry/materials between main.js's shader warmup and the real fight
function riggedClone(template){
  const group=cloneSkeleton(template),parts=Array.from({length:7},(_,i)=>group.getObjectByName('shark-part-'+i));
  const [trunk,head,jaw,eyes,leftFin,rightFin,tail]=parts;
  const spine=trunk.skeleton.bones,flippers=[leftFin,rightFin];
  group.rig={trunk,head,jaw,eyes,fins:flippers,tail,spine,mat:trunk.material,clipPlane:trunk.material.clippingPlanes[0]};
  group.pose=({gape=0,headTurn=0,headPitch=0,headRoll=0,tailSwing=0,tailCurl=0,left=0,right=0,breath=0,finLift=0,finFlare=0,coil=0,roll=0,stretch=0,squash=0,time=0,energy=1,squint=0,size=0}={})=>{
    // The neck carries the complete head; add subtle pitch/roll for biting snaps & roars without splitting the seam.
    const hp=THREE.MathUtils.clamp(headPitch,-.38,.32), hr=THREE.MathUtils.clamp(headRoll,-.35,.35);
    head.rotation.set(hp,0,hr);eyes.rotation.copy(head.rotation);
    jaw.rotation.set(Math.max(0,gape),0,0);
    const blinkPhase=(time+1.7)%(energy>1.35?3.0:4.2),blink=time>0&&blinkPhase<.14?Math.sin(blinkPhase/.14*Math.PI):0;
    const eyeY=squint<0?1-squint*.45:Math.max(.14,1-blink*.86-squint*.45);
    eyes.scale.y=eyeY;
    // Flippers: exaggerated root sweep + secondary tip bend with slight wave lag
    const finWave=Math.sin(time*4.2*Math.min(1.4,energy))*0.06*energy;
    leftFin.rotation.set(left*.36+finFlare*.22,left*.95,-finLift*1.15-finFlare*.55-Math.abs(left)*.35+finWave);
    rightFin.rotation.set(right*.36+finFlare*.22,right*.95,finLift*1.15+finFlare*.55+Math.abs(right)*.35-finWave);
    flippers.forEach((f,i)=>{
      const s=i?1:-1, drive=i?right:left;
      f.skeleton.bones[1].rotation.set(-drive*.25,0,s*(Math.abs(drive)*.55+finLift*.45+finFlare*.45+Math.sin(time*4.2-0.7)*0.08*energy));
    });
    // Progressive S-wave down the 5-bone spine (subtle near nose, sweeping toward tail stock) + expressive C-coil
    for(let i=0;i<spine.length;i++){
      const amp=(.095-i*.015)*energy;
      const wave=Math.sin(time*3.8-i*.85)*amp;
      const coilBend=coil*(i-2)*.095-(i===4?coil*.18-hp*.35:0);
      spine[i].rotation.set(coilBend,wave+headTurn*NECK_WEIGHTS[i]+tailSwing*(2.2-i)*.085,roll*.24+(i===4?hr*.35:0));
    }
    // 3-bone tail whip: traveling wave lags behind spine for silky shark swimming & violent attack follow-through
    tail.rotation.y=tailSwing+tailCurl*.35;
    tail.skeleton.bones[1].rotation.set(coil*.26,Math.sin(time*3.8-1.45)*.24*energy+tailSwing*.48+tailCurl*.3,roll*.14);
    tail.skeleton.bones[2].rotation.set(coil*.15,Math.sin(time*3.8-2.3)*.30*energy+tailSwing*.32+tailCurl*.25,0);
    // Volume-preserving plush squash-and-stretch anchored to base model size
    const base=size||group.userData.baseScale||(group.userData.baseScale=group.scale.x||1);
    if(size)group.userData.baseScale=size;
    const sy=THREE.MathUtils.clamp(1+breath*.038+stretch*.20-squash*.32,.58,1.58);
    const sxz=1/Math.sqrt(sy);
    group.scale.set(base*sxz,base*sy,base*sxz*(1-stretch*.08+squash*.08));
    trunk.scale.y=1; // the whole rig breathes together so the neck seam stays closed
  };
  group.pose();return group;
}

// Smooth weights between neighbouring joints, as in the cat's procedural rig.
function skin(mesh,points,axis='z',direction=1){
  const geometry=mesh.geometry,p=geometry.attributes.position,indices=new Uint16Array(p.count*4),weights=new Float32Array(p.count*4);
  const coordinates=points.map(v=>v[axis]*direction);
  for(let i=0;i<p.count;i++){
    const v=p.getComponent(i,axis==='z'?2:1)*direction;let b=0;
    while(b<points.length-2&&v>coordinates[b+1])b++;
    const t=THREE.MathUtils.smoothstep(v,coordinates[b],coordinates[b+1]);
    indices[i*4]=b;indices[i*4+1]=b+1;weights[i*4]=1-t;weights[i*4+1]=t;
  }
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  const rigged=new THREE.SkinnedMesh(geometry,mesh.material);rigged.position.copy(mesh.position);mesh.parent.add(rigged);mesh.removeFromParent();
  const bones=points.map((p,i)=>{const bone=new THREE.Bone();bone.position.copy(p);if(i)bone.position.sub(points[i-1]);return bone;});
  for(let i=1;i<bones.length;i++)bones[i-1].add(bones[i]);rigged.add(bones[0]);rigged.updateMatrixWorld(true);rigged.bind(new THREE.Skeleton(bones));rigged.frustumCulled=false;
  return rigged;
}

function tint(geometry, color) {
  const p = geometry.attributes.position, colors = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    color(p.getX(i), p.getY(i), p.getZ(i), c);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

// A stuffed fin: rounded outline, two convex fabric panels meeting at the perimeter.
// The fat pillow profile and its UVs are the plush pass (docs/agents/where-things-live.md, the Shark).
function fin(points, normal, thickness) {
  thickness *= 1.4;
  const edge = new THREE.CatmullRomCurve3(points.map(p => V(...p)), true, 'centripetal');
  const N = 48, R = 12, centre = points.reduce((c, p) => c.add(V(...p)), V(0, 0, 0)).multiplyScalar(1 / points.length);
  const positions = [], uv = [], indices = [];
  for (const side of [-1, 1]) {
    const base = positions.length / 3;
    for (let r = 0; r <= R; r++) for (let i = 0; i <= N; i++) {
      const t = r / R, p = edge.getPoint(i / N).lerp(centre, 1 - t);
      // a rounded pillow edge, pulled in a little along the stitch row set in from the rim
      p.addScaledVector(normal, side * thickness * Math.sqrt(Math.cos(t * Math.PI / 2)) * (1 - .38 * Math.exp(-(((t - .8) / .07) ** 2))));
      positions.push(p.x, p.y, p.z); uv.push(i / N, FIN_V0 + .14 * t);
      if (r < R && i < N) {
        const a = base + r * (N + 1) + i, b = a + N + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices); g.computeVertexNormals();
  // Orient both panels outward independently of the outline's winding.
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) {
    const side = i < n.count / 2 ? -1 : 1;
    if ((n.getX(i) * normal.x + n.getY(i) * normal.y + n.getZ(i) * normal.z) * side < 0) {
      n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    }
  }
  // Back-face culling uses winding, not normals; match each panel to its outward normals.
  const p = g.attributes.position, a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0);
  for (let i = 0; i < indices.length; i += 3) {
    a.fromBufferAttribute(p, indices[i]); b.fromBufferAttribute(p, indices[i + 1]); c.fromBufferAttribute(p, indices[i + 2]);
    if (b.sub(a).cross(c.sub(a)).dot(V(n.getX(indices[i]), n.getY(indices[i]), n.getZ(indices[i]))) < 0) {
      [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
    }
  }
  g.setIndex(indices); g.userData.keepUV = true;
  return g;
}

// The painted skin, 1024x512, painted once. u goes round the body from the back seam; v runs tail to nose in
// the lower 80%. Above that: a white band (parts with no cloth UVs sample it, so their vertex colours show as they are)
// and the fins' strip, cloth with one row of stitches a little in from the edge.
const BODY_V = .8, PLAIN_V = .815, FIN_V0 = .84;
const rnd = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
function plushSkin(profile, rings, centreY, blue) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), Y = v => (1 - v) * H, hex = k => '#' + k.getHexString(), r = rnd(11);
  const thread = LOOK.color('shark-thread', '#f1ead8'), shade = 'rgba(8,16,28,.55)';
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.fillStyle = hex(blue); x.fillRect(0, Y(BODY_V), W, H);
  // The belly panel: where the old vertex paint turned cream (y under .082 on the round body)
  const edge = [];
  for (let i = 0; i <= rings; i++) {
    const p = profile.getPoint(i / rings), ca = THREE.MathUtils.clamp((.082 - centreY(p.x)) / Math.max(p.z, 1e-4), -1, 1);
    edge.push([Math.acos(ca) / (Math.PI * 2), i / rings * BODY_V, p.x]);
  }
  x.fillStyle = LOOK.color('shark-belly-panel', '#eeebe2'); x.beginPath();
  edge.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo'](u * W, Y(v))); [...edge].reverse().forEach(([u, v]) => x.lineTo((1 - u) * W, Y(v))); x.closePath(); x.fill();
  // A darker back down the spine seam, and soft mottling in the pile
  for (const u0 of [0, 1]) { const g = x.createLinearGradient(u0 * W, 0, (u0 ? .78 : .22) * W, 0); g.addColorStop(0, 'rgba(10,22,40,.38)'); g.addColorStop(1, 'rgba(10,22,40,0)'); x.fillStyle = g; x.fillRect(u0 ? .78 * W : 0, Y(BODY_V), .22 * W, H); }
  for (let i = 0; i < 900; i++) { const px = r() * W, py = Y(r() * BODY_V), s = 6 + r() * 22; x.fillStyle = r() < .5 ? 'rgba(255,255,255,.035)' : 'rgba(0,10,25,.045)'; x.beginPath(); x.ellipse(px, py, s * .6, s * 1.6, 0, 0, 7); x.fill(); }
  // A seam: a dark crease with cream zig-zag stitches across it
  const stitch = (pts, zig = 5, step = 9) => {
    x.strokeStyle = shade; x.lineWidth = 3.2; x.beginPath(); pts.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a, b)); x.stroke();
    x.strokeStyle = thread; x.lineWidth = 2; x.lineCap = 'round';
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], d = Math.hypot(bx - ax, by - ay); if (!d) continue;
      const nx = -(by - ay) / d, ny = (bx - ax) / d;
      for (; acc < d; acc += step) { const t = acc / d, mx = ax + (bx - ax) * t, my = ay + (by - ay) * t; x.beginPath(); x.moveTo(mx - nx * zig, my - ny * zig); x.lineTo(mx + nx * zig, my + ny * zig); x.stroke(); }
      acc -= d;
    }
  };
  const side = edge.filter(e => e[0] > .02 && e[0] < .48);
  stitch(side.map(([u, v]) => [u * W, Y(v)]), 6, 10);
  stitch(side.map(([u, v]) => [(1 - u) * W, Y(v)]), 6, 10);
  for (const u of [.002, .998, .5]) stitch([[u * W, Y(.03)], [u * W, Y(BODY_V - .03)]], 4, 8);   // spine and belly seams
  for (const z of NECK_TAIL) { const e = edge.reduce((a, b) => Math.abs(b[2] - z) < Math.abs(a[2] - z) ? b : a); stitch([[0, Y(e[1])], [W, Y(e[1])]], 4, 9); }   // gathered rings at the neck and tail joints
  // Wear: a sewn-on patch on one flank and a sutured scar over the snout
  const tilt = .18, px0 = .2 * W, py0 = Y(.42), q = (a, b) => [px0 + a * Math.cos(tilt) - b * Math.sin(tilt), py0 + a * Math.sin(tilt) + b * Math.cos(tilt)];
  x.save(); x.translate(px0, py0); x.rotate(tilt); x.fillStyle = LOOK.color('shark-patch', '#375674'); x.fillRect(-34, -30, 68, 60); x.restore();
  stitch([q(-34, -30), q(34, -30), q(34, 30), q(-34, 30), q(-34, -30)], 5, 11);
  stitch([[.86 * W, Y(.735)], [.90 * W, Y(.70)], [.93 * W, Y(.655)]], 8, 9);
  x.fillStyle = LOOK.color('shark-fin-cloth', '#93a9c2'); x.fillRect(0, 0, W, Y(FIN_V0 - .005));
  x.strokeStyle = shade; x.lineWidth = 2.5; x.setLineDash([9, 6]); x.beginPath(); x.moveTo(0, Y(FIN_V0 + .112)); x.lineTo(W, Y(FIN_V0 + .112)); x.stroke(); x.setLineDash([]);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
// Short fleece pile as a tiling normal map (not on Low graphics)
function fleeceNormal() {
  const S = 256, h = new Float32Array(S * S), r = rnd(5);
  for (let k = 0; k < 2600; k++) { const cx = r() * S, cy = r() * S, rad = 2 + r() * 3.5, d = .4 + r() * .6, ri = Math.ceil(rad);
    for (let dy = -ri; dy <= ri; dy++) for (let dx = -ri; dx <= ri; dx++) { const q = (dx * dx + dy * dy) / (rad * rad); if (q < 1) h[((cy + dy + S | 0) % S) * S + ((cx + dx + S | 0) % S)] += d * (1 - q); } }
  const px = new Uint8Array(S * S * 4), at = (a, b) => h[((b + S) % S) * S + (a + S) % S];
  for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) { const nx = (at(xx - 1, y) - at(xx + 1, y)) * 1.6, ny = (at(xx, y - 1) - at(xx, y + 1)) * 1.6, l = Math.hypot(nx, ny, 1);
    px.set([(nx / l * .5 + .5) * 255, (ny / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255, 255], (y * S + xx) * 4); }
  const t = new THREE.DataTexture(px, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const NECK_TAIL = [.23, -.25];   // z of the head and tail joints (the body's index split below)

// The fin that circles above the quilt (shark.js) is cut from the same cloth as the real fins.
export function finCloth(geometry) {
  const n = geometry.attributes.position.count, blue = new THREE.Color(LOOK.color('shark-blue', '#476f91'));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [blue.r, blue.g, blue.b]).flat(), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [.5, FIN_V0 + .05]).flat(), 2));
  return geometry;
}

// The shark's illusion (src/shark.js): see-through copies of its materials, with their own floor
// clip plane, so the copy can fade and sink without touching the real shark's shared ones.
export function ghostly(group, opacity) {
  const plane = new THREE.Plane(V(0, 1, 0), 1000), made = new Map();
  group.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = false;
    if (!made.has(o.material)) made.set(o.material, Object.assign(o.material.clone(), { transparent: true, opacity, clippingPlanes: [plane], onBeforeCompile: o.material.onBeforeCompile, customProgramCacheKey: o.material.customProgramCacheKey }));   // a clone drops standOut's patch
    o.material = made.get(o.material);
  });
  group.rig.mat = group.rig.trunk.material; group.rig.clipPlane = plane;
  return group;
}

export function buildShark() {
  if(SHARED)return riggedClone(SHARED);
  const blue = new THREE.Color(LOOK.color('shark-blue', '#476f91'));
  const cream = new THREE.Color(LOOK.color('shark-belly', '#e7e3d6'));
  const pink = new THREE.Color(LOOK.color('shark-mouth', '#8c2830'));
  const ring = new THREE.Color(LOOK.color('hostile-shark', '#ff6548'));
  const dark = new THREE.Color(LOOK.color('shark-eye', '#181d23'));
  const seam = blue.clone().multiplyScalar(0.64), white = new THREE.Color(1, 1, 1);
  const solid = color => (x, y, z, out) => out.copy(color);
  const cloth = [], head = [], jaw = [], eyes = [], flippers = [[], []], tail = [];
  const paint = (x, y, z, out) => {
    const belly = 1 - THREE.MathUtils.smoothstep(y, 0.065, 0.09);
    return out.copy(blue).lerp(cream, belly);
  };
  // A single continuous body, softly squashed underneath and tapering into the tail stock.
  // z, half-width, half-height, centre height; the nose is deliberately blunt.
  const profile = new THREE.CatmullRomCurve3([
    V(-0.49, 0.005, 0.009), V(-0.39, 0.034, 0.04), V(-0.25, 0.082, 0.071),
    V(-0.08, 0.135, 0.114), V(0.10, 0.157, 0.139), V(0.25, 0.139, 0.12),
    V(0.36, 0.101, 0.087), V(0.425, 0.06, 0.052), V(0.452, 0.001, 0.001),
  ]);
  const pos = [], uv = [], index = [], headIndex = [], tailIndex=[], rings = 96, sides = 64;
  const centreY = z => .045 + .10 * THREE.MathUtils.smoothstep(z,-.4,.1) + .012 * THREE.MathUtils.smoothstep(z,.25,.45);
  for (let r = 0; r <= rings; r++) {
    const p = profile.getPoint(r / rings), cy = centreY(p.x);
    for (let i = 0; i <= sides; i++) {
      const a = i / sides * Math.PI * 2, u = i / sides;
      // Stuffing: soft lumps along the body, puckers where the spine and belly seams pull, gathers at the neck and tail rings
      const seamPull = Math.exp(-((Math.min(u, 1 - u) / .02) ** 2)) + Math.exp(-(((u - .5) / .02) ** 2));
      const ringPull = NECK_TAIL.reduce((sum, z) => sum + Math.exp(-(((p.x - z) / .014) ** 2)), 0);
      const k = (1 + .035 * Math.sin(r * .21 + 1.3) * Math.sin(a * 2 + .5) + .022 * Math.sin(r * .47) * Math.cos(a * 3))
        * (1 - .05 * seamPull * (.6 + .4 * Math.cos(r / rings * Math.PI * 92))) * (1 - .05 * ringPull * (.7 + .3 * Math.cos(a * 22)));
      pos.push(Math.sin(a) * p.y * k, Math.max(0.004, cy + Math.cos(a) * p.z * k), p.x);
      uv.push(u, r / rings * BODY_V);
      if (r < rings && i < sides) {
        const k = r * (sides + 1) + i, j = k + sides + 1;
        (p.x > NECK_TAIL[0] ? headIndex : p.x<NECK_TAIL[1]?tailIndex:index).push(k, j, k + 1, j, j + 1, k + 1);
      }
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  body.setIndex([...index,...headIndex,...tailIndex]);body.userData.keepUV=true;
  const bodyPos=body.attributes.position;
  for(let i=0;i<bodyPos.count;i++){
    const floorY=THREE.MathUtils.lerp(.004,.128,THREE.MathUtils.smoothstep(bodyPos.getZ(i),.08,.23));
    bodyPos.setY(i,Math.max(bodyPos.getY(i),floorY));
  }
  tint(body,solid(white));body.computeVertexNormals();   // the skin carries the colour
  const skull=body.clone(); skull.setIndex(headIndex); head.push(skull);
  const stock=body.clone();stock.setIndex(tailIndex);tail.push(stock);
  body.setIndex(index); cloth.push(body);
  cloth.push(tint(ellipsoid(0,.067,-.25,.083,.072,.035),paint)); // soft overlap conceals the tail joint
  // Swept dorsal, paired flippers, small pelvic fins and the tall asymmetric tail.
  cloth.push(tint(fin([[0,.21,.12],[0,.42,.015],[0,.43,-.025],[0,.25,-.11],[0,.17,-.19]], V(1,0,0), .022), solid(blue)));
  for (const s of [-1, 1]) {
    flippers[s<0?0:1].push(tint(fin([[s*.105,.09,.20],[s*.18,-.10,.18],[s*.29,-.23,.015],[s*.28,-.23,-.055],[s*.12,.02,-.015]], V(0,0,1), .035), solid(blue)));
    tail.push(tint(fin([[s*.059,.05,-.23],[s*.14,.013,-.33],[s*.115,.015,-.37],[s*.035,.04,-.32]], V(0,1,0), .009), solid(blue)));
  }
  tail.push(tint(fin([[0,.07,-.41],[0,.25,-.55],[0,.26,-.59],[0,.08,-.57],[0,.016,-.65],[0,.003,-.60],[0,.012,-.49]], V(1,0,0), .016), solid(blue)));
  // A broad chin joining the cheek hinges, with horizontal mouth floor and roof.
  // The old front-facing pink oval was a plate floating in front of a closed snout.
  const jawOutline=Array.from({length:12},(_,i)=>{const a=i/12*Math.PI*2;return[Math.sin(a)*.12,.101,.328+Math.cos(a)*.11];});
  const chinLens=fin(jawOutline,V(0,1,0),.036/1.4),chinPos=chinLens.attributes.position;
  for(let i=0;i<chinPos.count;i++)if(chinPos.getY(i)>.101)chinPos.setY(i,.106);
  chinLens.computeVertexNormals();chinLens.userData.keepUV=false;jaw.push(tint(chinLens,solid(cream)));
  // Red felt lines the mouth, with a felt tongue on its floor
  jaw.push(tint(ellipsoid(0,.106,.328,.105,.003,.096),solid(pink)));
  jaw.push(tint(ellipsoid(0,.110,.322,.042,.0055,.058), solid(new THREE.Color(LOOK.color('shark-tongue', '#b8434d')))));
  head.push(tint(ellipsoid(0,.124,.324,.103,.004,.100), solid(pink)));
  head.push(tint(ellipsoid(0,.12,.245,.105,.038,.012), solid(pink.clone().multiplyScalar(.45))));
  // Thick felt teeth in two lengths, long and short in turn, each leaning a little.
  for (const row of [-1, 1]) for (let i = -4; i <= 4; i++) {
    const x = i * .021, y = row>0?.125:.109, long = !(i & 1), L = long ? .023 : .016;
    const shape = new THREE.Shape();
    shape.moveTo(x-.0105,y); shape.lineTo(x+.0105,y); shape.lineTo(x+(long?-.002:.002),y-row*L); shape.closePath();
    (row>0?head:jaw).push(tint(new THREE.ExtrudeGeometry(shape,{depth:.006,bevelEnabled:false}).translate(0,0,.431-.13*(x/.12)**2),solid(cream)));
  }
  for (const s of [-1, 1]) {
    // Embroidered eyes sit flush to the side of the snout, facing slightly forward, over a red felt ring.
    eyes.push(tint(ellipsoid(0,0,0,.003,.021,.024).rotateY(s * -.38).translate(s*.1255,.167,.276), solid(ring)));
    const eye = ellipsoid(0,0,0,.0045,.017,.020).rotateY(s * -.38).translate(s*.126,.167,.276);
    eyes.push(tint(eye, solid(dark)));
    eyes.push(tint(ellipsoid(s*.1305,.162,.280,.002,.004,.004),solid(cream)));
    // An angry fabric lid covers the top of each eye, sloping down toward the nose,
    // with a dark stitched brow along its edge. Both close with the blink.
    const browY=z=>.011-z*.62,arc=Array.from({length:17},(_,i)=>{const z=(i/8-1)*.0235;return[z,Math.max(.0001,.021*Math.sqrt(1-(z/.0235)**2))];});
    const lid=new THREE.Shape([...arc,...arc.reverse().map(([z,y])=>[z,Math.min(y,browY(z))])].map(([z,y])=>new THREE.Vector2(z,y)));
    const toEye=g=>g.rotateY(s*-.38).translate(s*.126,.167,.276);
    eyes.push(tint(toEye(new THREE.ExtrudeGeometry(lid,{depth:.009,bevelEnabled:false}).translate(0,0,-.0045).rotateY(-Math.PI/2)),solid(blue.clone().multiplyScalar(.88))));
    const brow=[-.027,0,.031].map(z=>V(s*(z?.005:.0058),browY(z),z));
    eyes.push(tint(toEye(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(brow),12,.0028,6)),solid(dark)));
    // Three short, stitched gill arcs behind each eye.
    for (let k=0;k<3;k++) {
      const z=.195-k*.027;
      const pts=[V(s*.145,.17,z),V(s*.152,.14,z-.004),V(s*.143,.115,z-.011)];
      cloth.push(tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),12,.0012,5),solid(seam)));
    }
  }
  // The sewn centre line continues over the tail; subtle, not a hard cartoon outline.
  const stitches=[[],[]];
  for(let i=6;i<=76;i+=3){const p=profile.getPoint(i/96);if(p.x>NECK_TAIL[0])continue;const cy=centreY(p.x);stitches[p.x<NECK_TAIL[1]?1:0].push(V(0,cy+p.z+.0006,p.x));}
  for(let i=0;i<2;i++)if(stitches[i].length>1)(i?tail:cloth).push(tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stitches[i]),64,.0008,5),solid(seam)));
  const group = new THREE.Group(); group.name = 'Blahaj shark boss';
  const merge = parts => {
    // Parts with no cloth UVs keep their own spread, squeezed into the white band: a single UV point would leave the
    // fleece normal map no direction to lie along (it speckled the mouth)
    for (const g of parts) if (!g.userData.keepUV && g.attributes.uv) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i), PLAIN_V + .008 * (THREE.MathUtils.euclideanModulo(a.getY(i), 1) - .5)); }
    const flat = parts.map(g => g.index ? g.toNonIndexed() : g);
    const result = mergeGeometries(flat);
    for (const g of new Set([...parts,...flat])) g.dispose();
    result.computeBoundingSphere(); return result;
  };
  const floorPlane=new THREE.Plane(V(0,1,0),1000);
  const fleece=LOOK.num('shark-fleece',.9);
  const mat = new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.96,metalness:0,clippingPlanes:[floorPlane],clipShadows:true,
    sheen:.9,sheenRoughness:.55,sheenColor:blue.clone().lerp(white,.45),side:THREE.DoubleSide,map:plushSkin(profile,rings,centreY,blue),
    normalMap:fleeceNormal(),normalScale:new THREE.Vector2(fleece,fleece)});
  mat.userData.liteOff=['normalMap'];   // Low graphics draws it without the fleece (lite-materials.js)
  standOut(mat,{base:LOOK.num('shark-glow',.2),rim:LOOK.num('shark-rim',.3)});   // the fabric shows in the dark bedroom
  const piece=(parts,pivot,parent=group,material=mat)=>{
    for(const g of parts)g.translate(-pivot.x,-pivot.y,-pivot.z);
    const mesh=new THREE.Mesh(merge(parts),material);mesh.position.copy(pivot);parent.add(mesh);return mesh;
  };
  const trunk=skin(piece(cloth,V(0,0,0)),[-.25,-.12,.04,.16,.23].map(z=>V(0,.10,z)));
  const skullMesh=piece(head,V(0,.15,.23));
  const chin=piece(jaw,V(0,.10,.235));
  const eyeMesh=piece(eyes,V(0,.15,.23),group,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,clippingPlanes:[floorPlane],clipShadows:true}));
  const fins=flippers.map((parts,i)=>skin(piece(parts,V(i? .115:-.115,.08,.12)),[V(0,0,0),V(i?.08:-.08,-.16,-.05)],'y',-1));
  const tailMesh=skin(piece(tail,V(0,.067,-.25)),[V(0,0,0),V(0,0,-.18),V(0,0,-.35)],'z',-1);
  group.updateMatrixWorld(true);
  for(const m of [skullMesh,chin,eyeMesh])trunk.skeleton.bones[4].attach(m);
  for(const m of fins)trunk.skeleton.bones[2].attach(m);
  trunk.skeleton.bones[0].attach(tailMesh);
  group.updateMatrixWorld(true);
  // Rebind moved skin roots in their final attachment space.
  for(const m of [...fins,tailMesh])m.bind(m.skeleton);
  [trunk,skullMesh,chin,eyeMesh,...fins,tailMesh].forEach((m,i)=>m.name='shark-part-'+i);
  group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.noCollide = true; } });
  SHARED=group;return riggedClone(SHARED);
}
