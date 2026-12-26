// The new world's eyes, tentacles and oral arms (all of its cosmetics: wild.js). Each stands in for a plain one, for no
// more draws: an eye is one flat piece pressed on to the bell with the eye painted on it, a tentacle style is a few lines
// in the tentacles' own shader (tentacles.js), and an arm is one mesh that hangs from the same chain (arms.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dice, noise, mix, smooth, v3, tube } from './wild-looks.js';

const TAU = Math.PI * 2;
const picture = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
};

// --- Eyes -------------------------------------------------------------------
// r: how big (as character.js eyeR), w and h how far the painting reaches from the eye's middle, in eye sizes.
// paint(g, side, eye): one eye, x right, y down, 1 = the eye's size; side -1 the left one, 1 the right one; eye(l, s)
// the player's eye colour at lightness l (0 to 1) and at most s strong
const css = (h, s, l, a = 1) => `hsla(${h * 360}, ${s * 100}%, ${l * 100}%, ${a})`;
function round(g, x, y, r, stops, dx = 0, dy = 0, r0 = 0) {
  const f = g.createRadialGradient(x + dx, y + dy, r0, x, y, r);
  for (const [at, c] of stops) f.addColorStop(at, c);
  g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}
// a sliver of light: thick in its middle, nothing at its ends
function sliver(g, x, y, r, from, to, thick, color) {
  g.fillStyle = color; g.beginPath(); g.arc(x, y, r, from, to);
  const a = (from + to) / 2; g.arc(x - Math.cos(a) * thick, y - Math.sin(a) * thick, r, to, from, true); g.fill();
}
export const eyes = {
  // the Loomwalker's: a wolf spider's eyes, two great ones and the small ones set round them
  loom: { name: 'Loom eyes', r: 0.125, w: 1.42, h: 1.36, glow: 0.8, paint(g, side, eye) {
    for (const [x, y, r] of [[1.1, -0.26, 0.24], [0.6, -0.96, 0.36], [-0.22, -1.1, 0.17], [0.86, 0.78, 0.17], [0, 0.06, 0.84]]) {
      const X = x * side;
      round(g, X, y, r * 1.2, [[0.72, 'rgba(3,6,8,0.9)'], [1, 'rgba(3,6,8,0)']]);                        // the socket it sits in
      round(g, X, y, r, [[0, eye(0.34, 0.75)], [0.22, eye(0.17, 0.75)], [0.6, eye(0.045, 0.6)], [1, '#010203']], 0.1 * r, r * 0.5);   // light come back from far inside it
      g.lineWidth = r * 0.04; g.strokeStyle = 'rgba(143,248,230,0.32)'; g.beginPath(); g.arc(X, y, r * 0.95, 0.5, Math.PI - 0.3); g.stroke();
      sliver(g, X, y, r * 0.8, Math.PI * 1.1, Math.PI * 1.55, r * 0.075, '#e4fff9');
      round(g, X - r * 0.36, y - r * 0.36, r * 0.05, [[0, '#e4fff9'], [1, 'rgba(143,248,230,0)']]);
    }
  } },
  // the Wrackhound's: a fire seen through a door that is not quite shut
  wrack: { name: 'Wrack eyes', r: 0.125, w: 1.3, h: 1.1, glow: 1.5, paint(g, side) {
    g.scale(side, 1); g.rotate(0.07);   // (its outer corner the lower one: an old hound's, more sorrow than anger)
    const almond = (k) => { g.beginPath(); g.moveTo(-0.94 * k, 0.1 * k); g.bezierCurveTo(-0.74 * k, -0.6 * k, 0.24 * k, -0.94 * k, 1.04 * k, 0.12 * k); g.bezierCurveTo(0.6 * k, 0.66 * k, -0.5 * k, 0.84 * k, -0.94 * k, 0.1 * k); g.closePath(); };
    for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(4,3,7,0.2)'; almond(1.18 - i * 0.03); g.fill(); }
    g.save(); almond(1); g.clip();
    g.fillStyle = '#030205'; g.fillRect(-2, -2, 4, 4);
    g.save(); g.scale(0.62, 1); round(g, 0.05, 0.05, 0.9, [[0, 'rgba(170,40,8,0.8)'], [0.3, 'rgba(84,16,6,0.6)'], [1, 'rgba(12,3,6,0)']]); g.restore();   // how far back it goes
    const slit = (k, h) => { g.beginPath(); g.moveTo(0.1, -0.6 * h); g.bezierCurveTo(0.05 + 0.17 * k, -0.2, 0.04 + 0.17 * k, 0.2, 0, 0.53 * h); g.bezierCurveTo(0.03 - 0.17 * k, 0.2, 0.05 - 0.17 * k, -0.2, 0.1, -0.6 * h); g.closePath(); };

    const fill = (k, h, stops) => { const f = g.createLinearGradient(0, -0.6, 0, 0.53); for (const [at, c] of stops) f.addColorStop(at, c); g.fillStyle = f; slit(k, h); g.fill(); };
    fill(1.3, 1, [[0, 'rgba(255,70,10,0)'], [0.25, '#e23c06'], [0.55, '#ff7a22'], [0.85, '#d23204'], [1, 'rgba(255,70,10,0)']]);   // its rim, hot
    fill(0.86, 0.93, [[0, '#1c0503'], [0.3, '#5c1404'], [0.58, '#a83406'], [1, '#1c0503']]);
    fill(0.42, 0.74, [[0, 'rgba(255,162,28,0)'], [0.35, '#ff9a1c'], [0.58, '#ffe2a0'], [0.8, '#ff9a1c'], [1, 'rgba(255,162,28,0)']]);
    for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(2,1,4,0.34)'; const d = i * 0.055; g.beginPath(); g.moveTo(-1.2, 0.14 - d); g.bezierCurveTo(-0.62, -0.26 - d, 0.3, -0.58 - d, 1.2, 0.02 - d); g.lineTo(1.2, -1.2); g.lineTo(-1.2, -1.2); g.fill(); }   // the lid's shadow over the top of it
    g.restore();
    const lid = g.createLinearGradient(-0.9, 0, 0.9, 0); lid.addColorStop(0, 'rgba(255,110,40,0)'); lid.addColorStop(0.5, 'rgba(255,128,48,0.6)'); lid.addColorStop(1, 'rgba(255,110,40,0)');
    g.lineWidth = 0.026; g.strokeStyle = lid; g.beginPath(); g.moveTo(-0.9, 0.22); g.bezierCurveTo(-0.46, 0.78, 0.56, 0.62, 0.98, 0.17); g.stroke();
  } },
  // the Morrowstrand's morning, as the Farbell sees it: from under the sea
  tideeyes: { name: 'Dawn eyes', r: 0.12, w: 1.2, h: 1.2, glow: 1.15, paint(g, side, eye) {
    round(g, 0, 0, 1.16, [[0.8, 'rgba(4,5,12,0.92)'], [1, 'rgba(4,5,12,0)']]);
    g.save(); g.beginPath(); g.arc(0, 0, 0.97, 0, TAU); g.clip();
    round(g, 0, 0.1, 1.1, [[0, eye(0.1, 0.7)], [0.6, eye(0.045, 0.7)], [1, '#010207']]);
    const sun = -0.12 * side, Y = 0.36;
    g.save(); g.beginPath(); g.rect(-1, -1, 2, 1 + Y); g.clip();                                          // over the line: the sky, only just
    g.save(); g.translate(sun, Y); g.scale(1, 0.62); round(g, 0, 0, 1.02, [[0, 'rgba(255,190,130,1)'], [0.2, 'rgba(242,140,112,0.8)'], [0.5, 'rgba(122,62,104,0.42)'], [1, 'rgba(38,40,96,0)']]); g.restore();
    round(g, sun, Y + 0.07, 0.25, [[0, '#fffbe8'], [0.8, '#ffe9b8'], [1, 'rgba(255,200,140,0)']]);
    g.restore();
    g.save(); g.beginPath(); g.rect(-1, Y, 2, 1); g.clip(); g.translate(sun, Y); g.scale(1, 0.5); round(g, 0, 0, 0.8, [[0, 'rgba(255,176,120,0.6)'], [0.35, 'rgba(190,92,96,0.3)'], [1, 'rgba(70,40,90,0)']]); g.restore();   // and its light going down into the deep
    const line = g.createLinearGradient(-0.95, 0, 0.95, 0), m = 0.5 + sun / 1.9;
    for (const [at, c] of [[0, 'rgba(242,171,146,0)'], [m - 0.25, 'rgba(255,176,128,0.8)'], [m, '#fff6dc'], [m + 0.25, 'rgba(255,176,128,0.8)'], [1, 'rgba(242,171,146,0)']]) line.addColorStop(at, c);
    g.fillStyle = line; g.beginPath(); g.moveTo(-0.95, Y + 0.02); g.quadraticCurveTo(0, Y - 0.05, 0.95, Y + 0.02); g.quadraticCurveTo(0, Y + 0.035, -0.95, Y + 0.02); g.fill();
    round(g, 0, 0, 1, [[0.6, 'rgba(1,2,7,0)'], [1, 'rgba(1,2,7,0.95)']]);                                 // darker round its edge: a still, deep pool
    g.restore();
    sliver(g, 0, 0, 0.84, Math.PI * 1.14, Math.PI * 1.42, 0.035, 'rgba(214,226,255,0.55)');
  } },
};
// The two eyes' picture and material (one for both), and the piece one eye is painted on
export function eyeMaterial(E, color) {
  const S = 256, hsl = new THREE.Color(color).getHSL({}), eye = (l, s) => css(hsl.h, Math.min(s, hsl.s), l);
  const map = picture(S * 2, S, (g) => { for (const side of [-1, 1]) { g.save(); g.translate(S * (side < 0 ? 0.5 : 1.5), S / 2); g.scale(S / 2 / E.w, S / 2 / E.h); E.paint(g, side, eye); g.restore(); } });
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: new THREE.Color('#ffffff'), emissiveIntensity: E.glow, roughness: 0.22, transparent: true, depthWrite: false });
}
export function eyePiece(E, r, side) {
  const g = new THREE.RingGeometry(0, 1, 32, 6), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / 2 + (side < 0 ? 0 : 0.5));
  return g.scale(E.w * r, E.h * r, 1);
}

