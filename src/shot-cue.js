// The edge cue: a Shot (fx.shot) flying at the jelly from off the screen shows as a small crescent
// at the screen's edge, on the side it comes from, in its source's hostile colour, brighter as it
// nears. Only a Shot whose real flight still reaches the jelly (heading its way, closing to within
// its body before its life runs out, no wall in between) gets one; a miss, a lob (its floor Warning
// is its tell) or a bug merely behind the camera does not. It goes the frame the Shot is gone or on
// the screen. Under Reduce effects it only fades (no grow). --shot-cue: 0 in look.css turns it off.
// Nothing here touches damage: it reads the Shot and the jelly, and draws a few pooled DOM arcs.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { shotHits } from './vfx.js';

const _rel = new THREE.Vector3(), _dir = new THREE.Vector3(), _view = new THREE.Vector3(), _q = new THREE.Vector3();

export class ShotCue {
  constructor(fx) {
    this.fx = fx;
    this.on = LOOK.num('shot-cue', 1) > 0;
    this.max = LOOK.num('shot-cue-max', 4);
    this.window = LOOK.num('shot-cue-window', 1.2);   // s before impact over which it brightens
    this.size = LOOK.num('shot-cue-size', 56);
    this.width = LOOK.num('shot-cue-width', 7);   // px: the arc's thickness
    this.inset = LOOK.num('shot-cue-inset', 6);
    this.fadeIn = LOOK.num('shot-cue-fade', 0.12);
    this.grow = LOOK.nums('shot-cue-scale', [0.75, 1.2]);   // its size from far to about to hit (calm: 1)
    this.dim = LOOK.num('shot-cue-dim', 0.7);                          // its opacity while far; full when about to hit
    this.rim = LOOK.list('shot-cue-rim', ['#000000cc'])[0];   // (with its alpha, so a list, not LOOK.color)
    this.shots = [];      // { s, O, color, k, shown }
    this.pool = [];       // { el, wrote }
    this.feet = null; this.body = null; this.world = null;
    this.box = document.createElement('div');   // the safe area, so a notch never covers a cue
    this.box.style.cssText = 'position:fixed;pointer-events:none;top:env(safe-area-inset-top);right:env(safe-area-inset-right);bottom:env(safe-area-inset-bottom);left:env(safe-area-inset-left);z-index:5';
    this.w = 0; this.h = 0;
    this.measure = () => { this.w = this.box.clientWidth || innerWidth; this.h = this.box.clientHeight || innerHeight; };
    addEventListener('resize', this.measure);
  }
  mount(parent) { parent.appendChild(this.box); this.measure(); }
  // what the cue measures against: the jelly (player.position and CONFIG.player) and the walls
  watch(player, world) { this.feet = player.position; this.body = player.cfg; this.world = world; }
  track(s) { if (this.on) this.shots.push({ s, O: s.m.userData.orb, color: '#' + new THREE.Color(s.color).getHexString(), k: 0, a: 0, x: 0, y: 0, angle: 0 }); }
  clear() { this.shots.length = 0; this.hideFrom(0); }

  // seconds until this Shot reaches the jelly along its real flight, or -1: it misses
  arrival(s) {
    const feet = this.feet, body = this.body;
    _rel.set(feet.x, feet.y + body.height * 0.5, feet.z).sub(s.m.position);
    const v2 = s.v.lengthSq();
    if (!v2) return -1;
    const t = _rel.dot(s.v) / v2;
    if (t <= 0 || t > s.t) return -1;                                       // flying away, or done before it gets there
    if (!shotHits(_q.copy(s.m.position).addScaledVector(s.v, t), s.size, feet, body)) return -1;   // where it passes nearest, it misses the jelly (wide, or over its head)
    const dist = Math.sqrt(v2) * t;
    if (this.world?.cast(s.m.position, _dir.copy(s.v).normalize(), dist)) return -1;   // a wall takes it first
    return t;
  }

