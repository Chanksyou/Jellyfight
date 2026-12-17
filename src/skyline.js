// One opaque draw for both exposures. The nearby towers are already in the photographs.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { AMBIENT } from './ambient.js';

export async function loadSkylineAtlas(compact = false) {
  const loader = new THREE.TextureLoader();
  async function load(name) {
    try {
      const map = await loader.loadAsync(new URL('../assets/greenpoint-' + name + '.webp', import.meta.url).href);
      map.colorSpace = THREE.SRGBColorSpace;
      return map;
    } catch {
      return null;
    }
  }
  const [night, day] = await Promise.all([load('night'), load(compact ? 'mobile' : 'day')]);
  // Keep a static view if either download fails. With neither, the room retains its sky colour.
  return night || day ? { night: night || day, day: day || night } : null;
}

function panorama(radius, above, below) {
  const first = 70, span = 310;
  const g = new THREE.CylinderGeometry(radius, radius, above + below, 40, 4, true,
    THREE.MathUtils.degToRad(first), THREE.MathUtils.degToRad(span));
  g.clearGroups();   // one material covers the whole open cylinder
  const position = g.attributes.position, uv = g.attributes.uv, index = g.index;
  for (let i = 0; i < position.count; i++) {
    // Ease the ends gradually so buildings at the sides keep their proportions.
    const x = uv.getX(i) - 0.5;
    const u = 0.5 - x * (1.22 - 0.22 * Math.pow(Math.abs(x * 2), 3));
    const v = uv.getY(i);
    // Keep every column vertical all the way down the photographed facade.
    // The last strip lies flat under the room and samples the lower blocks.
    // Close the base with a fan whose tip is behind both window walls.
    const height = v <= 0.25 ? -below : v === 0.5 ? 0 : v === 0.75 ? above * 0.68 : above;
    if (v === 0) position.setXYZ(i, radius * 0.18, height, radius * 0.18);
    else position.setY(i, height);
    uv.setXY(i, u, v <= 0.25 ? 0.005 : v === 0.5 ? 0.625 : v === 0.75 ? 0.98 : v);
  }
  for (let i = 0; i < index.count; i += 3) {
    const back = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, back);
  }
  return g;
}

