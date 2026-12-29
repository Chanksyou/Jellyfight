// The little light left above still water. One transparent layer, only while the run is over.
import { deaths } from './deaths.js';
import { sfx } from './sfx.js';

const step = (a, b, t) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
const tau = 2 * Math.PI;

export class LastPulse {
  constructor(run, calm) {
    const memory = deaths();
    this.count = memory.n + 1;
    this.duration = calm ? .35 : this.count === 1 ? 3 : 1.5;
    this.calm = calm;
    this.run = run;
    this.past = memory.last.slice(0, this.count >= 10 ? 4 : this.count >= 5 ? 3 : 0);
    this.ghosts = [];
    this.expression = [];
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:26;pointer-events:none';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    document.body.append(this.canvas);
    this.events = new AbortController();
    this.beat = 0;
  }

  play(done) {
    const signal = this.events.signal;
    const finish = () => {
      if (signal.aborted) return;
      this.events.abort();
      clearTimeout(this.timer);
      this.settled = true;
      try { this.run.driedOut.frame(0); } finally { done(); }
    };
    this.timer = setTimeout(finish, this.duration * 1000);
    window.addEventListener('pagehide', finish, { capture: true, signal });
    const skip = (e) => {
      if (e.type === 'keydown' && (e.code !== 'Space' || e.repeat)) return;
      e.preventDefault(); e.stopImmediatePropagation(); finish();
    };
    for (const event of ['click', 'keydown']) window.addEventListener(event, skip, { capture: true, signal });
    if (!this.calm) sfx.lightPulse(0);
  }

  retry(go) {
    if (this.calm) return go();
    this.rebirth = performance.now();
    sfx.lightPulse(3);
    this.timer = setTimeout(go, 600);
  }

  remove() {
    this.events.abort();
    clearTimeout(this.timer);
    this.canvas.remove();
  }

  frame(D) {
    const w = innerWidth, h = innerHeight, wide = w > h, unit = Math.min(w, h);
    const back = this.rebirth ? step(0, 600, performance.now() - this.rebirth) : 0;
    const t = this.calm || this.settled ? 3 : Math.min(3, D.t * 3 / this.duration);
    const time = this.calm ? 0 : D.t;
    if (t < 3 && this.beat < 3 && t >= [.52, 1.04, 1.65][this.beat]) sfx.lightPulse(++this.beat);
    const rise = step(1.28, 2.48, t), drift = step(1.55, 2.92, t) * (1 - back);
    const pulse = this.calm ? 0 : Math.exp(-(((t - .52) * 9) ** 2)) + .58 * Math.exp(-(((t - 1.04) * 10) ** 2));
    const gone = step(1.1, 2.04, t) * (1 - back);
    const x = .5 - (wide ? .213 : 0) * drift, y = .66 - (wide ? .015 : .36) * drift;
    const d = D.h * (3.25 - .95 * step(.12, 1.9, t)) * Math.max(1, h / w * .76);
    const J = D.jelly, P = D.at;
    J.position.copy(P);
    J.rotation.set(.06 + .2 * gone, .25 + gone * .3, -.15 * gone);
    const closed = step(.19, .62, t) * (1 - back);
    for (const [part, height] of this.expression) part.scale.y = height * (1 - .91 * closed);
    const scale = 1 - .95 * gone ** 3;
    J.scale.setScalar(scale);
    J.visible = gone < 1;
    D.body.scale.set(1 + .11 * pulse, 1 - .18 * pulse - .13 * gone, 1 + .11 * pulse);
    D.camera.position.set(P.x, P.y + d * .18, P.z + d);
    D.camera.lookAt(P);
    D.camera.setViewOffset(w, h, (.5 - x) * w, (.5 - y) * h, w, h);
    D.run.gfx.focus = d;
    D.land.material.uniforms.bellAt.value.set(wide ? .133 : .15, .21, (this.count >= 20 ? .222 : .145) * Math.min(1, w / h * 1.25));
    const flash = this.calm ? 0 : 1 - step(.04, .21, t);
    if (this.ctx && (!this.calm || !this.painted || this.w !== w || this.h !== h)) {
      this.draw(w, h, unit, x * w, y * h, time, rise, gone, back, flash, pulse);
      this.w = w; this.h = h;
      this.painted = this.ghosts.length === this.past.length && this.ghosts.every((g) => g.ready);
    }
    return { gone, flash, pulse };
  }

