// The title screen borrows the player's real avatar. No duplicate model or gameplay motion.
import { hasGift, trackedLook } from './cosmetics.js';
import * as THREE from 'three';
import { LOOK } from './look.js';
import { isNewPlayer } from './first-run.js';

// One unlit screen quad: drifting light and caustics, with no textures or new lights.
// (look: the look.css prefix of its colours; one with a --<look>-cracks above 0 is dry land instead,
// a cracked floor under the light: the death screen's, dried-out.js; one with a --<look>-still above 0 is
// the new world's: a land's own night over still black water, with the Elderbell's light far off across it.
// All in one shader, so the first death builds nothing)
export class UnderwaterBackdrop {
  constructor(scene, camera, look = 'menu-water') {
    this.scene = scene;
    this.camera = camera;
    this.layers = new Map();
    this.cameraMask = null;
    this.material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        studio: { value: new THREE.Vector3() },
        studioDeep: { value: new THREE.Color(LOOK.color('creator-water','#071838')) },
        time: { value: 0 }, aspect: { value: 1 },
        deep: { value: new THREE.Color(LOOK.color(`${look}-deep`, '#06162e')) },
        shallow: { value: new THREE.Color(LOOK.color(`${look}-shallow`, '#175c70')) },
        glow: { value: new THREE.Color(LOOK.color(`${look}-glow`, '#70ddc7')) },
        ground: { value: new THREE.Color(LOOK.color(`${look}-ground`, '#000000')) },
        rayStrength: { value: LOOK.num(`${look}-rays`, 0.12) },
        shimmer: { value: LOOK.num(`${look}-shimmer`, 0.16) },
        cracks: { value: LOOK.num(`${look}-cracks`, 0) },
        horizon: { value: LOOK.num(`${look}-horizon`, 0.45) },
        still: { value: LOOK.num(`${look}-still`, 0) },
        far: { value: new THREE.Color(LOOK.color(`${look}-far`, '#000000')) },
        bell: { value: new THREE.Color(LOOK.color(`${look}-bell`, '#000000')) },
        bellAt: { value: new THREE.Vector3(0.13, 0.2, 0.15) },   // (dried-out.js)
      },
      vertexShader: `varying vec2 uvWater;
        void main() { uvWater = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
      fragmentShader: `varying vec2 uvWater;
        uniform float time, aspect, rayStrength, shimmer, cracks, horizon, still;
        uniform vec3 deep, shallow, glow, ground, studio, studioDeep, far, bell, bellAt;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wave(float x) { return sin(x) * 0.5 + sin(x * 2.3 + 1.7) * 0.3 + sin(x * 5.1 + 0.4) * 0.2; }
        // the night above the water: x across in screen heights, up from the horizon
        vec3 night(float x, float up) {
          vec3 c = mix(shallow, deep, smoothstep(0.0, 0.42, up));
          float breath = 0.85 + 0.15 * sin(time * 0.8);
          vec2 b = vec2(x - max(bellAt.x * aspect, bellAt.z * 1.08), up - bellAt.y) / bellAt.z;
          c += bell * exp(-length(b * vec2(1.0, 0.9)) * 1.25) * 0.42 * breath;                       // its light in the mist
          float dome = 1.0 - smoothstep(0.93, 1.0, length(b * vec2(1.0, 1.12))), hem = smoothstep(-0.02, 0.05, b.y + 0.05 * cos(b.x * 14.0));
          c += bell * dome * hem * (0.10 + 0.34 * pow(clamp(length(b), 0.0, 1.0), 3.0)) * breath;     // the bell, brightest at its rim
          float arms = pow(max(0.0, 0.5 + 0.5 * cos((b.x + 0.07 * sin(b.y * 4.0 + time * 0.5)) * 19.0)), 9.0);
          c += bell * arms * (1.0 - smoothstep(0.55, 0.8, abs(b.x))) * smoothstep(-1.7, 0.0, b.y) * step(b.y, 0.02) * 0.16 * breath;   // and what hangs from it
          float hills = 0.035 + 0.022 * wave(x * 3.1) + 0.010 * wave(x * 17.0 + 2.0);
          c = mix(far, c, smoothstep(-0.004, 0.006, up - hills));
          float mist = exp(-up * 16.0) * (0.55 + 0.45 * wave(x * 2.6 + time * 0.05));
          return mix(c, shallow * 1.25 + bell * 0.03, clamp(mist, 0.0, 0.8));
        }
        vec3 deadWater(vec2 uv) {
          float x = uv.x * aspect, up = uv.y - horizon;
          if (up > 0.0) return night(x, up);
          float down = -up, near = smoothstep(0.0, horizon, down);
          // rings going out from where the jelly fell
          vec2 r = (uv - studio.xy) * vec2(aspect, 1.9);
          float far0 = length(r), ring = sin(far0 * 62.0 - time * 1.5) * exp(-far0 * 5.0);
          float ripple = (wave(down * 95.0 / (0.25 + down) + x * 1.5 + time * 0.3) * 0.006 + ring * 0.012) * (0.3 + near);
          vec3 c = night(x + ripple * 1.6, down * 0.9 + ripple) * mix(0.78, 0.5, near);
          c = mix(c, ground, 0.55 * near) + glow * max(0.0, ring) * 0.10;
          return c + shallow * exp(-down * 60.0) * 0.35;
        }
        void main() {
          vec2 uv = uvWater;
          vec2 p = vec2(uv.x * aspect, uv.y);
          vec3 color = mix(deep, shallow, smoothstep(0.0, 1.2, uv.y));
          float light = exp(-length((uv - vec2(0.57, 1.18)) * vec2(1.0, 0.8)) * 2.7);
          color += glow * light * 0.24;
          float ray = pow(max(0.0, sin((p.x + uv.y * 0.3) * 15.0 + sin(time * 0.12) * 0.6)), 12.0);
          ray += 0.45 * pow(max(0.0, sin((p.x - uv.y * 0.13) * 23.0 - time * 0.04)), 18.0);
          color += glow * ray * rayStrength * pow(uv.y, 1.5);
          vec2 q = p * 5.0 + vec2(time * 0.022, -time * 0.013);
          q += vec2(sin(q.y * 1.7 + time * 0.14), cos(q.x * 1.4 - time * 0.11)) * 0.65;
          float field = sin(q.x + q.y) + sin(q.x * 1.37 - q.y * 0.8) + sin(q.y * 1.9 + 0.5);
          float caustic = pow(max(0.0, 1.0 - abs(field) * 2.6), 3.0);
          float veil = smoothstep(0.25, 1.0, uv.y) * (0.45 + light);
          color += glow * caustic * shimmer * veil;
          vec2 drift = uv * vec2(17.0 * aspect, 11.0) + vec2(time * 0.008, -time * 0.035);
          vec2 cell = floor(drift), local = fract(drift);
          float seed = hash(cell);
          vec2 center = vec2(0.2 + seed * 0.6, 0.2 + hash(cell + 4.0) * 0.6);
          float mote = (1.0 - smoothstep(0.0, 0.032, length(local - center))) * step(0.92, seed);
          color += glow * mote * 0.3;
          float below = horizon - uv.y;
          if (cracks > 0.0 && below > 0.0) {
            // dry land: a floor of cracked mud in perspective, darker and coarser nearer the camera
            float depth = 1.0 / (below + 0.08);
            vec2 g = vec2((uv.x - 0.5) * aspect * depth, depth) * 1.3;
            vec2 c = floor(g), f = fract(g);
            float d1 = 8.0, d2 = 8.0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
              vec2 o = vec2(float(i), float(j));
              vec2 r = o + vec2(hash(c + o), hash(c + o + 7.3)) * 0.8 + 0.1 - f;
              float d = dot(r, r);
              if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
            }
            float crack = 1.0 - smoothstep(0.0, 0.05 + 0.02 / depth, sqrt(d2) - sqrt(d1));
            vec3 land = mix(shallow, ground, smoothstep(0.0, horizon, below));
            land += glow * light * 0.12;
            land *= 1.0 - crack * cracks * smoothstep(0.0, 0.06, below);
            color = mix(color, land, smoothstep(0.0, 0.012, below));
          }
          if (still > 0.0) color = deadWater(uv) + glow * mote * 0.12;
          color *= 0.76 + 0.24 * pow(max(0.0, 1.0 - length(uv - 0.5)), 0.5);
          if (studio.z > 0.0) {
            vec2 q = (uv - studio.xy) * vec2(aspect, 1.0);
            float focus = exp(-dot(q,q) * (studio.y > 0.6 ? 54.0 : 10.0));
            color = mix(studioDeep, color, 0.16 + focus * 0.22) + glow * studio.z * focus;
          }
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.layers.set(30); // batch.js reserves 31; the portrait alone uses 30.
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  update(dt, subject, calm, studio = false) {
    if (this.cameraMask !== null && this.subject !== subject) this.hide();
    if (this.cameraMask === null) {
      this.subject = subject;
      this.cameraMask = this.camera.layers.mask;
      const include = object => {
        this.layers.set(object, object.layers.mask);
        object.layers.enable(30);
      };
      subject.traverse(include);
      this.scene.traverse(object => { if (object.isLight) include(object); });
    }
    // The batcher and shadow system may still update; their normal layers stay outside this view.
    this.camera.layers.set(30);
    this.mesh.visible = true;
    this.material.uniforms.aspect.value = innerWidth / innerHeight;
    const v = this.camera.view;
    this.material.uniforms.studio.value.set(
      0.5 - (v?.enabled ? v.offsetX / v.fullWidth : 0),
      0.5 + (v?.enabled ? v.offsetY / v.fullHeight : 0),
      studio ? LOOK.num('creator-spot',0.42) : 0);
    if (!calm) this.material.uniforms.time.value += dt;
  }

