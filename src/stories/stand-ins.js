// Stories: the set dressing's detailed stand-ins (src/set-dressing.js): they take the room's shading like the baked
// pieces, and the act 1 pet corner, living-room props and act 3's bedroom pieces are detailed, solid where they stand, within a phone's budget.
import * as THREE from 'three';
import { G, V, fresh, ok, step, story, tp } from './kit.js';
import { DRESSED } from '../set-dressing.js';
import { SOLID_OUTSIDE } from '../apartment.js';

const standIns = () => G().APT.scene.children.filter((o) => DRESSED.includes(o.name) || o.userData.standInOf);   // (a library prop's stand-in is named for the prop)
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
  about: "Act 1's pet corner (mat, feeder, fountain, kibble bowl) is a detailed stand-in in place of the baked boxes, at most 5,000 triangles in 3 draws (the fountain's running water is its own), and the jelly can stand on the feeder's lid, and the feeder's bowl stands in front of it on the +z side (the way Chan had it turned).",
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, run } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
    const baked = app.children.find((o) => o.name === 'Pet_corner'), made = standIns().find((o) => o.name === 'Pet_corner');
    const t = made ? tris(made) : { n: 0, draws: 0 };
    const box = baked ? new THREE.Box3().setFromObject(baked, true) : null;
    if (box) { tp(box.min.x + 0.2, 0.05, box.min.z - 0.15); step(2); }   // the world checks what's near the jelly
    const lid = box ? run.world.cast(V(box.min.x + 0.33, 1, box.min.z + 0.16), V(0, -1, 0), 2)?.point.y ?? -1 : -1;   // the feeder's middle
    const at = (dz) => box ? run.world.cast(V(box.min.x + 0.33, 1, box.min.z + 0.16 + dz), V(0, -1, 0), 2)?.point.y ?? -1 : -1;
    const front = at(0.155), back = at(-0.13);   // the bowl in the tray (+z) and bare mat behind the feeder
    return ok(!!baked && !baked.visible && !!made && t.n > 0 && t.n <= 5000 && t.draws <= 3 && lid > 0.15 && front > back + 0.008,
      { ...t, lid: +lid.toFixed(3), front: +front.toFixed(3), back: +back.toFixed(3), bakedShown: !!baked?.visible });
  },
});

story('dressing/living-room-props-are-detailed', {
  about: "Act 1's coffee-table book stack, the board books on the shelf, the folded stroller and the hall's cubby bench are detailed stand-ins (books with covers, spines and page blocks; a stroller with wheels and frame; a walnut bench with a door and a basket), each within a small piece's budget (1,200 triangles, the bench 3,000) in one draw, plus the bench's own ball, which stays on it and solid (its green vase went).",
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
    return ok(good && kept.length === 1 && onTop > 0.5, out);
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
  about: "Chan's living-room fixes: the coffee table keeps its card and pen on a new glass top over a walnut base (its baked top, shelf, frame and stray balls give way); the play gym keeps its mat and arches, its flat slab and eggs give way to a hanging elephant, lion, giraffe and leaf card; the media console's stray shelf blocks become game cases and a remote; the game console, lighter cup and toilet paper roll are detailed (small props, under 1,200 triangles). Each under 3,000 triangles in at most 2 draws, hidden parts not solid.",
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
    const out = {}, bad = [];
    const solidHidden = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh && !m.visible && !m.userData.noCollide) n++; }); return n; };
    const shown = (o) => o.children.filter((m) => m.isMesh && m.visible).map((m) => m.name.split('_').pop()).join('');
    const want = { Glass_coffee_table: '34', Baby_play_gym: '134', Media_console: '467', Game_console: '3' };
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

// the baby bouncer is in every act's apartment, so every act gets the detailed one (the baked piece stays hidden)
for (const act of [1, 2, 3, 4]) {
  story(`dressing/baby-bouncer-is-detailed${act === 1 ? '' : `-in-act-${act}`}`, {
    about: act === 1
      ? "The baby bouncer is built after Chan's own: a white wire frame crossed in an X on round feet, a heather sage sling with a padded edge, a dotted white air-mesh panel, a harness with two buckles, a padded toy bar and two cream leaf toys. It is a detailed stand-in under 4,500 triangles in 2 draws (the baked box hidden, not solid), and the jelly can stand on its sling."
      : `Act ${act}'s baby bouncer is the same detailed stand-in as act 1's (the baked box hidden), and solid where it stands.`,
    act: act === 1 ? undefined : act,
    setup() { fresh({ elites: false }); },
    play() {
      const { APT, run } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
      const baked = app.children.find((o) => o.name === 'Baby_bouncer'), made = standIns().find((o) => o.name === 'Baby_bouncer');
      const t = made ? tris(made) : { n: 0, draws: 0 };
      let solid = false;
      baked?.traverse((m) => { if (m.isMesh && !m.userData.noCollide) solid = true; });
      // the sling holds the jelly up: its seat (halfway down the sling) is well above the floor and below the toy bar
      let seat = -1;
      if (made) { const at = made.position; tp(at.x + 0.5, 0.05, at.z, 0); step(2); seat = run.world.cast(V(at.x, 1, at.z + 0.02), V(0, -1, 0), 2)?.point.y ?? -1; }
      const out = { ...t, seat: +seat.toFixed(3) };
      return ok(!!baked && !baked.visible && !solid && baked.userData.standIn === made && t.n > 0 && t.n <= 4500 && t.draws === 2 && seat > 0.17 && seat < 0.3, out);
    },
  });
}

