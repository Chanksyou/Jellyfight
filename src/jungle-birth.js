// How a run in the jungle opens: the camera hovers in over the land (Flight, src/act-opening.js), and the Elderbell makes its soldier. The jelly hangs in one of the four lobes of its heart, a ball of light yet (`Ball`), the bell
// beats and lets it go, it drifts down, the light fading into the jelly on the way, and play starts where it lands, under the bell in the widest gap between the three roots.
// The lobe the last run fell from hangs dark, and it is never that one twice running (deaths.js `fallFrom`).
//
// main.js holds the run while it is `on` (no clock, no bugs, no attacks) and draws it from `frame`: the flight, then a low view up at the heart that
// flows into wherever the play camera already is, so there is no cut. The opening pick comes once it is down.
// A key or a touch hurries it. Reduce effects: the play camera from the start.
import * as THREE from 'three';
import { bus } from './events.js';
import { smooth } from './jungle-land.js';
import { lit } from './jungle-shader.js';
import { BASE } from './jungle-elder.js';
import { Flight, hurried } from './act-opening.js';
import { fallFrom } from './deaths.js';

const FLY = 3.7, WAIT = 0.9, FALL = 3.6;       // s of flight before it is close to the heart, s more curled up in there (the flight's end), s to come down
export const LAND = 0.2;                       // m from the middle that it comes down
const FADE = [0.1, 0.95];                      // over how much of the way down its ball of light fades into the jelly
const LOBES = 4, FIRST = 0.4, OUT = 0.1;       // the heart's lobes: the first one's angle, and how far out they hang (jungle-elder.js `bell`)

export class Birth {
  constructor({ elder, land, weave, start, stage, root }) {
    Object.assign(this, { elder, land, weave, root });
    const a = Math.atan2(start.z, start.x), at_ = (a - FIRST) / (Math.PI * 2 / LOBES), q = Math.round(at_);
    this.near = [q, q + (at_ < q ? -1 : 1)].map((i) => (i + LOBES) % LOBES);   // the lobes nearest to where it lands
    this.end = new THREE.Vector3(start.x, land.at(start.x, start.z), start.z);
    this.egg = new THREE.Vector3(); this.hold(this.near[0]);
    // from outside the bell and below its rim, a little to one side, clear of the ground
    const at = (r, w) => [Math.cos(a) * r - Math.sin(a) * w, Math.sin(a) * r + Math.cos(a) * w], [x, z] = at(0.41, 0.13);
    this.eye = new THREE.Vector3(x, Math.max(elder.y + 0.2, land.at(x, z) + 0.07), z);
    this.on = false; this.t = 0; this.hurried = false; this.look = new THREE.Vector3(); this.was = new THREE.Vector3(); this.eyeNow = new THREE.Vector3();
    // the way there: in from the trees on that side, which no road and no high ground is on
    const put = (r, w, up) => { const [x, z] = at(r, w); return new THREE.Vector3(x, land.at(x, z) + up, z); };
    this.flight = new Flight(stage.hills, [0.9, -0.9, 0.4, -0.4, 1.5, -1.5].map((s) => ({ from: put(2.9, s, 0.42), by: put(1.5, -s * 0.5, 0.36), gaze: new THREE.Vector3(0, elder.y + 0.45, 0) })));
    this.ball = new Ball(root); this.pace = hurried(this);
  }

  // its feet, curled up in lobe `i`
  hold(i) { const b = FIRST + i * Math.PI * 2 / LOBES; this.egg.set(Math.cos(b) * OUT, this.elder.y + BASE + 0.1, Math.sin(b) * OUT); }

  begin(player, calm, world, keep = false) {
    const { from, dark } = fallFrom(this.near, keep); this.hold(from); this.elder.uniforms.uSpent.value = dark ?? -1;
    this.on = true; this.ran = 0; this.t = calm ? 0 : -FLY; this.world = world; this.flight.way = undefined; this.hurried = false; this.calm = calm; this.let = false;
    this.elder.cradle(this.egg, 1); this.elder.beat = 1;   // (it beat a moment ago, and beats next as it lets go: a whole BEAT is longer than the flight)
    this.place(player, 0);
  }

  place(player, dt) {
    const u = Math.max(0, Math.min(1, (this.t - WAIT) / FALL)), P = player.position, H = player.cfg.height, side = 0.014 * Math.sin(u * 7) * Math.sin(Math.PI * u);
    // out of the lobe slowly, a stroke at a time like any jelly going down, and softly on to the ground
    const down = Math.min(1, smooth(0, 1, u) * 0.6 + u * 0.4 + 0.018 * Math.sin(u * 18.85) * Math.sin(Math.PI * u)), over = smooth(0.12, 0.95, u), bob = 0.003 * Math.sin(this.t * 2.2) * (1 - smooth(0, 0.1, u));
    this.was.copy(P);
    P.set(this.egg.x + (this.end.x - this.egg.x) * over - this.end.z / LAND * side, this.egg.y + (this.end.y - this.egg.y) * down + bob, this.egg.z + (this.end.z - this.egg.z) * over + this.end.x / LAND * side);
    if (dt > 0) player.velocity.copy(P).sub(this.was).divideScalar(dt).clampLength(0, 0.6); else player.velocity.set(0, 0, 0);
    player.grounded = false; player.swim = (player.swim + dt * 0.9) % 1;
    player.syncMesh();
    player.avatar?.update(dt, { speed: 0.05, walkSpeed: player.cfg.walkSpeed, grounded: false, vy: player.velocity.y, swim: player.swim, vel: player.velocity });
    this.look.set(P.x, P.y + H, P.z);
    this.ball.put(P, H, 1 - smooth(...FADE, u), dt, this.calm);
    return u;
  }

