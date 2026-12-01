// Interactive shallow-water fluid simulation, bathroom-lit toxic acid surface shader,
// gravity-tapered spout stream, and iridescent surface-tension bubbles for Act 2's Clog fight.
// Zero extra render passes or lights: CPU 2D damped wave solver -> RGBA8 DataTexture (height,
// slopes, froth) feeding vertex displacement, wall-clinging meniscus, phase-2 whirlpool funnel,
// drain suction vortex, refractive viscous marbling, and real bathroom + jelly lighting.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { BAKED_LIGHT, GRID_GLSL } from './baked-light.js';
import { IS_TOUCH } from './touch.js';

const clamp = THREE.MathUtils.clamp;

// 2D damped shallow-water wave solver with reflective (Neumann) porcelain tub walls.
// Packs height (R), slope X (G), slope Z (B), and aerated toxic froth (A) into an RGBA8 DataTexture.
export class ClogAcidSim {
  constructor(minX, maxX, minZ, maxZ, opts = {}) {
    this.minX = minX; this.maxX = maxX; this.minZ = minZ; this.maxZ = maxZ;
    this.spanX = Math.max(1e-4, maxX - minX);
    this.spanZ = Math.max(1e-4, maxZ - minZ);
    const small = opts.low || IS_TOUCH;
    this.w = opts.w || (small ? 44 : 56);
    this.h = opts.h || (small ? 34 : 44);
    const n = this.w * this.h;
    this.curr = new Float32Array(n);
    this.prev = new Float32Array(n);
    this.foam = new Float32Array(n);
    this.pixels = new Uint8Array(n * 4);
    this.texture = new THREE.DataTexture(this.pixels, this.w, this.h, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this._acc = 0;
    this._energy = 0;
    this.reset();
  }

  reset() {
    this.curr.fill(0);
    this.prev.fill(0);
    this.foam.fill(0);
    const px = this.pixels, n = this.w * this.h;
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      px[o] = 128; px[o + 1] = 128; px[o + 2] = 128; px[o + 3] = 0;
    }
    this._acc = 0;
    this._energy = 0;
    this.texture.needsUpdate = true;
  }

  // Stamp a radial splash / crater impulse (or upwelling dome when strength < 0) + froth burst.
  splash(wx, wz, radius = 0.11, strength = 0.55, foamAmt = 0.65) {
    const W = this.w, H = this.h;
    const gx = ((wx - this.minX) / this.spanX) * (W - 1);
    const gz = ((wz - this.minZ) / this.spanZ) * (H - 1);
    const rx = Math.max(1.4, (radius / this.spanX) * (W - 1));
    const rz = Math.max(1.4, (radius / this.spanZ) * (H - 1));
    const x0 = Math.max(1, Math.floor(gx - rx)), x1 = Math.min(W - 2, Math.ceil(gx + rx));
    const z0 = Math.max(1, Math.floor(gz - rz)), z1 = Math.min(H - 2, Math.ceil(gz + rz));
    for (let z = z0; z <= z1; z++) {
      const dz = (z - gz) / rz;
      const row = z * W;
      for (let x = x0; x <= x1; x++) {
        const dx = (x - gx) / rx;
        const d2 = dx * dx + dz * dz;
        if (d2 >= 1) continue;
        const d = Math.sqrt(d2);
        const profile = Math.cos(d * Math.PI * 0.5);
        const ring = Math.sin(d * Math.PI);
        const i = row + x;
        this.curr[i] = clamp(this.curr[i] - strength * (profile * profile * 0.85 - ring * 0.25), -1.5, 1.5);
        if (foamAmt > 0) this.foam[i] = Math.min(1, this.foam[i] + foamAmt * (0.45 * profile + 0.55 * ring));
      }
    }
  }

  // Stamp a directional moving wake (bow ridge ahead + trough & froth trail behind).
  wake(wx, wz, vx, vz, radius = 0.075, strength = 0.32, foamAmt = 0.45) {
    const spd = Math.hypot(vx, vz);
    if (spd < 1e-4) return;
    const dx = vx / spd, dz = vz / spd;
    this.splash(wx + dx * radius * 0.42, wz + dz * radius * 0.42, radius * 0.82, -strength * 0.42, foamAmt * 0.35);
    this.splash(wx - dx * radius * 0.35, wz - dz * radius * 0.35, radius, strength * 0.82, foamAmt);
  }