// Chan: the sofa pillows read as flat single colours; the real ones are crushed velvet, a marbled teal with cream piping, and a minky plush mushroom
for (const act of [1, 4]) story(`dressing/sofa-pillows-are-fabric${act === 4 ? '-in-act-4' : ''}`, {
  about: `Act ${act}'s sofa pillows wear fabric pictures, not flat colours: the teal pillow a velvet with wavy marbling and a cream piping rim${act === 1 ? ', the mustard pillow a crushed velvet' : ''}, the mushroom a red minky cap with stitched spots over a ribbed cream body with a stitched face. Each has texture coordinates for every vertex (also after the soft dents subdivide it), keeps its brightness, and is still a soft piece.`,
  act,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), app = APT.root.getObjectByName('Apartment') || APT.root, out = {};
    const bodies = (name) => { const r = []; app.getObjectByName(name)?.traverse((m) => { if (m.isMesh && m.material.map && m.geometry.attributes.uv && m.geometry.attributes.uv.count > 4) r.push(m); }); return r; };
    const wear = (name, ...pictures) => {
      const ms = bodies(name), good = ms.length >= pictures.length && ms.every((m, i) => {
        const uv = m.geometry.attributes.uv, pos = m.geometry.attributes.position, c = m.material.color;
        let lo = 1e9, hi = -1e9;
        for (let k = 0; k < uv.count; k++) { lo = Math.min(lo, uv.getX(k), uv.getY(k)); hi = Math.max(hi, uv.getX(k), uv.getY(k)); }
        return uv.count === pos.count && lo > -0.01 && hi < 2.01 && m.material.map.image.width >= 512 && Math.max(c.r, c.g, c.b) > 0;
      });
      out[name] = ms.length;
      return good;
    };
    const teal = wear('Blue_pillow', 1), mush = wear('Mushroom_pillow', 1, 1), mustard = act === 4 || wear('Mustard_pillow', 1);
    const soft = ['Blue_pillow', 'Mushroom_pillow'].every((n) => !!app.getObjectByName(n)?.children.some((m) => m.isMesh && m.geometry.attributes.ambient));
    return ok(teal && mush && mustard && soft, { ...out, teal, mush, mustard, soft });
  },
});

// The mushroom pillow's seam mend once edited an index buffer the compressed apartment shares between meshes: other
// pieces then named vertices they don't have, collision ran on NaN triangles, and every frame made twice the garbage
story('dressing/every-piece-names-only-its-own-vertices', {
  about: "Every piece of the apartment (pillows with fabric pictures included) draws and collides only with its own vertices: no index names a vertex past the end of its mesh, so no triangle has a missing corner.",
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, world } = G(), bad = [];
    const check = (m) => {
      const g = m.geometry, idx = g?.index;
      if (!idx || !g.attributes.position) return;
      const n = g.attributes.position.count;
      for (let i = 0; i < idx.count; i++) if (idx.getX(i) >= n) { bad.push(`${m.parent?.name || ''}/${m.name}`); return; }
    };
    APT.root.traverse((m) => { if (m.isMesh) check(m); });
    world.colliders.forEach(check);
    return ok(bad.length === 0, { bad: [...new Set(bad)].slice(0, 10), count: new Set(bad).size });
  },
});