  draw(w, h, u, x, y, time, rise, gone, back, flash, pulse) {
    const c = this.ctx, ratio = Math.min(1.5, 1440 / w);
    if (this.canvas.width !== Math.round(w * ratio) || this.canvas.height !== Math.round(h * ratio)) {
      this.canvas.width = Math.round(w * ratio); this.canvas.height = Math.round(h * ratio);
    }
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    const py = y - u * (.15 + .12 * rise + .009 * Math.sin(time * 1.6));
    const glow = (cx, cy, r, color, opacity) => {
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, color); g.addColorStop(1, 'transparent');
      c.globalAlpha = opacity; c.fillStyle = g; c.fillRect(cx - r, cy - r, r * 2, r * 2);
    };
    const night = c.createRadialGradient(x, py, 0, x, py, u * .79);
    night.addColorStop(0, '#03122a18'); night.addColorStop(.52, '#040e2859'); night.addColorStop(1, '#020616ba');
    c.fillStyle = night; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'lighter';
    if (gone === 1 && this.ghosts.length < this.past.length) {
      const image = new Image(), past = this.past[this.ghosts.length];
      const ghost = { ready: false, portrait: null };
      this.ghosts.push(ghost);
      // Portraits include a square backdrop. Dissolve the edges and trailing arms into the water once.
      image.onload = () => {
        const tile = document.createElement('canvas');
        tile.width = tile.height = 160;
        const ink = tile.getContext('2d');
        if (ink) {
          ink.drawImage(image, 0, 0, 160, 160);
          const mist = ink.createRadialGradient(80, 73, 18, 80, 73, 73);
          mist.addColorStop(0, '#fff'); mist.addColorStop(1, 'transparent');
          ink.globalCompositeOperation = 'destination-in';
          ink.fillStyle = mist; ink.fillRect(0, 0, 160, 160);
          ghost.portrait = tile;
        }
        ghost.ready = true;
      };
      image.onerror = () => { ghost.ready = true; };
      try {
        const src = past.look && this.run.jellyFace?.(past.look);
        if (src) image.src = src; else ghost.ready = true;
      } catch { ghost.ready = true; }
    }
    this.ghosts.forEach(({ portrait }, i) => {
      if (!portrait) return;
      const size = u * (.115 + .034 * (i % 2));
      c.globalAlpha = gone * (this.count >= 10 ? .34 : .15);
      const ax = x + [-.29, .06, -.14, .2][i] * u, ay = h * [.68, .73, .58, .65][i] + Math.sin(time + i) * u * .01;
      for (let k = 0; k < 20; k++) {
        const wave = Math.sin(k * .57 + time * 1.3 + i) * size * .018;
        c.drawImage(portrait, 0, k * 8, 160, 8, ax + wave, ay + k * size / 20, size, size / 20 + .35);
      }
    });
    glow(x, py, .34 * u, '#a4eeff', .65 * flash + .19 * pulse + .19 * rise);
    if (this.count >= 2) glow(x - u*.136, h*.55, u*.024, '#8ad9ff', .63 * gone);
    if (rise > 0) {
      const r = u * (.026 + .003 * Math.sin(time * 2) + .018 * back) * rise;
      glow(x, py, r * 4.4, '#58dffa', .4);
      glow(x, py, r * 1.7, '#ddfbff', .64);
      c.globalCompositeOperation = 'source-over';
      const pearl = c.createRadialGradient(x - .32*r, py - .42*r, .02*r, x, py, r);
      for (const [p, col] of [[0,'#ffffff'], [.22,'#dcffff'], [.64,'#77d8e9'], [.86,'#739eda'], [1,'#efffff']]) pearl.addColorStop(p, col);
      c.globalAlpha = 1 - back; c.fillStyle = pearl; c.beginPath(); c.arc(x, py, r, 0, tau); c.fill();
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = '#acfafa';
      for (let i = 0; i < 40; i++) {
        const f = i / 40, width = r * (.04 + Math.sin(i * 42 + time) ** 4) * (1 + 2*f);
        const ax = x + Math.sin(i * 23 + time) * r * .46, ay = h * .51 + f * u * .19;
        c.globalAlpha = rise * (1-f) * .36; c.beginPath(); c.moveTo(ax-width, ay); c.lineTo(ax+width, ay); c.stroke();
      }
      for (let i = 0; i < 3; i++) {
        const p = (time * .24 + i/3) % 1;
        c.globalAlpha = .29 * (1-p) * rise;
        c.beginPath(); c.ellipse(x, h*.58, u*.29*p, u*.046*p, 0, 0, tau); c.stroke();
      }
    }
    const n = w < 950 ? 54 : 106;
    for (let i = 0; i < n; i++) {
      const f = (i * .618 + time * (.04 + i % 5 * .012)) % 1;
      const dx = Math.sin(i * 43 + f * 3) * (.025 + (i%9)*.029) * (.34 + gone);
      const dy = (.5 - f) * (.25 + gone * .53) + .14 * (1 - rise);
      const a = Math.sin(f * Math.PI) * (.12 + .8 * rise);
      const px = x + u * dx * (1-back), uy = py + u * dy * (1-back);
      c.globalAlpha = a; c.fillStyle = i%4 ? '#80dfe8' : '#b7a2ff';
      c.beginPath(); c.arc(px, uy, u * (.0008 + (i%5)*.00043), 0, tau); c.fill();
      if (!(i%5)) glow(px, uy, u*.013, '#86cfff', a*.44);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
}
