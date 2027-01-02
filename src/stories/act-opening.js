// Stories: how each act of the new world opens (src/act-opening.js). The jungle's own opening is jungle/the-elderbell-lets-the-jelly-go. Shared helpers are in ./kit.js; src/stories.js imports this file.
import * as THREE from 'three';
import { G, fresh, ok, step, story, stub } from './kit.js';
import { juice } from '../juice.js';

// The clicks and presses in here would start the page's sound, and the stories after these would keep time by it: no sound to start
const silent = () => { fresh(); for (const name of ['AudioContext', 'webkitAudioContext']) stub(window, name, undefined); };
const begin = () => { const { run, menus, GAME } = G(); menus.close(); run.start(); run.startPicked = false; GAME.step(1 / 60); };

const opens = (world) => {
  story(`${world}/opens-with-a-flight-and-a-walk-in`, {
    about: "A run opens with the camera hovering in over the land, clear of the ground, rock and branches, and coming round without a jump to the play camera's own view, in 5 seconds at most. The jelly walks in from the edge meanwhile, for the last second or so, to where the run starts. The night's clock and everything else wait, and the HUD is hidden. A key or a touch hurries it, and is no hop after it. The opening pick comes after it, once, and a second tap to hurry it takes no card. The pause menu holds it, and so does Change your look, with the HUD still hidden.",
    [world]: true,
    setup() { silent(); },
    play() {
      const { run, player, menus, hud, APT, mainMenu } = G(), J = APT.jungle, O = J.opening, C = APT.camera, P = player.position, S = run.stage.start, was = new THREE.Vector3(), look = new THREE.Vector3(), looked = new THREE.Vector3();
      const branches = []; J.root.traverse((o) => { if (o.userData.branches) branches.push(o.geometry.attributes.position.array); });
      const once = (hurry) => {
        begin(); const first = O.on && !menus.open;
        const clock = run.t; let n = 0, early = false, jump = 0, turn = 0, low = 9, near = 9, hidden = true, walked = 0, sunk = 0, x = P.x, z = P.z;
        const far = Math.hypot(C.position.x - S[0], C.position.z - S[2]); was.copy(C.position); C.getWorldDirection(looked);
        const seen = () => {
          jump = Math.max(jump, C.position.distanceTo(was)); was.copy(C.position); C.getWorldDirection(look); turn = Math.max(turn, look.angleTo(looked)); looked.copy(look);
          low = Math.min(low, C.position.y - J.land.at(C.position.x, C.position.z));
          if (n % 6 === 0) for (const p of branches) for (let i = 0; i < p.length; i += 3) near = Math.min(near, Math.hypot(p[i] - was.x, p[i + 1] - was.y, p[i + 2] - was.z));
        };
        for (; n < 400 && O.on; n++) {
          if (hurry && n === 20) { dispatchEvent(new PointerEvent('pointerdown')); G().input.jumpQueued = true; }
          step(1); seen(); if (O.on) { hidden &&= hud.el.hidden; early ||= menus.open; }
          walked += (P.x - x) * -S[0] / Math.hypot(S[0], S[2]) + (P.z - z) * -S[2] / Math.hypot(S[0], S[2]); x = P.x; z = P.z; sunk = Math.max(sunk, Math.abs(P.y - J.land.at(P.x, P.z)));
        }
        let hop = 0; step(1); const pick = first && !early && menus.open && !O.on;
        const tap = () => { menus.modal.querySelector('.jf-card').click(); return !!menus.modal.querySelector('.jf-won'); }, stray = tap(); step(30); const takes = tap(); menus.close();
        const held = run.t - clock, off = Math.hypot(P.x - S[0], P.z - S[2]); step(20, () => { n++; seen(); early ||= O.on || menus.open; hop = Math.max(hop, P.y - J.land.at(P.x, P.z)); });
        return { pick, stray, takes, once: !early, far, took: (n - 20) / 60, jump, turn, low, near, hidden, walked, sunk, hop, held, off, shown: !hud.el.hidden, goes: run.t - clock > 0.25, flew: !!O.flight.way };
      };
      const slow = once(false), fast = once(true);
      begin(); menus.close(); step(60);
      const cover = mainMenu.overlay, t0 = O.t; cover.hidden = false; step(20); dispatchEvent(new PointerEvent('pointerdown')); step(20);
      const paused = O.on && O.t === t0 && !O.hurried; 
      cover.querySelector('[data-act="creator"]').click(); step(20); const look2 = O.on && O.t === t0 && hud.el.hidden; document.querySelector('[data-act="cancel"]').click(); step(5); const still = O.on && O.t === t0 && hud.el.hidden; cover.hidden = true; for (let i = 0; i < 300 && O.on; i++) step(1);
      const good = (r) => r.pick && !r.stray && r.takes && r.once && r.flew && r.far > 2 && r.low > 0.1 && r.near > 0.05 && r.hidden && r.walked > 0.4 && r.walked < 0.7 && r.sunk < 0.03 && r.hop < 0.03 && r.held < 0.02 && r.off < 0.03 && r.shown && r.goes;
      return ok(good(slow) && good(fast) && slow.took > 4.8 && slow.took < 5.1 && slow.jump < 0.05 && slow.turn < 0.08 && fast.took < 1.5 && paused && look2 && still && !O.on && !hud.el.hidden, { slow, fast, paused, look2, still });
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