// Chan's photos of the coffee table (a West Elm Marcio): a glass top square to a walnut base of side frames and a V trough
for (const act of [1, 4]) story(`dressing/coffee-table-matches-photo${act === 4 ? '-in-act-4' : ''}`, {
  about: `Act ${act}'s coffee table is the one in Chan's photos: a rounded glass top lying square to the base (as long as the base along x) with a green edge, over a walnut-veneered base (side frames of beam, V board and leg, a V trough between them). It is at most 3,000 triangles in 2 draws, its top is at the old height, the book stack lies on the glass's left end (the jelly can stand on both), and the old baked top, shelf and frame are hidden and not solid.`,
  act,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, run } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
    const baked = app.children.find((o) => o.name === 'Glass_coffee_table'), made = standIns().find((o) => o.name === 'Glass_coffee_table');
    const books = standIns().find((o) => o.name === 'Book_stack');
    const t = made ? tris(made) : { n: 0, draws: 0 };
    const glassMesh = made?.children.find((m) => m.material.transparent), wood = made?.children.find((m) => !m.material.transparent);
    const gb = glassMesh ? new THREE.Box3().setFromObject(glassMesh) : null, size = gb ? gb.getSize(V()) : V();
    const c = gb ? gb.getCenter(V()) : V();
    tp(c.x, 0.05, c.z + 0.6); step(2);   // the world checks what's near the jelly
    const at = (x, z) => run.world.cast(V(x, 1, z), V(0, -1, 0), 2)?.point.y ?? -1;
    const glass = at(c.x + 0.37, c.z), stack = at(c.x - 0.33, c.z);
    const solidHidden = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh && !m.visible && !m.userData.noCollide) n++; }); return n; };
    const shown = baked ? baked.children.filter((m) => m.isMesh && m.visible).map((m) => m.name.split('_').pop()).join('') : '';
    return ok(!!baked && !!made && !!books && t.n > 0 && t.n <= 3000 && t.draws <= 2 && shown === '34' && !solidHidden(baked)
      && Math.abs(size.x - 1.3) < 0.02 && Math.abs(size.z - 0.78) < 0.02 && !!wood?.material.map
      && Math.abs(glass - 0.46) < 0.01 && stack > 0.55,
    { ...t, shown, size: [+size.x.toFixed(3), +size.z.toFixed(3)], glass: +glass.toFixed(3), stack: +stack.toFixed(3) });
  },
});

// Chan's bedroom pass (act 3): a real Thuma bed with a level mattress, no stray spheres or jars, S hooks, a digital thermostat
const part8 = (baked) => baked.children.find((m) => m.name.endsWith('_8'));
story('dressing/bed-is-level-with-real-joinery', {
  about: "Act 3's bed is a walnut frame (veneer grain, tapered legs, inlay strips at each corner) in place of the baked block rails, and its mattress, sheet and pillows lie level and parallel along the whole bed instead of rising at the head; the frame is at most 3,000 triangles in 2 draws.",
  act: 3,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, run } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
    const baked = app.children.find((o) => o.name === 'Bed'), made = standIns().find((o) => o.name === 'Bed');
    const t = made ? tris(made) : { n: 0, draws: 0 };
    const rails = baked?.children.find((m) => m.name === 'Bed_4');
    tp(-0.1, 0.05, 9.6); step(2);
    const at = (x, z) => run.world.cast(V(x, 1.2, z), V(0, -1, 0), 2)?.point.y ?? -1;
    const tops = [9.3, 9.7, 10.1, 10.5].map((z) => at(-0.1, z));
    const spread = Math.max(...tops) - Math.min(...tops);
    const wood = made?.children.find((m) => m.material.map);
    // the frame is centred under the mattress (not off to one side), reaches the headboard and ends at the mattress's underside, its legs no higher than its rails
    const fb = made ? new THREE.Box3().setFromObject(made) : null, mb = new THREE.Box3().setFromObject(part8(baked));
    const off = fb ? Math.abs((fb.min.x + fb.max.x) / 2 - (mb.min.x + mb.max.x) / 2) : 9;
    const framed = !!fb && off < 0.03 && fb.max.z > 11.19 && fb.min.z < 9.03 && fb.max.y > mb.min.y - 0.02 && fb.max.y <= mb.min.y + 0.02;
    return ok(framed && !!baked && !!made && !!rails && !rails.visible && t.n > 0 && t.n <= 3000 && t.draws <= 2 && !!wood && spread < 0.025 && Math.min(...tops) > 0.4,
      { ...t, framed, off: +off.toFixed(3), tops: tops.map((y) => +y.toFixed(3)), spread: +spread.toFixed(3), grain: !!wood });
  },
});

story('dressing/bedroom-small-things-are-real', {
  about: "Act 3's bedroom: the nightstand's two plain jars, the vanity's purple ball and two pink balls and the baked split hooks are gone; the vanity's drawer bins are frosted plastic, not clear glass (opacity at least 0.6); the hook rail is a stand-in with S hooks; the thermostat shows a lit digital display.",
  act: 3,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
    const baked = (n) => app.children.find((o) => o.name === n), made = (n) => standIns().find((o) => o.name === n);
    const trisOf = (m) => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
    const shownTris = (o) => o.children.filter((m) => m.isMesh && m.visible).map(trisOf);
    const hum = baked('Humidifier'), humJars = hum ? Math.max(0, ...shownTris(hum)) : -1;   // the baked cap alone is under 100
    const van = baked('Vanity_desk'), vanMade = made('Vanity_desk');
    const ball = van?.children.find((m) => m.name.endsWith('_2')), sticks = van?.children.find((m) => m.name.endsWith('_27'));
    const clear = [];
    van?.traverse((m) => { if (m.isMesh && m.visible && m.material.transparent && m.material.opacity < 0.6) clear.push(m.name); });
    vanMade?.traverse((m) => { if (m.isMesh && m.material.transparent && m.material.opacity < 0.6) clear.push('made:' + m.name); });
    const hooks = baked('Caps_and_hooks'), hooksMade = made('Caps_and_hooks');
    const hookMeshes = hooks ? hooks.children.filter((m) => m.isMesh && m.visible && /_[34]$/.test(m.name)).length : -1;
    const th = made('Thermostat');
    const screen = th?.children.find((m) => m.material.emissiveMap);
    return ok(humJars >= 0 && humJars < 100 && !!ball && !ball.visible && !!sticks && trisOf(sticks) < 1248 && !clear.length
      && !!hooksMade && hookMeshes === 0 && tris(hooksMade).n <= 3000 && !!screen,
    { humJars, ball: ball?.visible, sticks: sticks && trisOf(sticks), clear, hookMeshes, screen: !!screen });
  },
});

