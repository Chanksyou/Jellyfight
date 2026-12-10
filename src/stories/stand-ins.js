// Stories: the set dressing's detailed stand-ins (src/set-dressing.js): they take the room's shading like the baked
// pieces, and the act 1 pet corner, living-room props and act 3's bedroom pieces are detailed, solid where they stand, within a phone's budget.
import * as THREE from 'three';
import { G, V, fresh, ok, step, story, tp } from './kit.js';
import { DRESSED } from '../set-dressing.js';

const standIns = () => G().APT.scene.children.filter((o) => DRESSED.includes(o.name));
const tris = (o) => { let n = 0, draws = 0; o.traverse((m) => { if (m.isMesh) { draws++; n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; } }); return { n, draws }; };

story('dressing/stand-ins-take-the-room-shading', {
  about: 'Every detailed stand-in (the TV, the candles, the nightstand...) is shaded like the furniture round it: baked corner shadows, baked light, fine grain and mist. The TV screen keeps its own screensaver shader.',
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
    let patch = null;
    app.traverse((m) => { if (!patch && m.isMesh && m.material.isMeshStandardMaterial && m.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) patch = m.material.onBeforeCompile; });
    const missed = [], own = [];
    for (const g of standIns()) g.traverse((m) => {
      if (!m.isMesh || !m.material.isMeshStandardMaterial) return;
      if (m.material.userData.ownShader) own.push(m.name);
      else if (m.material.onBeforeCompile !== patch) missed.push(g.name);
    });
    return ok(!!patch && standIns().length > 0 && missed.length === 0 && own.includes('TV screen'), { standIns: standIns().length, missed, own });
  },
});

story('dressing/bedroom-pieces-are-detailed', {
  about: "Act 3's changing dresser, vanity chair and diaper pail corner are detailed stand-ins in place of the baked boxes, each at most 3,000 triangles in 2 draws; the jelly can stand on the changing pad; the black bag by the pail is gone.",
  act: 3,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, run } = G(), app = APT.root.getObjectByName('Apartment') || APT.root, out = {};
    let good = true;
    for (const name of ['Dresser_and_changing_station', 'Vanity_chair', 'Diaper_pail']) {
      const baked = app.children.find((o) => o.name === name), made = standIns().find((o) => o.name === name);
      const t = made ? tris(made) : { n: 0, draws: 0 };
      out[name] = t;
      good &&= !!baked && !baked.visible && !!made && t.n > 0 && t.n <= 3000 && t.draws <= 2;
    }
    const pad = run.world.cast(V(-0.59, 1.4, 8.37), V(0, -1, 0), 1)?.point.y ?? -1;   // the middle of the changing pad
    const bag = run.world.cast(V(0.49, 0.5, 8.31), V(0, -1, 0), 1)?.point.y ?? -1;    // where the bag stood: the floor now
    out.pad = +pad.toFixed(3); out.bag = +bag.toFixed(3);
    return ok(good && pad > 1.12 && pad < 1.16 && bag < 0.01, out);
  },
});

story('dressing/pet-corner-is-detailed', {
  about: "Act 1's pet corner (mat, feeder, fountain, kibble bowl) is a detailed stand-in in place of the baked boxes, at most 3,000 triangles in 3 draws (the fountain's running water is its own), and the jelly can stand on the feeder's lid.",
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, run } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
    const baked = app.children.find((o) => o.name === 'Pet_corner'), made = standIns().find((o) => o.name === 'Pet_corner');
    const t = made ? tris(made) : { n: 0, draws: 0 };
    const box = baked ? new THREE.Box3().setFromObject(baked, true) : null;
    if (box) { tp(box.min.x + 0.2, 0.05, box.min.z - 0.15); step(2); }   // the world checks what's near the jelly
    const lid = box ? run.world.cast(V(box.min.x + 0.4, 1, box.min.z + 0.15), V(0, -1, 0), 2)?.point.y ?? -1 : -1;   // the feeder's middle
    return ok(!!baked && !baked.visible && !!made && t.n > 0 && t.n <= 3000 && t.draws <= 3 && lid > 0.15, { ...t, lid: +lid.toFixed(3), bakedShown: !!baked?.visible });
  },
});