  // Turbulent spout pour impact during the rise phase: continuous crater + concentric ripples & froth.
  spoutPour(wx, wz, t, fill) {
    const jitter = Math.sin(t * 23.0) * 0.008;
    const pulse = 0.65 + 0.35 * Math.sin(t * 17.5);
    const fallBoost = 1.15 - fill * 0.35; // stronger impact when falling farther into the empty tub
    this.splash(wx + jitter, wz + Math.cos(t * 19.0) * 0.008, 0.085, 0.34 * pulse * fallBoost, 0.42 * fallBoost);
  }

  // Bubbling-up upwelling pulse right over the bathtub drain as the acid surges into the tub.
  drainUpwell(wx, wz, t, fill) {
    const boil = Math.sin(t * 11.5) * 0.5 + 0.5;
    const fade = 1.0 - fill * 0.45;
    // Negative strength creates an upward boiling dome pushing waves outward across the tub
    this.splash(wx, wz, 0.11 + fill * 0.04, -0.26 * boil * fade, 0.30 * fade);
  }

  // Periodic suction / glug pulses over the drain as the acid bubbles back down the pipe.
  drainGlug(wx, wz, t, drainProgress) {
    const env = Math.sin(clamp(drainProgress, 0, 1) * Math.PI); // strongest mid-drain
    if (env < 0.02) return;
    // Alternating downward gulp and air-bubble rebound pop
    const glug = Math.sin(t * 13.0) + 0.45 * Math.sin(t * 27.0);
    this.splash(wx, wz, 0.12 - drainProgress * 0.03, 0.32 * glug * env, 0.38 * env);
  }

  // Sample wave height and world-space slopes at (wx, wz) via bilinear interpolation (zero alloc).
  sample(wx, wz, out) {
    const W = this.w, H = this.h;
    const u = clamp((wx - this.minX) / this.spanX, 0, 1) * (W - 1);
    const v = clamp((wz - this.minZ) / this.spanZ, 0, 1) * (H - 1);
    const x0 = Math.min(W - 2, Math.floor(u)), z0 = Math.min(H - 2, Math.floor(v));
    const fx = u - x0, fz = v - z0;
    const c = this.curr;
    const i00 = z0 * W + x0, i10 = i00 + 1, i01 = i00 + W, i11 = i01 + 1;
    const h0 = c[i00] + (c[i10] - c[i00]) * fx;
    const h1 = c[i01] + (c[i11] - c[i01]) * fx;
    out.h = h0 + (h1 - h0) * fz;
    const xm = Math.max(0, x0 - 1), xp = Math.min(W - 1, x0 + 1);
    const zm = Math.max(0, z0 - 1), zp = Math.min(H - 1, z0 + 1);
    out.sx = (c[z0 * W + xp] - c[z0 * W + xm]) * 0.5;
    out.sz = (c[zp * W + x0] - c[zm * W + x0]) * 0.5;
    return out;
  }