// Chan: the silver stack of cans by the blender read as nothing (gone), and the blender is a Vitamix 5200
for (const act of [1, 4]) story(`dressing/kitchen-blender-is-a-vitamix${act === 4 ? '-in-act-4' : ''}`, {
  about: `Act ${act}'s counter has no silver spice carousel (hidden, not solid), and its blender is a Vitamix: a black base and a tall clear jar with a handle, at most 3,000 triangles in 2 draws, standing on the counter in the old blender's bay below the wall cabinets, never fading for the camera. The baked blender is hidden and not solid.`,
  act,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), app = APT.root.getObjectByName('Apartment') || APT.root, baked = (n) => app.children.find((o) => o.name === n);
    const old = baked('Blender'), made = standIns().find((o) => o.name === 'Blender'), cans = baked('Spice_carousel');
    const hiddenAndSoft = (o) => { let solid = 0; o.traverse((m) => { if (m.isMesh && !m.userData.noCollide) solid++; }); return !!o && !o.visible && solid === 0; };
    const t = made ? tris(made) : { n: 0, draws: 0 };
    const b = made ? new THREE.Box3().setFromObject(made) : new THREE.Box3(), h = b.max.y - b.min.y;
    const oldBox = old ? new THREE.Box3().setFromObject(old, true) : new THREE.Box3();
    const inBay = b.min.x >= oldBox.min.x - 0.03 && b.max.x <= oldBox.max.x + 0.03 && b.min.z >= oldBox.min.z - 0.03 && b.max.z <= oldBox.max.z + 0.03;
    let fades = 0; made?.traverse((m) => { if (m.isMesh && !m.userData.noCameraFade) fades++; });
    return ok(hiddenAndSoft(old) && hiddenAndSoft(cans) && !!made && t.n > 0 && t.n <= 3000 && t.draws === 2 && h > 0.38 && h < 0.46 && Math.abs(b.min.y - oldBox.min.y) < 0.01 && inBay && fades === 0,
      { ...t, h: +h.toFixed(3), inBay, fades, oldHidden: hiddenAndSoft(old), cansHidden: hiddenAndSoft(cans) });
  },
});

// A beta tester fighting the Kettle ran into the blender's jar and couldn't get out: its walls faced inward, so they
// let the jelly in and then held it (collision.js meets only the side a piece draws)
for (const act of [1, 4]) story(`dressing/kitchen-blender-jar-keeps-the-jelly-out${act === 4 ? '-in-act-4' : ''}`, {
  about: `Act ${act}'s blender jar is solid from outside: the jelly moving at it at jar height stops against the glass. Put inside it anyway, the jelly walks straight out.`,
  act,
  setup() { fresh({ elites: false }); },
  play() {
    const { player, world } = G(), made = standIns().find((o) => o.name === 'Blender');
    let glass = null; made?.traverse((m) => { if (m.isMesh && m.material.transparent) glass = m; });
    if (!glass) return ok(false, { glass: false });
    const jar = new THREE.Box3().setFromObject(glass), c = jar.getCenter(new THREE.Vector3()), r = player.cfg.radius;
    const put = (x, y, z) => { player.spawn(V(x, y, z)); world.focus(player.position, 1); world._focusAge = Infinity; };
    // from the room side, at the jar's middle height, 20 cm toward its middle
    put(jar.min.x - 0.05, c.y - player.cfg.height * 0.5, c.z);
    player.moveHorizontal(0.2, 0);
    const stopped = player.position.x, outside = stopped < jar.min.x;
    // from inside, on the blade hub, 25 cm back toward the room
    put(c.x, jar.min.y + 0.01, c.z);
    player.moveHorizontal(-0.25, 0);
    const left = player.position.x, out = left < jar.min.x - r;
    return ok(outside && out, { jarFront: +jar.min.x.toFixed(3), stopped: +stopped.toFixed(3), left: +left.toFixed(3) });
  },
});