export function addSkyline(scene, centre, { night, day }, { haze = 0 } = {}) {   // haze: rain on the glass (rain.js) softens the city, 0..1
  const above = LOOK.num('skyline-up', 84), below = LOOK.num('skyline-down', 100);
  const geometry = panorama(LOOK.num('skyline-radius', 132), above, below);
  const material = new THREE.MeshBasicMaterial({ map: night, fog: false, toneMapped: false });
  const daylight = { value: 0 };
  material.userData.dayMap = day;
  const dawnStart = LOOK.num('skyline-dawn-start', 315), dawnEnd = LOOK.num('skyline-dawn-end', 475);
  const duskStart = LOOK.num('skyline-dusk-start', 1090), duskEnd = LOOK.num('skyline-dusk-end', 1230);
  const sky = {
    mix: { value: 0 }, up: { value: 0 }, horizon: { value: new THREE.Color() }, sun: { value: new THREE.Color() },
    sunAt: { value: new THREE.Vector2(LOOK.num('skyline-sun-x', 640), 0) },
  };
  const skyStart = LOOK.num('skyline-sky-start', 300), skyEnd = LOOK.num('skyline-sky-end', 350);
  const sunStart = LOOK.num('skyline-sun-start', 360), sunEnd = LOOK.num('skyline-sun-end', 480);
  const tints = ['horizon', 'sun'].map((n) => [new THREE.Color(LOOK.color(`skyline-${n}`, '#ffffff')), new THREE.Color(LOOK.color(`skyline-${n}-late`, '#ffffff'))]);
  const sunLow = LOOK.num('skyline-sun-low', 0.03), sunHigh = LOOK.num('skyline-sun-high', 0.4);
  material.userData.daylight = daylight;
  material.userData.sky = sky;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.cityDaylight = daylight;
    shader.uniforms.citySky = { value: scene.background };
    shader.uniforms.cityDay = { value: day };
    shader.uniforms.cityTraffic = { value: LOOK.num('city-traffic', 0.85) };
    shader.uniforms.citySkyMix = sky.mix;
    shader.uniforms.citySunUp = sky.up;
    shader.uniforms.cityHorizon = sky.horizon;
    shader.uniforms.citySun = sky.sun;
    shader.uniforms.citySunAt = sky.sunAt;
    shader.uniforms.cityHaze = { value: haze };
    shader.uniforms.ambientOn = day === night ? { value: 0 } : AMBIENT.uniforms.ambientOn;   // the room's one clock (ambient.js): traffic and windows
    shader.uniforms.ambientTime = AMBIENT.uniforms.ambientTime;
    shader.uniforms.cityLife = { value: new THREE.Vector2(LOOK.num('city-windows', 0.12), LOOK.num('city-window-dim', 0.12)) };
    shader.uniforms.cityHazeColor = { value: new THREE.Color(LOOK.color('rain-haze-color', '#2a3442')) };
    shader.vertexShader = 'varying vec3 blockPos;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      blockPos = vec3(position.x - position.z, position.x + position.z, -position.y);
    `);
    shader.fragmentShader = `
      varying vec3 blockPos;
      uniform sampler2D cityDay;
      uniform float cityDaylight, cityTraffic, citySkyMix, citySunUp;
      uniform vec3 citySky, cityHorizon, citySun, cityHazeColor;
      uniform float cityHaze, ambientOn, ambientTime;
      uniform vec2 cityLife;
      uniform vec2 citySunAt;

      // Street centre lines in the 1024 x 300 reference. One light pair per lane.
      // Integer trips per 600 seconds keep the room clock wrap invisible.
      vec3 carLights(vec2 p, vec2 start, vec2 end, float trips, float phase, vec3 tint) {
        float t = fract(fract((ambientTime / 600.0) * trips) + phase);
        vec2 delta = p - mix(start, end, t);
        delta.x = abs(delta.x) - 0.65;
        float d = dot(delta, delta);
        float fade = smoothstep(0.0, 0.08, min(t, 1.0 - t));
        return tint * fade * (exp(-d * 2.5) + 0.16 * exp(-d * 0.26));
      }
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      // Favour the finer mip on small screens without disabling filtering.
      // Project the central rooftop crop onto the flat base. Blend just at
      // street level. Only this narrow strip needs a second texture lookup.
      float ground = 1.0 - smoothstep(0.01, 0.095, vMapUv.y);
      vec2 blocks = vec2(0.377, 0.25) + blockPos.xy * vec2(-0.059, -0.132) / max(blockPos.z, 1.0);
      vec3 night = ground == 1.0 ? textureLod(map, blocks, 0.0).rgb : texture2D(map, vMapUv, -0.45).rgb;
      vec2 p = vec2(vMapUv.x, 1.0 - vMapUv.y) * vec2(1024.0, 300.0);
      if (ground < 1.0 && ambientOn > 0.5 && cityDaylight < 1.0) {
        if (p.y > 165.0 && ((p.x > 170.0 && p.x < 250.0) || (p.x > 539.0 && p.x < 690.0))) {
          vec3 head = vec3(1.0, 0.91, 0.73), tail = vec3(1.0, 0.045, 0.012);
          night += cityTraffic * (
            carLights(p, vec2(176, 203), vec2(233, 288), 37.0, 0.25, head)
            + carLights(p, vec2(238, 288), vec2(180, 203), 31.0, 0.68, tail)
            + carLights(p, vec2(673, 171), vec2(557, 296), 26.0, 0.58, head)
            + carLights(p, vec2(563, 296), vec2(678, 171), 28.0, 0.2, tail));
        } else if (night.r > 0.14 && (p.x < 145.0 || p.x > 718.0)) {
          vec2 cell = floor(p / vec2(5.0, 6.0));
          float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
          float beat = ambientTime * 0.010471976 * (3.0 + floor(fract(h * 91.7) * 6.0)) + h * 52.0;
          float off = step(h, cityLife.x) * smoothstep(-0.05, 0.05, sin(beat));
          night *= mix(1.0, cityLife.y, off);
        }
      }
      if (ground > 0.0 && ground < 1.0) night = mix(night, textureLod(map, blocks, 0.0).rgb, ground);
      diffuseColor.rgb = night;
      if (cityDaylight > 0.0 || (citySkyMix > 0.0 && citySunUp < 1.0)) {
        vec3 day = ground == 1.0 ? textureLod(cityDay, blocks, 0.0).rgb : texture2D(cityDay, vMapUv, -0.45).rgb;
        if (ground > 0.0 && ground < 1.0) day = mix(day, textureLod(cityDay, blocks, 0.0).rgb, ground);
        diffuseColor.rgb = mix(night, day, cityDaylight);
        // Keep the photographed clouds and silhouette. The sunrise crosses open sky only.
        float high = clamp((vMapUv.y - 0.625) / 0.375, 0.0, 1.0);
        float sky = smoothstep(0.0, 0.06, high) * smoothstep(0.18, 0.44, day.b);
        vec2 toSun = vec2((vMapUv.x * 1528.0 - citySunAt.x) / 150.0, (high - citySunAt.y) * 2.6);
        float halo = exp(-dot(toSun, toSun) * 1.4);
        vec3 sunrise = mix(cityHorizon, citySky, sqrt(high));
        diffuseColor.rgb = mix(diffuseColor.rgb, sunrise, sky * citySkyMix * (1.0 - citySunUp));
        diffuseColor.rgb += sky * citySkyMix * cityDaylight * citySun * (halo * 0.55 + 1.0 - smoothstep(0.1, 0.16, length(toSun)));
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, cityHazeColor + diffuseColor.rgb * 0.35, cityHaze);   // rain: lower contrast, a little haze
    `).replace('#include <colorspace_fragment>', `
      #include <colorspace_fragment>
      float skyEdge = smoothstep(0.98, 1.0, vMapUv.y);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, citySky, skyEdge);   // the top blends into the sky colour overhead
    `);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Skyline';
  mesh.position.set(centre[0], 0, centre[1]);
  mesh.userData.noCollide = true;
  mesh.renderOrder = 10;    // opaque room surfaces write depth before the distant city
  scene.add(mesh);
  return (minutes) => {
    daylight.value = THREE.MathUtils.smoothstep(minutes, dawnStart, dawnEnd)
      * (1 - THREE.MathUtils.smoothstep(minutes, duskStart, duskEnd));
    sky.mix.value = THREE.MathUtils.smoothstep(minutes, skyStart, skyEnd);
    const t = THREE.MathUtils.smoothstep(minutes, sunStart, sunEnd);
    sky.up.value = t;
    sky.horizon.value.copy(tints[0][0]).lerp(tints[0][1], t);
    sky.sun.value.copy(tints[1][0]).lerp(tints[1][1], t);
    sky.sunAt.value.y = sunLow + (sunHigh - sunLow) * t;
  };
}
