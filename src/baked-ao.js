// Baked corner shadows: how open the space is around every point of an act's rooms, worked out
// once by tools/bake-ao.mjs (rays cast from a grid of points) and kept as a small 3D texture. The
// apartment's lit materials look it up by world position, so corners, the floor under the sofa
// and the gaps between furniture darken the way screen-space AO (N8AO) made them, at the cost
// of one texture read per pixel instead of a whole extra pass. Low, Medium and a phone's High use it in place
// of N8AO; a desktop's High keeps N8AO (and this stays off there, so corners don't darken twice).
//
// The grid matches one layout: moving furniture (the layout editor, src/layout-baked.js) or
// re-exporting the apartment means baking again; the story engine/baked-ao-is-current says so.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { EXPERIMENTS } from './experiments.js';
import { BAKED_LIGHT, LIGHT_FRAGMENT } from './baked-light.js';
import { MIST, MIST_GLSL } from './mist.js';
import { AMBIENT, AMBIENT_VERTEX } from './ambient.js';
import { detailUniforms, DETAIL_FRAGMENT } from './surfaces.js';

const uniforms = {
  aoVolume: { value: null },
  aoMin: { value: new THREE.Vector3() },
  aoSize: { value: new THREE.Vector3(1, 1, 1) },
  aoInvSize: { value: new THREE.Vector3(1, 1, 1) },
  bakedShine: { value: 2 },   // lamp maths still runs on a baked surface rougher-than-this isn't: 2 = every surface (as shipped); 0 = none do (setBakedAOTier)
  aoStrength: { value: 0 },   // shadow = openness ^ this: 0 = off (a desktop's High, or nothing baked), higher = darker
  aoOpen: { value: 0.5 },     // how open a plain floor or wall reads: that much counts as no shadow
  // a stage's sun (sunrise.js sets these): everything with world z below sunLine is sunlit; far off = none
  sunLine: { value: -1e4 }, sunColor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
  sunFill: { value: 0 }, sunSoft: { value: 0.03 }, sunWarm: { value: 0 }, sunRim: { value: 0.035 }, sunRimGlow: { value: 0 }, sunPulse: { value: 0 },
  liteEnv: { value: 0 },      // Low graphics: replaces scene.environment IBL on plain Lambert materials (main.js sets from scene.environmentIntensity * --lite-env)
  specAA: { value: new THREE.Vector2(0.15, 0.01) },   // geometric specular AA (Tokuyoshi & Kaplanyan 2019): (scale, max variance)
  detailRough: { value: 0.18 },                       // micro-roughness swing driven by fine surface grain
  iblBaked: { value: 0.75 },                          // how much baked-light darkness attenuates environment specular in dark corners
};
export const BAKED_AO = { uniforms, meta: null };

// assets/ao-<stage>.json (where the grid sits) and assets/ao-<stage>.bin.gz (one byte per point);
// false when this act has none
export async function loadBakedAO(stageId) {
  try {
    const [metaRes, binRes] = await Promise.all([fetch(`assets/ao-${stageId}.json`), fetch(`assets/ao-${stageId}.bin.gz`)]);
    const meta = metaRes.ok ? await metaRes.json() : null;
    if (!meta || !binRes.ok) return false;
    let bytes = new Uint8Array(await binRes.arrayBuffer());
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {   // still gzipped (a host that didn't unpack it)
      bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    }
    const [w, h, d] = meta.dims;
    if (bytes.length !== w * h * d) return false;
    const tex = new THREE.Data3DTexture(bytes, w, h, d);
    tex.format = THREE.RedFormat;
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    uniforms.aoVolume.value = tex;
    uniforms.aoMin.value.fromArray(meta.min);
    uniforms.aoSize.value.fromArray(meta.size);
    uniforms.aoInvSize.value.set(1 / meta.size[0], 1 / meta.size[1], 1 / meta.size[2]);
    uniforms.aoOpen.value = meta.open;
    BAKED_AO.meta = meta;
    return true;
  } catch {
    return false;
  }
}

// how strongly the baked shadows show for a graphics tier
export function setBakedAOTier(quality) {
  uniforms.aoStrength.value = uniforms.aoVolume.value && quality !== 'high' ? LOOK.num('baked-ao', 1) : 0;
  // ?shine=all keeps every lamp's shine on baked surfaces, ?shine=none keeps none (src/experiments.js); else --baked-shine-roughness
  uniforms.bakedShine.value = EXPERIMENTS.shine === 'all' ? 2 : EXPERIMENTS.shine === 'none' ? 0 : LOOK.num('baked-shine-roughness', 2);
  uniforms.specAA.value.set(LOOK.num('specular-aa-scale', 0.15), LOOK.num('specular-aa-max', 0.01));
  uniforms.detailRough.value = LOOK.num('detail-roughness', 0.18);
  uniforms.iblBaked.value = LOOK.num('ibl-baked-mask', 0.75);
}

