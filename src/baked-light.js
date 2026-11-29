// Baked light on the room's shell: Blender (Cycles) works out once how the act's lamps and windows light
// its walls, floors and ceilings, soft shadows and bounce included (tools/bake-light.mjs), and keeps it as one
// picture an act (assets/light-<act>.webp). Each wall, floor or ceiling plane has a rectangle in it; the
// game finds a surface's texel from its world position and the way its face looks (an index of planes,
// assets/light-<act>.json), so the shell needs no second UV set.
//
// The furniture reads a coarser light grid baked in the same pass: at points every 10 cm through the rooms, the light
// arriving from each of 6 directions (assets/light-<act>-grid.webp), blended by the surface's normal.
//
// In the room's shader patch (baked-ao.js) the baked light replaces the lamp diffuse. Live light
// stays on top for what moves (the jelly's glow); lamp shine stays live, so do the fill, the corner shadows
// on it and act 4's sun line. Act 4 has a second picture, its daylight, faded in with the dawn clock.
//
// The picture matches one layout and one light list (src/bake-lights.js): moving furniture or changing a lamp
// means baking again; the story engine/baked-light-is-current says so.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { fingerprint, uniformBlock } from './baked-ao.js';
import { BAKE_LIGHTS } from './bake-lights.js';
import { MIST, MIST_GLSL } from './mist.js';

const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
blank.needsUpdate = true;
const blank3 = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
blank3.needsUpdate = true;
const glowColor = new THREE.Color();
let glow = null;
const uniforms = {
  lbAtlas: { value: blank }, lbDay: { value: blank },
  lbAtlasSize: { value: new THREE.Vector2(1, 1) },   // the atlas's width and height in texels (pieceLight), set when it loads
  lbGrid: { value: blank3 }, lbGridDay: { value: blank3 },   // the furniture's light grid (and act 4's daylight one)
  lbGridMin: { value: new THREE.Vector3() }, lbGridDims: { value: new THREE.Vector3(1, 1, 1) }, lbGridStep: { value: 0.1 },
  lbGridGain: { value: 0 },
  lbTint: { value: 0 },        // how much of the grid's light the jelly and the bugs take (tintShader, --baked-tint)
  lbGain: { value: 0 },        // 0 = no bake here (live lamps), else the picture's top value times --baked-light
  lbDayK: { value: 0 },        // act 4: how much of the daylight picture is added (main.js, the dawn clock)
  // the jelly's glow, drawn live on top of the bake (follow() hands it over)
  lbGlowPos: { get value() { return glow ? glow.position : _zero; } },
  lbGlowColor: { get value() { return glow && glow.visible ? glowColor.copy(glow.color).multiplyScalar(glow.intensity) : glowColor.setRGB(0, 0, 0); } },
  lbGlowDist: { get value() { return glow ? glow.distance : 1; } },
  lbGlowDecay: { get value() { return glow ? glow.decay : 2; } },
};
const _zero = new THREE.Vector3();
export const BAKED_LIGHT = { uniforms, meta: null, on: true };

// the jelly's light (systems.js ShadowSystem): the one light that moves across the baked shell
export const followGlow = (light) => { glow = light; };