  // one step of it. dt 0: it waits (the pause menu is open)
  step(dt, player) {
    this.moves = dt > 0;                       // (a press on Resume is not a press to hurry it)
    dt = this.pace(dt); this.t += dt;
    const u = this.place(player, dt);
    if (this.t >= WAIT && !this.let) {         // the bell beats, gives where the lobe is, and lets it go
      this.let = true; this.elder.let(this.egg);
      bus.emit('elder_touched', { pos: this.egg, much: 0.3 });
    }
    this.elder.cradle(this.egg, 1 - smooth(0.05, 0.5, u));
    if (u < 1) return;
    this.finish();
    player.position.copy(this.end); player.velocity.set(0, 0, 0);
    player.snapToGround(0.05); player.avatar?.land(0.5);
    this.weave.pulse(this.end.x, this.end.z, 1.2);         // the ground takes it in: a ring of light runs out from where it stands
  }

  finish() { this.on = this.ball.mesh.visible = false; this.elder.cradle(this.egg, 0); }

  // after the play camera has moved: this frame's view, which has flowed into the play camera's by the time the jelly is down
  frame(camera) {
    const e = this.calm ? 1 : smooth(WAIT + 0.35, WAIT + FALL, this.t);
    this.eyeNow.copy(this.eye).y += 0.004 * Math.sin(this.t * 0.9);
    camera.position.lerpVectors(this.eyeNow, camera.position, e);
    camera.lookAt(this.look);
    if (!this.calm && this.t < WAIT) {
      if (this.flight.way === undefined) this.flight.choose(this.world, this.root, camera.position.clone());
      this.flight.view(camera, (this.t + FLY) / (WAIT + FLY));
    }
    this.elder.uniforms.uShow.value = 1 - smooth(0.35, 0.85, e);
    return camera.position.distanceTo(this.look);
  }
}

// The jelly as it is made: a ball of light, white at its heart, breathing, with soft rays that turn round it. It covers the jelly until it fades (`lit`)
// from its edge inward, and the jelly is there within. One card that faces the view, drawn only while a run opens
class Ball {
  constructor(root) {
    const g = new THREE.PlaneGeometry(2, 2);
    this.lit = { value: 0 }; this.t = { value: 0 }; this.size = { value: 0.1 };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'ball of light', transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uLit: this.lit, uTime: this.t, uSize: this.size, uGlow: { value: lit('birth-ball', '#8ff5e2') }, uCore: { value: lit('birth-ball-core', '#ffffff') } },
      vertexShader: /* glsl */`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float uSize; varying vec2 vP;
        void main() {
          vP = position.xy * 3.2; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xyz *= 1.0 - min(0.5, uSize / length(mv.xyz)); mv.xy += vP * uSize;   // (just before the jelly, all of it)
          gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform float uLit, uTime; uniform vec3 uGlow, uCore; varying vec2 vP;
        void main() {
          #include <logdepthbuf_fragment>
          float d = length(vP), a = atan(vP.y, vP.x), out_ = smoothstep(3.2, 1.2, d);
          // the ball: its edge draws in and thins as it goes, so what is inside comes through it
          float ball = smoothstep(1.0, 0.45, d) * smoothstep(0.0, 0.9, uLit), heart = exp(-d * d * 5.0);
          float rays = 0.5 + 0.28 * sin(a * 5.0 + uTime * 0.5) + 0.22 * sin(a * 8.0 - uTime * 0.7 + 1.3);
          float halo = (0.3 * exp(-d * 1.8) + 0.42 * rays * rays * exp(-d * 1.0)) * out_ * uLit * uLit;
          vec3 c = mix(uGlow * 0.65, uCore, smoothstep(0.1, 0.8, heart)) * ball + uGlow * halo;
          gl_FragColor = vec4(c, ball);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.name = 'ball of light'; this.mesh.renderOrder = 12; this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.userData.noCollide = this.mesh.userData.noCameraFade = true;
    root.add(this.mesh);
  }
  // k: how much of it there is (1 all, 0 none)
  put(P, height, k, dt, calm) {
    this.mesh.visible = k > 0.002; this.lit.value = k; this.t.value += dt;
    this.mesh.position.set(P.x, P.y + height * 0.72, P.z);
    this.size.value = height * (0.85 + 0.15 * k) * (1 + (calm ? 0 : 0.04 * Math.sin(this.t.value * 2.6)));
  }
}
