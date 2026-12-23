// The jungle's river: its water. (Where it runs, how deep, and where it falls is jungle-land.js `carve`.)
//
// One ribbon of triangles laid over the bed, one draw, and no second look at the scene: how deep the water stands was
// worked out when the map was made and is carried by the ribbon's corners. From that come the clear shallows, the dark
// pools and the foam along the edge. The current is one clock: every corner knows how long the water takes to reach it, so
// the same noise drifts through the pools, runs in the narrows and streams down a fall.
// It answers: rings and light spread from the jelly, what lives in the water glows where it has been, a pulse of the Weave
// lights it, and a corrupted bug fouls it.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { smooth } from './jungle-land.js';

const ACROSS = 10, OUT = 0.05;                 // squares across, and how far its edges run in under the banks (m)
const DRIFT = 0.2, RUN = 1.3;                  // m/s where it lies level, and in a fall

export class River {
  constructor(root, shared, land) {
    this.splash = new THREE.Vector4(0, 0, -99, 0);
    // the line of the water, with corners added down each fall, where it leaps clear of the rock
    const R = land.river, line = [];
    const churn = R.map((p) => R.reduce((m, q) => { const d = p.s - q.s; return q.fall > 1 && d > -0.03 && d < 0.5 ? Math.max(m, smooth(0.5, 0.05, d)) : m; }, 0));   // how much a fall above still stirs it
    const leap = R.map((p) => R.reduce((m, q) => (q.fall > 1 ? Math.max(m, 1 - Math.abs(p.s - q.s) / 0.14) : m), 0) * 0.045);
    for (let i = 0; i < R.length; i++) {
      const a = R[i], b = R[i + 1] || a, d = Math.hypot(b.x - a.x, b.z - a.z) || 1, dir = b === a ? line[line.length - 1].dir : [(b.x - a.x) / d, (b.z - a.z) / d], n = b === a ? 1 : Math.max(1, Math.ceil((a.y - b.y) / 0.025));
      for (let k = 0; k < n; k++) { const u = k / n, m = (v) => a[v] + (b[v] - a[v]) * u, off = leap[i] + ((leap[i + 1] ?? 0) - leap[i]) * u; line.push({ x: m('x') + dir[0] * off, z: m('z') + dir[1] * off, y: a.y + (b.y - a.y) * u, half: m('half'), deep: m('deep'), churn: churn[i] + ((churn[i + 1] ?? churn[i]) - churn[i]) * u, dir }); }
    }
    const at = [], flow = [], water = [], ix = [], W = ACROSS + 1;
    let time = 0;
    line.forEach((p, i) => {
      const q = line[i - 1] || p, r = line[i + 1] || p, dx = r.x - q.x, dz = r.z - q.z, far = Math.hypot(dx, dz) || 1, down = Math.max(0, q.y - r.y), steep = smooth(0.7, 2.2, down / far), step = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
      time += step / (DRIFT + (RUN - DRIFT) * Math.max(steep, p.churn * 0.25));
      for (let j = 0; j <= ACROSS; j++) {
        const v = j / ACROSS * 2 - 1, off = v * (p.half + OUT - (OUT + p.half * 0.12) * steep), x = p.x - dz / far * off, z = p.z + dx / far * off;
        at.push(x, p.y, z); flow.push(off, time, steep, p.churn);
        water.push(steep > 0.3 ? 0.045 * (1 - v ** 4) + 0.002 : p.y - land.at(x, z), v);
        if (i && j) { const k = i * W + j; ix.push(k, k - 1, k - W, k - 1, k - W - 1, k - W); }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4)); g.setAttribute('aWater', new THREE.Float32BufferAttribute(water, 2)); g.setIndex(ix); g.computeVertexNormals();
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'jungle river', transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   // what it throws back is added, what it swallows is taken from the bed
      uniforms: { ...shared, uSplash: { value: this.splash }, uShoal: { value: lit('jungle-river-shoal', '#4f9d96') }, uDeep: { value: lit('jungle-river-deep', '#0c2a3f') }, uFoam: { value: lit('jungle-river-foam', '#cfe9e4') }, uAlive: { value: lit('jungle-river-alive', '#62f0e0') } },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec4 aFlow; attribute vec2 aWater; varying vec4 vFlow; varying vec2 vWater; varying vec3 vW, vN; varying float vAir;
        ${SHARED}
        void main() { vFlow = aFlow; vWater = aWater; vN = normal; vW = position; vec4 mvPosition = viewMatrix * vec4(position, 1.0); vAir = hazeAt(-mvPosition.z); mvPosition.xyz *= 1.0 - 0.012 * aFlow.z; gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec4 vFlow; varying vec2 vWater; varying vec3 vW, vN; varying float vAir;
        uniform vec4 uSplash; uniform vec3 uShoal, uDeep, uFoam, uAlive;
        ${SHARED}
        void main() {
        #include <logdepthbuf_fragment>
        float deep = vWater.x, falls = vFlow.z, churn = vFlow.w;
        if (deep < 0.0) discard;
        // the current: two layers of the same noise, one overtaking the other
        vec2 way = vec2(vFlow.x, (vFlow.y - uT) * ${DRIFT.toFixed(2)});
        vec4 a = texture2D(uNoise, way * vec2(2.6, 1.5)), b = texture2D(uNoise, vec2(vFlow.x * 3.1 + 0.4, (vFlow.y - uT * 1.35) * ${(DRIFT * 2.3).toFixed(2)}));
        float wave = a.g - b.g, near = distance(vW, uJ);
        // rings: from the jelly as it wades, and from where it last came down
        float age = uT - uSplash.z, r = distance(vW.xz, uSplash.xy), ring = sin(near * 130.0 - uT * 11.0) * exp(-near * 10.0) * smoothstep(0.2, 0.05, abs(vW.y - uJ.y - 0.03));
        ring += uSplash.w * sin((r - age * 0.42) * 95.0) * exp(-abs(r - age * 0.42) * 20.0) * exp(-age * 1.7);
        vec3 v = normalize(cameraPosition - vW), n = normalize(vec3((a.r - b.r) * 0.55 + ring * 0.25, 1.0, wave * 0.8 + ring * 0.25));
        n = normalize(mix(n, normalize(vN + 0.5 * vec3(wave, 0.0, a.r - 0.5)), falls));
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
        // foam: a lace along the edge, streaks down a fall, a boil at its foot that thins as it drifts off
        float lace = smoothstep(0.016, 0.0, deep - 0.012 * (b.g - 0.35)) * smoothstep(0.35, 0.6, a.g + 0.25 * b.b);
        // (a fall is threads of water: thick and thin, some of them open to the dark rock behind)
        vec4 thread = texture2D(uNoise, vec2(vFlow.x * 5.0 + 0.03 * a.r, (vFlow.y - uT) * 0.42)), strand = texture2D(uNoise, vec2(vFlow.x * 2.2 + 0.5, (vFlow.y - uT * 1.1) * 0.2));
        float body2 = thread.g * 0.6 + strand.r * 0.4, streak = falls * smoothstep(0.42, 0.78, body2), gap = falls * smoothstep(0.5, 0.34, body2 - 0.12 * abs(vWater.y));
        float boil = churn * (1.0 - falls) * smoothstep(0.66 - 0.28 * churn, 0.95 - 0.28 * churn, b.g * 0.6 + a.b * 0.35 + 0.25 * churn);
        float foam = clamp(lace * 0.55 + streak + boil + max(0.0, ring) * 0.35, 0.0, 1.0);
        c = mix(c, uFoam * (light * 0.85 + 0.03), foam * 0.8);
        float cover = max(take, foam * 0.8) * (1.0 - 0.75 * gap); c *= 1.0 - 0.75 * gap;
        // what lives in it glows when it is stirred
        vec4 w = texture2D(uWeave, onMap(vW.xz));
        float specks = smoothstep(0.6, 0.74, b.b) + 0.35 * smoothstep(0.5, 0.62, a.b);
        float stir = w.a * 0.9 + 0.7 * max(0.0, ring) + w.r * 0.8 + 0.5 * exp(-near * 14.0);
        c += uAlive * uEmit * (1.0 - 0.8 * w.b) * (stir * (0.10 + 1.1 * specks) + foam * (0.04 + 0.05 * falls) + 0.05 * specks * smoothstep(0.03, 0.09, deep));
        c = mix(c, c * vec3(0.5, 0.25, 0.25), w.b) + uCorrupt * uBlight * w.b * w.b * (0.08 + 0.4 * specks);
        float edge = smoothstep(0.0, 0.006, deep) * mix(1.0, smoothstep(1.0, 0.82, abs(vWater.y) + 0.35 * (thread.b - 0.4)), falls);
        c = mix(c, uHaze * cover, vAir);
        gl_FragColor = vec4(c, cover);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor *= edge;
        }`,
    }));
    m.name = 'jungle river'; m.frustumCulled = false; m.renderOrder = -2; m.userData.noCollide = m.userData.noCameraFade = true;
    root.add(m);
  }

  // the jelly came down in it here, this hard (0..1)
  drop(x, z, t, hard) { this.splash.set(x, z, t, hard); }
}