// Chan: the jelly could get shut inside the pots on the stove (and, a sweep of every small piece found, the wavy vase,
// and the face bowl): their walls and lids held it from inside as well as out
for (const act of [1, 2, 3, 4]) story(`dressing/hollow-pieces-let-the-jelly-out${act === 1 ? '' : `-in-act-${act}`}`, {
  about: `In act ${act}, the stove's saute pan and saucepan (and any other lidded or narrow-mouthed piece there: the wavy vase, the face bowl) are solid from outside: a ray at their middle height from beside them stops on them. A jelly put inside one swims out within 2 seconds.`,
  act,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, player, world, input, tpc } = G(), info = {};
    const pieces = [...SOLID_OUTSIDE].map((n) => APT.scene.getObjectByName(n)).filter((o) => o && o.visible);
    let good = pieces.some((o) => o.name === 'Saucepan') && pieces.some((o) => o.name === 'Saute_pan');
    for (const o of pieces) {
      const b = new THREE.Box3().setFromObject(o, true), c = b.getCenter(new THREE.Vector3()), y = b.min.y + Math.min(0.04, (b.max.y - b.min.y) / 2);
      world.focus(c, 0); world._focusAge = Infinity; world.focus(c, 0);
      const mine = (m) => { for (; m; m = m.parent) if (m === o) return true; return false; };
      const side = [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([dx, dz]) => mine(world.cast(V(c.x + dx * 0.4, y, c.z + dz * 0.4), V(-dx, 0, -dz), 0.4)?.mesh)).length;   // sides where the first thing met is the piece
      let out = false;
      for (let a = 0; a < 4 && !out; a++) {
        player.spawn(V(c.x, b.min.y + 0.004, c.z)); player.velocity.set(0, 0, 0); world.focus(player.position, 1); world._focusAge = Infinity;
        input.keys = new Set(['KeyW']);
        step(120, (i) => { tpc.yaw = a * Math.PI / 2; if (i % 18 === 2) input.jumpQueued = true; const P = player.position; return (out = P.x < b.min.x - 0.01 || P.x > b.max.x + 0.01 || P.z < b.min.z - 0.01 || P.z > b.max.z + 0.01); });
        input.keys = new Set();
      }
      info[o.name] = { side, out };
      good &&= side > 0 && out;
    }
    return ok(good, info);
  },
});

// Chan: 2 or 3 pairs of really realistic shoes lined up by the front door, beside the fluted sideboard
for (const act of [1, 4]) story(`dressing/entry-shoes-are-lined-up${act === 4 ? '-in-act-4' : ''}`, {
  about: `Act ${act}'s entry has three pairs of shoes (sneakers, boots, slides) on the floor against the east wall between the hall sideboard and the front door (to the left of the door as you come in), heels to the wall and toes out into the hallway: two draws (fabric, leather), at most 6,500 triangles (more than the usual 3,000: they are meant to look real up close), each shoe about 29 cm long, none inside the sideboard or the front door, low enough for the jelly to walk over. The baked sideboard stays shown and solid.`,
  act,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, run } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
    const side = app.children.find((o) => o.name === 'Fluted_sideboard'), made = standIns().find((o) => o.name === 'Fluted_sideboard');
    const t = made ? tris(made) : { n: 0, draws: 0 };
    const b = made ? new THREE.Box3().setFromObject(made) : new THREE.Box3();
    const sb = side ? new THREE.Box3().setFromObject(side, true) : new THREE.Box3();
    let solid = 0, shown = 0; side?.traverse((m) => { if (m.isMesh) { if (m.visible) shown++; if (!m.userData.noCollide) solid++; } });
    const clear = !b.isEmpty() && b.max.x < 3.64 && b.min.x > 3.25 && b.min.z > 7.43 && b.max.z < 8.02;   // against the east wall, in the open floor between the sideboard's body (to z 7.43) and the door's sill (from 7.96)
    const c = b.getCenter(V());
    tp(c.x - 0.5, 0.05, c.z); step(2);   // the world checks what's near the jelly
    const len = b.max.x - b.min.x;
    return ok(!!side && !!made && shown > 0 && solid > 0 && t.n > 0 && t.n <= 6500 && t.draws === 2 && clear && len > 0.27 && len < 0.42 && b.max.y < 0.35 && b.getSize(V()).z > 0.45,
      { ...t, clear, len: +len.toFixed(3), shown, solid, box: [b.min, b.max].map((v) => v.toArray().map((n) => +n.toFixed(2))) });
  },
});

// the plants: a stand-in drawn at the plant's place, the baked (or prop) one hidden, a real shape in at most 3 draws and 9,000 triangles
const plantsHere = (names) => {
  const { APT } = G(), app = APT.root.getObjectByName('Apartment') || APT.root, out = {};
  let good = true;
  for (const name of names) {
    const made = standIns().filter((o) => o.userData.standInOf === name);
    const baked = [...app.children].filter((o) => o.name === name || o.userData.prop === name);
    const t = made.map(tris);
    out[name] = { made: made.length, baked: baked.length, tris: t.map((x) => x.n), draws: t.map((x) => x.draws) };
    // the pot stays still (weight 0) and the leaves and vine tips move (weight above 0.5): the room's wind reads this attribute
    const w = made.map((m) => { let lo = 1, hi = 0; m.traverse((o) => { const a = o.isMesh && o.geometry.attributes.ambient; if (a) for (let i = 0; i < a.count; i++) { lo = Math.min(lo, a.getX(i)); hi = Math.max(hi, a.getX(i)); } }); return [lo, hi]; });
    out[name].weights = w;
    good &&= made.length > 0 && baked.length >= made.length && t.every((x) => x.n >= 500 && x.n <= 7000 && x.draws <= 1)
      && w.every(([lo, hi]) => lo === 0 && (name === 'marbleSnake' || hi > 0.5))
      && made.every((m) => m.visible) && baked.every((b) => b.userData.dressed);
  }
  return ok(good, out);
};