// --- Tentacles ----------------------------------------------------------------
// As STYLES in tentacles.js, and: rings, how many to each link of its chain; clear: seen through; vertex, run where a
// ring is shaped (tC and tS go round it, tR its radius, tWide and tThin its two half-widths, tPush how far it is pushed
// off its flat side); fragment, before the strike's burn (which covers it): vLimb (0 root to 1 tip, -1 to 1 across),
// uLimbT its clock, which holds still under Reduce effects, uLimbTip the tip's colour. What it draws fades with `opacity`.
// Its lights sit on every third link, seven to a tentacle: limbAt counts them from the root
const LIGHTS = 'float limbAt = vLimb.x * 6.6667 - 0.3333, limbN = floor(limbAt + 0.5), limbD = limbAt - limbN;';
export const tentacleStyles = {
  // a deep-sea comb jelly's fishing line: glass, and one small light after another going down it
  lightline: { name: 'Lantern line', bead: 1.5, wide: 1.0, thin: 1.0, twist: 0, rings: 2, clear: true,
    fragment: /* glsl */`{
      ${LIGHTS}
      float nv = saturate(abs(dot(normal, normalize(vViewPosition)))), edge = pow(1.0 - nv, 1.8), core = nv * nv, lamp = exp(-limbD * limbD * 34.0) * (0.35 + 0.65 * core), halo = exp(-limbD * limbD * 7.0);
      float on = pow(0.5 + 0.5 * cos(6.28318 * (uLimbT * 0.2 - limbN / 7.0 + vTentacleId * 0.382)), 5.0), nerve = smoothstep(0.93, 1.0, nv);
      vec3 light = mix(uLimbTip, vec3(1.0), 0.4 * on);
      diffuseColor.rgb *= 0.3;
      totalEmissiveRadiance = emissive * (0.16 + 1.1 * edge + 0.6 * nerve) + light * (lamp * (1.3 + 3.2 * on) + halo * (0.12 + 0.9 * on));
      diffuseColor.a = opacity * saturate(0.2 + 0.65 * edge + 0.35 * nerve + lamp * (0.9 + on) + halo * (0.1 + 0.4 * on));
    }` },
  // the sea's own weed: a dark strap ruffled down both edges, its bladders lit from inside
  kelp: { name: 'Kelp', bead: 1, wide: 1.9, thin: 0.3, twist: Math.PI * 1.3, rings: 3,
    vertex: /* glsl */`{
      float s = aTentacle.y / 20.0, at = s * 6.6667 - 0.3333, d = at - floor(at + 0.5), wave = aTentacle.y * 2.1 + (tC > 0.0 ? 0.0 : 1.9) + aTentacle.x * 2.0;
      tWide = (1.9 + 0.3 * sin(wave * 1.3)) * smoothstep(-0.05, 0.16, s) * (1.0 - 0.2 * s) * (1.0 - 0.6 * smoothstep(0.85, 1.0, s));
      tThin = 0.12 + 0.75 * exp(-d * d * 130.0) * smoothstep(0.02, 0.1, s);
      tPush = 0.75 * tC * abs(tC) * sin(wave) * smoothstep(0.05, 0.2, s) * (1.0 - 0.8 * smoothstep(0.75, 1.0, s));
    }`,
    fragment: /* glsl */`{
      ${LIGHTS}
      float x = abs(vLimb.y), nv = saturate(abs(dot(normal, normalize(vViewPosition)))), off = limbD * limbD * 90.0 + x * x * 7.0;
      float pod = exp(-off * off), halo = exp(-off * 0.45), edge = smoothstep(0.6, 1.0, x), rib = 1.0 - smoothstep(0.0, 0.12, x);
      float vein = 0.5 + 0.5 * sin(x * 13.0 - vLimb.x * 170.0), breath = 0.7 + 0.3 * sin(uLimbT * 1.1 - limbN * 0.9 + vTentacleId * 2.4);
      vec3 weed = mix(vec3(0.03, 0.05, 0.018), emissive * 0.12, 0.45);
      diffuseColor.rgb = mix(weed * (1.0 + 0.2 * vein), diffuseColor.rgb, smoothstep(1.0, 0.5, opacity));   // (a Mirage's is as pale as the rest of it)
      totalEmissiveRadiance = weed * (0.2 + 0.1 * vein) + emissive * (0.4 * edge * edge * edge + 0.05 * rib) + mix(emissive, uLimbTip, 0.4) * breath * (pod * (0.4 + 1.1 * nv) + 0.16 * halo);
    }` },
};

