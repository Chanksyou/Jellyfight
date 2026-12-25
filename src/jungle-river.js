// The jungle's river: its water. (Where it runs, how deep, and where it falls is jungle-land.js `carve`.)
//
// One ribbon of triangles laid over the bed, one draw, and no second look at the scene: how deep the water stands was
// worked out when the map was made and is carried by the ribbon's corners. From that come the clear shallows, the dark
// pools and the foam along the edge. The current is one clock: every corner knows how long the water takes to reach it, so
// the same noise drifts through the pools and runs in the narrows. (Where it goes over an edge is jungle-falls.js.)
// It answers: waves run out from whatever moves in it (jungle-water.js), what lives in the water glows where it has been, a pulse of the Weave
// lights it, and a corrupted bug fouls it.
import * as THREE from 'three';
import { SHARED } from './jungle-shader.js';
import { WATER } from './jungle-water.js';
import { smooth } from './jungle-land.js';
import { buildFalls, fallsOf } from './jungle-falls.js';

const ACROSS = 14, OUT = 0.05;                 // squares across, and how far its edges run in under the banks (m)
const DRIFT = 0.2, RUN = 1.3;                  // m/s where it lies level, and in a fall

export class River {
  // water: jungle-water.js waterUniforms · land.still: the step of the river from which other water takes over from it, if any · land.melts: over how many steps it melts into that (none: it is gone over an edge by then)
  constructor(root, water, land, random, banks) {
    const line = land.river;
    const churn = line.map((p) => line.reduce((m, q) => { const d = p.s - q.s; return q.fall > 1 && d > -0.03 && d < 0.5 ? Math.max(m, smooth(0.5, 0.05, d)) : m; }, 0));   // how much a fall above still stirs it
    // where it goes over an edge the falls' own water takes over: the river draws in to that width before the lip, and stops there
    const falls = fallsOf(line), drawn = line.map((p, i) => falls.reduce((m, f) => (Math.min(m, 1 - (i > f.i && i <= f.e ? 1 : i <= f.i ? smooth(0.3, 0.02, line[f.i].s - p.s) : smooth(0.35, 0, p.s - line[f.e].s)) * Math.max(0, 1 - f.half / (p.half + OUT)))), 1));   // (and opens out again below)
    const at = [], flow = [], depth = [], melt = [], ix = [], W = ACROSS + 1;
    let time = 0;
    line.forEach((p, i) => {
      const q = line[i - 1] || p, r = line[i + 1] || p, dx = r.x - q.x, dz = r.z - q.z, far = Math.hypot(dx, dz) || 1, down = Math.max(0, q.y - r.y), steep = falls.some((f) => i > f.i && i <= f.e) ? 1 : smooth(0.7, 2.2, down / far), step = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
      time += step / (DRIFT + (RUN - DRIFT) * Math.max(steep, churn[i] * 0.25));
      for (let j = 0; j <= ACROSS; j++) {
        const t = j / ACROSS * 2 - 1, v = Math.sign(t) * (1 - (1 - Math.abs(t)) ** 1.5), off = v * (p.half + OUT) * drawn[i], x = p.x - dz / far * off, z = p.z + dx / far * off;
        melt.push(land.melts ? smooth(land.still, land.still - land.melts, i) : 1); at.push(x, p.y, z); flow.push(off, time, steep, churn[i]);
        depth.push((p.run ? banks.depth(p, Math.abs(off) - p.half, off > 0 ? 1 : 0) : p.y - land.at(x, z)) * (drawn[i] < 0.99 ? 1 - v ** 6 : 1));
        if (i && j && !(i > land.still)) { const k = i * W + j; ix.push(k, k - 1, k - W, k - 1, k - W - 1, k - W); }
      }
    });
    // (its edge, evened out along the bank: the ground's squares would show as teeth)
    for (let pass = 0; pass < 3; pass++) { const was = depth.slice(); for (let k = W; k < depth.length - W; k++) if (flow[k * 4 + 2] < 0.1) depth[k] = (was[k - W] + 2 * was[k] + was[k + W]) / 4; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4)); g.setAttribute('aWater', new THREE.Float32BufferAttribute(depth, 1)); g.setAttribute('aMelt', new THREE.Float32BufferAttribute(melt, 1)); g.setIndex(ix);
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'jungle river', transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   // what it throws back is added, what it swallows is taken from the bed
      uniforms: water,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec4 aFlow; attribute float aWater, aMelt; varying vec4 vFlow; varying float vWater, vMelt; varying vec3 vW; varying float vAir;
        ${SHARED}
        void main() { vFlow = aFlow; vWater = aWater; vMelt = aMelt; vW = position; vec4 mvPosition = viewMatrix * vec4(position, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec4 vFlow; varying float vWater, vMelt; varying vec3 vW; varying float vAir;
        ${SHARED}
        ${WATER}
        void main() {
        #include <logdepthbuf_fragment>
        float deep = vWater, falls = vFlow.z, churn = vFlow.w;
        if (deep < 0.0 || deep > 0.24 || falls > 0.75) discard;   // (too deep: past the edge of a ledge, in mid-air)
        // the current: two layers of the same noise, one overtaking the other
        vec2 way = vec2(vFlow.x, (vFlow.y - uT) * ${DRIFT.toFixed(2)});
        vec4 a = texture2D(uNoise, way * vec2(2.6, 1.5)), b = texture2D(uNoise, vec2(vFlow.x * 3.1 + 0.4, (vFlow.y - uT * 1.35) * ${(DRIFT * 2.3).toFixed(2)}));
        vec3 wave = rippleAt(vW.xz) * smoothstep(0.5, 0.1, falls), n = normalize(vec3((a.r - b.r) * 0.55 - wave.x * 0.42, 1.0, (a.g - b.g) * 0.8 - wave.y * 0.42));
        // foam: a lace along the edge, and a boil at the foot of a fall that thins as it drifts off
        float lace = smoothstep(0.005, 0.0015, deep - 0.006 * (b.g - 0.45)) * smoothstep(0.5, 0.72, a.g + 0.3 * b.b);   // (thin, and broken: a whole white line would lift it off the ground)
        float boil = churn * (1.0 - falls) * smoothstep(0.66 - 0.28 * churn, 0.95 - 0.28 * churn, b.g * 0.6 + a.b * 0.35 + 0.25 * churn);
        float foam = clamp(lace * 0.4 + boil + max(0.0, wave.z - 0.25) * 0.5, 0.0, 1.0);
        vec4 c = water(vW, deep, n, wave, a, b, foam, 0.0, 1.0 - falls);
        float edge = smoothstep(0.0, 0.003, deep) * smoothstep(0.75, 0.4, falls) * smoothstep(0.0, 0.6, vMelt - 0.4 * (1.0 - vMelt) * a.g);
        c.rgb = mix(c.rgb, uHaze * c.a, vAir);
        gl_FragColor = c;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor *= edge;
        }`,
    }));
    m.name = 'jungle river'; m.frustumCulled = false; m.renderOrder = -2; m.userData.noCollide = m.userData.noCameraFade = true;
    root.add(m);
    buildFalls(root, m.material.uniforms, land, random);
  }
}