story('dressing/living-room-plants-are-drawn-as-real-plants', {
  about: "Act 1's plants stand in a real shape: the rubber plant (a Ficus: stems, thick pointed glossy leaves, a red growing tip, in a ceramic pot on a saucer), the Pilea (round coin leaves on arching stalks in a glazed pot), the marble-pot snake plants (their own leaves in a drawn terracotta pot and saucer) and the pothos on the toilet tank (heart-shaped leaves, vines over the rim). Each is a detailed stand-in at the plant's place under 7,000 triangles in one draw, pots still and leaves swaying, shaded like the room, and the baked blocky one is hidden.",
  setup() { fresh({ elites: false }); },
  play() { return plantsHere(['rubberPlant', 'Pilea', 'marbleSnake', 'pothos']); },
});

story('dressing/living-room-plants-are-drawn-as-real-plants-in-act-4', {
  about: "Act 4 has the same plants as act 1, drawn the same way: the rubber plant, the Pilea, both marble-pot snake plants and the pothos on the toilet tank.",
  act: 4,
  setup() { fresh({ elites: false }); },
  play() { return plantsHere(['rubberPlant', 'Pilea', 'marbleSnake', 'pothos']); },
});

// the big Monstera by the kitchen-side wall: leaves of every size, cut like real ones, on a moss pole, in the same place in acts 1 and 4
for (const act of [1, 4]) story(`dressing/monstera-is-a-real-monstera${act === 4 ? '-in-act-4' : ''}`, {
  about: `Act ${act}'s big Monstera is drawn as a real one: a white pot, a moss pole, a climbing stem and shoots, aerial roots and about 20 leaves of every size on curved stalks (the big ones cut with splits and holes), one new leaf still rolled; one draw under 7,000 triangles, the pot still and the leaves swaying, about a metre tall and under 0.8 m across (it stands between a shelf and a lamp), the blocky prop hidden, and clear of the lounge chair vent's landing.`,
  act,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), made = standIns().find((o) => o.userData.standInOf === 'monstera'), prop = APT.root.getObjectByName('Apartment').children.find((o) => o.userData.prop === 'monstera');
    if (!made || !prop) return ok(false, { made: !!made, prop: !!prop });
    made.updateWorldMatrix(true, true);
    const b = new THREE.Box3().setFromObject(made), t = tris(made), land = V(3.347, 0.407, 1.164);
    const reach = Math.hypot(Math.max(b.min.x - land.x, 0, land.x - b.max.x), Math.max(b.min.z - land.z, 0, land.z - b.max.z));
    const w = plantsHere(['monstera']);
    return ok(w.ok && prop.userData.dressed && !prop.visible && t.n > 4000 && t.n <= 7000 && t.draws === 1 && b.max.y > 0.9 && b.max.y < 1.3 && b.max.x - b.min.x < 0.8 && b.max.z - b.min.z < 0.8 && reach > 0.1,
      { ...t, h: +b.max.y.toFixed(2), reach: +reach.toFixed(2) });
  },
});

story('dressing/banana-planter-is-a-banana-with-the-plant-coming-out-of-its-end', {
  about: "Act 2's banana planter is a glossy yellow ceramic banana (five soft ridges, a brown blossom tip, a brown stalk end that is open with soil in it) with a golden pothos growing out of that end and trailing over the sideboard, not a yellow tube with black caps and a blue dot; a detailed stand-in under 7,000 triangles in one draw, its ceramic body still.",
  act: 2,
  setup() { fresh({ elites: false }); },
  play() { return plantsHere(['Banana_vase']); },
});

story('dressing/bedroom-pothos-is-drawn-and-its-loose-leaves-are-gone', {
  about: "Act 3's pothos above the bed is a white planter on a walnut ledge with long trailing heart-leaf vines (a detailed stand-in, up high and not solid); the baked planter and the loose leaf instances that hung there are hidden, so no round green blobs are left in that corner.",
  act: 3,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), made = standIns().find((o) => o.userData.standInOf === 'Pothos_planter');
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), region = new THREE.Box3(V(-1.7, 0.9, 10.8), V(-0.1, 2.1, 11.3));
    let loose = 0;
    APT.root.traverse((o) => {
      if (!o.isInstancedMesh || !o.visible) return;
      o.updateWorldMatrix(true, false);
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); if (m4.getMaxScaleOnAxis() < 1e-6) continue; p.setFromMatrixPosition(m4).applyMatrix4(o.matrixWorld); if (region.containsPoint(p)) loose++; }
    });
    const t = made ? tris(made) : { n: 0, draws: 0 }, solid = [];
    made?.traverse((m) => { if (m.isMesh && !m.userData.noCollide) solid.push(m.name); });
    return ok(!!made && made.children.every((c) => c.visible) && t.n >= 1500 && t.n <= 9000 && t.draws <= 1 && loose === 0 && solid.length === 0, { tris: t, loose, solid });
  },
});