async function picture(url) {
  const res = await fetch(url);
  if (!res.ok) return null;
  const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const tex = new THREE.Texture(bmp);
  tex.colorSpace = THREE.SRGBColorSpace;   // stored sRGB-encoded: the GPU turns it back into linear light
  tex.flipY = false;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// The grid picture (tools/bake-light.py: column f * W + x, row z * H + y, each texel the square root of the
// light from direction f) as a 3D texture: x, y, then the 6 directions' z blocks one after another.
async function gridTexture(url, [W, H, D]) {
  const res = await fetch(url);
  if (!res.ok) return null;
  const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const bw = bmp.width, bh = bmp.height;   // a closed bitmap reads 0
  const cv = new OffscreenCanvas(bw, bh), cx = cv.getContext('2d', { willReadFrequently: true });
  let px;
  try { cx.drawImage(bmp, 0, 0); px = cx.getImageData(0, 0, bw, bh).data; } finally { bmp.close(); }
  const out = new Uint8Array(W * H * D * 6 * 4);
  for (let z = 0; z < D; z++) for (let y = 0; y < H; y++) for (let f = 0; f < 6; f++) {
    const from = ((z * H + y) * bw + f * W) * 4, to = (W * (y + H * (f * D + z))) * 4;
    out.set(px.subarray(from, from + W * 4), to);
  }
  const tex = new THREE.Data3DTexture(out, W, H, D * 6);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// assets/light-<stage>.json and its pictures; false when this act has none
export async function loadBakedLight(stageId) {
  try {
    const meta = await fetch(`assets/light-${stageId}.json`).then((r) => (r.ok ? r.json() : null));
    if (!meta) return false;
    const day4 = meta.sets.includes('day'), g = meta.grid;
    const [atlas, day, grid, gridDay] = await Promise.all([
      picture(`assets/light-${stageId}.webp`), day4 ? picture(`assets/light-${stageId}-day.webp`) : null,
      g ? gridTexture(`assets/light-${stageId}-grid.webp`, g.dims) : null, g && day4 ? gridTexture(`assets/light-${stageId}-day-grid.webp`, g.dims) : null,
    ]);
    if (!atlas) return false;
    uniforms.lbAtlas.value = atlas;
    uniforms.lbAtlasSize.value.set(atlas.image.width, atlas.image.height);
    if (day) uniforms.lbDay.value = day;
    if (grid) {
      uniforms.lbGrid.value = grid;
      if (gridDay) uniforms.lbGridDay.value = gridDay;
      uniforms.lbGridMin.value.fromArray(g.min);
      uniforms.lbGridDims.value.fromArray(g.dims);
      uniforms.lbGridStep.value = g.step;
    }
    BAKED_LIGHT.meta = meta;
    setBakedLight(true);
    return true;
  } catch {
    return false;
  }
}

// the dev panel's switch: the bake, or every lamp live as before
export function setBakedLight(on) {
  BAKED_LIGHT.on = on;
  const m = BAKED_LIGHT.meta, gain = on && m ? LOOK.num('baked-light', 1) : 0;
  uniforms.lbGain.value = m ? m.top * gain : 0;
  uniforms.lbGridGain.value = m?.gridTop && uniforms.lbGrid.value !== blank3 ? m.gridTop * gain * LOOK.num('baked-light-furniture', 1) : 0;
  uniforms.lbTint.value = uniforms.lbGridGain.value > 0 ? LOOK.num('baked-tint', 0.8) : 0;
  return on;
}

// What a bake was made from: the act's apartment files, its furniture layout, its lamps and its light list
// (src/bake-lights.js). A bake whose fingerprint differs is out of date (story engine/baked-light-is-current).
export async function bakeFingerprint(stageId, parts, layout) {
  const made = await fingerprint(parts, layout);
  const lamps = (await fetch('assets/apartment.json').then((r) => r.json())).lights.filter((L) => parts.includes(L.act || 'act1'));
  const buf = new TextEncoder().encode(JSON.stringify([lamps, BAKE_LIGHTS[stageId] || null]));
  made.lights = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
  return made;
}

// Read by the room's shader patch (baked-ao.js). bakedLight: the light reaching a shell point per unit of
// albedo, w = 1 where the bake covers it. The face's own direction comes from the screen derivatives of
// its position (exact on a flat face), so smoothed normals at a wall's corner never pick the wrong plane.
// The light grid alone (also read by the jelly and the bugs, tintShader, and the dust in the light, air-light.js)
export const GRID_GLSL = /* glsl */`
  // the furniture's light grid: the light arriving from the 6 directions round each point, blended by the
  // surface's normal (read half a step out from the surface, so a table top reads the air above it). w = 2:
  // the grid is coarse, so the corner shadows still darken it
  uniform sampler3D lbGrid, lbGridDay;
  uniform vec3 lbGridMin, lbGridDims;
  uniform float lbGridStep, lbGridGain, lbDayK;
  vec3 lbGridDir(vec3 g, float f) {
    vec3 uvw = vec3(g.xy / lbGridDims.xy, (clamp(g.z, 0.5, lbGridDims.z - 0.5) + f * lbGridDims.z) / (6.0 * lbGridDims.z));
    vec3 t = textureLod(lbGrid, uvw, 0.0).rgb;
    vec3 L = t * t;
    if (lbDayK > 0.0) { vec3 d = textureLod(lbGridDay, uvw, 0.0).rgb; L += d * d * lbDayK; }
    return L;
  }
  vec4 gridLight(vec3 pos, vec3 n) {
    if (lbGridGain <= 0.0) return vec4(0.0);
    vec3 g = (pos + n * lbGridStep * 0.5 - lbGridMin) / lbGridStep + 0.5;
    if (any(lessThan(g, vec3(0.0))) || any(greaterThan(g, lbGridDims))) return vec4(0.0);
    vec3 w = n * n, L = vec3(0.0);
    if (w.x > 0.001) L += w.x * lbGridDir(g, n.x > 0.0 ? 0.0 : 1.0);
    if (w.y > 0.001) L += w.y * lbGridDir(g, n.y > 0.0 ? 2.0 : 3.0);
    if (w.z > 0.001) L += w.z * lbGridDir(g, n.z > 0.0 ? 4.0 : 5.0);
    return vec4(L * lbGridGain, 2.0);
  }
`;

export const LIGHT_FRAGMENT = GRID_GLSL + /* glsl */`
  uniform sampler2D lbAtlas, lbDay;
  uniform vec2 lbAtlasSize;
  uniform vec3 lbGlowPos, lbGlowColor;
  uniform float lbGain, lbGlowDist, lbGlowDecay;
  // shell planes and big furniture pieces' light maps (piece-light.js): texel in the atlas from lightUv,
  // with hardware mip filtering bounded to mip 2 so 3-texel chart padding never bleeds across charts
  varying vec2 vLightUv;
  vec4 pieceLight(vec2 uv) {
    if (lbGain <= 0.0) return vec4(0.0);
    vec2 dx = dFdx(uv) * lbAtlasSize, dy = dFdy(uv) * lbAtlasSize;   // (a uniform, not textureSize: no size query per pixel)
    float lod = min(0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1.0)), 2.0);
    vec3 L = textureLod(lbAtlas, uv, lod).rgb;
    if (lbDayK > 0.0) L += textureLod(lbDay, uv, lod).rgb * lbDayK;
    return vec4(L * lbGain, 1.0);
  }
  // the jelly's glow as three.js draws a point light, legacy falloff (legacy-lighting.js)
  vec3 lbGlow(vec3 pos, vec3 nrm, vec3 diffuse) {
    vec3 l = lbGlowPos - pos;
    float d = length(l);
    float att = (lbGlowDist > 0.0 && lbGlowDecay > 0.0) ? pow(saturate(1.0 - d / lbGlowDist), lbGlowDecay) : 1.0;
    return lbGlowColor * att * saturate(dot(nrm, l / max(d, 1e-4))) * BRDF_Lambert(diffuse);
  }`;

// What moves (the jelly, the bugs) takes a little of the baked light where it stands, from the furniture's light grid:
// blue in act 3's moonlight, warm in act 4's sun, dim in a dark corner. The live lamps still light it; this adds
// --baked-tint of the bake's light on top (indirect, so the corner of a dark room stays dark). Reads the fragment's
// world position and normal back from view space, so it works on instanced and bent (bell-flex.js) meshes alike.
// Its float and vector numbers sit in one uniform block (TintShared, made like the room's RoomShared in baked-ao.js),
// uploaded once a render for every bug and the jelly instead of at each switch between their materials.
// `m` is the material compiling (`this` in its onBeforeCompile), so a copy of it gets the block too.
export const TINT_BLOCK = 'TintShared';
let tint = null;
export const tintBlock = () => tint;   // (null until a tinted material compiles; story engine/tint-numbers-upload-once-a-frame)
export function tintShader(sh, m) {
  tint ||= uniformBlock(TINT_BLOCK, { ...uniforms, ...MIST.uniforms }, [GRID_GLSL + MIST_GLSL + '\nuniform float lbTint, mistActors;'], true);   // (own: the room's block holds the same numbers)
  Object.assign(sh.uniforms, tint.rest);   // the textures, and what the block doesn't hold
  m.uniformsGroups = [...(m.uniformsGroups || []).filter((g) => g !== tint.group), tint.group];   // (once, though a material compiles again; clone() leaves it out)
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\n' + tint.block + tint.sources[0])
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      if (lbTint > 0.0) {
        mat3 tView = transpose(mat3(viewMatrix));
        vec4 tL = gridLight(tView * (-vViewPosition - viewMatrix[3].xyz), normalize(tView * normal));
        reflectedLight.indirectDiffuse += tL.rgb * diffuseColor.rgb * lbTint;
      }`)
    .replace('#include <fog_fragment>', `#include <fog_fragment>
      #ifdef USE_FOG
        if (mistActors > 0.0) {   // the jelly and the bugs sit in the ground mist, a little (mist.js)
          mat3 mView = transpose(mat3(viewMatrix));
          vec4 mist = mistAt(mView * (-vViewPosition - viewMatrix[3].xyz));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, mist.rgb, mist.a * mistActors);
        }
      #endif`);
}

// every lit material under root takes the tint, once, on top of whatever patch it has (the jelly: player.js)
export function tintWithBake(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m || m.userData.tinted || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) continue;
      const base = m.onBeforeCompile, key = m.customProgramCacheKey;
      const own = key === THREE.Material.prototype.customProgramCacheKey ? base.toString() : null;   // (the default key is the patch's source: the wrapper's is the same for all)
      m.userData.tinted = true;
      TINT_BASE.set(m, base);
      m.onBeforeCompile = function (sh, r) { base.call(this, sh, r); tintShader(sh, this); };
      m.customProgramCacheKey = function () { return (own ?? key.call(this)) + '+tint'; };
      m.needsUpdate = true;
    }
  });
  return root;
}
export const TINT_BASE = new WeakMap();   // a tinted material's own patch (bell-flex.js freezeBell looks under the tint)