  // Advance the 2D shallow-water wave equation at a fixed 60 Hz substep for CFL stability.
  step(dt, calm = false) {
    const W = this.w, H = this.h;
    // Slightly denser & more viscous than clear water so acid sloshes heavily and holds froth
    const c2 = calm ? 0.10 : 0.17;
    const damp = calm ? 0.93 : 0.984;
    const foamDecay = calm ? 0.90 : 0.974;
    this._acc = Math.min(this._acc + Math.min(dt, 0.05), 0.05);
    const fixed = 1 / 60;
    let stepped = false;
    while (this._acc >= fixed * 0.5) {
      this._acc -= fixed;
      stepped = true;
      const curr = this.curr, prev = this.prev, foam = this.foam;
      for (let z = 1; z < H - 1; z++) {
        const row = z * W;
        for (let x = 1; x < W - 1; x++) {
          const i = row + x;
          const lap = curr[i - 1] + curr[i + 1] + curr[i - W] + curr[i + W] - 4 * curr[i];
          let next = (2 * curr[i] - prev[i] + c2 * lap) * damp;
          if (next > 1.45) next = 1.45; else if (next < -1.45) next = -1.45;
          prev[i] = next;
          const steep = Math.abs(lap);
          foam[i] = Math.min(1, foam[i] * foamDecay + (steep > 0.14 ? (steep - 0.14) * 0.22 : 0));
        }
      }
      // Neumann (reflective) porcelain tub walls + wall-slosh froth accumulation
      for (let x = 0; x < W; x++) {
        const topIn = prev[W + x], botIn = prev[(H - 2) * W + x];
        prev[x] = topIn * 0.96;
        prev[(H - 1) * W + x] = botIn * 0.96;
        const sloshTop = Math.abs(topIn) > 0.07 ? (Math.abs(topIn) - 0.07) * 0.18 : 0;
        const sloshBot = Math.abs(botIn) > 0.07 ? (Math.abs(botIn) - 0.07) * 0.18 : 0;
        foam[x] = Math.min(1, foam[W + x] * 0.93 + sloshTop);
        foam[(H - 1) * W + x] = Math.min(1, foam[(H - 2) * W + x] * 0.93 + sloshBot);
      }
      for (let z = 0; z < H; z++) {
        const r = z * W;
        const leftIn = prev[r + 1], rightIn = prev[r + W - 2];
        prev[r] = leftIn * 0.96;
        prev[r + W - 1] = rightIn * 0.96;
        const sloshL = Math.abs(leftIn) > 0.07 ? (Math.abs(leftIn) - 0.07) * 0.18 : 0;
        const sloshR = Math.abs(rightIn) > 0.07 ? (Math.abs(rightIn) - 0.07) * 0.18 : 0;
        foam[r] = Math.min(1, foam[r + 1] * 0.93 + sloshL);
        foam[r + W - 1] = Math.min(1, foam[r + W - 2] * 0.93 + sloshR);
      }
      this.curr = prev; this.prev = curr;
    }
    if (!stepped) return;
    const curr = this.curr, foam = this.foam, px = this.pixels;
    let sumSq = 0;
    for (let z = 0; z < H; z++) {
      const zm = z > 0 ? z - 1 : 0, zp = z < H - 1 ? z + 1 : H - 1;
      const row = z * W, rowM = zm * W, rowP = zp * W;
      for (let x = 0; x < W; x++) {
        const xm = x > 0 ? x - 1 : 0, xp = x < W - 1 ? x + 1 : W - 1;
        const i = row + x, o = i * 4;
        const hVal = curr[i];
        sumSq += hVal * hVal;
        const sx = curr[row + xp] - curr[row + xm];
        const sz = curr[rowP + x] - curr[rowM + x];
        px[o]     = clamp(Math.round((hVal * 0.55 + 0.5) * 255), 0, 255);
        px[o + 1] = clamp(Math.round((sx * 1.45 + 0.5) * 255), 0, 255);
        px[o + 2] = clamp(Math.round((sz * 1.45 + 0.5) * 255), 0, 255);
        px[o + 3] = clamp(Math.round(foam[i] * 255), 0, 255);
      }
    }
    this._energy = Math.sqrt(sumSq / (W * H));
    this.texture.needsUpdate = true;
  }

  energy() { return this._energy; }
  dispose() { this.texture.dispose(); }
}

