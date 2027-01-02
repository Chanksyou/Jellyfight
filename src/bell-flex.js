// The jelly's bell bends like a real one (Lucas et al. 2014): the crown stays nearly still and the
// lower bell, past a flexion line about two thirds of the way down, squeezes in on the power stroke
// and flares open as it relaxes, the bend running from crown to rim so the rim lags a little.
//
// The rim also swings (`sway`): it streams behind a swimming jelly and carries on past a stop or a turn, the crown leading.
// A long fall lifts the rim and ruffles it (`lift`): waves run round the margin, deeper the longer it falls.
//
// Every material drawn on the bell gets the same vertex patch (patchBell), reading one small uniform
// per jelly: { x: crown's contract, y: rim's contract, z: the crown's height } in bell space, and how far its rim has swung (sway: x, z) and been lifted by a fall (lift: how far, the waves' clock). Its
// meshes have their placement baked into their geometry, so object space is bell space.
// bellFlex is the same sum on the CPU, for what isn't drawn by the patch (the hat, the arm roots):
// keep the two identical (but for the fringe's flutter and the ruffle's waves, drawn only). At rest (contract 0) nothing moves at all.
// The face (patchFace) keeps its own frame, so each of its points carries where it sits on the bell in attributes.
import { LOOK } from './look.js';
import { TINT_BASE } from './baked-light.js';

const SQUEEZE = LOOK.num('jelly-motion-squeeze', 0.3);    // how far in the rim pulls at a full stroke, of its radius
const STRETCH = LOOK.num('jelly-motion-stretch', 0.24);   // how far down the rim drops at a full stroke, of the bell's height
const FLEX = LOOK.num('jelly-motion-flex-at', 0.65);      // where the bell bends, down from the crown (0 crown, 1 rim)
const CROWN = LOOK.num('jelly-motion-crown-give', 0.12);  // how much of the squeeze the upper bell still takes
const CURL = LOOK.num('jelly-motion-curl', 0.08);         // the margin curling in further on the power stroke
const HANG = LOOK.num('jelly-motion-fringe-hang', 0.3);   // how far below the rim the flutter keeps growing, in bell units
const FLUTTER = LOOK.num('jelly-motion-fringe-flutter', 0.8);   // the fringe's ends trailing the rim's lag (how far out they stream, of how far down they hang)
export const RIM_LAG = LOOK.num('jelly-motion-rim-lag', 0.06);   // the rim's stroke behind the crown's, in cycles
const LIFT = LOOK.num('jelly-motion-fall-lift', 0.24);      // how far up the rim goes in a long fall, of the bell's height
const OPEN = LOOK.num('jelly-motion-fall-open', 0.16);     // and how far out, of its radius
const RUFFLE = LOOK.num('jelly-motion-fall-ruffle', 0.12); // how deep the waves round it are, of its radius
const SPLAY = LOOK.num('jelly-motion-fall-fringe', 0.9);   // how far out the fringe's ends are blown (of its radius, per bell unit they hang)

const f = (x) => x.toFixed(6);   // (the CPU mirror uses the full numbers: keep enough places that they agree)
// the fall's ruffle at a point round the bell (after bfT): two sets of waves running opposite ways, so no two folds match. bfO: how far out, bfL: how far up
const FALL = (x, z) => `float bfR = atan(${z}, ${x}), bfV = 0.6 * sin(5.0 * bfR + bellLift.y) + 0.4 * sin(8.0 * bfR - 1.37 * bellLift.y), bfU = bellLift.x * bfT * bfT * bfT;
  float bfO = bfU * (${f(OPEN)} + ${f(RUFFLE)} * bfV), bfL = bfU * bellFlex.z * (${f(LIFT)} + ${f(RUFFLE)} * bfV);`;