  update(dt) {
    let n = 0;
    if (this.on && this.feet && this.shots.length) {
      const cam = this.fx.camera, P = cam.projectionMatrix.elements, calm = juice.calm || this.fx.reducedMotion.matches;
      cam.updateMatrixWorld();   // (the camera just moved; the renderer would only do this at the draw)
      const pad = this.inset + this.size / 2, hw = this.w / 2 - pad, hh = this.h / 2 - pad;   // its outer edge `inset` px in
      for (let i = this.shots.length - 1; i >= 0; i--) {
        const c = this.shots[i], s = c.s;
        if (s.done || s.m.userData.orb !== c.O || !c.O.o.alive) { this.shots.splice(i, 1); continue; }   // gone (or its orb freed and reused)
        _view.copy(s.m.position).applyMatrix4(cam.matrixWorldInverse);
        let dx = _view.x * P[0], dy = _view.y * P[5];
        const front = _view.z < 0, nx = dx / -_view.z, ny = dy / -_view.z;
        const onScreen = front && Math.abs(nx) <= 1 && Math.abs(ny) <= 1;
        const t = onScreen || n >= this.max ? -1 : this.arrival(s);
        if (t < 0) { c.a = 0; continue; }
        if (!front) dy = -Math.abs(dy) - Math.abs(dx) * 0.5 - 1e-6;          // behind the lens: the lower edges, straight behind the bottom
        const px = dx * this.w / 2, py = -dy * this.h / 2;                  // screen pixels, y down
        const f = Math.min(hw / (Math.abs(px) || 1e-6), hh / (Math.abs(py) || 1e-6));
        c.x = this.w / 2 + px * f; c.y = this.h / 2 + py * f;
        c.angle = Math.atan2(px, -py);                                       // the arc's middle faces the edge, toward the Shot
        c.k = Math.max(0, Math.min(1, 1 - t / this.window));
        c.a = Math.min(1, c.a + dt / this.fadeIn);
        this.draw(n++, c, calm);
      }
    }
    this.hideFrom(n);
  }

  // the n-th pooled arc shows cue c: opacity and size grow with c.k; calm: only opacity
  draw(n, c, calm) {
    let p = this.pool[n];
    if (!p) {
      const el = document.createElement('div');
      el.style.cssText = `position:absolute;left:0;top:0;width:${this.size}px;height:${this.size}px;margin:${-this.size / 2}px 0 0 ${-this.size / 2}px;border-radius:50%;border:${this.width}px solid transparent;box-sizing:border-box;will-change:transform,opacity`;
      el.dataset.cue = '';
      this.box.appendChild(el);
      p = this.pool[n] = { el, wrote: {} };
    }
    const scale = calm ? 1 : this.grow[0] + (this.grow[1] - this.grow[0]) * c.k;
    const opacity = (this.dim + (1 - this.dim) * c.k) * c.a;
    set(p, 'display', '');
    set(p, 'borderTopColor', c.color);
    set(p, 'filter', `drop-shadow(0 0 2px ${this.rim}) drop-shadow(0 0 5px ${c.color})`);   // a dark rim so it reads on any floor, and its colour's glow (fixed: per frame only transform and opacity move)
    set(p, 'transform', `translate(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px) rotate(${c.angle.toFixed(3)}rad) scale(${scale.toFixed(3)})`);
    set(p, 'opacity', opacity.toFixed(3));
    p.cue = c;
  }
  hideFrom(n) { for (let i = n; i < this.pool.length; i++) { set(this.pool[i], 'display', 'none'); this.pool[i].cue = null; } }
  // the cues on screen now (stories): where, which way, how bright, whose colour
  shown() { return this.pool.filter((p) => p.cue).map(({ cue: c, el }) => ({ x: c.x, y: c.y, angle: c.angle, k: c.k, color: c.color, opacity: +el.style.opacity, transform: el.style.transform, shot: c.s })); }
}
// write a style only when it changed (a phone pays for every write)
function set(p, prop, value) { if (p.wrote[prop] !== value) p.el.style[prop] = p.wrote[prop] = value; }
