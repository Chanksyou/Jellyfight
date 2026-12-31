// What lies and grows on the jungle's floor, close by: a pile of moss, and on it tufts and creeping sprigs, seedlings, grit and needles,
// small round leaves on the banks, fallen leaves, twigs, pebbles, husks and cup fungi. None of it is taller than about a centimetre, and
// it takes the ground's own colours.
//
// It is only there round the jelly, in a round window that travels with it, and has shrunk to nothing by the window's edge. Two draws:
//   the moss     the ground drawn again in a few thin skins, each a little higher and full of more holes, so what is left is a pile of sprigs
//   the things   each in a cell of a square that comes round again in front as it falls behind. What it is, how big, which way round is
//                worked out from its cell's place in the world, so a spot holds the same things whenever the jelly comes back
// The graphics card does all of it: nothing is uploaded in play but where the middle is.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { CELL, HALF, N, noise, rng, smooth } from './jungle-land.js';
import { loadScans } from './jungle-textures.js';
import { CALM, LIES, SHARED, SOFT_EDGE, closeUp, lit } from './jungle-shader.js';

const TAU = Math.PI * 2, W = 512, HIGH = 320;   // the picture of the small things (px)
const REACH = 12;                   // the window's radius, in squares of the land
const layers = () => (loadScans.has('jungle') ? 4 : 5);   // the moss's skins: one fewer where each also reads how the moss lies, so that a phone reads no more pictures than without
const WIDE = 0.86;                             // how far off the leaves and lumps lie (m): they show from farther than the moss
const SIDES = [40, 23, 11];                     // cells across the window for each kind of thing: cards (moss, seedlings, grit), fallen leaves, lumps
const LEAST = 0.35;                             // where the plants stand thickest only this much of it is drawn: they hide the ground anyway