// --- Oral arms ------------------------------------------------------------------
// len, width, frill, twist: shares of the species' own arms (character.js ARM_STYLES), most: never longer than this. material(m, k): change the arms' material, once
// ; build(i, A, tint, gold): arm i of A.n, tint their colour (gold: polished gold), as one mesh hanging from the pivot, +z away from the jelly's middle
const armDepth = (geo, at) => { const n = geo.attributes.position.count, d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = at(i); geo.setAttribute('armDepth', new THREE.BufferAttribute(d, 1)); return geo; };
export const armStyles = {
  // old sails on the wreck, or what is left of a jelly the tide has had: cloth you can see through, coming apart
  veils: { name: 'Torn veils', len: 1.5, most: 0.84, width: 4, frill: 1, twist: 1,
    material(m) {
      const S = 256;
      m.map = m.emissiveMap = picture(S, S * 2, (g) => {
        const rnd = dice(23), W = S, H = S * 2, end = (x) => H * (0.84 + 0.12 * noise(x / 34, 3) + 0.05 * noise(x / 9, 9) - 0.14 * Math.abs(x / W - 0.5));
        for (let x = 0; x < W; x++) {   // thread by thread: sheer, brighter at both edges and along its torn end
          const e = Math.abs(x / W - 0.5) * 2, hem = Math.pow(e, 14), weave = 0.5 + 0.5 * noise(x / 2.3, 1), fold = 0.5 + 0.5 * noise(x / 26, 5);
          const a = 0.22 + 0.06 * weave + 0.24 * fold * fold + 0.75 * hem, y1 = end(x), l = Math.round(140 + 60 * fold + 55 * hem), f = g.createLinearGradient(0, 0, 0, y1);
          for (const [at, k] of [[0, 1.3], [0.5, 0.9], [0.9, 0.9], [0.965, 1.7], [0.985, 2.6], [1, 0]]) f.addColorStop(at, `rgba(${l},${l},${l},${Math.min(1, a * k)})`);
          g.fillStyle = f; g.fillRect(x, 0, 1, y1);
        }
        g.lineCap = 'round';
        for (let i = 0; i < 8; i++) {   // tears that run up from the hem, their edges catching the light, and a few holes worn in it
          const x = W * (0.1 + 0.8 * (i + rnd()) / 8), y = H * (0.4 + 0.34 * rnd()), w = 3 + 11 * rnd(), rip = () => { g.beginPath(); g.moveTo(x - w, H); g.quadraticCurveTo(x - w * 0.3, (y + H) / 2, x, y); g.quadraticCurveTo(x + w * 1.6, (y + H) / 2, x + w * 0.8, H); };
          g.globalCompositeOperation = 'source-atop'; g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 4; rip(); g.stroke();
          g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; rip(); g.fill();
        }
        for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(W * (0.12 + 0.76 * rnd()), H * (0.35 + 0.4 * rnd()), 2 + 6 * rnd(), 5 + 17 * rnd(), rnd() - 0.5, 0, TAU); g.fill(); }
        g.globalCompositeOperation = 'source-over';   // loose threads
        for (let i = 0; i < 16; i++) { const x = W * rnd(), y = end(x) * 0.95, l = H * (0.03 + 0.1 * rnd()); g.strokeStyle = `rgba(255,255,255,${0.25 + 0.4 * rnd()})`; g.lineWidth = 0.8 + 0.8 * rnd(); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14 * (rnd() - 0.5), y + l / 2, x + 24 * (rnd() - 0.5), Math.min(H - 2, y + l)); g.stroke(); }
      });
      m.opacity = 1; m.depthWrite = false; m.emissiveIntensity *= 2.4;
    },
    build(i, { len: L, width: W, twist }) {
      const g = new THREE.PlaneGeometry(1, L, 18, 26).translate(0, -L / 2, 0), p = g.attributes.position;
      for (let q = 0; q < p.count; q++) {
        const u = p.getX(q) * 2, f = -p.getY(q) / L, open = mix(0.3, 1, smooth(0, 0.5, f)), a = u * 1.15 + f * twist * 0.3 + i * 0.7;
        // gathered at the root, falling open into a loose curl of cloth, deep folds in it
        const fold = (0.13 * Math.sin(u * 6 + i * 2 + f * 2.5) + 0.05 * Math.sin(u * 11 + f * 7 + i)) * W * open * (0.5 + f), r = W * 0.42 * open + fold;
        // (the play camera looks down on the bell from behind: past its rim they stream outward, so that they show from there)
        const out = L * 0.54 * smooth(0.25, 1, f);
        p.setXYZ(q, Math.sin(a) * r * (1 + 0.35 * f), p.getY(q) * (1 - 0.1 * Math.abs(Math.sin(u * 2.3 + i))) + out * 0.25, Math.cos(a) * r - W * 0.22 * open + out);
      }
      g.computeVertexNormals();
      return armDepth(g, (q) => Math.min(1, -p.getY(q) / L));
    } },
  // the Shellwarden's: strong at the root, the ends curled up and out, her two rows of suckers inside the curl
  wardenarms: { name: 'Warden arms', len: 1.05, most: 0.54, width: 1, frill: 1, twist: 1,
    material(m) { if (m.metalness > 0.5) m.emissiveIntensity *= 0.6; m.color.set('#ffffff'); m.emissive.set('#ffffff'); m.vertexColors = true; m.opacity = 1; m.transparent = false; },
    build(i, { len: L, width: W, n }, tint, gold) {
      const rnd = dice(41 + i * 17), turn = 4.4 + 1.5 * rnd(), lean = 0.16 + 0.1 * rnd(), side = (rnd() - 0.5) * 0.5, pts = [], N = 40, at = v3(0, 0, 0);
      // it goes down, then ever tighter outward and up into its curl
      for (let k = 0; k <= N; k++) {
        const u = k / N, a = 0.1 + lean * Math.cos(u * 5) + turn * Math.pow(u, 3), s = L * 1.3 / N; pts.push(at.clone()); at.x += Math.sin(side * u * 2) * s * 0.35; at.y -= Math.cos(a) * s; at.z += Math.sin(a) * s;
      }
      const curve = new THREE.CatmullRomCurve3(pts), R = Math.min(0.05, W * 0.5) * (n > 4 ? 0.76 : 1), rad = (u) => R * (1.04 - 0.93 * Math.pow(u, 0.75));
      const F = (u) => { const t = curve.getTangentAt(u), x = v3(1, 0, 0).addScaledVector(t, -t.x).normalize(); return [t, x, v3(0, 0, 0).crossVectors(x, t).normalize()]; };   // along it, across it, and its sucker side
      const deep = tint.clone().multiply(tint).multiplyScalar(0.03).lerp(new THREE.Color('#140a12'), 0.35), skin = tint.clone().multiply(tint).multiplyScalar(0.24).lerp(new THREE.Color('#4a2226'), 0.25), pale = tint.clone().lerp(new THREE.Color('#ffe6dc'), 0.6);
      if (gold) { deep.copy(tint).multiplyScalar(0.45); skin.copy(tint); pale.lerp(tint, 0.4); }
      const col = new THREE.Color(), q = v3(0, 0, 0), c = v3(0, 0, 0);
      const colour = (g, fn) => { const p = g.attributes.position, uv = g.attributes.uv, a = new Float32Array(p.count * 3), d = new Float32Array(p.count); for (let k = 0; k < p.count; k++) { q.fromBufferAttribute(p, k); d[k] = fn(uv.getX(k), uv.getY(k)); a.set([col.r, col.g, col.b], k * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('armDepth', new THREE.BufferAttribute(d, 1)); g.deleteAttribute('uv'); return g; };
      const arm = colour(tube(curve, rad, n > 4 ? { seg: 26, sides: 7 } : { seg: 34, sides: 9 }), (u) => {
        const [, , inn] = F(Math.min(1, u)); curve.getPointAt(Math.min(1, u), c);
        const under = smooth(-0.2, 0.8, q.clone().sub(c).normalize().dot(inn)), spot = smooth(0.05, 0.5, noise(q.x * 70 + i * 9, q.y * 70, q.z * 70));
        col.copy(deep).lerp(skin, 0.15 + 0.75 * spot).lerp(pale, under * 0.12 + 0.06 * u * u);
        return u;
      });
      const parts = [arm], cups = n > 4 ? 7 : 12;
      for (let k = 0; k < cups * 2; k++) {
        const u = mix(0.1, 0.95, Math.pow((k + 0.5) / (cups * 2), 0.9)), [t, x, inn] = F(u), r = rad(u), s = r * 0.5, o = v3(0, 0, 0).copy(inn).addScaledVector(x, k % 2 ? 0.62 : -0.62).normalize();
        const cup = new THREE.RingGeometry(0, s, 7, 2), p = cup.attributes.position, m = new THREE.Matrix4().makeBasis(v3(0, 0, 0).crossVectors(t, o).normalize(), t, o);
        for (let z = 0; z < p.count; z++) { const d = Math.hypot(p.getX(z), p.getY(z)) / s; p.setZ(z, d < 0.1 ? s * 0.05 : d < 0.7 ? s * 0.55 : -s * 0.15); if (d > 0.1 && d < 0.7) { p.setX(z, p.getX(z) * 1.35); p.setY(z, p.getY(z) * 1.35); } }
        cup.applyMatrix4(m).translate(...curve.getPointAt(u, c).addScaledVector(o, r * 0.96).toArray()).computeVertexNormals();
        curve.getPointAt(u, c);
        parts.push(colour(cup, () => { col.copy(pale).multiplyScalar(q.distanceTo(c) < r * 0.96 + s * 0.2 ? 0.22 : 1); return u; }));
      }
      const g = mergeGeometries(parts); parts.forEach((x) => x.dispose());
      return g;
    } },
};