// Points a little off the surface (half a grid step along its normal) so a floor reads the air
// above it, not the inside of the floor; the top of the grid fades out, nothing is baked above it.
const AO_FRAGMENT = /* glsl */`
  uniform sampler3D aoVolume;
  uniform vec3 aoMin, aoInvSize;
  uniform bool hasFinish;
  uniform float aoStrength, aoOpen, liteEnv, bakedShine, detailRough, iblBaked;
  uniform vec2 specAA;
  varying vec3 vAoPos, vAoNormal;
  uniform float sunLine, sunFill, sunSoft, sunWarm, sunRim, sunRimGlow, sunPulse;
  uniform vec3 sunColor, sunDir;
  float bakedAO(vec3 nrm) {
    if (aoStrength <= 0.0) return 1.0;   // (pow(x, 0) is 1 anyway; this skips the texture read)
    vec3 uvw = (vAoPos + nrm * 0.02 - aoMin) * aoInvSize;
    if (any(lessThan(uvw, vec3(0.0))) || any(greaterThan(uvw, vec3(1.0)))) return 1.0;
    float ao = clamp(texture(aoVolume, uvw).r / aoOpen, 0.0, 1.0);
    ao = mix(ao, 1.0, smoothstep(0.85, 1.0, uvw.y));
    return pow(ao, aoStrength);
  }`;

// three.js's light loop, where a baked shell point skips the lamps: the bake already holds their diffuse. Low's plain
// (Lambert) materials have no shine to draw, so they skip them all; Standard ones (Medium, High) skip them where the
// surface is rougher than `bakedShine` (--baked-shine-roughness), keeping the lamps' shine on glossy tile, glass and stone
let loops = null;
function lampLoops() {
  if (loops) return loops;
  loops = THREE.ShaderChunk.lights_fragment_begin;
  for (const kind of ['NUM_POINT_LIGHTS', 'NUM_SPOT_LIGHTS']) {
    const at = loops.indexOf(`#if ( ${kind} > 0 )`), a = loops.indexOf('#pragma unroll_loop_start', at), b = loops.indexOf('#pragma unroll_loop_end', a);
    if (at < 0 || a < 0 || b < 0) continue;   // (another three.js: every lamp stays drawn, which still looks right)
    const end = b + '#pragma unroll_loop_end'.length;
    loops = loops.slice(0, a) + '#ifdef LAMBERT\nif ( lb.w <= 0.0 ) {\n#elif defined( STANDARD )\nif ( lb.w <= 0.0 || lbRough < bakedShine ) {\n#else\n{\n#endif\n' + loops.slice(a, end) + '\n}\n' + loops.slice(end);
  }
  return loops;
}