// --- the picture ------------------------------------------------------------------------
// red: light and shade, green: how much of its second colour, alpha: its outline. Above, fallen leaves, a seedling and moss in fruit; below, grit, needles, round leaves and two mosses
function picture() {
  const c = document.createElement('canvas'), q = c.getContext('2d'), random = rng(4021), R = (a, b) => a + (b - a) * random();
  c.width = W; c.height = HIGH; q.lineCap = q.lineJoin = 'round';
  const ink = (light, second = 0, a = 1) => `rgba(${Math.round(255 * Math.min(1, Math.max(0, light)))},${Math.round(255 * second)},0,${a})`;
  const cell = (x, y, w, h, draw) => { q.save(); q.beginPath(); q.rect(x + 2, y + 2, w - 4, h - 4); q.clip(); q.translate(x, y); draw(w, h); q.restore(); };
  const line = (from, bend, to, width, colour) => { q.strokeStyle = colour; q.lineWidth = width; q.beginPath(); q.moveTo(...from); q.quadraticCurveTo(...bend, ...to); q.stroke(); };

  // a fallen leaf, its stalk at the bottom: half(u) its half width, foot to tip
  const leaf = (half, veins, holes) => (w, h) => {
    const m = w / 2, y = (u) => h - 22 - u * (h - 30), n = 60, edge = Array.from({ length: n + 1 }, (_, i) => half(i / n) * (m - 7) * (0.95 + 0.05 * random()));
    const outline = () => { q.beginPath(); for (let i = 0; i <= n; i++) q.lineTo(m + edge[i], y(i / n)); for (let i = n; i >= 0; i--) q.lineTo(m - edge[i] * 0.95, y(i / n)); q.closePath(); };
    line([m + 9, h - 5], [m + 5, h - 13], [m, y(0.02)], 4, ink(0.4));
    outline(); q.fillStyle = ink(0.56); q.fill(); q.save(); q.clip();
    for (let i = 0; i < 260; i++) { const r = R(2, 13); q.fillStyle = ink(R(0.3, 0.8), random() ** 2, 0.13); q.beginPath(); q.ellipse(R(0, w), R(0, h), r, r * R(0.4, 1), R(0, 3), 0, TAU); q.fill(); }   // blotched
    for (let i = 0; i < 9; i++) { const X = R(0, w), Y = R(0, h), r = R(2, 6), g = q.createRadialGradient(X, Y, 0, X, Y, r * 2); g.addColorStop(0, ink(0.16, 0, 0.8)); g.addColorStop(1, ink(0.16, 0, 0)); q.fillStyle = g; q.fillRect(0, 0, w, h); }
    for (let i = 1; i < veins; i++) for (const s of [-1, 1]) {   // each vein pale, with a dark fold beside it
      const u = i / veins * 0.9, a = [m, y(u)], b = [m + s * m * 0.5, y(u + 0.05)], e = [m + s * m, y(u + 0.17)];
      line([a[0], a[1] + 3], [b[0], b[1] + 3], [e[0], e[1] + 3], 3, ink(0.25, 0, 0.55)); line(a, b, e, 1.7, ink(0.88, 0.4, 0.9));
      for (let k = 1; k < 5; k++) line([m + s * m * k / 5, y(u + 0.13 * k / 5)], [m + s * m * k / 5 + 3, y(u + 0.05 + 0.13 * k / 5)], [m + s * m * k / 5, y(u + 0.9 / veins + 0.13 * k / 5)], 0.8, ink(0.75, 0.2, 0.5));
    }
    outline(); q.strokeStyle = ink(0.24, 0, 0.75); q.lineWidth = 5; q.stroke(); q.restore();
    line([m + 2.5, y(0)], [m + 4.5, y(0.5)], [m + 1, y(0.97)], 3, ink(0.25, 0, 0.6)); line([m, y(0)], [m + 2, y(0.5)], [m, y(0.97)], 3, ink(0.92, 0.4));
    q.globalCompositeOperation = 'destination-out';   // eaten
    for (let i = 0; i < holes; i++) { const u = R(0.2, 0.85), s = random() < 0.5 ? -1 : 1, r = R(3, 9); for (let k = 0; k < 4; k++) { q.beginPath(); q.arc(m + s * half(u) * m * R(0.45, 1) , y(u) + R(-5, 5), r * R(0.5, 1), 0, TAU); q.fill(); } }
    q.globalCompositeOperation = 'source-over';
  };
  const oval = (u, a = 0.75) => Math.sin(Math.PI * Math.pow(u, a));
  cell(0, 0, 128, 192, leaf((u) => oval(u) * (0.86 + 0.06 * (u * 17 % 1)), 9, 2));
  cell(128, 0, 128, 192, leaf((u) => Math.pow(oval(u, 1.15), 0.7) * (0.66 + 0.34 * Math.cos(u * TAU * 3.6 + 0.6)), 7, 1));
  cell(256, 0, 64, 192, leaf((u) => oval(u, 0.8) * 0.85, 14, 1));
  cell(384, 0, 128, 192, leaf((u) => oval(u, 0.52) * 0.98, 7, 7));

  cell(0, 192, 128, 64, () => {     // grit
    q.scale(1, 0.5);
    for (let i = 0; i < 40; i++) {
      const a = R(0, TAU), d = 54 * Math.sqrt(random()), r = 2 + 8 * random() ** 3, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, spin = R(0, 3), l = R(0.4, 0.66), flat = R(0.6, 1);
      const chip = (k, dx, dy) => { q.beginPath(); for (let j = 0; j < 7; j++) { const b = j / 7 * TAU, e = r * k * (0.86 + 0.24 * Math.sin(j * 2.4 + i)); q.lineTo(x + dx + Math.cos(b + spin) * e, y + dy + Math.sin(b + spin) * e * flat); } q.closePath(); };
      q.fillStyle = ink(0.2, 0, 0.35); chip(1.15, r * 0.25, r * 0.3); q.fill();
      q.fillStyle = ink(l, 0.6 * random()); chip(1, 0, 0); q.fill(); q.fillStyle = ink(l + 0.2, 0.3, 0.7); chip(0.6, -r * 0.2, -r * 0.2); q.fill();
    }
  });
  cell(0, 256, 128, 64, () => {     // needles, and crumbs of bark
    q.scale(1, 0.5);
    for (let i = 0; i < 26; i++) {
      const a = R(0, TAU), d = 46 * Math.sqrt(random()), x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, b = R(0, TAU), chip = random() < 0.35, l = chip ? R(5, 10) : R(16, 34), k = R(-1.5, 1.5), ends = (o) => [[x - Math.cos(b) * l * 0.5 + o, y - Math.sin(b) * l * 0.5 + o], [x + Math.sin(b) * k + o, y - Math.cos(b) * k + o], [x + Math.cos(b) * l * 0.5 + o, y + Math.sin(b) * l * 0.5 + o]];
      const thick = chip ? 6 : 2.4; line(...ends(1.8), thick, ink(0.2, 0, 0.25)); line(...ends(0), thick, ink(R(0.5, 0.9), random()));
    }
  });
  cell(128, 192, 128, 128, () => {  // small round leaves, each with a notch and pale veins
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, d = 6 + 13.5 * Math.sqrt(i), r = R(10, 16) * (1 - i * 0.035), x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, b = a + Math.PI + R(-0.4, 0.4);
      const round = (dx, k) => { q.beginPath(); q.moveTo(x + dx, y + dx); q.arc(x + dx, y + dx, r * k, b + 0.25, b + TAU - 0.25); q.closePath(); };
      q.fillStyle = ink(0.14, 0, 0.55); round(3, 1); q.fill(); q.fillStyle = ink(0.42); round(0, 1); q.fill(); q.fillStyle = ink(0.6, 0.15); round(-0.5, 0.84); q.fill();
      for (let k = -2; k <= 2; k++) line([x, y], [x, y], [x + Math.cos(b + Math.PI + k * 0.85) * r * 0.8, y + Math.sin(b + Math.PI + k * 0.85) * r * 0.8], 1, ink(0.9, 0.5, 0.8));
    }
  });
  // a sprig of moss from (x, y): a stem set with small pointed leaves, dark at the foot
  const sprig = (x, y, tall, lean, light, leafy = 9) => {
    const at = (u) => [x + Math.sin(lean * (0.5 + 0.5 * u)) * tall * u, y - Math.cos(lean * (0.5 + 0.5 * u)) * tall * u], n = Math.ceil(tall / 3.4);
    for (let i = 0; i <= n; i++) { const u = i / n, [X, Y] = at(u), l = (0.12 + 0.62 * u) * light; for (const s of [-1, 1]) { const b = lean + s * (1.05 - 0.6 * u), o = leafy * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, u + 0.2))) * R(0.8, 1.15); line([X, Y], [X + Math.sin(b) * o * 0.6, Y - Math.cos(b) * o * 0.35], [X + Math.sin(b) * o, Y - Math.cos(b) * o], 1.7, ink(l * R(0.85, 1.15) + (s > 0 ? 0.07 : 0), u * u * 0.9)); } }
  };
  cell(256, 192, 128, 128, () => {  // a tuft of it, spread like a fan
    for (const [n, tall, light] of [[9, 104, 0.6], [8, 84, 0.85], [6, 60, 1.05]]) for (let i = 0; i < n; i++) sprig(64 + R(-9, 9), 126, tall * R(0.85, 1.05), ((i + 0.5) / n * 2 - 1) * 0.95 + R(-0.1, 0.1), light);
  });
  cell(384, 192, 128, 128, () => {  // a creeping one: branched sprigs run out every way over each other, the lowest in the dark
    const feather = (x, y, tall, way, light) => {
      const dx = Math.sin(way), dy = -Math.cos(way);
      for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const u = 0.06 + 0.9 * i / 8; sprig(x + dx * tall * u, y + dy * tall * u, tall * 0.42 * Math.sin(Math.PI * (0.2 + 0.75 * u)), way + s * R(0.85, 1.1), light * (0.7 + 0.35 * u) * (s > 0 ? 1.1 : 0.95), 4.5); }
      line([x, y], [x, y], [x + dx * tall, y + dy * tall], 1.6, ink(0.8 * light, 0.8));
    };
    for (const [n, tall, from, light] of [[11, 40, 19, 0.5], [8, 40, 13, 0.75], [5, 40, 0, 1.05]]) for (let i = 0; i < n; i++) { const a = i / n * TAU + R(-0.2, 0.2); feather(64 + Math.sin(a) * from, 64 - Math.cos(a) * from, tall * R(0.85, 1.1), a + R(-0.4, 0.4), light); }
  });
  cell(320, 0, 64, 96, () => {     // a seedling: two pairs of leaves on a thread of a stem
    q.scale(1, 0.75);
    line([32, 126], [27, 90], [32, 44], 3, ink(0.6, 0.5));
    for (const [y, l, w, light] of [[70, 27, 8, 0.6], [44, 21, 7, 0.8]]) for (const s of [-1, 1]) { q.save(); q.translate(31, y); q.rotate(s * 0.95); q.fillStyle = ink(light); q.beginPath(); q.ellipse(0, -l * 0.55, w, l * 0.6, 0, 0, TAU); q.fill(); line([0, 0], [0, -8], [0, -l], 1.6, ink(light + 0.25, 0.8)); q.restore(); }
    q.fillStyle = ink(0.95, 0.8); q.beginPath(); q.ellipse(32, 36, 3.5, 8, 0, 0, TAU); q.fill();
  });
  cell(320, 96, 64, 96, () => {   // moss in fruit: thin stalks with a nodding case on each
    q.scale(1, 0.75);
    for (let i = 0; i < 5; i++) { const x = 32 + (i - 2) * 4, X = 32 + (i - 2) * 11 + R(-2, 2), y = R(10, 40); line([x, 126], [x, 70], [X, y], 2, ink(0.6, 1)); line([X, y], [X + 4, y - 5], [X + 6, y + 5], 6, ink(0.95, 1)); }
    for (let i = 0; i < 6; i++) sprig(32 + R(-8, 8), 127, R(34, 50), ((i + 0.5) / 6 * 2 - 1) * 0.7, 0.9, 7);
  });

  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.premultiplyAlpha = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}

