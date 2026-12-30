// The jungle's river: its water. (Where it runs, how deep, and where it falls is jungle-land.js `carve`.)
//
// One ribbon of triangles laid over the bed, one draw, and no second look at the scene: how deep the water stands was
// worked out when the map was made and is carried by the ribbon's corners. From that come the clear shallows and the dark
// pools. Which way the water runs at each spot, how fast, and what foam it carries is a picture worked out with the map
// (jungle-current.js): it swings wide in a bend, curls back in the eddies and parts round stones. (Where it goes over an edge is jungle-falls.js.)
// It answers: waves run out from whatever moves in it (jungle-water.js), what lives in the water glows where it has been, a pulse of the Weave
// lights it, and a corrupted bug fouls it.
import * as THREE from 'three';
import { SHARED } from './jungle-shader.js';
import { WATER } from './jungle-water.js';
import { smooth } from './jungle-land.js';
import { buildFalls, fallsOf } from './jungle-falls.js';
import { CARRIED, currentOf } from './jungle-current.js';

const ACROSS = 14, OUT = 0.05, OPENED = 0.1;   // squares across, how far its edges run in under the banks, and how soon below a fall it fills its pool (m)

export class River {
  // water: jungle-water.js waterUniforms · land.still: the step of the river from which other water takes over from it, if any · land.melts: over how many steps it melts into that (none: it is gone over an edge by then)
  constructor(root, water, land, random, banks) {
    const line = land.river;
    // where it goes over an edge the falls' own water takes over: the river draws in to that width before the lip, and stops there
    const falls = fallsOf(line), drawn = line.map((p, i) => falls.reduce((m, f) => (Math.min(m, 1 - (i > f.i && i <= f.e ? 1 : i <= f.i ? smooth(0.3, 0.02, line[f.i].s - p.s) : smooth(OPENED, 0, p.s - line[f.e].s)) * Math.max(0, 1 - f.half / (p.half + OUT)))), 1));   // (and opens out again below)
    const at = [], flow = [], depth = [], melt = [], ix = [], W = ACROSS + 1;
    this.current = currentOf(line, { wide: line.map((p, i) => (p.half + OUT) * drawn[i]), half: line.map((p, i) => p.half * drawn[i]), falls, stones: banks?.stones });
    line.forEach((p, i) => {
      const q = line[i - 1] || p, r = line[i + 1] || p, dx = r.x - q.x, dz = r.z - q.z, far = Math.hypot(dx, dz) || 1, down = Math.max(0, q.y - r.y), steep = falls.some((f) => i > f.i && i <= f.e) ? 1 : smooth(0.7, 2.2, down / far);
      for (let j = 0; j <= ACROSS; j++) {
        const t = j / ACROSS * 2 - 1, v = Math.sign(t) * (1 - (1 - Math.abs(t)) ** 1.5), off = v * (p.half + OUT) * drawn[i], x = p.x - dz / far * off, z = p.z + dx / far * off;
        melt.push(land.melts ? smooth(land.still, land.still - land.melts, i) : 1); at.push(x, p.y, z); flow.push((v + 1) / 2, i / (line.length - 1), steep);
        depth.push((p.run ? banks.depth(p, Math.abs(off) - p.half, off > 0 ? 1 : 0) : p.y - land.at(x, z)) * (drawn[i] < 0.99 ? 1 - v ** 6 : 1));
        if (i && j && !(i > land.still)) { const k = i * W + j; ix.push(k, k - 1, k - W, k - 1, k - W - 1, k - W); }
      }
    });
    // (its edge, evened out along the bank: the ground's squares would show as teeth)
    for (let pass = 0; pass < 3; pass++) { const was = depth.slice(); for (let k = W; k < depth.length - W; k++) if (flow[k * 3 + 2] < 0.1) depth[k] = (was[k - W] + 2 * was[k] + was[k + W]) / 4; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3)); g.setAttribute('aWater', new THREE.Float32BufferAttribute(depth, 1)); g.setAttribute('aMelt', new THREE.Float32BufferAttribute(melt, 1)); g.setIndex(ix);
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'jungle river', transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   // what it throws back is added, what it swallows is taken from the bed
      uniforms: { ...water, uCurrent: { value: this.current.texture } },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec3 aFlow; attribute float aWater, aMelt; varying vec3 vFlow; varying float vWater, vMelt; varying vec3 vW; varying float vAir;
        ${SHARED}
        void main() { vFlow = aFlow; vWater = aWater; vMelt = aMelt; vW = position; vec4 mvPosition = viewMatrix * vec4(position, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 vFlow; varying float vWater, vMelt; varying vec3 vW; varying float vAir;
        uniform highp sampler2D uCurrent;
        ${SHARED}
        ${WATER}
        ${CARRIED}
        void main() {
        #include <logdepthbuf_fragment>
        float deep = vWater, falls = vFlow.z;
        if (deep < 0.0 || deep > 0.24 || falls > 0.75) discard;   // (too deep: past the edge of a ledge, in mid-air)
        // the current here, and two layers of noise that ride on it, one overtaking the other
        vec4 run = texture2D(uCurrent, vFlow.xy);
        float fast = length(run.xy), stir = clamp(fast * 1.6 + run.w * 0.5 + run.z * 0.4, 0.0, 1.0);
        vec4 a = carried(vW.xz, run.xy, 2.3, 0.8, 0.0), b = carried(vW.xz, run.xy, 3.9, 1.15, 0.31);
        // it laps at its edge where it runs against it
        deep += 0.006 * (a.r - 0.5) * run.w * smoothstep(0.03, 0.005, deep);
        if (deep < 0.0) discard;
        vec3 wave = rippleAt(vW.xz) * smoothstep(0.5, 0.1, falls), n = normalize(vec3((a.r - b.r) * mix(0.3, 0.95, stir) - wave.x * 0.42, 1.0, (a.g - b.g) * mix(0.35, 1.1, stir) - wave.y * 0.42));
        // foam: thick where it is made, and coming apart in strings and flecks as the current carries it off
        float strings = max(0.0, 1.0 - abs(b.r - 0.5) * 8.0), body = a.g * 0.5 + b.g * 0.35 + a.r * 0.15, froth = run.z * (1.0 - falls);
        float foam = smoothstep(0.86 - 0.62 * froth, 1.22 - 0.6 * froth, body + 0.22 * strings) * smoothstep(0.02, 0.2, froth);
        foam = foam * (0.45 + 0.55 * froth) + 0.2 * smoothstep(0.5, 0.95, strings) * smoothstep(0.42, 0.58, a.r) * smoothstep(0.04, 0.3, froth);
        foam = clamp(foam + max(0.0, wave.z - 0.25) * 0.5, 0.0, 1.0);
        vec4 c = water(vW, deep, n, wave, a, b, foam, 0.0, (1.0 - falls) * mix(1.0, 0.25, stir));
        float edge = smoothstep(0.0, 0.003, deep) * smoothstep(0.75, 0.4, falls) * smoothstep(0.0, 0.6, vMelt - 0.4 * (1.0 - vMelt) * a.g);
        c.rgb = mix(c.rgb, ${water.uForestWay ? 'forestAir(vW - cameraPosition)' : 'uHaze'} * c.a, vAir);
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