story('dressing/living-room-props-are-detailed', {
  about: "Act 1's coffee-table book stack, the board books on the shelf, the folded stroller and the hall's cubby bench are detailed stand-ins (books with covers, spines and page blocks; a stroller with wheels and frame; a walnut bench with a door and a basket), each within a small piece's budget (1,200 triangles, the bench 3,000) in one draw, plus the bench's own vase and ball, which stay on it and solid.",
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, run } = G(), app = APT.root.getObjectByName('Apartment') || APT.root, out = {};
    let good = true;
    for (const [name, cap] of [['Book_stack', 1200], ['Board_books', 3000], ['Stroller', 1200], ['Cubby_bench', 3000]]) {
      const baked = app.children.find((o) => o.name === name), made = standIns().find((o) => o.name === name);
      const own = made?.children.find((m) => m.isMesh && m.material.vertexColors), t = own ? tris(own) : { n: 0, draws: 0 };
      out[name] = t.n;
      const shown = []; baked?.traverse((m) => { if (m.isMesh && m.visible && m.parent.visible) shown.push(m); });
      good &&= !!baked && (name === 'Cubby_bench' || !shown.length) && !!own && t.n > 0 && t.n <= cap;
    }
    // the bench's vase and ball stay the baked piece's own (the light bake finds them there), the rest of it hidden
    const benchBaked = app.children.find((o) => o.name === 'Cubby_bench'), kept = benchBaked ? benchBaked.children.filter((m) => m.isMesh && m.visible) : [];
    const ball = kept.find((m) => m.material.map);
    let onTop = -1;
    if (ball) {
      const c = new THREE.Box3().setFromObject(ball).getCenter(new THREE.Vector3());
      tp(c.x - 0.3, 0.05, c.z); step(2);   // the world checks what's near the jelly
      onTop = run.world.cast(V(c.x, 1, c.z), V(0, -1, 0), 2)?.point.y ?? -1;
    }
    out.kept = kept.length; out.ballTop = +onTop.toFixed(3);
    return ok(good && kept.length === 2 && onTop > 0.5, out);
  },
});

story('dressing/desk-corner-is-detailed', {
  about: "Act 1's desk corner is built after Chan's own: the task chair (a Steelcase Leap), the PC tower, the headphones on their stand, the monitor's V-leg stand and the keyboard corner (leather mat, keyboard, mouse, Snowball mic) are detailed stand-ins, each at most 3,000 triangles in 2 draws. The monitor keeps its own screen, the jelly can stand on the chair's seat, and act 4's Headphones Elite hides the stand-in pair while it is out.",
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, run } = G(), app = APT.root.getObjectByName('Apartment') || APT.root, out = {};
    let good = true;
    for (const name of ['Task_chair', 'PC_tower', 'Headphones', 'Ultrawide_monitor', 'Keyboard_and_mouse']) {
      const baked = app.children.find((o) => o.name === name), made = standIns().find((o) => o.name === name);
      const t = made ? tris(made) : { n: 0, draws: 0 };
      out[name] = t;
      good &&= !!baked && !!made && baked.userData.standIn === made && t.n > 0 && t.n <= 3000 && t.draws <= 2 && (name === 'Ultrawide_monitor' || !baked.visible);
    }
    // the monitor: its screen still shows (the baked one), its old steel base doesn't
    const mon = app.children.find((o) => o.name === 'Ultrawide_monitor'), shown = mon ? mon.children.filter((m) => m.isMesh && m.visible) : [];
    out.screen = shown.some((m) => m.material.isMeshBasicMaterial && m.material.map && m.geometry.attributes.position.count > 20);
    out.monitorParts = shown.length;
    // the chair's seat holds the jelly up at sitting height (its back half: the front tucks under the desk)
    const chair = standIns().find((o) => o.name === 'Task_chair'), at = chair?.position;
    let seat = -1;
    if (at) { tp(at.x + 0.45, 0.05, at.z); step(2); seat = run.world.cast(V(at.x + 0.1, 1, at.z), V(0, -1, 0), 2)?.point.y ?? -1; }   // the world checks what's near the jelly
    out.seat = +seat.toFixed(3);
    return ok(good && out.screen && out.monitorParts === 3 && seat > 0.42 && seat < 0.5, out);
  },
});

