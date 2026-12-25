// Where the jungle's river goes over an edge: falling water with a body to it, so it is round from the front and thick from the side.
//
// One mesh for every fall on the map, one draw, no second look at the scene. Each fall is thrown off its lip in a real arc and is built
// of three curtains, one in front of the other and each falling at its own pace: dark water against the rock, the body in ropes, and loose
// strands that come apart on the way down. Every curtain bends back to the rock at its sides. At the foot, a mound of foam and a skirt of mist.
// It answers: the jelly parts it by standing under it and lights it, a pulse of the Weave lights it, and a corrupted bug fouls it.
import * as THREE from 'three';
import { SHARED } from './jungle-shader.js';
import { smooth } from './jungle-land.js';

const ACROSS = 22, DOWN = 18, BACK = 0.12, ROWS = 4;   // squares across and down, and how far back on the river it starts to gather (m, in so many rows)
const LEDGE = 0.25, OUTWARD = 0.42, PULL = 5.5;       // m: a ledge shorter than this it only slides over · m/s it leaves the lip · m/s2 it falls

// each fall of a river: where it leaves the lip, which way, how far out and down, and its `path`: the middle of the water every step of
// the way down, thrown out over the lip in an arc and sliding on over any ledge it meets
export function fallsOf(R) {
  const out = [];
  for (let i = 1; i < R.length - 1; i++) {
    if (!(R[i].fall > 1) || R[i - 1].fall > 1) continue;
    let e = i, room = 0, pool = 0;
    for (;;) {
      while (e < R.length - 2 && R[e].fall > 1) e++;
      room = 0; pool = R[e].half;
      let k = e; while (k < R.length - 2 && room < LEDGE && !(R[k + 1].fall > 1)) { room = R[++k].s - R[e].s; pool = Math.max(pool, R[k].half); }
      if (room >= LEDGE || k >= R.length - 2) break;
      e = k + 1;
    }
    const a = R[i - 1], b = R[e], high = a.y - b.y;
    if (high > 0.05) {
      const on = (s) => { let k = i - 1; while (k < R.length - 2 && R[k + 1].s < s) k++; const u = Math.min(1, (s - R[k].s) / (R[k + 1].s - R[k].s)), p = R[Math.max(0, k - 3)], q = R[Math.min(R.length - 1, k + 4)], l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
        return { x: R[k].x + (R[k + 1].x - R[k].x) * u, z: R[k].z + (R[k + 1].z - R[k].z) * u, low: R[k].y + (R[k + 1].y - R[k].y) * u, dx: (q.x - p.x) / l, dz: (q.z - p.z) / l }; };
      const line = []; let along = 0, y = a.y, down = 0, long = 0, t = 0;
      for (; t < 4; t += 0.01) {
        const o = on(a.s + along); line.push({ ...o, y, along, t, long });
        if (y <= b.y + 0.012 && along >= b.s - a.s) break;
        down += PULL * 0.01; let next = y - down * 0.01; if (next < o.low + 0.01) { next = Math.max(b.y, Math.min(y, o.low + 0.01)); down = Math.min(down, 0.6); }
        long += Math.hypot(OUTWARD * 0.01, y - next); along += OUTWARD * 0.01; y = next;
      }
      const path = Array.from({ length: DOWN + 1 }, (_, n) => line.find((p) => p.long >= long * n / DOWN - 1e-6) || line[line.length - 1]), end = path[DOWN];
      out.push({ room, pool, i: i - 1, e, x: a.x, z: a.z, y: a.y, foot: b.y, high, half: a.half * 0.6 + b.half * 0.25, dir: [path[0].dx, path[0].dz], reach: end.along, path, end });
    }
    i = e;
  }
  return out;
}