const neutralAcidTex = (() => {
  const d = new Uint8Array([128, 128, 128, 0]);
  const t = new THREE.DataTexture(d, 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.needsUpdate = true;
  return t;
})();

let sharedAcidMat = null;
export function clogAcidMaterial() {
  if (sharedAcidMat) return sharedAcidMat;
  sharedAcidMat = new THREE.ShaderMaterial({
    uniforms: {
      ...BAKED_LIGHT.uniforms,
      uTime: { value: 0 },
      uWhirlTime: { value: 0 },
      uWhirl: { value: 0 },
      uDrain: { value: 0 },
      uRise: { value: 0 },
      uPour: { value: 0 },
      uCalm: { value: 0 },
      uWaveAmp: { value: LOOK.num('clog-acid-wave-amp', 0.015) },
      uGlint: { value: LOOK.num('clog-acid-glint', 0.42) },
      uCenter: { value: new THREE.Vector2() },
      uExtent: { value: new THREE.Vector2(0.68, 0.485) },
      uDrainPos: { value: new THREE.Vector2() },
      uSpoutPos: { value: new THREE.Vector2() },
      uWaveMap: { value: neutralAcidTex },
      uAcid: { value: new THREE.Color(LOOK.color('clog-acid', '#4b1d6b')) },
      uDeep: { value: new THREE.Color(LOOK.color('clog-acid-deep', '#1c062d')) },
      uGlow: { value: new THREE.Color(LOOK.color('clog-acid-glow', '#2a0b40')) },
      uSss: { value: new THREE.Color(LOOK.color('clog-acid-sss', '#9c3de0')) },
      uScum: { value: new THREE.Color(LOOK.color('clog-acid-scum', '#a070d0')) },
      uFume: { value: new THREE.Color(LOOK.color('clog-acid-fume', '#d8a8ff')) },
    },
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform sampler2D uWaveMap;
      uniform float uTime, uWhirl, uDrain, uRise, uPour, uCalm, uWaveAmp;
      uniform vec2 uCenter, uExtent, uDrainPos, uSpoutPos;
      varying vec3 vWorld;
      varying vec2 vWuv;
      varying float vWaveH;
      varying float vFunnel;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vec2 local = (w.xz - uCenter) / max(uExtent, vec2(1e-4));
        vWuv = local * 0.5 + 0.5;
        vec2 uv = clamp(vWuv, 0.004, 0.996);
        float simH = (texture2D(uWaveMap, uv).r - 0.5) * 2.0;

        // Subtle viscous boiling undulation
        float motion = 1.0 - uCalm;
        float boil = motion * (sin(w.x * 16.0 + uTime * 2.6) * cos(w.z * 14.0 - uTime * 2.1)) * 0.0020;

        // Porcelain wall meniscus: slight upward capillary cling right along all 4 tub walls
        float wallEdge = max(abs(local.x), abs(local.y));
        float meniscus = smoothstep(0.88, 1.0, wallEdge) * (0.0045 + max(0.0, simH) * 0.003);

        // Rising upwelling swell over the drain/spout end as acid bubbles up into the tub
        float dDrain = distance(w.xz, uDrainPos);
        float dSpout = distance(w.xz, uSpoutPos);
        float riseSwell = uPour * exp(-dDrain * dDrain / 0.09) * 0.009 * (0.7 + 0.3 * sin(uTime * 11.0 * motion));
        float spoutDip = -uPour * exp(-dSpout * dSpout / 0.0045) * 0.010;

        // Phase-2 Rankine whirlpool funnel depression centered in the tub
        float dMid = length(w.xz - uCenter);
        float whirlR = min(uExtent.x, uExtent.y) * 0.78;
        float whirlK = 1.0 - smoothstep(0.0, whirlR, dMid);
        float whirlFunnel = -0.044 * uWhirl * whirlK * whirlK;

        // Drain suction vortex funnel directly over the bathtub drain as acid bubbles back down
        float drainK = 1.0 - smoothstep(0.0, 0.28, dDrain);
        float drainFunnel = -0.052 * uDrain * pow(drainK, 2.1);

        w.y += simH * uWaveAmp + boil + meniscus + riseSwell + spoutDip + whirlFunnel + drainFunnel;
        vWaveH = simH;
        vFunnel = clamp(whirlK * uWhirl + drainK * uDrain, 0.0, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <logdepthbuf_pars_fragment>
      ${GRID_GLSL}
      uniform sampler2D uWaveMap;
      uniform float uTime, uWhirlTime, uWhirl, uDrain, uRise, uPour, uCalm, uGlint;
      uniform vec2 uCenter, uExtent, uDrainPos, uSpoutPos;
      uniform vec3 uAcid, uDeep, uGlow, uSss, uScum, uFume;
      uniform vec3 lbGlowPos, lbGlowColor;
      uniform float lbGlowDist, lbGlowDecay;
      varying vec3 vWorld;
      varying vec2 vWuv;
      varying float vWaveH;
      varying float vFunnel;

      // Directional capillary ripple wave
      float wave(vec2 p, vec2 dir, float k, float speed, float amp, inout vec2 slope) {
        float ph = dot(p, dir) * k - uTime * speed;
        float s = 0.5 + 0.5 * sin(ph);
        slope += dir * k * amp * cos(ph) * (0.4 + 1.15 * s);
        return s;
      }

      // Rotated multi-octave lace noise for toxic foam webs and scum marbling
      float foamNoise(vec2 p, float t) {
        vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * p;
        float a = sin(q.x * 28.0 + t * 1.15 + sin(q.y * 22.0 - t * 0.95) * 1.45);
        vec2 r = mat2(0.5, 0.866, -0.866, 0.5) * p;
        float b = sin(r.x * 54.0 - t * 1.65 + cos(r.y * 44.0 + t * 1.25) * 1.2);
        float c = cos((q.x - r.y) * 88.0 + t * 2.0);
        return clamp(0.5 + 0.28 * a + 0.18 * b + 0.09 * c, 0.0, 1.0);
      }

      // Viscous domain-warped acid caustics / glowing toxic veins
      float acidVeins(vec2 p, float t) {
        vec2 q = p + vec2(sin(p.y * 3.1 + t * 0.7), cos(p.x * 2.8 - t * 0.6)) * 0.42;
        vec2 r = q + vec2(cos(q.y * 4.5 - t * 0.9), sin(q.x * 4.1 + t * 0.8)) * 0.28;
        float v = abs(sin(r.x * 5.2 + r.y * 3.7) * cos(r.y * 4.8 - r.x * 2.9));
        return pow(clamp(1.0 - v, 0.0, 1.0), 4.0);
      }

      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = vWorld.xz;
        vec2 local = (p - uCenter) / max(uExtent, vec2(1e-4));
        float wallEdge = max(abs(local.x), abs(local.y));
        float motion = 1.0 - uCalm * 0.82;
        float tM = uTime * motion;

        vec2 uv = clamp(vWuv, 0.004, 0.996);
        vec4 sim = texture2D(uWaveMap, uv);
        float simH = (sim.r - 0.5) * 2.0;
        vec2 simSlope = (sim.gb - 0.5) * 2.0;
        float simFoam = sim.a;

        // Micro capillary ripples layered over macro simulated wave slopes
        vec2 microSlope = vec2(0.0);
        float h = wave(p, vec2(0.84, 0.54), 44.0, 1.5 * motion, 0.0017 * motion, microSlope)
                + wave(p, vec2(-0.76, 0.65), 74.0, 1.2 * motion, 0.0011 * motion, microSlope)
                + wave(p, vec2(0.24, -0.97), 116.0, 2.0 * motion, 0.0006 * motion, microSlope);

        // Phase-2 Rankine whirlpool spiral streaks + funnel normal tilt
        vec2 toMid = p - uCenter;
        float rMid = length(toMid);
        float whirlR = min(uExtent.x, uExtent.y) * 0.88;
        float whirlNorm = clamp(rMid / max(whirlR, 1e-4), 0.0, 1.0);
        float whirlArms = 0.0;
        float whirlEye = 0.0;
        if (uWhirl > 0.005) {
          float ang = atan(toMid.y, toMid.x);
          float sw = ang - uWhirlTime * (0.75 + 0.55 / (whirlNorm + 0.14)) + log(whirlNorm + 0.05) * 2.8;
          float arms = smoothstep(0.32, 1.0, 0.5 + 0.5 * sin(sw * 4.0));
          float streaks = smoothstep(0.72, 1.0, 0.5 + 0.5 * sin(sw * 12.0 + whirlNorm * 9.0));
          float fade = smoothstep(1.0, 0.65, whirlNorm) * uWhirl;
          whirlArms = (arms * 0.55 + streaks * 0.40) * fade;
          whirlEye = smoothstep(0.42, 0.0, whirlNorm) * uWhirl;
          // Inward funnel slope toward the whirlpool eye
          vec2 dirMid = toMid / max(rMid, 1e-4);
          microSlope += dirMid * (1.0 - whirlNorm) * 0.42 * uWhirl;
        }

        // Drain suction vortex streaks & glug rings directly over the bathtub drain
        vec2 toDrain = p - uDrainPos;
        float rDrain = length(toDrain);
        float drainNorm = clamp(rDrain / 0.30, 0.0, 1.0);
        float drainSwirl = 0.0;
        float drainEye = 0.0;
        if (uDrain > 0.005) {
          float dAng = atan(toDrain.y, toDrain.x);
          float dSw = dAng - tM * (3.4 + 2.2 / (drainNorm + 0.12)) + log(drainNorm + 0.04) * 3.4;
          float dArms = smoothstep(0.38, 1.0, 0.5 + 0.5 * sin(dSw * 5.0));
          float glugRing = smoothstep(0.65, 1.0, 0.5 + 0.5 * sin(rDrain * 42.0 + tM * 10.0));
          float dFade = smoothstep(1.0, 0.55, drainNorm) * uDrain;
          drainSwirl = (dArms * 0.6 + glugRing * 0.45) * dFade;
          drainEye = smoothstep(0.36, 0.0, drainNorm) * uDrain;
          vec2 dirD = toDrain / max(rDrain, 1e-4);
          microSlope += dirD * (1.0 - drainNorm) * 0.55 * uDrain;
        }

        // Combine macro interactive waves + capillary ripples + funnel slopes
        vec2 slope = simSlope * 1.12 + microSlope;
        vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 view = normalize(cameraPosition - vWorld);
        float NdotV = max(dot(n, view), 0.0);
        // Dense aqueous acid Fresnel (IOR ~1.36 -> F0 = 0.025)
        float fresnel = 0.025 + 0.975 * pow(1.0 - NdotV, 5.0);
        vec3 reflected = reflect(-view, n);

        // Real bathroom lighting from baked light grid + warm overhead tile reflection
        vec4 gL = gridLight(vWorld, n);
        vec3 tileRefl = mix(uGlow * 1.4, vec3(0.76, 0.72, 0.82), smoothstep(-0.05, 0.78, reflected.y));
        vec3 envRefl = mix(tileRefl, gL.rgb * 1.05 + tileRefl * 0.38, clamp(gL.a * 0.55, 0.0, 0.8));

        // Overhead bathroom ceiling light specular + crisp toxic facet glints
        vec3 lampDir = normalize(vec3(0.35, 0.90, -0.25));
        vec3 lampCol = vec3(1.0, 0.95, 0.92);
        float lampSpec = pow(max(dot(reflect(-lampDir, n), view), 0.0), 96.0) * 2.2
                       + pow(max(dot(reflect(-lampDir, n), view), 0.0), 18.0) * 0.30;

        // Live jelly bioluminescent glow glistening on the acid ripples
        vec3 gVec = lbGlowPos - vWorld;
        float gDist = length(gVec);
        vec3 gDir = gVec / max(gDist, 1e-4);
        float gAtt = (lbGlowDist > 0.0 && lbGlowDecay > 0.0) ? pow(clamp(1.0 - gDist / lbGlowDist, 0.0, 1.0), lbGlowDecay) : 0.0;
        float gSpec = pow(max(dot(reflect(-gDir, n), view), 0.0), 36.0) * 1.15 + max(dot(n, gDir), 0.0) * 0.32;
        vec3 jellyLight = lbGlowColor * gAtt * gSpec;

        // Viscous marbled acid body + refractive glowing veins + Beer-Lambert depth
        vec2 swirlUv = p * 3.8 + simSlope * 0.55 + vec2(tM * 0.09, -tM * 0.05);
        float veins = acidVeins(swirlUv, tM);
        float opticalDepth = clamp((0.55 + uRise * 0.95 + max(0.0, -simH) * 0.45 + vFunnel * 0.9) / max(NdotV, 0.25), 0.0, 3.0);
        vec3 body = mix(uDeep, uAcid, exp(-opticalDepth * 0.42));
        // Subsurface toxic glow in raised wave crests, thin wall edges, and glowing veins
        float sss = clamp(max(0.0, simH) * 1.15 + length(simSlope) * 0.35 + smoothstep(0.90, 1.0, wallEdge) * 0.16, 0.0, 1.25);
        body += uSss * sss * 0.55 + mix(uSss, uFume, 0.35) * veins * (0.28 + length(simSlope) * 0.35);
        // Whirlpool & drain scum arms + dark funnel eye
        body = mix(body, uScum, clamp(whirlArms * 0.62 + drainSwirl * 0.58, 0.0, 0.85));
        body = mix(body, uDeep * 0.45, clamp(whirlEye * 0.85 + drainEye * 0.90, 0.0, 0.92));
        body *= 0.82 + clamp(dot(gL.rgb, vec3(0.3, 0.59, 0.11)), 0.0, 0.85) * 0.38;

        vec3 col = mix(body, envRefl, clamp(fresnel * 0.72 + 0.05, 0.0, 0.82));
        col += lampCol * lampSpec * uGlint + jellyLight * 0.95;

        // Multi-layer lacy toxic froth: interactive splashes/wakes + wave crests + porcelain wall meniscus + spout/drain churn
        float fn = foamNoise(p + simSlope * 0.18, tM);
        float lace = smoothstep(0.40, 0.76, fn);
        float wakeFoam = smoothstep(0.18, 0.82, simFoam) * (0.30 + 0.70 * lace);
        float crestFoam = smoothstep(0.38, 0.95, simH + length(simSlope) * 0.55) * lace;
        float wallBand = smoothstep(0.935, 0.996, wallEdge);
        float meniscus = wallBand * (0.25 + 0.75 * smoothstep(0.36, 0.78, fn + simH * 0.55 + 0.15 * sin(h * 2.5)));
        float dSpout = distance(p, uSpoutPos);
        float spoutFroth = uPour * exp(-dSpout * dSpout / 0.0055) * (0.45 + 0.55 * lace);
        float drainFroth = (uPour * 0.55 + uDrain * 0.95) * exp(-rDrain * rDrain / 0.014) * (0.35 + 0.65 * lace);
        float totalFoam = clamp(wakeFoam * 0.65 + crestFoam * 0.38 + meniscus * 0.42 + spoutFroth * 0.85 + drainFroth * 0.72, 0.0, 1.0);
        vec3 foamCol = mix(uScum, uFume, 0.58);
        col = mix(col, foamCol, totalFoam * 0.82);

        // Rich murky-liquid alpha: translucent enough for depth & glow, solid enough to read as thick acid
        float alpha = clamp(0.76 + (1.0 - exp(-opticalDepth * 0.65)) * 0.14 + fresnel * 0.16 + totalFoam * 0.22, 0.72, 0.96);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.FrontSide, toneMapped: true,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  return sharedAcidMat;
}

// Gravity-tapered, forward-arcing pouring stream from the tub spout down into the rising acid.
// Real physical radius and arc are baked into the geometry (not scaled down only in the vertex shader)
// so bounding boxes, culling, and the Overdraw view match the stream's true size.
export function buildAcidStreamGeo() {
  const geo = new THREE.CylinderGeometry(0.0125, 0.008, 1, 14, 14, true).translate(0, 0.5, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);           // 0 at acid surface, 1 at spout mouth
    const fall = 1 - y;
    const collar = 1 + Math.exp(-y * 14) * 1.1;
    p.setX(i, p.getX(i) * collar + fall * fall * 0.022);
    p.setZ(i, p.getZ(i) * collar);
  }
  geo.computeVertexNormals();
  return geo;
}

let sharedStreamMat = null;
export function acidStreamMaterial() {
  if (sharedStreamMat) return sharedStreamMat;
  sharedStreamMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCalm: { value: 0 },
      uAcid: { value: new THREE.Color(LOOK.color('clog-acid', '#4b1d6b')) },
      uSss: { value: new THREE.Color(LOOK.color('clog-acid-sss', '#9c3de0')) },
      uFume: { value: new THREE.Color(LOOK.color('clog-acid-fume', '#d8a8ff')) },
    },
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float uTime, uCalm;
      varying float vY;
      varying vec3 vNormal;
      varying vec3 vWorld;
      void main() {
        float y = position.y; // 0 at acid surface, 1 at spout mouth
        float fall = 1.0 - y;
        float tM = uTime * (1.0 - uCalm * 0.8);
        float ang = atan(normal.z, normal.x);
        float ripple = (sin(y * 26.0 + tM * 22.0 + ang * 2.0) * 0.0012 + cos(y * 44.0 + tM * 31.0 - ang * 3.0) * 0.0007) * (0.25 + 0.75 * fall);
        vec3 p = position + normal * ripple;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vY = y;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <logdepthbuf_pars_fragment>
      uniform float uTime, uCalm;
      uniform vec3 uAcid, uSss, uFume;
      varying float vY;
      varying vec3 vNormal;
      varying vec3 vWorld;
      void main() {
        #include <logdepthbuf_fragment>
        float tM = uTime * (1.0 - uCalm * 0.8);
        vec3 n = normalize(vNormal);
        vec3 view = normalize(cameraPosition - vWorld);
        float fresnel = pow(1.0 - max(dot(n, view), 0.0), 3.0);
        float streak = smoothstep(0.45, 0.95, 0.5 + 0.5 * sin(vY * 36.0 + tM * 26.0 + sin(vWorld.z * 90.0) * 1.5));
        float splashCollar = exp(-vY * 12.0);
        vec3 lampDir = normalize(vec3(0.4, 0.85, -0.3));
        float spec = pow(max(dot(reflect(-lampDir, n), view), 0.0), 48.0) * 1.4;
        vec3 col = mix(uAcid, uSss, 0.35 + fresnel * 0.45);
        col = mix(col, uFume, clamp(streak * 0.35 + splashCollar * 0.75, 0.0, 0.9));
        col += vec3(1.0, 0.96, 1.0) * spec;
        float alpha = clamp(0.84 + splashCollar * 0.14 + fresnel * 0.12, 0.0, 0.96);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.FrontSide, toneMapped: true,
  });
  return sharedStreamMat;
}

// Iridescent translucent toxic bubbles riding the acid surface (single InstancedMesh draw).
let sharedBubbleMat = null;
export function acidBubbleMaterial() {
  if (sharedBubbleMat) return sharedBubbleMat;
  sharedBubbleMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAcid: { value: new THREE.Color(LOOK.color('clog-acid', '#4b1d6b')) },
      uSss: { value: new THREE.Color(LOOK.color('clog-acid-sss', '#9c3de0')) },
      uScum: { value: new THREE.Color(LOOK.color('clog-acid-scum', '#a070d0')) },
      uFume: { value: new THREE.Color(LOOK.color('clog-acid-fume', '#d8a8ff')) },
    },
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vNormal;
      varying vec3 vWorld;
      varying float vLocalY;
      void main() {
        vLocalY = position.y;
        #ifdef USE_INSTANCING
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        #else
          vec4 w = modelMatrix * vec4(position, 1.0);
          vNormal = normalize(mat3(modelMatrix) * normal);
        #endif
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <logdepthbuf_pars_fragment>
      uniform float uTime;
      uniform vec3 uAcid, uSss, uScum, uFume;
      varying vec3 vNormal;
      varying vec3 vWorld;
      varying float vLocalY;
      void main() {
        #include <logdepthbuf_fragment>
        vec3 n = normalize(vNormal);
        vec3 view = normalize(cameraPosition - vWorld);
        float ndv = max(dot(n, view), 0.0);
        float fresnel = pow(1.0 - ndv, 2.6);
        // Subtle thin-film violet-magenta-cyan sheen around the bubble rim
        float phase = ndv * 5.0 + uTime * 1.4 + (vWorld.x + vWorld.z) * 12.0;
        vec3 irid = mix(uSss, uFume, 0.5 + 0.5 * sin(phase));
        vec3 lampDir = normalize(vec3(0.35, 0.90, -0.25));
        float spec = pow(max(dot(reflect(-lampDir, n), view), 0.0), 64.0) * 1.8;
        float baseRing = smoothstep(0.15, -0.35, vLocalY);
        vec3 col = mix(uAcid * 0.85, mix(uScum, irid, 0.55), clamp(fresnel * 0.9 + 0.2, 0.0, 1.0));
        col = mix(col, uFume, baseRing * 0.45);
        col += vec3(1.0, 0.96, 1.0) * spec;
        float alpha = clamp(0.45 + fresnel * 0.48 + baseRing * 0.25 + spec * 0.35, 0.0, 0.95);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.FrontSide, toneMapped: true,
  });
  return sharedBubbleMat;
}
