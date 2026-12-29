// New World creatures use the same light as the ground. Custom skins (e.g. Stillclaw)
// already light themselves. Only patch the standard materials that ask to stand out.
import * as THREE from 'three';
import { SHARED } from './jungle-shader.js';
import { corruption } from './vfx.js';
import { LOOK } from './look.js';

export function landLight(renderer, u, forest) {
  // Bake a small sky once instead of reflecting the apartment. Use the actual
  // seed's light direction. Keep a broad highlight even on a very dark night.
  const sky = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: u,
    vertexShader: `varying vec3 ray;
      void main() { ray = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 ray;
      uniform vec3 uSky, uUnder, uMoonDir, uMoon, uHaze;
      uniform float uNight;
      void main() {
        vec3 d = normalize(ray);
        vec3 light = mix(uUnder, uSky * uNight, smoothstep(-0.25, 0.4, d.y));
        light = mix(light, uHaze, 0.45 * (1.0 - smoothstep(0.0, 0.22, abs(d.y))));
        float key = max(0.0, dot(d, uMoonDir));
        gl_FragColor = vec4(light + uMoon * (pow(key, 12.0) + 6.0 * pow(key, 180.0)), 1.0);
      }`,
  }));
  sky.add(dome);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(sky, 0, 0.1, 4, { size: 64 }).texture;
  env.name = 'Land sky';
  dome.geometry.dispose(); dome.material.dispose(); pm.dispose();

  // One land per page. Share the existing live uniforms, including on instanced twins.
  const rim = new THREE.Color(LOOK.color('jungle-actor-rim', LOOK.color('jungle-actor-moon', '#dbe8f2')))
    .lerp(new THREE.Color(LOOK.color('jungle-actor-sky', '#b9d3da')), 0.45);
  const strength = new THREE.Vector3(...LOOK.nums('actor-land-light', [0.48, 1.2, 0.28]));
  corruption.light = (sh) => {
    for (const name of ['uPaint', 'uLand', 'uGlowMap', 'uNoise', 'uT', 'uMist', 'uMistK', 'uEmit', 'uJ']) sh.uniforms[name] = u[name];
    sh.uniforms.uLandLight = { value: strength };
    sh.uniforms.uStandOutCol.value = rim;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      ${SHARED}
      uniform sampler2D uLand, uPaint;
      uniform vec3 uLandLight;
      varying vec4 vLandLight;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 body = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          body = instanceMatrix * body;
        #endif
        vec3 at = (modelMatrix * body).xyz;
        vec2 mapAt = onMap(at.xz);
        vec4 glow = texture2D(uGlowMap, mapAt);
        float height = max(0.0, at.y - texture2D(uLand, mapAt).r);
        float nearFloor = 1.0 - smoothstep(0.0, 0.22, height);
        float shade = texture2D(uPaint, mapAt).g * nearFloor;
        float key = ${forest ? 'min(1.0, canopy(at.xz))' : '1.0'} * (1.0 - shade);
        float mist = glow.a * uMistK * nearFloor * nearFloor * smoothstep(0.02, 0.2, distance(uJ.xz, at.xz));
        vec3 bounce = min(glow.rgb * uEmit, vec3(0.3)) * nearFloor;
        vLandLight = vec4(bounce * uLandLight.y + uMist * mist * uLandLight.z, mix(1.0, key, uLandLight.x));`);
    // Leave emission, the corruption pattern, rim and warning colours alone.
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLandLight;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directDiffuse *= vLandLight.a;
        reflectedLight.directSpecular *= vLandLight.a;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vLandLight.rgb * (1.0 - 0.75 * soUp);`);
  };
  return env;
}