// The numbers every room material shares (the patch's float and vector uniforms, all but a material's own grain mix)
// sit in one uniform block, which three uploads once a render for all of them; as plain uniforms each was set again
// on every draw. The block holds the very { value } objects the modules write (sunrise.js, main.js, mist.js,
// ambient.js...), so no writer changes; their declarations move out of the GLSL below into the block.
export const ROOM_BLOCK = 'RoomShared';
const DECL = /uniform\s+(float|vec2|vec3|vec4)\s+([^;]+);/g, SIZE = { vec4: 4, vec3: 3, vec2: 2, float: 1 };
// The float and vector uniforms the GLSL sources declare and `all` holds, moved into one std140 block called `name`
// (also the bugs' and the jelly's tint, baked-light.js tintShader): the sources come back without those declarations.
// three keeps a member's place in its block on the uniform object itself: a block sharing another's objects passes
// `own`, so it holds its own uniforms that read the same values (one read a member a frame)
export function uniformBlock(name, all, sources, own = false) {
  const members = [];
  const strip = (src) => src.replace(DECL, (line, type, names) => {
    const keep = names.split(',').map((n) => n.trim()).filter((n) => {
      const id = n.replace(/\[.*$/, '');
      if (!(id in all)) return true;
      if (!members.some((m) => m.id === id)) members.push({ type, n, id });
      return false;
    });
    return keep.length ? `uniform ${type} ${keep.join(', ')};` : '';
  });
  const out = sources.map(strip);
  members.sort((a, b) => SIZE[b.type] - SIZE[a.type]);   // vec4s first, floats last: std140 packs them with no gaps, as three lays them out
  const group = new THREE.UniformsGroup().setName(name), ids = new Set(members.map((m) => m.id));
  for (const m of members) {
    const u = all[m.id];
    group.add(Array.isArray(u.value) ? u.value.map((value) => ({ value })) : own ? { get value() { return u.value; } } : u);
  }   // (an array goes in element by element)
  const block = `\nlayout(std140) uniform ${name} {\n${members.map((m) => `  highp ${m.type} ${m.n};`).join('\n')}\n};\n`;
  return { group, names: members.map((m) => m.id), block, sources: out, rest: Object.fromEntries(Object.entries(all).filter(([k]) => !ids.has(k))) };
}
let room = null;
function roomShared(detailSize) {
  if (room) return room;
  const all = { ...uniforms, ...BAKED_LIGHT.uniforms, ...AMBIENT.uniforms, ...MIST.uniforms, detailSize };
  const B = uniformBlock(ROOM_BLOCK, all, ['\nvarying vec3 vAoPos, vAoNormal;\nattribute vec2 lightUv;\nvarying vec2 vLightUv;\nvarying float vDentShade;' + AMBIENT_VERTEX, 'varying float vDentShade;\n' + AO_FRAGMENT + LIGHT_FRAGMENT + MIST_GLSL + DETAIL_FRAGMENT]);
  room = { group: B.group, names: B.names, block: B.block, vertex: B.sources[0], fragment: B.sources[1], rest: B.rest };
  return room;
}
export const roomBlock = () => room;   // (null until a room material compiles; story engine/room-numbers-upload-once-a-frame)

function patch(shader) {
  const { detailSize, ...grain } = detailUniforms(this.userData.detail), R = roomShared(detailSize);   // (and this material's grain: surfaces.js)
  shader.uniforms.hasFinish = { value: !!this.map?.userData.finish };
  Object.assign(shader.uniforms, R.rest, grain);   // the textures, and what the block doesn't hold
  this.uniformsGroups = [R.group];   // set here, not when marked: a copy (Low's plain one, a camera fade) compiles through this too
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>' + R.block + R.vertex)
    .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 aoWorld = vec4(transformed, 1.0);
      vec3 aoNormal = objectNormal;
      #ifdef USE_INSTANCING
        aoWorld = instanceMatrix * aoWorld;
        aoNormal = mat3(instanceMatrix) * aoNormal;
      #endif
      #ifdef USE_BATCHING
        aoWorld = batchingMatrix * aoWorld;
        aoNormal = mat3(batchingMatrix) * aoNormal;
      #endif
      vAoPos = (modelMatrix * aoWorld).xyz;
      vec3 worldN = mat3(modelMatrix) * aoNormal;
      vDentShade = ambientDentCrease(vAoPos, worldN);
      vAoNormal = ambientDentNormal(vAoPos, worldN);
      #ifdef STANDARD
        vDentShade -= ambientSheen(vAoPos, vAoNormal, cameraPosition);
      #endif
      vec3 ambOff = ambientOffset(vAoPos, worldN);   // a plant's sway, a glass's shiver (ambient.js); zero at rest
      if (ambOff != vec3(0.0)) { mvPosition.xyz += mat3(viewMatrix) * ambOff; gl_Position = projectionMatrix * mvPosition; vAoPos += ambOff; }
      vLightUv = lightUv;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\n' + R.block + R.fragment)
    .replace('#include <map_fragment>', `#include <map_fragment>
      float wear = 0.0;
      #ifdef USE_MAP
        // Opaque finishes share the colour fetch. Restore the camera's fade even on Low.
        if (hasFinish) {
          // Old cached RGB pictures read as 255. The finish bake stops at 252.
          if (sampledDiffuseColor.a < 0.995) wear = (sampledDiffuseColor.a * 255.0 - 192.0) / 64.0;
          diffuseColor.a = opacity;
        }
      #endif`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      float sDet = 1.0;
      #ifndef LAMBERT
        if (detailMix != vec4(0.0)) { sDet = surfaceDetail(); diffuseColor.rgb *= sDet; }   // the fine grain (surfaces.js); Low's plain materials leave it out
      #endif`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      #ifdef STANDARD
        float lbRough = roughnessFactor;   // the material's own: whether a baked point skips the lamps (lampLoops) can't flip pixel by pixel with the grain or the edge AA below
        roughnessFactor = clamp(roughnessFactor + (wear - (sDet - 1.0)) * detailRough, 0.04, 1.0);
        {
          vec3 dndu = dFdx(vAoNormal), dndv = dFdy(vAoNormal);
          float specVar = specAA.x * (dot(dndu, dndu) + dot(dndv, dndv));
          roughnessFactor = sqrt(clamp(roughnessFactor * roughnessFactor + min(2.0 * specVar, specAA.y), 0.0016, 1.0));
        }
      #endif`)
    .replace('#include <lights_fragment_begin>', `vec3 lbN = normalize(vAoNormal);
      vec4 lb = vLightUv.x > 0.0 ? pieceLight(vLightUv) : gridLight(vAoPos, lbN);
      ${lampLoops()}`)
    .replace('#include <aomap_fragment>', `{
        // the shell's baked light (baked-light.js) in place of its lamps' diffuse; the jelly's glow stays live on top
        vec3 lbKeep = vec3(0.0);
        if (lb.w > 0.0) {
          lbKeep = lb.rgb * material.diffuseColor;
          reflectedLight.directDiffuse = lbGlow(vAoPos, lbN, material.diffuseColor);
        }
        // a stage's sun: light on the window side of the line, warming the surface's own colour, more
        // on what faces the window (wrapped, so floors and tops still read lit at a low sun), a soft
        // edge, and the hot rim on the line as glow (before the corner shadows, so they darken it too)
        float sunD = sunLine - vAoPos.z;
        if (sunD > 0.0) {
          float sunK = smoothstep(0.0, sunSoft, sunD);
          float ndl = clamp((dot(lbN, sunDir) + 0.3) / 1.3, 0.0, 1.0);
          reflectedLight.directDiffuse += sunColor * diffuseColor.rgb * (sunFill * sunK * ndl);
          reflectedLight.indirectDiffuse *= 1.0 + sunWarm * sunK;
          float rim = (1.0 - smoothstep(sunRim * 0.5, sunRim, sunD)) * smoothstep(0.0, sunSoft * 0.5, sunD);
          totalEmissiveRadiance += sunColor * rim * (sunRimGlow + sunPulse);
        }
        #ifdef LAMBERT
          reflectedLight.indirectDiffuse += material.diffuseColor * liteEnv;
        #endif
        float baked = bakedAO(lbN);
        if (lb.w > 1.5) reflectedLight.directDiffuse += lbKeep;   // the furniture's grid is coarse: the corner shadows darken it
        reflectedLight.directDiffuse *= baked;
        reflectedLight.indirectDiffuse *= baked;
        reflectedLight.indirectSpecular *= baked;
        if (lb.w > 0.0) {
          float lbLum = dot(lb.rgb, vec3(0.2126, 0.7152, 0.0722));
          reflectedLight.indirectSpecular *= mix(1.0, smoothstep(0.0, 0.35, lbLum), iblBaked);
        }
        if (lb.w < 1.5) reflectedLight.directDiffuse += lbKeep;   // (the shell's bake has its own shadows)
        if (vDentShade != 0.0) {
          float ds = 1.0 - vDentShade;
          reflectedLight.directDiffuse *= ds;
          reflectedLight.indirectDiffuse *= ds;
        }
      }
      #include <aomap_fragment>`)
    .replace('#include <fog_fragment>', `#include <fog_fragment>
      #ifdef USE_FOG
        { vec4 mist = mistAt(vAoPos, lb.rgb, lb.w > 0.0 && lbN.y > 0.7); gl_FragColor.rgb = mix(gl_FragColor.rgb, mist.rgb, mist.a); }   // the ground mist (mist.js), over three.js's own fog
      #endif`);
}

// the apartment's lit materials read the baked shadows, a stage's sun and their fine grain (one shared patch, so one program each)
export function shadeWithBakedAO(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) || m.onBeforeCompile === patch || m.userData.ownShader) continue;
      m.onBeforeCompile = patch;
      m.defaultAttributeValues = { ...m.defaultAttributeValues, lightUv: [0, 0], ambient: [0, 0] };   // a mesh without a light map reads zero (piece-light.js), one that never moves zero (ambient.js)
      m.needsUpdate = true;
    }
  });
}

// What a bake was made from: the act's apartment files and its furniture layout. A bake whose
// fingerprint differs from the game's now is out of date (story engine/baked-ao-is-current).
export async function fingerprint(parts, layout) {
  const hex = async (buf) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
  const files = {};
  for (const part of parts) files[part] = await hex(await fetch(`assets/apartment-${part}.glb`).then((r) => r.arrayBuffer()));
  return { files, layout: await hex(new TextEncoder().encode(JSON.stringify(layout || {}))) };
}
