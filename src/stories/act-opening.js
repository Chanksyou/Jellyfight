// Stories: how each act of the new world opens (src/act-opening.js). The jungle's own opening is jungle/the-elderbell-lets-the-jelly-go. Shared helpers are in ./kit.js; src/stories.js imports this file.
import * as THREE from 'three';
import { G, fresh, ok, step, story, stub } from './kit.js';
import { juice } from '../juice.js';

// The clicks and presses in here would start the page's sound, and the stories after these would keep time by it: no sound to start
const silent = () => { fresh(); for (const name of ['AudioContext', 'webkitAudioContext']) stub(window, name, undefined); };
const begin = () => { const { run, menus, GAME } = G(); menus.close(); run.start(); run.startPicked = false; GAME.step(1 / 60); };

// how each is come into: over the fall and down into the water, never into its bed; down off the root; in with the sea, on a wave
const ways = { mire: (r) => r.high > 0.2 && r.deep > -0.006 && r.wet > 5, shore: (r) => r.high > 0.3 && r.deep > -0.01, coast: (r) => r.high < 0.1 && r.wave > 5 };
const opens = (world) => {
  story(`${world}/opens-with-a-flight-and-comes-in-as-it-left`, {
    about: "A run opens with the camera hovering in over the land, clear of the ground, rock and branches, and coming round without a jump to the play camera's own view, in 5 seconds at most. The jelly comes in meanwhile the way it left the land before, to where the run starts: over the edge with the river, into the shallows and up again, never into the ground (the bog), down a great root that stands nowhere the jelly can go in play (the shore), on a wave that draws back (the coast); in no jump, and in view from the turn of the camera on. The night's clock and everything else wait, and the HUD is hidden. A key or a touch hurries it, and is no hop after it. The opening pick comes after it, once, and a second tap to hurry it takes no card. The pause menu holds it, and so does Change your look, with the HUD still hidden.",
    [world]: true,
    setup() { silent(); },
    play() {
      const { run, player, menus, hud, APT, mainMenu } = G(), J = APT.jungle, O = J.opening, C = APT.camera, P = player.position, S = run.stage.start, was = new THREE.Vector3(), look = new THREE.Vector3(), looked = new THREE.Vector3();
      const branches = []; J.root.traverse((o) => { if (o.userData.branches) branches.push(o.geometry.attributes.position.array); });
      const once = (hurry) => {
        begin(); const first = O.on && !menus.open;
        const clock = run.t; let n = 0, early = false, jump = 0, turn = 0, low = 9, near = 9, hidden = true, came = 0, high = -9, deep = 9, leap = 0, lost = 0, wave = 0, wet = 0, x = P.x, y = P.y, z = P.z; const from = Math.hypot(P.x - S[0], P.z - S[2]), at = new THREE.Vector3();
        const far = Math.hypot(C.position.x - S[0], C.position.z - S[2]); was.copy(C.position); C.getWorldDirection(looked);
        const seen = () => {
          jump = Math.max(jump, C.position.distanceTo(was)); was.copy(C.position); C.getWorldDirection(look); turn = Math.max(turn, look.angleTo(looked)); looked.copy(look);
          low = Math.min(low, C.position.y - J.land.at(C.position.x, C.position.z));
          if (n % 6 === 0) for (const p of branches) for (let i = 0; i < p.length; i += 3) near = Math.min(near, Math.hypot(p[i] - was.x, p[i + 1] - was.y, p[i + 2] - was.z));
        };
        for (; n < 400 && O.on; n++) {
          if (hurry && n === 20) { dispatchEvent(new PointerEvent('pointerdown')); G().input.jumpQueued = true; }
          step(1); seen(); if (O.on) { hidden &&= hud.el.hidden; early ||= menus.open; }
          const went = Math.hypot(P.x - x, P.y - y, P.z - z); came += went; leap = Math.max(leap, went); x = P.x; y = P.y; z = P.z; high = Math.max(high, P.y - S[1]); deep = Math.min(deep, P.y - J.land.at(P.x, P.z)); if (O.comes.sheet?.visible) wave++; if (J.land.water?.(P.x, P.z) > 0.02 && P.y < J.land.at(P.x, P.z) + J.land.water(P.x, P.z) - 0.015) wet++;
          if (!hurry && O.t > 2.4) { at.copy(P).y += 0.05; C.updateMatrixWorld(); at.project(C); if (Math.abs(at.x) > 1 || Math.abs(at.y) > 1 || at.z > 1) lost++; }
        }
        let hop = 0; step(1); const pick = first && !early && menus.open && !O.on;
        const tap = () => { menus.modal.querySelector('.jf-card').click(); return !!menus.modal.querySelector('.jf-won'); }, stray = tap(); step(30); const takes = tap(); menus.close();
        const held = run.t - clock, off = Math.hypot(P.x - S[0], P.z - S[2]); step(20, () => { n++; seen(); early ||= O.on || menus.open; hop = Math.max(hop, P.y - J.land.at(P.x, P.z)); });
        return { pick, stray, takes, once: !early, far, took: (n - 20) / 60, jump, turn, low, near, hidden, from, came, high, deep, leap, lost, wave, wet, hop, held, off, shown: !hud.el.hidden, goes: run.t - clock > 0.25, flew: !!O.flight.way };
      };
      const slow = once(false), fast = once(true);
      begin(); menus.close(); step(60);
      const cover = mainMenu.overlay, t0 = O.t; cover.hidden = false; step(20); dispatchEvent(new PointerEvent('pointerdown')); step(20);
      const paused = O.on && O.t === t0 && !O.hurried; 
      cover.querySelector('[data-act="creator"]').click(); step(20); const look2 = O.on && O.t === t0 && hud.el.hidden; document.querySelector('[data-act="cancel"]').click(); step(5); const still = O.on && O.t === t0 && hud.el.hidden; cover.hidden = true; for (let i = 0; i < 300 && O.on; i++) step(1);
      let bars = 0; if (world === 'shore') J.root.traverse((o) => { if (o.material?.name !== 'the deep root') return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), c = p.getZ(i); if (Math.max(Math.abs(a), Math.abs(c)) < 3.57 && Math.abs(a) + Math.abs(c) > 6.2 && p.getY(i) > J.land.at(a, c) + 0.01) bars++; } });
      const good = (r) => r.pick && !r.stray && r.takes && r.once && r.flew && r.far > 2 && r.low > 0.1 && r.near > 0.05 && r.hidden && ways[world](r) && r.from > 0.6 && r.came > r.from && !r.lost && r.hop < 0.03 && r.held < 0.02 && r.off < 0.03 && r.shown && r.goes;
      return ok(!bars && good(slow) && good(fast) && slow.took > 4.8 && slow.took < 5.1 && slow.jump < 0.05 && slow.turn < 0.08 && slow.leap < 0.04 && fast.took < 1.5 && paused && look2 && still && !O.on && !hud.el.hidden, { slow, fast, bars, paused, look2, still });
    },
  });
  story(`${world}/reduce-effects-opens-without-the-flight`, {
    about: "With Reduce effects on the view is the play camera's from the first, and only the jelly walks in. So it is where nothing the camera could take is clear of the land.",
    [world]: true,
    setup() { silent(); },
    play() {
      const { player, menus, APT } = G(), O = APT.jungle.opening, C = APT.camera, P = player.position;
      const far = () => { begin(); menus.close(); let most = 0, n = 0; for (; n < 400 && O.on; n++) { step(1); most = Math.max(most, C.position.distanceTo(P)); } return { most, secs: n / 60 }; };
      stub(juice, 'calm', true); const calm = far(); stub(juice, 'calm', false);
      stub(O.flight, 'ways', O.flight.ways.map((w) => ({ ...w, from: w.from.clone().setY(-3) }))); const shut = far();
      return ok(calm.most < 1.1 && calm.secs < 1.5 && shut.most < 1.1 && O.flight.way === null, { calm, shut });
    },
  });
};
['mire', 'shore', 'coast'].forEach(opens);