story('dressing/bathroom-sterilizer-is-detailed', {
  about: "Act 2's bottle sterilizer is a detailed stand-in (a base with its dial and buttons, three bottles in a frosted chamber, a see-through lid with a handle) in place of the baked box, under 3,000 triangles in 2 draws; the stray ring and washcloth blobs beside it are gone and not solid.",
  act: 2,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
    const baked = app.children.find((o) => o.name === 'Bottle_sterilizer'), made = standIns().find((o) => o.name === 'Bottle_sterilizer');
    const t = made ? tris(made) : { n: 0, draws: 0 };
    const strays = ['Gold_ring', 'Washcloths'].map((n) => app.children.find((o) => o.name === n));
    const cleared = strays.every((o) => o && !o.visible && (() => { let solid = false; o.traverse((m) => { if (m.isMesh && !m.userData.noCollide) solid = true; }); return !solid; })());
    return ok(!!baked && !baked.visible && !!made && t.n > 0 && t.n <= 3000 && t.draws <= 2 && cleared, { ...t, cleared });
  },
});

story('dressing/nursery-humidifier-is-detailed', {
  about: "Act 3's humidifier is a detailed stand-in (a base with a lit dial, a see-through tank with its water, a shoulder up to the mist cap) in 2 draws under 1,200 triangles; only the baked body is hidden, so its cap and the jars beside it stay.",
  act: 3,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
    const baked = app.children.find((o) => o.name === 'Humidifier'), made = standIns().find((o) => o.name === 'Humidifier');
    const t = made ? tris(made) : { n: 0, draws: 0 }, shown = baked ? baked.children.filter((m) => m.isMesh && m.visible).length : -1;
    return ok(!!made && t.n > 0 && t.n <= 1200 && t.draws <= 2 && baked.visible && shown === 1, { ...t, shown });
  },
});

story('dressing/desk-corner-is-detailed-in-act-4', {
  about: "Act 4 shares act 1's desk corner, so it gets the same detailed stand-ins: the Leap task chair, the PC tower, the headphones, the monitor's V-leg stand and the keyboard corner are built and their baked pieces hidden (the monitor keeps its screen).",
  act: 4,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), app = APT.root.getObjectByName('Apartment') || APT.root, out = {};
    let good = true;
    for (const name of ['Task_chair', 'PC_tower', 'Headphones', 'Ultrawide_monitor', 'Keyboard_and_mouse']) {
      const baked = app.children.find((o) => o.name === name), made = standIns().find((o) => o.name === name);
      out[name] = !!made && (name === 'Ultrawide_monitor' || !baked?.visible);
      good &&= !!baked && out[name];
    }
    return ok(good, out);
  },
});

story('dressing/living-room-clutter-is-detailed', {
  about: "Chan's living-room fixes: the coffee table keeps its glass top, card and pen with an espresso V-legged base and sling shelf (its glass shelf, old frame and stray balls give way); the play gym keeps its mat and arches, its flat slab and eggs give way to a hanging elephant, lion, giraffe and leaf card; the media console's stray shelf blocks become game cases and a remote; the game console, lighter cup and toilet paper roll are detailed (small props, under 1,200 triangles). Each under 3,000 triangles in at most 2 draws, hidden parts not solid.",
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
    const out = {}, bad = [];
    const solidHidden = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh && !m.visible && !m.userData.noCollide) n++; }); return n; };
    const shown = (o) => o.children.filter((m) => m.isMesh && m.visible).map((m) => m.name.split('_').pop()).join('');
    const want = { Glass_coffee_table: '134', Baby_play_gym: '134', Media_console: '467', Game_console: '3' };
    for (const name of ['Glass_coffee_table', 'Baby_play_gym', 'Media_console', 'Game_console', 'Lighter_holder', 'Shell_116']) {
      const made = standIns().find((o) => o.name === name), t = made ? tris(made) : { n: 0, draws: 0 };
      const baked = name === 'Shell_116' ? app.getObjectByName(name) : app.children.find((o) => o.name === name);
      out[name] = { ...t, shown: baked && want[name] ? shown(baked) : baked?.visible };
      const cap = ['Game_console', 'Lighter_holder', 'Shell_116'].includes(name) ? 1200 : 3000;   // small props
      if (!made || !baked || !(t.n > 0 && t.n <= cap && t.draws <= 2) || solidHidden(baked)) bad.push(name);
      if (want[name] && shown(baked) !== want[name]) bad.push(name + ' parts');
      if (!want[name] && baked.visible) bad.push(name + ' shows');
    }
    return ok(!bad.length, { bad, ...out });
  },
});