  hide() {
    this.mesh.visible = false;
    if (this.cameraMask !== null) this.camera.layers.mask = this.cameraMask;
    for (const [object, mask] of this.layers) object.layers.mask = mask;
    this.layers.clear();
    this.cameraMask = null;
    this.subject = null;
  }
}

export class MainMenu {
  constructor({ overlay, player, camera, gfx, scene, height, calm, board = null, onPoke = () => {} }) {
    Object.assign(this, { overlay, player, camera, gfx, height, calm, board, onPoke });
    this.home = true;
    this.launching = false;
    this.time = 0;
    this.pokeAge = 1;
    this.root = null;
    this.from = new THREE.Vector3();
    this.rotation = new THREE.Quaternion();
    this.basePosition = new THREE.Vector3();
    this.baseRotation = new THREE.Euler();
    this.happy = 0;                            // seconds left of the happy turn after a purchase (main.js onBought)
    this.baseScale = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.duration = LOOK.num('menu-launch-time', 0.28);
    this.scene = scene;
    this.fineAvatar = null;   // the avatar whose finer fringe the title shows
    this.envWas = null;   // the room's reflection strength, while the title lifts it
    this.water = scene ? new UnderwaterBackdrop(scene, camera) : null;
    overlay.querySelector('h1').innerHTML = 'Jelly <span>Run</span>';
    this.hero = document.createElement('button');
    this.hero.type = 'button';
    this.hero.className = 'menu-jelly';
    this.hero.setAttribute('aria-label', 'Poke your jellyfish');
    overlay.appendChild(this.hero);
    this.hero.addEventListener('click', () => this.poke());
    const caption = document.createElement('section');
    caption.className = 'menu-jelly-caption';
    this.greet = document.createElement('p');
    this.greet.className = 'menu-greet';
    this.greet.hidden = true;
    caption.prepend(this.greet);
    overlay.appendChild(caption);
    overlay.addEventListener('pointerdown', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled || this.calm()) return;
      b.classList.remove('menu-pop');
    });
    overlay.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled || this.calm()) return;
      // Native click keeps touch cancellation and keyboard activation intact.
      b.classList.remove('menu-pop');
      void b.offsetWidth;
      b.classList.add('menu-pop');
    });
    overlay.addEventListener('animationend', e => e.target.classList.remove('menu-pop'));
    this.show();
  }

  show() {
    this.restore();
    this.home = true;
    this.launching = false;
    this.overlay.classList.remove('menu-launching');
    this.overlay.classList.add('menu-home');
    this.hero.disabled = false;
    this.overlay.querySelector('h1').innerHTML = 'Jelly <span>Run</span>';
    this.refreshGreeting();
    this.refreshWardrobe();
  }

  // A returning player is greeted over their jelly by the name on their leaderboard
  // entry: the name they last submitted is kept in this browser, and the board's own
  // row for them is the backup (on the claude.ai home their board entry can outlive
  // this browser's storage). 'Guest' and no name at all get no greeting.
  refreshWardrobe() {
    const tile = this.overlay.querySelector('[data-act="creator"]');
    if (!tile) return;
    const line = trackedLook() || (hasGift() ? 'Free first run accessory' : '');
    tile.toggleAttribute('data-reward', !!line);
    tile.title = line;
    const name = this.player.avatar?.look?.name;
    this.hero.setAttribute('aria-label', name && name !== 'Jelly' ? 'Poke ' + name : 'Poke your jellyfish');
  }

  refreshGreeting() {
    let name = '';
    try { name = localStorage.getItem('jellyrun.name') || ''; } catch {}
    if (this.board?.mine?.name) name = this.board.mine.name;
    if (name === 'Guest') name = '';
    const returning = !isNewPlayer() || !!this.board?.mine;
    this.greet.textContent = returning && name ? `Welcome back, ${name}` : '';
    this.greet.hidden = !this.greet.textContent;
  }

  poke() {
    if (!this.home || this.overlay.hidden || this.launching) return;
    if (!this.calm()) this.pokeAge = 0;
    this.onPoke();
  }

  // Called only after pointer lock succeeds, or directly from the phone's Play gesture.
  launch() {
    if (!this.home) return;
    this.from.copy(this.camera.position);
    this.rotation.copy(this.camera.quaternion);
    this.fromView = this.camera.view ? { ...this.camera.view } : null;
    this.home = false;
    this.restore();
    this.overlay.classList.remove('menu-home');
    if (this.calm()) { this.overlay.hidden = true; return; }
    this.launching = true;
    this.elapsed = 0;
    this.overlay.hidden = false;
    this.overlay.classList.add('menu-launching');
    this.hero.disabled = true;
    this.player.avatar?.pulse(0.8);
  }

  cancelLaunch() {
    this.launching = false;
    this.overlay.classList.remove('menu-launching');
    this.camera.clearViewOffset();
  }

  // The title's jelly hangs free in the water (no floor under its tentacles and arms), and the
  // room's reflections are lifted so its gold catches light; restore() puts both back.
  float(on, studio = false) {
    const a = this.player.avatar;
    if (a?.tentacles) a.tentacles.float = on;
    if (a?.arms) a.arms.float = on;
    if (on && this.fineAvatar !== a) { this.fineAvatar?.finer?.(false); a?.finer?.(true); this.fineAvatar = a; }
    else if (!on && this.fineAvatar) { this.fineAvatar.finer?.(false); this.fineAvatar = null; }
    if (!this.scene) return;
    if (on) {
      this.envWas ??= this.scene.environmentIntensity;
      this.scene.environmentIntensity = Math.max(this.envWas, studio ? LOOK.num('creator-reflections',0.87) : LOOK.num('menu-env', 0.6));
    } else if (!on && this.envWas !== null) {
      this.scene.environmentIntensity = this.envWas;
      this.envWas = null;
    }
  }

  // Each mood owns its rhythm. Only the menu animates the avatar root.
  pose(root, h, t, calm) {
    const mood = this.player.avatar.look?.mood;
    const ease = THREE.MathUtils.smoothstep;
    const rate = calm ? 0 : t;
    switch (mood) {
      case 'curious': {
        // Inspect one side, move closer, then inspect the other.
        const lean = Math.sin(rate * 2.1 + 0.6);
        root.rotation.z += lean * 0.42;
        root.rotation.y += lean * 0.32;
        root.position.z += h * 0.18 * lean * lean;
        break;
      }
      case 'sleepy': {
        const nod = calm ? 0.86 : 0.5 + Math.sin(rate * 1.35 + 0.38) * 0.5;
        root.rotation.x += nod * 0.48;
        root.scale.y *= 1 - nod * 0.16;
        root.rotation.z += nod * 0.15;
        break;
      }
      case 'sassy': {
        // Hold the side-eye, flick to the opposite shoulder, hold again.
        const side = calm ? 1 : THREE.MathUtils.clamp(Math.cos(rate * 2.3) * 2.4,-1,1);
        root.rotation.z -= 0.28 * side;
        root.rotation.y += 0.82 * side;
        break;
      }
      case 'goofy': {
        const bounce = calm ? 0 : Math.abs(Math.sin(rate * 2.8));
        const stretch = 0.72 + 0.38 * ease(bounce,0,0.78);
        root.scale.y *= stretch;
        root.position.y += h * (0.18 * bounce * bounce - 0.08);
        break;
      }
      case 'shy': {
        const phase = rate % 4.4;
        const hide = calm ? 0.38 : ease(phase,0,0.85) - ease(phase,1.52,2.38);
        root.rotation.y -= 0.32 + 2.42 * hide;
        root.rotation.z += 0.2 * (1-hide);
        root.position.y -= h * 0.12 * hide;
        break;
      }
      case 'royal':
        root.position.y += h * (0.1 + 0.025 * Math.sin(rate * 1.6));
        root.rotation.x -= 0.14;
        root.rotation.y += 0.45 + Math.sin(rate * 1.18) * 0.68;
        break;
      case 'chaotic': {
        // Roll around the bell's middle rather than swinging from the tentacle tips.
        const roll = calm ? -0.46 : -2 * Math.PI * ease(rate % 3.5,0,1.65);
        root.rotation.z += roll;
        root.position.x += h * 0.55 * Math.sin(roll);
        root.position.y += h * 0.55 * (1 - Math.cos(roll));
        break;
      }
      default:
        root.position.y += Math.sin(rate * 1.5) * h * LOOK.num('menu-bob',0.045);
        root.rotation.z += Math.sin(rate * 1.05) * 0.09;
    }
  }

  resetPose() {
    if (!this.root) return;
    this.root.position.copy(this.basePosition);
    this.root.rotation.copy(this.baseRotation);
    this.root.scale.copy(this.baseScale);
    this.root = null;
  }

  rememberPose(root) {
    this.root = root;
    this.basePosition.copy(root.position);
    this.baseRotation.copy(root.rotation);
    this.baseScale.copy(root.scale);
  }

  restore() {
    this.float(false);
    this.water?.hide();
    if (!this.root) return;
    this.resetPose();
    this.camera.clearViewOffset();
  }

  update(dt, visible, customizing = false) {
    if (customizing) {
      this.resetPose();
      this.float(true, !this.previewRoom);
      if (this.previewMood) {
        const root = this.player.avatar.root, h = this.height * root.scale.x;
        this.rememberPose(root);
        this.previewTime += dt;
        const calm = this.calm();
        this.pose(root, h, this.previewTime, calm);
      }
      if (this.happy > 0) {
        // a piece was just bought: one eased turn round
        const root = this.player.avatar.root, T = LOOK.num('creator-buy-spin', 0.7);
        if (this.root !== root) this.rememberPose(root);
        this.happy = this.calm() ? 0 : Math.max(0, this.happy - dt);
        const u = 1 - this.happy / T;
        root.rotation.y = this.baseRotation.y + Math.PI * 2 * u * u * (3 - 2 * u);
      }
      if (this.previewRoom) this.water?.hide();
      else this.water?.update(dt, this.player.avatar.root, this.calm(), true);
      return;
    }
    this.happy = 0;   // the wardrobe closed: a turn cut short doesn't replay next time
    if (this.launching) {
      this.elapsed += dt;
      const u = this.calm() ? 1 : Math.min(1, this.elapsed / this.duration);
      const blend = u * u * (3 - 2 * u);
      this.camera.position.lerp(this.from, 1 - blend);
      this.camera.quaternion.slerp(this.rotation, 1 - blend);
      if (this.fromView?.enabled) {
        const v = this.fromView;
        this.camera.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX * (1 - blend), v.offsetY * (1 - blend), v.width, v.height);
      }
      if (u === 1) {
        this.launching = false;
        this.overlay.hidden = true;
        this.overlay.classList.remove('menu-launching');
        this.camera.clearViewOffset();
      }
      return;
    }
    if (!this.home || !visible) { this.restore(); return; }
    const root = this.player.avatar?.root;
    if (!root) return;
    this.float(true);
    if (root !== this.root) {
      this.restore();
      this.rememberPose(root);
    }
    this.time += dt;
    this.pokeAge = Math.min(1, this.pokeAge + dt);
    const calm = this.calm(), h = this.height * (this.player.avatar.look?.size || 1) * (this.baseScale.x || 1);
    const kick = calm ? 0 : Math.exp(-this.pokeAge * 9) * Math.cos(this.pokeAge * 24);
    const poke = this.pokeAge < 0.6 ? kick * LOOK.num('menu-poke-squash', 0.15) : 0;
    root.scale.copy(this.baseScale);
    root.scale.y *= 1 - poke;
    root.scale.x *= 1 + poke * 0.5;
    root.scale.z *= 1 + poke * 0.5;
    root.position.copy(this.basePosition);
    root.rotation.copy(this.baseRotation);
    root.rotation.z += poke * 0.5;
    this.pose(root, h, this.time, calm);
    const w = innerWidth, ht = innerHeight, wide = w > ht;
    const p = this.player.position;
    const yaw = this.player.facing + LOOK.num('menu-camera-yaw', 0.22);
    const d = h * LOOK.num(wide ? 'menu-camera-distance' : 'menu-camera-distance-portrait', wide ? 1.74 : 2.96);
    this.camera.position.set(p.x + Math.sin(yaw) * d, p.y + h * 0.75, p.z + Math.cos(yaw) * d);
    this.target.copy(p); this.target.y += h * 0.53;
    this.camera.lookAt(this.target);
    this.camera.setViewOffset(w, ht, wide ? -w * 0.22 : 0, wide ? 0 : ht * LOOK.num('menu-camera-offset-portrait', 0.32), w, ht);
    this.gfx.focus = d;
    this.water?.update(dt, this.player.mesh || root, calm);
  }
}
