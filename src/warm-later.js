// The rest of the warm-up, built while the game stands still (the ?soon=1 load, main.js warmUp).
// The loading screen builds only what the title shows; this takes the shelf of stand-ins warmUp
// made for everything else (bugs, effects, Elites' attacks, the Boss, see-through furniture) and,
// a few at a time, builds each one's GPU program without waiting on it (the browser builds it off
// the page where it can), then draws each program it has not drawn yet once, into a 4 by 4 corner
// of the buffer play draws into, as uploadAll does, so its first real draw in play costs nothing.
// main.js calls tick() on frames when the game stands still (title, menus, picks, pause) and holds
// the run's first moving frame until it is done, so nothing is built during play.
import * as THREE from 'three';

const LAYER = 29;   // drawn alone on a layer nobody else uses (batch.js reserves 31, the title portrait 30)

export class WarmLater {
  // renderer, scene, camera; drawnInto(): where compile prepares for (the composer's stand-in target or the
  // screen); target(): the buffer play draws the scene into (null: the screen)
  constructor({ renderer, scene, camera, drawnInto, target }) {
    Object.assign(this, { renderer, scene, camera, drawnInto, target });
    this.queue = [];      // stand-ins not built yet
    this.building = [];   // built, waiting for the browser: { o, programs }
    this.drawing = [];    // ready, with a program never drawn: drawn once next
    this.drawn = new Set();
    this.holder = new THREE.Group();
    this.per = 4;         // how many go into one draw (grows while draws are quick)
    this.total = 0;
    this.failed = null;
  }

  get left() { return this.queue.length + this.building.length + this.drawing.length; }
  get pending() { return this.left > 0; }

  // the shelf's stand-ins (main.js shelve); the programs already built were built and drawn by the opening
  start(objects) {
    this.queue = objects.filter((o) => o.isMesh || o.isPoints || o.isLine || o.isSprite);
    this.total = this.queue.length;
    this.building = []; this.drawing = [];
    this.drawn = new Set(this.renderer.info.programs);
    this.lights = [];
    this.scene.traverse((o) => { if (o.isLight) this.lights.push(o); });
  }

  // Everything was built another way (a graphics switch rebuilds the scene and the shelf, a lost GPU
  // rebuilds everything): nothing more to do.
  stop() { this.queue = []; this.building = []; this.drawing = []; }

  // Work for about `ms`; screen: it may draw into the screen this frame (on Low, where play draws there, only
  // when the game's frame is drawn over it right after). Never throws: a failure is kept in `failed` and the rest is dropped (what's
  // left is built when first drawn, as before the warm-up existed).
  tick(ms, screen = true) {
    if (!this.pending) return;
    const until = performance.now() + ms;
    try {
      // start builds, keeping a dozen in flight so the browser's own threads stay busy
      while (this.queue.length && this.building.length < 12 && performance.now() < until) this.compile(this.queue.shift());
      // take the ready ones (a not-ready one never holds up the rest)
      for (let i = 0; i < this.building.length && performance.now() < until; ) {
        const b = this.building[i];
        if (!b.programs.every((p) => p.isReady())) { i++; continue; }
        b.programs.forEach((p) => p.getUniforms());   // where the browser can't build in the background, this is the build
        this.building.splice(i, 1);
        if (b.programs.some((p) => !this.drawn.has(p))) { this.drawing.push(b.o); b.programs.forEach((p) => this.drawn.add(p)); }
        else this.upload(b.o);
      }
      if (this.drawing.length && performance.now() < until && (screen || this.target())) this.draw(this.drawing.splice(0, this.per), until);
    } catch (e) {
      this.failed = e;
      this.stop();
    }
  }

  // one stand-in, alone, so the programs read back are its own
  compile(o) {
    const { renderer, camera } = this, parent = o.parent;
    const was = renderer.getRenderTarget(), layers = camera.layers.mask;
    try {
      camera.layers.enable(0);   // the lights the game draws with (the title may have isolated its portrait's layer)
      renderer.setRenderTarget(this.drawnInto());
      renderer.compile(o, camera, this.scene);
    } finally {
      renderer.setRenderTarget(was);
      camera.layers.mask = layers;
      if (o.parent !== parent) parent?.add(o);
    }
    const programs = new Set();
    for (const m of [].concat(o.material || [])) { const p = renderer.properties.get(m).currentProgram; if (p) programs.add(p); }
    this.building.push({ o, programs: [...programs] });
  }

  upload(o) { for (const m of [].concat(o.material || [])) for (const k in m) if (m[k]?.isTexture) this.renderer.initTexture(m[k]); }

  // One render of only these, on their own layer with every light, into a 4 by 4 corner of play's buffer
  draw(objects, until) {
    const { renderer, camera, scene, holder } = this, parents = objects.map((o) => o.parent), masks = objects.map((o) => o.layers.mask);
    const was = renderer.getRenderTarget(), layers = camera.layers.mask, target = this.target();
    const clip = target && { test: target.scissorTest, rect: target.scissor.clone() };
    const t0 = performance.now();
    objects.forEach((o) => { this.upload(o); holder.add(o); o.layers.set(LAYER); o.frustumCulled = false; });
    this.lights.forEach((l) => l.layers.enable(LAYER));
    scene.add(holder);
    try {
      camera.layers.set(LAYER);
      if (target) { target.scissorTest = true; target.scissor.set(0, 0, 4, 4); }
      else { renderer.setScissorTest(true); renderer.setScissor(0, 0, 4, 4); }
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    } finally {
      if (clip) { target.scissorTest = clip.test; target.scissor.copy(clip.rect); } else renderer.setScissorTest(false);
      renderer.setRenderTarget(was);
      camera.layers.mask = layers;
      scene.remove(holder);
      this.lights.forEach((l) => l.layers.disable(LAYER));
      objects.forEach((o, i) => { o.layers.mask = masks[i]; parents[i]?.add(o); });
    }
    const took = performance.now() - t0, left = until - t0;
    this.per = took < left / 3 ? Math.min(32, this.per * 2) : took > left ? Math.max(1, this.per >> 1) : this.per;
  }
}