story('dressing/bathroom-wall-art-and-towels', {
  about: "Act 2's bathroom wall, after Chan's photo: the flat baked poster becomes a black-framed poster with a white mat beside a print in a clear acrylic float frame on steel standoffs, and the towel bar's flat slab becomes a black and a charcoal towel folded over a steel bar; at most 4 draws and 3,000 triangles each.",
  act: 2,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), app = APT.root.getObjectByName('Apartment') || APT.root, out = {}, bad = [];
    for (const name of ['Anime_poster', 'Towel_bar']) {
      const made = standIns().find((o) => o.name === name), baked = app.children.find((o) => o.name === name), t = made ? tris(made) : { n: 0, draws: 0 };
      out[name] = t;
      if (!made || !baked || baked.visible || !(t.n > 0 && t.n <= 3000 && t.draws <= 4)) bad.push(name);
    }
    const art = standIns().find((o) => o.name === 'Anime_poster');
    const mapped = art ? art.children.filter((m) => m.material.map).length : 0;
    return ok(!bad.length && mapped === 1, { bad, mapped, ...out });
  },
});

story('dressing/pet-fountain-runs-act-4', {
  about: "Act 4 keeps act 1's pet corner, so its fountain is there too: the stand-in carries one see-through water mesh with its own running-water shader.",
  act: 4,
  setup() { fresh({ elites: false }); },
  play() {
    const made = standIns().find((o) => o.name === 'Pet_corner');
    const water = made ? made.children.filter((m) => m.isMesh && m.material.transparent && m.material.userData.ownShader) : [];
    return ok(!!made && water.length === 1, { made: !!made, water: water.length });
  },
});

// Chan's photo of the coffee table: V legs at each end, a wooden sling shelf the books sit on, a green glass edge
for (const act of [1, 4]) story(`dressing/coffee-table-matches-photo${act === 4 ? '-in-act-4' : ''}`, {
  about: `Act ${act}'s coffee table is the one in Chan's photo: a glass top with a thin green edge band over an espresso base (a V of legs at each end, a rail each side) and a wooden sling shelf at the old glass shelf's height. It is at most 3,000 triangles in 2 draws, the book stack sits on the shelf (the jelly can stand on the books, the shelf and the glass top), and the old glass shelf and frame are hidden and not solid.`,
  act,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, run } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
    const baked = app.children.find((o) => o.name === 'Glass_coffee_table'), made = standIns().find((o) => o.name === 'Glass_coffee_table');
    const books = standIns().find((o) => o.name === 'Book_stack');
    const t = made ? tris(made) : { n: 0, draws: 0 };
    tp(1.6, 0.05, 2.3); step(2);   // the world checks what's near the jelly
    const at = (x, y, z) => run.world.cast(V(x, y, z), V(0, -1, 0), 2)?.point.y ?? -1;
    const glass = at(1.6, 1, 2.4), shelf = at(1.5, 0.4, 2.65), stack = at(2.0, 0.4, 2.4);   // down onto the glass; down from under it onto the shelf and onto the books
    const solidHidden = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh && !m.visible && !m.userData.noCollide) n++; }); return n; };
    const shown = baked ? baked.children.filter((m) => m.isMesh && m.visible).map((m) => m.name.split('_').pop()).join('') : '';
    return ok(!!baked && !!made && !!books && t.n > 0 && t.n <= 3000 && t.draws <= 2 && shown === '134' && !solidHidden(baked)
      && Math.abs(glass - 0.46) < 0.01 && Math.abs(shelf - 0.168) < 0.01 && stack > 0.25,
    { ...t, shown, glass: +glass.toFixed(3), shelf: +shelf.toFixed(3), stack: +stack.toFixed(3) });
  },
});