export const BEND = /* glsl */ `{
  float bfD = clamp(-transformed.y, 0.0, ${f(HANG)});   // how far below the rim (the fringe)
  float bfS = 1.0 - clamp(transformed.y / bellFlex.z, 0.0, 1.0);
  float bfC = mix(bellFlex.x, bellFlex.y, bfS);
  float bfW = ${f(CROWN)} * bfS * bfS + ${f(1 - CROWN)} * smoothstep(${f(FLEX - 0.15)}, 1.0, bfS);
  float bfT = clamp((bfS - ${f(FLEX)}) / ${f(1 - FLEX)}, 0.0, 1.0);
  ${FALL('transformed.x', 'transformed.z')}
  transformed.xz *= 1.0 - ${f(SQUEEZE)} * bfC * bfW - ${f(CURL)} * max(bfC, 0.0) * bfT * bfT * bfT + bfO;
  transformed.y += bfL - ${f(STRETCH)} * bellFlex.z * bfC * bfW;
  transformed.xz *= 1.0 + (${f(FLUTTER)} * (bellFlex.x - bellFlex.y) + ${f(SPLAY)} * bellLift.x) * bfD;
  transformed.xz += bellSway * bfW;
}`;
// the face's points: faceBend.xyz is a point's offset from the bell's axis and faceUp the bell's up, both in
// its piece's own frame (faceSide and faceFront its other two ways, for the sway), and faceBend.w how far down the bell it sits (0 crown, 1 rim), all as it was wrapped
// at rest (character.js wrapFace): the same bend, moved along those
const FACE_GLSL = /* glsl */ `{
  float bfS = faceBend.w, bfC = mix(bellFlex.x, bellFlex.y, bfS);
  float bfW = ${f(CROWN)} * bfS * bfS + ${f(1 - CROWN)} * smoothstep(${f(FLEX - 0.15)}, 1.0, bfS);
  float bfT = clamp((bfS - ${f(FLEX)}) / ${f(1 - FLEX)}, 0.0, 1.0);
  ${FALL('dot(faceBend.xyz, faceSide)', 'dot(faceBend.xyz, faceFront)')}
  transformed -= (${f(SQUEEZE)} * bfC * bfW + ${f(CURL)} * max(bfC, 0.0) * bfT * bfT * bfT - bfO) * faceBend.xyz + (${f(STRETCH)} * bellFlex.z * bfC * bfW - bfL) * faceUp - bfW * (bellSway.x * faceSide + bellSway.y * faceFront);
}`;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// the CPU mirror: at bell-space height y, how much the bell's radius is scaled (k) and how far it drops (dy); `up`: how far a fall has lifted the rim
export function bellFlex(y, u, out = { k: 1, dy: 0 }, up = 0) {
  flexWeights(y, u.z, out);
  return bend(out.s, out.w, out.t3, u, out, up);
}
// what bellFlex needs of a height that doesn't change while the bell moves (a point that rides on it
// can keep these): s (0 crown, 1 rim), the squeeze's weight w and the curl's t3
export function flexWeights(y, crownH, out = {}) {
  const s = 1 - Math.min(1, Math.max(0, y / crownH)), t = Math.min(1, Math.max(0, (s - FLEX) / (1 - FLEX)));
  out.s = s; out.w = CROWN * s * s + (1 - CROWN) * smooth(FLEX - 0.15, 1, s); out.t3 = t * t * t;
  return out;
}
export function bend(s, w, t3, u, out, up = 0) {
  const c = u.x + (u.y - u.x) * s;
  out.k = 1 - SQUEEZE * c * w - CURL * Math.max(c, 0) * t3 + OPEN * up * t3;
  out.dy = (LIFT * up * t3 - STRETCH * c * w) * u.z;
  return out;
}

// one jelly's uniform, shared by every material on its bell
const owner = new WeakMap(), skins = new WeakMap(), still = { value: { x: 0, y: 0, z: 1 }, sway: { value: { x: 0, y: 0 } }, lift: { value: { x: 0, y: 0 } } };
// what a finish draws on the shell (wild-finishes.js growSkin): compiled in with the bend
export const wearSkin = (m, skin) => { if (skin) { skins.set(m, skin); skin.uniforms.uRest.value = m.opacity; } };
// a finish paints over its material's colours: a copy that changes those (a Mirage, the dried-out jelly) says so here too
export function tintSkin(m, color, mix, glow = 1) {
  const u = skins.get(m)?.uniforms;
  if (u) { u.uAs.value.copy(color); u.uAsMix.value = mix; u.uAsGlow.value = glow; }
}
function patch(m, shader, head, glsl) {
  const own = owner.get(m) || still;   // (a copy of a patched material keeps the rest shape)
  shader.uniforms.bellFlex = own; shader.uniforms.bellSway = own.sway; shader.uniforms.bellLift = own.lift;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform vec3 bellFlex; uniform vec2 bellSway, bellLift;' + head)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + glsl);
  skins.get(m)?.compile(shader);
}
// (two sources: a copy that keeps only onBeforeCompile is keyed by its source, camera.js)
function onBeforeCompile(shader) { patch(this, shader, '', BEND); }
function onFaceCompile(shader) { patch(this, shader, '\nattribute vec4 faceBend;\nattribute vec3 faceUp;\nattribute vec3 faceSide;\nattribute vec3 faceFront;', FACE_GLSL); }
function cacheKey() { const s = skins.get(this); return s ? `bell-flex ${s.key}` : 'bell-flex'; }
const faceKey = () => 'face-flex';

// bake a mesh's placement under the bell into its geometry (it then sits at the bell's origin) and patch its material
export function patchBell(mesh, uniform) {
  mesh.updateMatrix();
  mesh.geometry.applyMatrix4(mesh.matrix);
  mesh.geometry.computeBoundingSphere();
  mesh.geometry.boundingSphere.radius *= 1.25;   // the shader flares and drops the rim past where it was built: don't cull it at a screen edge
  mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0); mesh.scale.set(1, 1, 1);
  const m = mesh.material;
  if (m.onBeforeCompile !== onBeforeCompile) { m.onBeforeCompile = onBeforeCompile; m.customProgramCacheKey = cacheKey; owner.set(m, uniform); }
}

// the face's material bends its pieces by their faceBend and faceUp attributes (only face pieces may wear it)
export function patchFace(m, uniform) {
  m.onBeforeCompile = onFaceCompile; m.customProgramCacheKey = faceKey; owner.set(m, uniform);
}

// a copy of a patched material for a frozen copy of the jelly (clone() drops the patch): it keeps the
// bend the jelly has right now, as its riders do, instead of following the live one. Others come back as given.
export function freezeBell(m, copy = m.clone()) {
  const own = TINT_BASE.get(m) || m.onBeforeCompile;   // (under the baked light's tint, baked-light.js)
  if (own !== onBeforeCompile && own !== onFaceCompile) return m;
  copy.onBeforeCompile = m.onBeforeCompile; copy.customProgramCacheKey = m.customProgramCacheKey;
  const was = owner.get(m);
  owner.set(copy, { value: was.value.clone(), sway: { value: was.sway.value.clone() }, lift: { value: was.lift.value.clone() } });
  const skin = skins.get(m);   // (with a tint of its own, held as it looks right now)
  if (skin) skins.set(copy, skin.copy());
  return copy;
}
