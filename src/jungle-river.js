// The jungle's river: its water. (Where it runs, how deep, and where it falls is jungle-land.js `carve`.)
//
// One ribbon of triangles laid over the bed, one draw, and no second look at the scene: how deep the water stands was
// worked out when the map was made and is carried by the ribbon's corners. From that come the clear shallows, the dark
// pools and the foam along the edge. The current is one clock: every corner knows how long the water takes to reach it, so
// the same noise drifts through the pools and runs in the narrows. (Where it goes over an edge is jungle-falls.js.)
// It answers: rings and light spread from the jelly, what lives in the water glows where it has been, a pulse of the Weave
// lights it, and a corrupted bug fouls it.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { smooth } from './jungle-land.js';
import { buildFalls } from './jungle-falls.js';

const ACROSS = 10, OUT = 0.05;                 // squares across, and how far its edges run in under the banks (m)
const DRIFT = 0.2, RUN = 1.3;                  // m/s where it lies level, and in a fall

export class River {
  constructor(root, shared, land, random) {
    this.splash = new THREE.Vector4(0, 0, -99, 0);
    const line = land.river;
    const churn = line.map((p) => line.reduce((m, q) => { const d = p.s - q.s; return q.fall > 1 && d > -0.03 && d < 0.5 ? Math.max(m, smooth(0.5, 0.05, d)) : m; }, 0));   // how much a fall above still stirs it
    const at = [], flow = [], water = [], ix = [], W = ACROSS + 1;
    let time = 0;
    line.forEach((p, i) => {
      const q = line[i - 1] || p, r = line[i + 1] || p, dx = r.x - q.x, dz = r.z - q.z, far = Math.hypot(dx, dz) || 1, down = Math.max(0, q.y - r.y), steep = smooth(0.7, 2.2, down / far), step = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
      time += step / (DRIFT + (RUN - DRIFT) * Math.max(steep, churn[i] * 0.25));
      for (let j = 0; j <= ACROSS; j++) {
        const v = j / ACROSS * 2 - 1, off = v * (p.half + OUT), x = p.x - dz / far * off, z = p.z + dx / far * off;
        at.push(x, p.y, z); flow.push(off, time, steep, churn[i]);
        water.push(p.y - land.at(x, z));
        if (i && j) { const k = i * W + j; ix.push(k, k - 1, k - W, k - 1, k - W - 1, k - W); }
      }
    });
    // (its edge, evened out along the bank: the ground's squares would show as teeth)
    for (let pass = 0; pass < 3; pass++) { const was = water.slice(); for (let k = W; k < water.length - W; k++) if (flow[k * 4 + 2] < 0.1) water[k] = (was[k - W] + 2 * was[k] + was[k + W]) / 4; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4)); g.setAttribute('aWater', new THREE.Float32BufferAttribute(water, 1)); g.setIndex(ix);
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'jungle river', transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   // what it throws back is added, what it swallows is taken from the bed
      uniforms: { ...shared, uSplash: { value: this.splash }, uShoal: { value: lit('jungle-river-shoal', '#4f9d96') }, uDeep: { value: lit('jungle-river-deep', '#0c2a3f') }, uFoam: { value: lit('jungle-river-foam', '#cfe9e4') }, uAlive: { value: lit('jungle-river-alive', '#62f0e0') } },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec4 aFlow; attribute float aWater; varying vec4 vFlow; varying float vWater; varying vec3 vW; varying float vAir;
        ${SHARED}
        void main() { vFlow = aFlow; vWater = aWater; vW = position; vec4 mvPosition = viewMatrix * vec4(position, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec4 vFlow; varying float vWater; varying vec3 vW; varying float vAir;
        uniform vec4 uSplash; uniform vec3 uShoal, uDeep, uFoam, uAlive;
        ${SHARED}
        void main() {
        #include <logdepthbuf_fragment>
        float deep = vWater, falls = vFlow.z, churn = vFlow.w;
        if (deep < 0.0 || deep > 0.24 || falls > 0.75) discard;   // (too deep: past the edge of a ledge, in mid-air)
        // the current: two layers of the same noise, one overtaking the other
        vec2 way = vec2(vFlow.x, (vFlow.y - uT) * ${DRIFT.toFixed(2)});
        vec4 a = texture2D(uNoise, way * vec2(2.6, 1.5)), b = texture2D(uNoise, vec2(vFlow.x * 3.1 + 0.4, (vFlow.y - uT * 1.35) * ${(DRIFT * 2.3).toFixed(2)}));
        float wave = a.g - b.g, near = distance(vW, uJ);
        // rings: from the jelly as it wades, and from where it last came down
        float age = uT - uSplash.z, r = distance(vW.xz, uSplash.xy), ring = sin(near * 130.0 - uT * 11.0) * exp(-near * 10.0) * smoothstep(0.2, 0.05, abs(vW.y - uJ.y - 0.03));
        ring += uSplash.w * sin((r - age * 0.42) * 95.0) * exp(-abs(r - age * 0.42) * 20.0) * exp(-age * 1.7);
        vec3 v = normalize(cameraPosition - vW), n = normalize(vec3((a.r - b.r) * 0.55 + ring * 0.25, 1.0, wave * 0.8 + ring * 0.25));
        float look = max(0.25, abs(v.y)), through = deep / look;                                   // the water the eye looks through
        // what it takes: the shallows are clear, the pools go dark and blue
        float take = 1.0 - exp(-through * 15.0);
        vec3 light = uSky * 0.55 + uMoon * canopy(vW.xz) * 0.5 + uJellyColor * uJellyLight / (near * near + 0.006);
        vec3 body = mix(uShoal, uDeep, smoothstep(0.015, 0.1, deep)) * light * (0.75 + 0.5 * a.r);
        vec3 c = body * take;
        // light bent on to the bed, seen where the bed is, not where the surface is
        vec2 bed = vW.xz - v.xz / look * deep * 0.75 + n.xz * 0.012;
        float bent = 1.0 - abs(texture2D(uNoise, bed * 2.1 + vec2(uT * 0.013, 0.0)).g - texture2D(uNoise, bed * 2.3 - vec2(0.0, uT * 0.017)).g) * 7.0;
        c += light * uShoal * max(0.0, bent) * max(0.0, bent) * 0.55 * exp(-deep * 14.0) * smoothstep(0.004, 0.02, deep) * (1.0 - falls);
        // what it throws back: the canopy, and the moon in the wrinkles
        float glance = 0.03 + 0.97 * pow(1.0 - max(0.0, dot(n, v)), 4.0);
        c += uSky * glance * (0.25 + 0.9 * smoothstep(0.35, 0.7, texture2D(uNoise, vW.xz * 0.45 + n.xz * 0.2).r));
        float shine = pow(max(0.0, dot(n, normalize(v + uMoonDir))), 90.0);
        c += uMoon * shine * (0.35 + canopy(vW.xz)) * 0.9;
        // foam: a lace along the edge, and a boil at the foot of a fall that thins as it drifts off
        float lace = smoothstep(0.016, 0.0, deep - 0.012 * (b.g - 0.35)) * smoothstep(0.35, 0.6, a.g + 0.25 * b.b);
        float boil = churn * (1.0 - falls) * smoothstep(0.66 - 0.28 * churn, 0.95 - 0.28 * churn, b.g * 0.6 + a.b * 0.35 + 0.25 * churn);
        float foam = clamp(lace * 0.55 + boil + max(0.0, ring) * 0.35, 0.0, 1.0);
        c = mix(c, uFoam * (light * 0.85 + 0.03), foam * 0.8);
        float cover = max(take, foam * 0.8);
        // what lives in it glows when it is stirred
        vec4 w = texture2D(uWeave, onMap(vW.xz));
        float specks = smoothstep(0.6, 0.74, b.b) + 0.35 * smoothstep(0.5, 0.62, a.b);
        float stir = w.a * 0.9 + 0.7 * max(0.0, ring) + w.r * 0.8 + 0.5 * exp(-near * 14.0);
        c += uAlive * uEmit * (1.0 - 0.8 * w.b) * (stir * (0.10 + 1.1 * specks) + foam * 0.04 + 0.05 * specks * smoothstep(0.03, 0.09, deep));
        c = mix(c, c * vec3(0.5, 0.25, 0.25), w.b) + uCorrupt * uBlight * w.b * w.b * (0.08 + 0.4 * specks);
        float edge = smoothstep(0.0, 0.006, deep) * smoothstep(0.75, 0.4, falls);
        c = mix(c, uHaze * cover, vAir);
        gl_FragColor = vec4(c, cover);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor *= edge;
        }`,
    }));
    m.name = 'jungle river'; m.frustumCulled = false; m.renderOrder = -2; m.userData.noCollide = m.userData.noCameraFade = true;
    root.add(m);
    buildFalls(root, m.material.uniforms, land, random);
  }

  // the jelly came down in it here, this hard (0..1)
  drop(x, z, t, hard) { this.splash.set(x, z, t, hard); }
}