export function buildFalls(root, uniforms, land, random) {
  const at = [], out = [], flow = [], kind = [], ix = [], strands = land.strands || ACROSS;   // (a land whose falls are small may cut them coarser)
  const grid = (nu, nv, f) => {
    const from = at.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const q = f(i / nu, j / nv * 2 - 1); at.push(...q.p); out.push(...q.o); flow.push(...q.w); kind.push(...q.k); }
    // (strand by strand: seen from the side one half of a curtain lies over the other, and row by row they would show through each other as a line of teeth)
    for (let j = 1; j <= nv; j++) for (let i = 1; i <= nu; i++) { const k = from + i * (nv + 1) + j; ix.push(k, k - 1, k - nv - 1, k - 1, k - nv - 2, k - nv - 1); }
  };
  for (const F of fallsOf(land.river)) {
    const own = random() * 7, lobe = random() * 6, R = land.river, { dx, dz } = F.end;
    const from = (o, along, across, y) => [o.x + o.dx * along - o.dz * across, y, o.z + o.dz * along + o.dx * across], put = (along, across, y) => from(F.end, along - F.reach, across, y);
    for (let c = 0; c < 3; c++) {
      const low = [];   // (how low each of its strands has come: water never climbs)
      grid(ROWS + DOWN, strands, (u, w) => {
        const row = Math.round(u * (ROWS + DOWN)), t = Math.max(0, (row - ROWS) / DOWN), up = Math.max(0, 1 - row / ROWS) * BACK, j = Math.round((w + 1) / 2 * strands), v = Math.sign(w) * (1 - (1 - Math.abs(w)) ** 1.5);   // (its strands stand closer where it bends, at its sides)
        // the river above, up to the lip
        let o = F.path[Math.max(0, row - ROWS)], y = o.y; if (up) { let k = F.i; while (k > 0 && !(R[k - 1].fall > 1) && R[F.i].s - R[k].s < up) k--; y = R[k].y; }
        const wide = F.half * (1 - 0.1 * smooth(0, 0.35, t) + 0.14 * t * t) * (1 + (c - 1) * 0.05), across = v * wide;
        // it bulges in ropes and bends back to the rock at its sides; the curtains stand further apart the further they fall
        const rope = 0.5 + 0.5 * Math.sin(v * 7 + lobe + 1.4 * Math.sin(v * 3.1 + lobe)), round = 1 - v ** 4;
        const along = -up + smooth(0, 0.3, t) * ((c - 1) * (0.016 + 0.03 * t) + 0.045 * rope * round - (1 - round) * (0.03 + 0.3 * F.reach * t)), clear = 0.008 + 0.005 * c; let p = from(o, along, across, y + 0.004 + 0.003 * (c + 1) * round);
        // down the face of the rock, a little out from it; and over whatever stands further out than that
        if (row > ROWS) { let k = 0, q = p; while (k < 0.2 && land.at(q[0], q[2]) + clear > q[1]) q = from(o, along + (k += 0.01), across, p[1]); if (k < 0.2) p = q; else p[1] = Math.max(p[1], Math.min(low[j], land.at(p[0], p[2]) + clear)); }
        if (t === 1) p[1] = Math.min(p[1], F.foot - 0.008);
        low[j] = p[1];
        return { p, o: [o.dx, o.dz], w: [across + own, o.t - up * 0.9, t, v], k: [c, F.foot] };
      });
    }
    // the mound where it lands, and the mist that stands round it
    const land0 = put(F.reach, 0, F.foot), wide = Math.max(0.03, Math.min(0.09 + 0.1 * F.high, F.room * 0.8, F.pool - F.half * 0.8));   // (no wider than the pool)
    grid(5, 20, (u, v) => { const a = v * Math.PI, r = u * wide, ax = Math.cos(a) * (r + 0.01), az = Math.sin(a) * (F.half * 0.8 * Math.min(1, u * 2.5) + r); return { p: [land0[0] + dx * ax - dz * az, F.foot + 0.004 + 0.035 * (1 - u) ** 1.5 + 0.02 * (1 - u), land0[2] + dz * ax + dx * az], o: [dx, dz], w: [a * 0.2 + own, u * 0.5, u, 0], k: [3, F.foot] }; });
    for (let c = 0; c < 2; c++) grid(4, 12, (u, v) => { const a = v * 1.5, r = 0.05 + 0.05 * c + 0.07 * u; return { p: put(F.reach - 0.02 + Math.cos(a) * r, Math.sin(a) * (F.half + r), F.foot + u * (0.09 + 0.42 * F.high) * (1 - 0.25 * c)), o: [Math.cos(a) * dx - Math.sin(a) * dz, Math.cos(a) * dz + Math.sin(a) * dx], w: [v * 0.4 + own + c, u, u, v], k: [4, F.foot] }; });
  }
  const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', f(at, 3)); g.setAttribute('aOut', f(out, 2)); g.setAttribute('aFlow', f(flow, 4)); g.setAttribute('aKind', f(kind, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'jungle falls', transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec2 aOut, aKind; attribute vec4 aFlow;   // the way it falls out; which part, and how high its foot is; across, seconds from the lip, how far down 0..1, side to side -1..1
      varying vec2 vKind, vOut; varying vec4 vFlow; varying vec3 vW, vN; varying float vAir;
      ${SHARED}
      void main() {
        vec3 p = position;
        // lumps of water ride down it, and the foam at its foot heaves
        float lump = texture2D(uNoise, vec2(aFlow.x * 2.2 + aKind.x * 0.3, (aFlow.y - uT) * 0.5)).r - 0.5;
        if (aKind.x < 2.5) p.xz += aOut * lump * 0.07 * smoothstep(0.05, 0.5, aFlow.z) * (1.0 - aFlow.w * aFlow.w);
        else if (aKind.x < 3.5) p.y += 0.05 * (texture2D(uNoise, position.xz * 1.7 + uT * 0.35).r - 0.35) * (1.0 - aFlow.z);
        vKind = aKind; vOut = aOut; vFlow = aFlow; vW = p; vN = normal;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec2 vKind, vOut; varying vec4 vFlow; varying vec3 vW, vN; varying float vAir;
      uniform vec3 uShoal, uDeep, uFoam, uAlive;
      ${SHARED}
      // how thick the water stands: ropes, with finer strings in them
      float ropes(vec2 p) { return texture2D(uNoise, p * vec2(2.6, 0.55)).r * 0.62 + texture2D(uNoise, p * vec2(5.2, 0.9) + 0.3).g * 0.38; }
      void main() {
        #include <logdepthbuf_fragment>
        float part = vKind.x, t = vFlow.z, side = abs(vFlow.w), near = distance(vW, uJ), cover;
        vec3 v = normalize(cameraPosition - vW), n = normalize(vN), c;
        if (dot(n, v) < 0.0) n = -n;
        vec3 light = uSky * mix(uNight, 1.0, 0.3) * 0.55 + uMoon * canopy(vW.xz) * 0.5 + uJellyColor * uJellyLight / (near * near + uJellySoft.x + 0.002);
        vec4 w = texture2D(uWeave, onMap(vW.xz));
        if (part < 2.5) {
          vec2 p = vec2(vFlow.x + part * 0.37, vFlow.y - uT * (0.86 + 0.13 * part));
          float h = ropes(p), hx = ropes(p + vec2(0.006, 0.0)) - h, hy = ropes(p + vec2(0.0, 0.03)) - h;
          // every rope is round: lit on one side, dark on the other
          vec3 across = vec3(-vOut.y, 0.0, vOut.x);
          float rough = smoothstep(0.02, 0.4, t);
          n = normalize(n - (across * hx * 16.0 - vec3(0.0, hy * 7.0, 0.0)) * (0.25 + 0.75 * rough));
          float lift = smoothstep(0.32, 0.68, h), air = rough * smoothstep(0.46 - 0.2 * t, 0.72 - 0.2 * t, h), glance = 0.03 + 0.97 * pow(1.0 - max(0.0, dot(n, v)), 4.0);
          vec3 lamp = uJ + vec3(0.0, 0.07, 0.0) - vW;
          vec3 lit = uSky * mix(uNight, 1.0, 0.3) * (0.3 + 0.45 * max(0.0, n.y + 0.4)) + uMoon * canopy(vW.xz) * max(0.0, dot(n, uMoonDir) * 0.8 + 0.2) * 1.1 + uJellyColor * uJellyLight / (near * near + uJellySoft.x + 0.002) * (0.25 + 0.75 * max(0.0, dot(n, normalize(lamp))));
          // a glassy tongue at the lip, that whitens as it takes in air
          c = mix(mix(uDeep, uShoal, 0.35 + 0.65 * lift) * light, uFoam * lit * 1.15, air);
          c *= mix(0.22, 1.12, lift) * (part < 0.5 ? 0.38 : 1.0);
          c += uSky * mix(uNight, 1.0, 0.3) * glance * 0.7 + uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 60.0) * (0.35 + canopy(vW.xz)) * 0.9;
          float ragged = side + 0.5 * (h - 0.5);
          cover = part < 0.5 ? 0.92 : part < 1.5 ? mix(0.75, smoothstep(0.36, 0.52, h), rough) : smoothstep(0.52 + 0.06 * t, 0.62 + 0.06 * t, h) * rough;
          cover *= smoothstep(1.0, 0.86, ragged) * smoothstep(1.0, 0.93, side) * (vFlow.y < 0.0 ? smoothstep(-0.1, -0.02, vFlow.y) : 1.0);
          // it parts over the jelly
          cover *= 1.0 - 0.92 * smoothstep(0.1, 0.055, distance(vW.xz, uJ.xz) + 0.03 * (h - 0.5)) * smoothstep(0.13, 0.09, vW.y - uJ.y);
          c += uAlive * uEmit * (1.0 - 0.8 * w.b) * (w.r * 0.5 + 0.35 * exp(-near * 14.0) + 0.05) * (0.15 + air);
        } else if (part < 3.5) {
          float a = texture2D(uNoise, vec2(vFlow.x * 2.0, (vFlow.y - uT * 0.35) * 1.3)).g, b = texture2D(uNoise, vW.xz * 4.0 + uT * vec2(0.2, -0.16)).b, h = a * 0.6 + b * 0.5;
          c = uFoam * light * (0.45 + 0.9 * smoothstep(0.35, 0.75, h)) + uAlive * uEmit * (w.r * 0.4 + 0.04);
          cover = smoothstep(0.25 + 0.4 * t, 0.5 + 0.4 * t, h) * smoothstep(1.0, 0.6, t) * 0.9;
        } else {
          float puff = texture2D(uNoise, vec2(vFlow.x * 1.3, vFlow.y * 0.35 - uT * 0.09)).r * 0.6 + texture2D(uNoise, vec2(vFlow.x * 2.6 + uT * 0.02, vFlow.y * 0.7 - uT * 0.16)).g * 0.4;
          c = (uMist * 0.6 + uFoam * 0.35) * light;
          cover = 0.75 * smoothstep(0.34, 0.66, puff) * smoothstep(0.0, 0.2, t) * smoothstep(1.0, 0.35, t) * smoothstep(1.0, 0.5, side) * abs(dot(n, v));
        }
        c = mix(c, c * vec3(0.5, 0.25, 0.25), w.b) + uCorrupt * uBlight * w.b * w.b * 0.1;
        gl_FragColor = vec4(mix(c, uHaze, vAir), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor *= cover;
      }`,
  }));
  m.name = 'jungle falls'; m.frustumCulled = false; m.renderOrder = -1; m.userData.noCollide = m.userData.noCameraFade = true;
  root.add(m);
  return m;
}