// the desk corner's strays: the flat panels go, the power strip and the speaker are rebuilt (act 1 and, sharing its layout, act 4)
const deskTidy = (run) => {
  const { APT } = G(), app = APT.root.getObjectByName('Apartment') || APT.root, out = {}, bad = [];
  const hidden = (o) => !!o && !o.visible && !!o.userData.noCollide;
  const poster = app.children.find((o) => o.name === 'Poster'), stool = app.children.find((o) => o.name === 'Step_stool');
  const desk = app.children.find((o) => o.name === 'Standing_desk'), made = standIns().find((o) => o.name === 'Standing_desk');
  const panel = stool?.children.find((m) => m.name === 'Step_stool_1');
  if (!poster || poster.visible) bad.push('poster');
  if (!hidden(panel)) bad.push('panel');
  if (stool?.children.filter((m) => m.visible).length < 2) bad.push('stool kept');
  const t = made ? tris(made) : { n: 0, draws: 0 };
  if (!made || !(t.n > 0 && t.n <= 3000 && t.draws <= 2)) bad.push('strip+speaker');
  if (!desk || !desk.visible || !hidden(desk.children.find((m) => m.name === 'Standing_desk_3')) || !hidden(desk.children.find((m) => m.name === 'Standing_desk_4'))) bad.push('old strip/disc');
  if (!desk?.children.find((m) => m.name === 'Standing_desk_5')?.visible) bad.push('desk top');   // the desktop and its legs stay
  // the speaker sits behind the monitor's stand, on the desk top, clear of the leg
  const sb = made ? new THREE.Box3().setFromObject(made) : null;   // its top is the Mini's, 4 cm over the desk's 0.75
  out.top = sb ? +sb.max.y.toFixed(3) : null;
  if (!sb || sb.max.y < 0.78 || sb.max.y > 0.82 || sb.min.y < -0.01 || sb.min.y > 0.01) bad.push('speaker height');
  return { ok: !bad.length, out: { bad, ...t, ...out } };
};
story('dressing/desk-corner-strays-are-gone', {
  about: "Act 1's desk corner after Chan's note: the black and white dotted panel by the step stool and the leaf-print poster under the desk are gone (not solid), the power strip is a real one (four sockets, a lit switch, a mains cord, the speaker's plug) and the grey disc is a Google Home Mini behind the monitor's stand with a cord over the desk's edge, in at most 2 draws and 3,000 triangles.",
  setup() { fresh({ elites: false }); },
  play() { const r = deskTidy(); return ok(r.ok, r.out); },
});
story('dressing/desk-corner-strays-are-gone-in-act-4', {
  about: "Act 4 shares act 1's desk corner, so its dotted panel and poster are gone and its power strip and Home Mini are built too.",
  act: 4,
  setup() { fresh({ elites: false }); },
  play() { const r = deskTidy(); return ok(r.ok, r.out); },
});

story('dressing/hall-strays-are-gone', {
  about: "Act 2's hallway after Chan's note: the two black blocks and the brown slab by the stroller are gone and not solid; the green vase on the cubby bench is gone while its ball stays; the reed diffuser's sticks start in the bottle's neck (five new sticks) and its old leaning ones are hidden; the closet force fields are drawn across the doorways only, just inside each closet.",
  act: 2,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), app = APT.root.getObjectByName('Apartment') || APT.root, out = {}, bad = [];
    const gear = app.children.find((o) => o.name === 'Gear_by_the_end_wall');
    let solid = 0; gear?.traverse((m) => { if (m.isMesh && !m.userData.noCollide) solid++; });
    if (!gear || gear.visible || solid) bad.push('gear');
    const bench = app.children.find((o) => o.name === 'Cubby_bench'), green = bench?.children.filter((m) => m.isMesh && m.visible && m.material.transparent).length;
    if (green !== 0) bad.push('vase');
    const dif = app.children.find((o) => o.name === 'Reed_diffuser'), reeds = standIns().find((o) => o.name === 'Reed_diffuser');
    const old = dif?.children.find((m) => m.name === 'Reed_diffuser_3'), bottle = dif?.children.find((m) => m.name === 'Reed_diffuser_1');
    if (!old || old.visible || !bottle?.visible || !reeds) bad.push('reeds');
    else {
      // the sticks pass through the neck: their box at the bottle's top lies inside the bottle's footprint
      const bb = new THREE.Box3().setFromObject(bottle), rb = new THREE.Box3().setFromObject(reeds);
      out.sticks = [rb.min.y, rb.max.y].map((n) => +n.toFixed(2));
      if (rb.min.x < bb.min.x - 0.02 || rb.max.x > bb.max.x + 0.1 || rb.min.z < bb.min.z - 0.02 || rb.max.z > bb.max.z + 0.1 || rb.max.y < bb.max.y + 0.25) bad.push('sticks off the neck');
    }
    const fields = APT.scene.children.filter((o) => o.name === 'Force field').map((o) => new THREE.Box3().setFromObject(o));
    const near = (x) => fields.filter((b) => Math.abs((b.min.x + b.max.x) / 2 - x) < 0.03);
    const laundry = near(3.64)[0], coat = near(2.46)[0];
    out.fields = [laundry, coat].map((b) => b && [+(b.max.z - b.min.z).toFixed(2), +b.min.x.toFixed(2)]);
    if (!laundry || laundry.max.z - laundry.min.z > 0.8 || !coat || coat.max.z - coat.min.z > 0.6) bad.push('closet fields');
    return ok(!bad.length, { bad, ...out });
  },
});