// the moss from above, a picture that repeats: red how high it stands, green a number for each sprig. A sprig is a star of small leaves
const MOSS = 192, TILE = 0.066;
function sprigs() {
  const d = new Uint8Array(MOSS * MOSS * 2), random = rng(88), row = 15, gap = MOSS / row;
  for (let k = 0; k < row * row; k++) {
    const x = (k % row + 0.5 * (((k / row) | 0) % 2) + 0.7 * random()) * gap, z = (((k / row) | 0) + 0.7 * random()) * gap, R = gap * (0.75 + 0.45 * random()), top = 0.55 + 0.45 * random(), arms = 5 + 3 * random() | 0, spin = random() * TAU, own = 255 * random();
    for (let j = Math.floor(z - R); j <= z + R; j++) for (let i = Math.floor(x - R); i <= x + R; i++) {
      const u = Math.hypot(i - x, j - z) / R; if (u >= 1) continue;
      const h = 255 * top * (1 - u / (0.42 + 0.58 * Math.abs(Math.cos((Math.atan2(j - z, i - x) + spin) * arms / 2)) ** 1.5)) ** 0.8, o = (((j + MOSS) % MOSS) * MOSS + (i + MOSS) % MOSS) * 2;
      if (h > d[o]) { d[o] = h; d[o + 1] = own; }
    }
  }
  const t = new THREE.DataTexture(d, MOSS, MOSS, THREE.RGFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true;
  return t;
}

// --- the shaders ------------------------------------------------------------------------
const GROUND = /* glsl */`
uniform sampler2D uPaint, uSpots;    // uSpots: r damp ground, g under water, b where fallen things gather
uniform highp sampler2D uLand;
uniform vec2 uMid;
uniform float uPile, uPileLight, uFootShade;
uniform vec3 uMossA, uMossB, uSoilA, uSoilB;
uniform float uHer;            // (the Sourmere: m from the middle that lies bare, mire-water.js; 0 everywhere else)
float ours(vec2 p) { return uHer > 0.0 ? smoothstep(uHer - 0.08, uHer + 0.12, length(p)) : 1.0; }
const float REACH = ${(REACH * CELL).toFixed(3)};
// the ground as it is drawn, two triangles a square: its height, and how it falls
vec3 land(vec2 p) {
  vec2 q = p / ${CELL.toFixed(3)} + ${(N / 2 - 0.5).toFixed(1)}; ivec2 i = ivec2(floor(q)); vec2 f = fract(q);
  float a = texelFetch(uLand, i, 0).r, b = texelFetch(uLand, i + ivec2(1, 0), 0).r, c = texelFetch(uLand, i + ivec2(0, 1), 0).r, d = texelFetch(uLand, i + ivec2(1), 0).r;
  return f.x + f.y < 1.0 ? vec3(a + f.x * (b - a) + f.y * (c - a), vec2(b - a, c - a) / ${CELL.toFixed(3)}) : vec3(d + (1.0 - f.x) * (c - d) + (1.0 - f.y) * (b - d), vec2(d - c, d - b) / ${CELL.toFixed(3)});
}
float rough(vec2 p) { vec4 a = texture2D(uNoise, p * 1.7), b = texture2D(uNoise, p * 7.1); return a.g * 0.45 + b.g * 0.35 + b.b * 0.2; }
// the moss's colour, as the land's own shader has it
vec3 mossAt(vec2 p, float g, float broad, vec4 tuft) {
  float pile = smoothstep(0.3, 0.7, tuft.b * 0.55 + tuft.g * 0.45);
  return mix(uMossA, uMossB, g * g * 1.3 + 0.55 * pile * (0.4 + broad)) * mix(vec3(1.0), vec3(0.78, 1.0, 1.14), broad) * mix(vec3(1.0), vec3(1.45, 1.12, 0.72), smoothstep(0.5, 0.75, texture2D(uNoise, p * 0.37 + 0.6).a)) * texture2D(uCast, onMap(p)).rgb * 2.0 * (1.0 - 0.25 * wetAt(p));
}
// how high the moss stands, 0..1, before the trails and the threads (they are finer than this is worked out for)
float deep(vec2 p, vec3 n, vec4 w, float broad) {
  float bare = 1.0 - smoothstep(0.62, 0.86, n.y) + 0.55 * smoothstep(0.6, 0.72, texture2D(uNoise, p * 0.9 + 0.3).g);
  return ours(p) * clamp(1.0 - bare, 0.0, 1.0) * (0.6 + 0.9 * smoothstep(0.3, 0.65, broad)) * (1.0 - 0.65 * w.a) * (1.0 - 0.75 * w.b) * (1.0 - smoothstep(0.1, 0.5, texture2D(uSpots, onMap(p)).g)) * smoothstep(1.0, 0.72, distance(p, uMid) / REACH + 0.3 * smoothstep(0.35, 0.65, texture2D(uNoise, p * 0.8 + 0.1).g));   // (its edge is ragged: no ring round the jelly)
}
// and how a trail wears it away, or a thread lies bare in it
float left(vec4 paint, vec4 tuft) { return (1.0 - smoothstep(0.12, 0.42, paint.b + 0.5 * (tuft.g - 0.5) - 0.25 * smoothstep(0.52, 0.66, tuft.a * 0.6 + tuft.g * 0.4))) * (1.0 - smoothstep(0.08, 0.4, paint.r)) * (1.0 - 0.6 * paint.g); }
vec3 lightAt(vec3 at, vec3 n, vec4 w, vec4 ground) {   // as the plants have it (jungle-shader.js)
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight + uMoon * canopy(at.xz) * max(0.0, dot(n, uMoonDir)), j = uJ + vec3(0.0, 0.07, 0.0) - at;
  float d2 = dot(j, j);
  L += uJellyColor * uJellyLight * 1.25 / (d2 + uJellySoft.x) * (0.2 + 0.8 * max(0.0, dot(j / sqrt(d2 + 1e-6), n)));
  return (L + (ground.rgb * 2.2 + uPulse * w.r * 0.5 + uNectar * w.g * 0.15) * uEmit) * (1.0 - 0.55 * w.b);
}`;

const MOSS_VERTEX = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aLayer;
${GROUND}${LIES}
varying vec3 vCol, vGold, vMist;
varying vec3 vLie;               // where in the picture of how moss lies, and how much of it there is
varying vec4 vPlace;             // where (x, z), how high the moss stands here, how high this skin is
varying vec2 vAir;
void main() {
  vec2 p = (floor(uMid / ${CELL.toFixed(3)}) + position.xz + 0.5) * ${CELL.toFixed(3)};
  vec3 l = land(p + 1e-4), n = normalize(vec3(land(p - vec2(0.05, 1e-4)).x - land(p + vec2(0.05, 1e-4)).x, 0.1, land(p - vec2(1e-4, 0.05)).x - land(p + vec2(1e-4, 0.05)).x));
  vec4 w = texture2D(uWeave, onMap(p)), tuft = texture2D(uNoise, p * 2.7); float broad = texture2D(uNoise, p * 0.55).r;
  vPlace = vec4(p, deep(p, n, w, broad), aLayer); vLie = vec3(lieAt(p, broad, texture2D(uNoise, p * 0.37 + 0.6).a), lieHere(n.y));
  vec3 at = vec3(p.x, l.x, p.y) + n * uPile * aLayer;
  vec4 ground = texture2D(uGlowMap, onMap(p));
  vec3 L = lightAt(at, n, w, ground), sick = uCorrupt * uBlight * w.b * w.b * 0.05;
  float dark = texture2D(uPaint, onMap(p)).g;
  vCol = mossAt(p, rough(p), broad, tuft) * L * (1.0 - 0.62 * dark) * (1.0 - uFootShade * dark) + sick + uPulse * uEmit * w.r * 0.1;
  vGold = vCol * vec3(1.35, 1.1, 0.75);
  vec4 mvPosition = viewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  vAir = vec2(hazeAt(-mvPosition.z), mistAt(at, 0.3 * smoothstep(0.92, 0.6, n.y), ground.a)); vMist = mistLit(ground.rgb * 3.0 * uEmit);
}`;
const MOSS_FRAGMENT = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${GROUND}
uniform sampler2D uSprigs; uniform highp sampler2DArray uDetail;
${LIES}
varying vec3 vLie;
varying vec3 vCol, vGold, vMist;
varying vec4 vPlace;
varying vec2 vAir;
void main() {
  #include <logdepthbuf_fragment>
  // sprigs a few millimetres apart, in cushions; far off they blur into an even pile, so nothing glitters
  vec2 sprig = texture2D(uSprigs, vPlace.xy * ${(1 / TILE).toFixed(3)} + 0.35 * vec2(1.0, -1.0) * vPlace.w * 0.12).rg; vec4 tuft = texture2D(uNoise, vPlace.xy * 2.7);
  vec4 lie = vec4(0.0, 0.0, 0.5, 1.0);
  #ifdef SCANNED
    lie = texture(uDetail, vec3(vLie.xy, 4.0));
  #endif
  float up = vPlace.z * left(texture2D(uPaint, onMap(vPlace.xy)), tuft) * (0.5 + 0.9 * smoothstep(0.3, 0.7, tuft.g)) * (1.0 - 0.8 * vLie.z * dipAt(lie.a)), stands = up * (0.15 + 1.35 * sprig.r) - 0.03;
  float a = clamp((stands - vPlace.w) / max(fwidth(stands), 1e-4) + 0.5, 0.0, 1.0);
  if (a < 0.4) discard;
  float high = clamp(vPlace.w / max(up * 1.25, 0.05), 0.0, 1.0);   // dark down between the sprigs, light at their tips
  vec3 col = mix(vCol, vGold, high * smoothstep(0.45, 0.65, sprig.g)) * (0.42 + 1.25 * high * high) * (0.78 + 0.5 * sprig.g) * uPileLight * mix(vec3(1.0), lieTint(lie.b), vLie.z);
  col = mix(col, vMist, vAir.y);
  gl_FragColor = vec4(mix(col, uHaze, vAir.x), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const THINGS_VERTEX = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aCell;            // which cell of its square; what kind of thing (0 a card, 1 a fallen leaf, 2 a lump; +4: its shadow); its place in the line when only some are drawn
uniform float uShare;
uniform vec3 uLeafA, uLeafB, uCap;
${GROUND}
varying vec2 vUv, vAir;
varying vec3 vOne, vTwo, vMist;  // its two colours, lit; the mist over it
varying vec2 vKind;              // 1: a shadow; 1: a lump
// numbers 0..1 out of a cell's place in the world
vec4 dice(ivec2 c, uint salt) {
  uvec4 v = uvec4(uint(c.x + 4096), uint(c.y + 4096), salt, 7u) * 1664525u + 1013904223u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; v ^= v >> 16u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  return vec4(v >> 8u) / 16777216.0;
}
void main() {
  float shadow = step(4.0, aCell.z), kind = aCell.z - 4.0 * shadow, sides = kind < 0.5 ? ${SIDES[0]}.0 : kind < 1.5 ? ${SIDES[1]}.0 : ${SIDES[2]}.0, reach = kind < 0.5 ? REACH : ${WIDE}, cellSize = 2.0 * reach / sides;
  ivec2 cell = ivec2(aCell.xy + sides * floor((uMid / cellSize - aCell.xy) / sides + 0.5));
  vec4 r = dice(cell, uint(kind) * 2u + 1u), k = dice(cell, uint(kind) * 2u + 2u);
  vec2 root = (vec2(cell) + 0.05 + 0.9 * r.xy) * cellSize;
  float gone = mix(0.7, 1.0, fract(r.x * 13.0)), size = smoothstep(gone, gone - 0.25, distance(root, uMid) / reach) * smoothstep(uShare, uShare - 0.05, aCell.w), s = 0.0, up = 1.0;
  vec3 L0 = land(root), n = normalize(vec3(-L0.y, 1.0, -L0.z)), at = vec3(root.x, L0.x, root.y);
  vec4 w = texture2D(uWeave, onMap(root)), paint = texture2D(uPaint, onMap(root)), spot = texture2D(uSpots, onMap(root)), ground = texture2D(uGlowMap, onMap(root)), tuft = texture2D(uNoise, root * 2.7);
  float g = rough(root), broad = texture2D(uNoise, root * 0.55).r, pile = deep(root, n, w, broad) * left(paint, tuft), bare = 1.0 - smoothstep(0.03, 0.25, pile), packed = smoothstep(0.5, 0.95, paint.b), steep = 1.0 - smoothstep(0.5, 0.86, n.y);
  float lift = uPile * pile * (0.35 + 0.65 * smoothstep(0.3, 0.7, tuft.g));   // it lies on the moss, not under it
  size *= (1.0 - smoothstep(0.1, 0.5, spot.g)) * step(0.3, n.y) * ours(root);
  vec3 moss = mossAt(root, g, broad, tuft), soil = mix(uSoilA, uSoilB, 0.35 + 0.5 * g), p = vec3(0.0), face = n;
  // the jelly beside it, or here a moment ago, pushes it over
  vec2 away = root - uJ.xz; float off = length(away); away /= off + 1e-3;
  float push = max(w.a * 0.8, smoothstep(0.075, 0.03, off) * smoothstep(0.06, 0.02, abs(L0.x - uJ.y)));
  float turn = r.z * 6.2832; vec2 dir = vec2(cos(turn), sin(turn));
  vec3 ahead = normalize(vec3(dir.x, dot(dir, L0.yz), dir.y)), side = cross(n, ahead);
  vec4 part = vec4(0.0);         // its piece of the picture: from where, how big (px)
  if (kind < 0.5) {
    if (r.w > bare * 1.1) {      // on the moss: a tuft, or a sprig that creeps, each in drifts of its own; now and then one in fruit, or a seedling
      float creeps = step(0.56, tuft.a + 0.5 * (k.x - 0.5)), odd = step(0.88 - 0.16 * smoothstep(0.5, 0.65, broad), k.y), young = odd * step(0.55, k.x), mat = creeps * (1.0 - odd);
      float lean = mix(mix(0.5, 1.15, k.z), mix(1.3, 1.52, k.z), mat), tall = mix(mix(0.009, 0.0135, k.w), 0.0125, odd);
      lean = mix(lean, lean * 0.35, odd); tall = mix(tall, mix(0.014, 0.024, k.w), mat); s = r.x + r.y > 0.55 ? mix(tall * mix(0.62, 0.5, mat), 0.0058, odd) : 0.0;
      vec3 grow = normalize(mix(n * cos(lean) + ahead * sin(lean), normalize(vec3(away.x, 0.12, away.y)), push * 0.8 * (1.0 - mat)));
      p = side * position.x * s * (r.x < 0.5 ? -1.0 : 1.0) + grow * (position.y - 0.4 * mat) * tall + n * mix(lift * 0.4, lift * 0.75 + 0.001 + 0.001 * k.z, mat);
      part = odd > 0.5 ? vec4(320.0, 96.0 * (1.0 - young), 64.0, 96.0) : vec4(256.0 + 128.0 * creeps, 192.0, 128.0, 128.0);
      up = mix(0.35 + 0.65 * position.y, 0.75 + 0.25 * position.y, mat); vOne = moss * mix(1.35, 1.8, young); vTwo = mix(moss * 2.1, uLeafB * 0.8, odd * (1.0 - young));
    } else {                     // on bare ground: grit, needles, and round leaves where it is damp
      float damp = smoothstep(0.25, 0.7, spot.r), green = step(k.x, damp * 0.6), needles = step(0.6, k.y);
      s = k.z < mix(0.6, 0.25, packed) + 0.3 * damp ? mix(0.011, 0.023, k.w) * mix(1.0, 0.85, green) : 0.0;
      p = (ahead * position.x + side * (position.y * 2.0 - 1.0)) * s + n * (0.0007 + 0.0025 * green);
      part = green > 0.5 ? vec4(128.0, 192.0, 128.0, 128.0) : vec4(0.0, 192.0 + 64.0 * needles, 128.0, 64.0);
      up = 0.8; vOne = green > 0.5 ? moss * 1.5 : needles > 0.5 ? mix(uLeafB, soil, 0.4) * 0.8 : soil * 1.6; vTwo = green > 0.5 ? moss * 2.4 : needles > 0.5 ? mix(uLeafB, soil, 0.4) : soil * vec3(1.9, 2.0, 2.1);
    }
    vUv = (part.xy + 2.0 + (part.zw - 4.0) * vec2(position.x * 0.5 + 0.5, 1.0 - position.y)) / vec2(512.0, 320.0);
    p *= size;
  } else if (kind < 1.5) {
    // fallen leaves: more under plants and at the foot of things, fewer where feet have been. Each lies along the ground, curled up at its ends
    float drift = 0.42 + 0.88 * spot.b + 0.6 * paint.g + 0.4 * smoothstep(0.52, 0.68, broad), which = floor(k.x * 4.0), slim = which == 2.0 ? 0.5 : 1.0;
    s = r.w < drift * (1.0 - 0.72 * packed) * (1.0 - 0.6 * steep) ? mix(0.013, 0.035, k.y * k.y) : 0.0;
    float curl = mix(0.15, 0.85, k.z), u = position.y, a = position.x, fold = mix(0.1, 0.55, k.w), e = u * 2.0 - 1.0;
    p = (ahead * e + side * a * 0.52 * slim) * s * size + vec3(away.x, 0.0, away.y) * push * 0.025 * k.z;
    p.xz -= shadow * uMoonDir.xz * 0.0022;
    p.y = land(root + p.xz).x - L0.x + lift + (shadow > 0.5 ? 0.0005 : 0.0011 + s * size * (curl * e * e * (u > 0.5 ? 0.6 : 0.3) + fold * a * a * 0.45 + push * u * 0.5));
    face = normalize(n - (ahead * curl * e * (u > 0.5 ? 1.2 : 0.6) + side * a * fold) * 0.9);
    vUv = vec2((which + (0.5 + 0.48 * a) * slim) * 0.25, mix(0.594, 0.0062, u));
    vec3 dead = mix(uLeafA, uLeafB, k.w) * (0.75 + 0.5 * r.x);
    vOne = mix(dead, moss * 1.3, 0.3 * step(0.7, r.y)); vTwo = mix(dead * 1.2, uLeafB * 1.3, 0.5);
  } else {
    // pebbles where it is bare, twigs under things, husks, and cup fungi in the damp and the shade
    float u = position.y, a = position.x, ring = 0.0, y = 0.0; vec3 round3 = ahead * cos(a) + side * sin(a), lying = side * cos(a) + n * sin(a); bool twig = false;
    float cup = 0.5 * smoothstep(0.2, 0.7, spot.r) + 0.3 * paint.g + 0.25 * spot.b;
    if (r.w < (0.45 + 0.4 * paint.g + 0.4 * spot.b) * (1.0 - 0.6 * packed)) {
      if (k.x < cup * bare + 0.12) {             // a cup fungus: up its foot, round its lip and down inside
        s = mix(0.0035, 0.0065, k.y); ring = (u < 0.2 ? 0.25 : u < 0.4 ? 0.4 : u < 0.6 ? 1.0 : u < 0.8 ? 0.86 : 0.0) * (1.0 + 0.1 * sin(a * 2.0 + k.z * 6.0)); y = u < 0.2 ? -0.1 : u < 0.4 ? 0.35 : u < 0.6 ? 1.1 : u < 0.8 ? 1.02 : 0.5;
        p = (round3 * ring + n * y) * s; face = normalize(u < 0.7 ? round3 + n * 0.1 : n - round3 * 0.6); up = u < 0.7 ? u : 0.5 + 0.4 * ring; vOne = uCap * (u > 0.7 ? 1.25 : 0.7); vTwo = uCap * 1.6;
      } else if (k.x > 0.85 - 0.5 * bare) {      // a pebble
        s = mix(0.003, 0.012, k.y * k.y); ring = sin(3.1416 * u) * (1.0 + 0.18 * sin(a * 2.0 + k.z * 9.0)); y = -cos(3.1416 * u) * 0.62 + 0.25;
        p = (ahead * cos(a) * ring * 1.3 + side * sin(a) * ring + n * y) * s; face = normalize(round3 * ring + n * (y - 0.2)); up = 0.5 + 0.5 * u; vOne = mix(soil * 1.5, vec3(dot(soil, vec3(0.4))) * vec3(1.35, 1.5, 1.6), k.z); vTwo = vOne * 1.5;
      } else if (k.x > 0.62) {                   // a husk on its side, ribbed
        s = mix(0.005, 0.008, k.y); ring = pow(sin(3.1416 * min(0.97, u + 0.02)), 0.7) * 0.42 * (1.0 + 0.12 * cos(a * 5.0));
        p = (ahead * (u * 2.0 - 1.0) + lying * ring + n * 0.3) * s; face = lying; up = 0.6 + 0.4 * sin(a); vOne = mix(uLeafA, uLeafB, 0.55); vTwo = uLeafB * 1.4;
      } else {                                   // a twig
        twig = true; s = mix(0.013, 0.026, k.y); ring = mix(0.0011, 0.0006, u) * (1.0 + 0.5 * k.w);
        p = (ahead * (u * 2.0 - 1.0) + side * (k.z - 0.5) * sin(u * 5.0) * 0.5) * s; p.y = land(root + p.xz).x - L0.x; p += lying * ring + n * (0.0008 + 0.004 * k.w * u); face = lying; up = 0.6 + 0.4 * sin(a); vOne = uSoilB * vec3(0.8, 0.74, 0.7); vTwo = uSoilB * 1.4;
      }
    }
    vUv = vec2(a * 0.12 + k.x * 7.0, u * 0.25 + k.y * 5.0);
    if (shadow > 0.5) { vUv = position.xy; float R = twig ? 0.004 : s * 1.9; p = ahead * position.x * (twig ? s : R) + side * position.y * R; p.xz -= uMoonDir.xz * 0.0015; p.y = land(root + p.xz).x - L0.x + 0.0005; }
    p = (p + n * lift) * size;
  }
  at += p;
  vec3 L = lightAt(at, face, w, ground) * (0.35 + 0.65 * up) * (1.0 - 0.55 * paint.g) * (1.0 - uFootShade * paint.g), sick = uCorrupt * uBlight * w.b * w.b * 0.1;
  vOne = vOne * L + sick; vTwo = vTwo * L + sick; vKind = vec2(shadow, step(1.5, kind));
  vec4 mvPosition = viewMatrix * vec4(at, 1.0);
  gl_Position = size * s > 0.0 ? projectionMatrix * mvPosition : vec4(0.0, 0.0, -2.0, 1.0);
  #include <logdepthbuf_vertex>
  vAir = vec2(hazeAt(-mvPosition.z), mistAt(at, 0.3 * smoothstep(0.92, 0.6, n.y), ground.a)); vMist = mistLit(ground.rgb * 3.0 * uEmit);
}`;
const THINGS_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${CALM}uniform sampler2D uBits, uNoise;
uniform vec3 uHaze;
varying vec2 vUv, vAir, vKind;
varying vec3 vOne, vTwo, vMist;
void main() {
  #include <logdepthbuf_fragment>
  vec4 t = texture2D(uBits, vUv, vKind.x * 3.0); float grain = texture2D(uNoise, vUv).g;
  bool shadow = vKind.x > 0.5, lump = vKind.y > 0.5;
  float a = shadow ? 0.6 * (lump ? smoothstep(1.0, 0.25, length(vUv)) : t.a) : lump ? 1.0 : clamp((t.a - 0.45) * 1.8 + 0.5, 0.0, 1.0);
  if (a < 0.06) discard;
  vec2 s = lump ? vec2(0.34 + 0.69 * grain, smoothstep(0.5, 0.75, grain)) : t.rg / max(t.a, 0.02);
  vec3 col = shadow ? vec3(0.0) : mix(vOne, vTwo, s.y) * s.x * 1.45;
  col = mix(col, vMist, vAir.y);
  gl_FragColor = vec4(mix(col, uHaze, vAir.x), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// --- the shapes ---------------------------------------------------------------------------
function mossShape() {
  const LAYERS = layers();
  const at = [], ix = [], n = 2 * REACH + 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { at.push(i - REACH, 0, j - REACH); const q = j * n + i; if (i < n - 1 && j < n - 1 && Math.hypot(i + 0.5 - REACH, j + 0.5 - REACH) < REACH) ix.push(q, q + n, q + 1, q + 1, q + n, q + n + 1); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix);
  g.setAttribute('aLayer', new THREE.InstancedBufferAttribute(Float32Array.from({ length: LAYERS }, (_, i) => 1 - i / LAYERS), 1)); g.instanceCount = LAYERS;   // (the top one first: what it hides is never coloured in)
  return g;
}
// every thing there can be in the window, in one mesh, in no order, so that drawing less of it thins it out evenly
function thingShape(random) {
  const all = SIDES.flatMap((side, kind) => Array.from({ length: side * side }, (_, i) => [random(), kind, i % side, (i / side) | 0])).sort((a, b) => a[0] - b[0]), at = [], of = [], ix = [];
  all.forEach(([, kind, i, j], q) => {
    const sheet = (nu, nv, shadow, f) => { const from = at.length / 2; for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) { at.push(...f(a / nu, b / nv)); of.push(i, j, kind + shadow, q / all.length); if (a < nu && b < nv) { const v = from + a * (nv + 1) + b; ix.push(v, v + 1, v + nv + 1, v + 1, v + nv + 2, v + nv + 1); } } };
    if (kind === 0) sheet(1, 1, 0, (u, v) => [v * 2 - 1, u]);
    if (kind === 1) { sheet(1, 1, 4, (u, v) => [v * 2 - 1, u]); sheet(2, 2, 0, (u, v) => [v * 2 - 1, u]); }
    if (kind === 2) { sheet(1, 1, 4, (u, v) => [v * 2 - 1, u * 2 - 1]); sheet(4, 5, 0, (u, v) => [v * TAU, u]); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 2)); g.setAttribute('aCell', new THREE.Float32BufferAttribute(of, 4)); g.setIndex(ix);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2 * HALF);   // (its corners aren't places)
  return g;
}

export class Floor {
  // here: what a spot is like (jungle.js); wet(x, z): 1 under water, less on its banks; land: hills.map, the ground's height as a picture
  constructor(root, shared, { here, wet, land }) {
    const c = (n, d) => ({ value: lit(n, d) });
    this.mid = new THREE.Vector2(); this.share = { value: 1.05 };
    const uniforms = { ...shared, uMid: { value: this.mid }, uShare: this.share, uPile: { value: LOOK.num('jungle-moss-pile', 0.006) }, uPileLight: { value: LOOK.num('jungle-moss-pile-light', 1) }, uLand: { value: land }, uBits: { value: picture() }, uSprigs: { value: sprigs() }, uDetail: { value: closeUp() }, uSpots: { value: spots(here, wet) },
      uMossA: c('jungle-moss-a', '#2b3a2c'), uMossB: c('jungle-moss-b', '#667654'), uSoilA: c('jungle-soil-a', '#2a221e'), uSoilB: c('jungle-soil-b', '#786454'),
      uLeafA: c('jungle-litter-a', '#4a3524'), uLeafB: c('jungle-litter-b', '#a5814c'), uCap: c('jungle-litter-cup', '#a87a55') };
    const mesh = (name, g, renderOrder, m) => { const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: `jungle ${name}`, uniforms, ...m })); o.name = name; o.renderOrder = renderOrder; o.frustumCulled = false; o.userData.noCollide = o.userData.noCameraFade = true; root.add(o); return o; };
    this.moss = mesh('moss', mossShape(), -2, { vertexShader: MOSS_VERTEX, fragmentShader: MOSS_FRAGMENT, defines: loadScans.has('jungle') ? { SCANNED: 1 } : {}, ...SOFT_EDGE });   // (before the land, which then isn't coloured in under it)
    this.things = mesh('things on the ground', thingShape(rng(911)), -1, { vertexShader: THINGS_VERTEX, fragmentShader: THINGS_FRAGMENT, transparent: true, side: THREE.DoubleSide });   // (before the water and the Warnings)
    this.all = this.things.geometry.index.count; this.triangles = 0;
  }
  // Once a frame. P: the jelly; spare: how many triangles the plants have left to draw it with
  update(dt, P, camera, spare) {
    // the middle lies a little on the camera's side of the jelly
    const x = camera.position.x - P.x, z = camera.position.z - P.z, l = Math.hypot(x, z), k = Math.min(0.2, l * 0.5) / (l + 1e-6), skins = this.moss.geometry.index.count / 3 * this.moss.geometry.instanceCount;
    this.mid.set(P.x + x * k, P.z + z * k);
    const to = Math.min(1.05, Math.max(LEAST, (spare - skins) / (this.all / 3))), s = this.share;
    s.value += Math.max(-dt, Math.min(dt, to - s.value));
    const n = Math.min(this.all, Math.ceil(this.all / 3 * s.value) * 3);
    this.things.geometry.setDrawRange(0, n); this.triangles = skins + n / 3;
  }
}

// what a spot of ground is like, as a small picture
function spots(here, wet) {
  const m = N / 2, square = 2 * CELL, d = new Uint8Array(m * m * 4), n = noise(rng(77));
  for (let j = 0, o = 0; j < m; j++) for (let i = 0; i < m; i++, o += 4) {
    const x = (i + 0.5) * square - HALF, z = (j + 0.5) * square - HALF, S = here(x, z);
    d[o] = 255 * smooth(0.2, 0.03, S.pool + 0.08 * n(x * 3, z * 3)); d[o + 1] = 255 * wet(x, z); d[o + 2] = 255 * S.edge * smooth(-0.35, 0.35, n(x * 2.2 + 9, z * 2.2));
  }
  const t = new THREE.DataTexture(d, m, m, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