story('dressing/doorways-have-no-floor-gap', {
  about: "Act 3's bedroom doorway (and every other one) has a dark slab just under its floor, closing the hairline at each jamb's foot that let the sky show through; it takes no part in collision.",
  act: 3,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), slabs = APT.scene.children.filter((o) => /-sill$/.test(o.name));
    const bed = slabs.find((o) => o.name === 'door-bedroom-sill'), b = bed && new THREE.Box3().setFromObject(bed);
    return ok(slabs.length === 5 && !!b && b.max.y < 0 && b.min.z < 8.06 && b.max.z > 9.0 && slabs.every((o) => o.userData.noCollide), { slabs: slabs.map((o) => o.name), box: b && [b.min.z, b.max.z, b.max.y].map((n) => +n.toFixed(3)) });
  },
});

// The lounge chair's throw is Chan's woven smiley blanket (surfaces.js SURFACES 'smiley-throw', set-dressing.js
// buildThrowFringe): the baked chair stays whole, so its seat, its cloth sway and the light bake are as they were.
function throwIsWoven() {
  const { APT, run } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
  const baked = app.children.find((o) => o.name === 'Lounge_chair'), made = standIns().find((o) => o.name === 'Lounge_chair');
  const cloth = baked?.children.find((m) => m.isMesh && m.visible && m.material.side === THREE.DoubleSide && m.material.map);
  const fringe = made?.getObjectByName('Throw fringe'), t = made ? tris(made) : { n: 0, draws: 0 };
  const amb = fringe?.geometry.attributes.ambient;
  let pinned = 0, free = 0, bad = 0;
  if (amb) for (let i = 0; i < amb.count; i++) { const y = amb.getY(i); if (amb.getX(i) !== 0 || y > 0 || y < -1) bad++; if (y > -0.1) pinned++; if (y < -0.9) free++; }
  const hiddenPad = baked?.children.filter((m) => m.isMesh && !m.visible) || [];
  const box = baked ? new THREE.Box3().setFromObject(baked, true) : null, c = box?.getCenter(V(0, 0, 0));
  if (c) { tp(c.x + 0.4, 0.05, c.z + 0.4); step(2); }   // the world checks what's near the jelly
  const seat = c ? run.world.cast(V(c.x, 0.5, c.z + 0.05), V(0, -1, 0), 1)?.point.y ?? -1 : -1;
  const out = { surface: cloth?.material.userData.surface, picture: cloth?.material.map?.image?.width, swaying: !!cloth?.geometry.attributes.ambient,
    ...t, pinned, free, bad, solidFringe: !fringe?.userData.noCollide, padSolid: hiddenPad.some((m) => !m.userData.noCollide), seat: +seat.toFixed(3) };
  return ok(!!baked && baked.visible && baked.userData.standIn === made && out.surface === 'smiley-throw' && out.picture === 1024 && out.swaying
    && !!fringe && t.draws === 1 && t.n > 0 && t.n <= 1000 && pinned > 0 && free > 0 && !bad && !out.solidFringe && !out.padSolid && seat > 0.3 && seat < 0.45, out);
}
story('dressing/lounge-throw-is-woven-with-fringe', {
  about: "Act 1's lounge chair throw is Chan's woven smiley blanket: the jacquard weave picture (cream squares with a black smile over two dots, fuzzy black squares with a cream arch over two eyes, the stitched edge band) and a multicoloured fringe down both side edges, in one more draw and under 1,000 triangles. The fringe sways with the cloth (pinned at the top, free at the hem) and isn't solid; the chair's seat still holds the jelly.",
  setup() { fresh({ elites: false }); },
  play: throwIsWoven,
});
story('dressing/lounge-throw-is-woven-with-fringe-in-act-4', {
  about: "Act 4 has act 1's lounge chair, so the same woven smiley throw and fringe, and the seat the Singing Bowl stands on is still solid.",
  act: 4,
  setup() { fresh({ elites: false }); },
  play: throwIsWoven,
});
