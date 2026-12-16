import { buildLadybug, buildMissile } from '../critters.js';
import { ModelPool } from '../model-pool.js';
import * as THREE from 'three';
import { World } from '../collision.js';
import { hostile } from '../vfx.js';
import { Batcher, batcher } from '../batch.js';
import { CONTENT } from '../content.js';
import { angryEyes } from '../enemies.js';
import { G, V, act2, fresh, give, near, ok, roachAt, setupFight, spawn, steadyBugs, step, story, stub, tp } from './kit.js';

story('collision/scenery-grid-refreshes-before-focus-early-return', {
  about: 'A static apartment prop crossing cells is reindexed on the next focus tick even while the jelly stands still; newly loaded scenery joins immediately.',
  setup() {},
  play() {
    const group = new THREE.Group(), geo = new THREE.BoxGeometry(.02,.4,.3), mat = new THREE.MeshBasicMaterial();
    const wall = new THREE.Mesh(geo,mat); wall.position.set(-.7,.2,-.1); group.add(wall);
    const world = new World(group,{staticScene:true}), hit = {normal:V(),point:V()}, p=V(-1,.2,-.1), d=V(.5,0,0);
    world.focus(V(),1); const before=world.sweepSphere(p,d,.02,hit);
    wall.position.x=-1.7; wall.updateMatrixWorld(true); world.focus(V(),.001);
    const moved=world.sweepSphere(V(-2,.2,-.1),d,.02,hit), old=world.sweepSphere(p,d,.02,hit);
    const added=new THREE.Mesh(geo,mat); added.position.set(3,.2,0); group.add(added); world.addObjects([added]);
    const loaded=world.sweepSphere(V(2.7,.2,0),d,.02,hit);
    geo.dispose(); mat.dispose();
    return ok(before && moved && !old && loaded,{before,moved,old,loaded});
  },
});

story('collision/scenery-grid-matches-full-sweep', {
  about: 'The scenery grid matches the original all-collider sweep on long diagonals, negative cells and body edges, while rejecting distant scenery before triangle tests.',
  setup() {},
  play() {
    const group=new THREE.Group(), geo=new THREE.BoxGeometry(.04,.6,.4), mat=new THREE.MeshBasicMaterial();
    for(let x=-10;x<=10;x++) for(let z=-8;z<=8;z++) {
      const mesh=new THREE.Mesh(geo,mat); mesh.position.set(x*.7,.3,z*.7); group.add(mesh);
    }
    const world=new World(group,{staticScene:true}), hit={point:V(),normal:V()}, full=world.colliders.map((_,i)=>i);
    const query=world.sweepNearby, result=[]; let pruned=false;
    for(const [at,delta,r] of [[[-.33,.2,-.33],[.8,0,.7],.04],[[-2.2,.2,-2.2],[4.5,0,4.4],.08],[[.15,.2,.23],[-.6,0,0],.05],[[.15,1,.23],[0,-2,0],.05],[[-100,.2,-100],[200,0,200],.05]]) {
      const yes=world.sweepSphere(V(...at),V(...delta),r,hit), distance=hit.distance, normal=hit.normal.clone();
      pruned ||= world.sweepN < full.length/4;
      world.sweepNearby=()=>full;
      const all=world.sweepSphere(V(...at),V(...delta),r,hit); world.sweepNearby=query;
      result.push(yes===all && (!yes || Math.abs(distance-hit.distance)<1e-7 && normal.distanceTo(hit.normal)<1e-7));
    }
    geo.dispose();mat.dispose();
    return ok(pruned && result.every(Boolean),{pruned,result,colliders:full.length});
  },
});

story('engine/elite-effect-pools-reuse-and-reset', {
  about: 'Warning meshes, volumes and hazard edges plateau after repeated clear/restart cycles, retaining their prepared materials and resetting all animated state.',
  setup() {fresh({bubbles:false,lash:false});},
  play() {
    const {run,APT}=G(), E=run.elites, e=E.list[0], at=e.base.clone(), scale=V(.1,.06,.1);
    let first, counts, reset=true, simultaneous=true, disposed=0;
    for(let i=0;i<6;i++) {
      const f=E.mark(e,E.flat,E.T.red,at,scale), other=E.mark(e,E.flat,E.T.red,at,scale);
      const vol=E.volume(hostile('controller'),'dome',at,.1);e.tele.push(vol);
      simultaneous &&= f!==other;
      reset &&= f.material.progress===0 && f.material.opacity===1 && f.rotation.order==='XYZ' && f.rotation.x===0 && vol.material.progress===0 && vol.material.opacity===1 && vol.rotation.z===0;
      if(!first) {first={f,vol}; f.material.addEventListener('dispose',()=>disposed++);vol.material.addEventListener('dispose',()=>disposed++);}
      else reset &&= f===first.f && vol===first.vol;
      f.material.progress=1;f.material.opacity=.1;f.rotation.order='YXZ';f.rotation.x=1;
      vol.material.progress=1;vol.material.opacity=.1;vol.rotation.z=1;
      E.puddle(at);E.slick(at);e.clearTele();E.clear();
      const now=[E.warningPool.length,E.volumePool.length,E.puddleMeshes.length,E.slickMeshes.length];
      if(!counts) counts=now;else reset &&= now.every((n,k)=>n===counts[k]);
    }
    return ok(reset && simultaneous && disposed===0 && first.f.material!==E.T.red,{reset,simultaneous,disposed,counts});
  },
});

act2('elite-balloon-and-wreath-pools', {
  about: 'A second simultaneous balloon/wreath gets its own mesh; detached copies are reused with fresh colors, glow, scale and rotation.',
  setup() {fresh({bubbles:false,lash:false});},
  play() {
    const E=G().run.elites, source=E.list.find(e=>e.kind==='clock').model.wreath;
    const a=E.balloon(0x9900ff);E.scene.add(a.group); const b=E.balloon(0xff0099);E.scene.add(b.group);
    const w=E.wreath(source);E.scene.add(w);const w2=E.wreath(source);E.scene.add(w2);
    a.group.scale.setScalar(9);a.group.rotation.x=9;a.mat.emissiveIntensity=8;
    a.group.removeFromParent();const again=E.balloon(0x6600ff);
    const yes=again===a && b!==a && w!==w2 && again.group.scale.x===1 && again.group.rotation.x===0 && again.mat.emissiveIntensity===.25 && again.mat.color.getHex()===0x6600ff;
    b.group.removeFromParent();w.removeFromParent();w2.removeFromParent();
    return ok(yes,{reused:again===a,balloons:E.balloonPool.length,wreaths:E.wreathPool.length});
  },
});

story('engine/batcher-releases-inactive-model-references', {
  about: 'A detached model leaves no stale mesh references in its batch while its reusable GPU buffers remain available.',
  setup() {},
  play() {
    const scene=new THREE.Scene(), b=new Batcher(scene), geo=new THREE.BoxGeometry(), mat=new THREE.MeshBasicMaterial();
    const mesh=new THREE.Mesh(geo,mat);scene.add(mesh);b.track(mesh);b.sync();
    const g=b.group(geo,mat), gpu=g.mesh;mesh.removeFromParent();b.sync();
    const yes=g.list.length===0 && g.mesh===gpu && gpu.count===0 && !b.roots.has(mesh);
    gpu.dispose();geo.dispose();mat.dispose();
    return ok(yes,{references:g.list.length,reused:g.mesh===gpu});
  },
});

story('engine/story-randomness-is-scoped', {
  about: 'A story replays the same random sequence regardless of preceding stories, and restores the surrounding generator after success or failure.',
  setup() {},
  async play() {
    const {runStory,STORIES}=await import('../stories.js'), name='seed-probe', original=Math.random;
    try {
      STORIES[name]={setup(){},play(){return ok(true,{rolls:Array.from({length:8},()=>Math.random())});}};
      const a=await runStory(name,42), b=await runStory(name,43), c=await runStory(name,42);
      const same=JSON.stringify(a.info)===JSON.stringify(c.info), different=JSON.stringify(a.info)!==JSON.stringify(b.info);
      STORIES[name].setup=()=>{throw new Error('intentional seed probe');}; const failed=await runStory(name,42);
      return ok(same && different && !failed.ok && Math.random===original,{same,different,restored:Math.random===original});
    } finally {delete STORIES[name];}
  },
});

story('engine/loading-screen-says-each-step', {
  about: 'The loading screen stays up until Play works, steps through what it is doing with its bar only moving forward and the graphics step reaching the end, and its jelly swims on its own (a compositor animation). Once it has faded it leaves the page, so its loops stop and nothing keeps redrawing over the game.',
  setup() {},
  play() {
    const steps = window.JF_LOAD.steps, el = document.getElementById('loading'), fs = steps.map(([, f]) => f);
    const forward = fs.every((f, i) => !i || f >= fs[i - 1]);
    const graphics = steps.find(([t]) => t === 'Preparing the graphics…')?.[1] ?? 0;
    const swims = getComputedStyle(document.querySelector('#loading .jelly')).animationName === 'jf-swim';
    const left = el.hidden && getComputedStyle(el).display === 'none' && document.getAnimations().every((a) => !el.contains(a.effect?.target));
    const play = document.querySelector('#g-over .play');
    return ok(el.classList.contains('gone') && !play.disabled && forward && graphics > 0.76 && steps.length >= 4 && swims && left, { steps, swims, left });
  },
});

story('engine/game-downloads-in-parallel', {
  about: 'The apartment comes down as its gzipped copy, and the game\'s modules (preloaded by index.html) are already on their way before that download finishes.',
  setup() {},
  play() {
    const res = performance.getEntriesByType('resource'), find = (re) => res.find((r) => re.test(r.name));
    const booted = window.JF_LOAD.steps.at(-1)[2];   // (a later story may fetch the plain file to fingerprint a bake: baked-ao.js)
    const gz = find(/apartment-act1\.glb\.gz$/), plain = res.find((r) => /apartment-act1\.glb$/.test(r.name) && r.startTime < booted), main = find(/\/src\/main\.js$/);
    const preloaded = document.querySelectorAll('link[rel=modulepreload]').length;
    return ok(gz && !plain && main && main.startTime < gz.responseEnd && preloaded > 50, { gz: !!gz, plain: !!plain, mainAt: main?.startTime, gzEnd: gz?.responseEnd, preloaded });
  },
});


story('engine/combat-pools-reset-and-preserve-identities', {
  about: 'Reused enemies retain fresh identities and clean model poses; bubbles reuse state without old targets, hit history, or rebound flags.',
  setup() { fresh({bubbles:false,lash:false,elites:false}); },
  play() {
    const {enemies:E,run}=G(), B=run.bubbles, at=V(0,.1,0);
    stub(E,'models',new ModelPool());
    const a=E.spawn('roach',at), root=a.root;let part;
    a.mesh.traverse(o=>{if(o.isMesh && !part)part=o;});const material=part.material;
    a.anim(1,a); root.rotation.z=2; part.material=E.fx.fireAshMat;
    E.kill(a,true);
    const b=E.spawn('roach',at);
    const identity=a!==b && a.dead && a.id!==b.id && b.root===root && b.root.rotation.z===0 && part.material===material && b.hp===b.maxHp;
    const shot=B.blow(at,b,{size:1,dmg:1,pierce:1});shot.hit.add(b);shot.returning=true;shot.done=true;
    B.reset();
    const next=B.blow(at,b,{size:1,dmg:1,pierce:1});
    const reset=next===shot && next.hit.size===0 && !next.returning && !next.done && next.target===b;
    return ok(identity && reset,{identity,reset});
  },
});

story('engine/combat-pools-wait-for-detached-fragments', {
  about: 'A death body or detached shell still in the scene cannot be reused; detached fragments return to their original parent and pose.',
  setup() {fresh({bubbles:false,lash:false,elites:false});},
  play() {
    const {enemies:E}=G(), at=V(0,.1,0), a=E.spawn('ladybug',at), part=a.deathParts[0], parent=part.parent;
    E.kill(a,true);E.scene.attach(part);
    const b=E.spawn('ladybug',at), held=b.root!==a.root;
    part.removeFromParent();part.scale.setScalar(.001);
    const c=E.spawn('ladybug',at), restored=c.root===a.root && part.parent===parent && part.scale.x===1;
    return ok(held && restored,{held,restored});
  },
});

story('engine/hostile-projectile-pools-reuse-after-clear', {
  about: 'Pins, webs and missiles reuse models across clears and restore scale, visibility and rotation.',
  setup(){fresh({bubbles:false,lash:false,elites:false});},
  play(){
    const E=G().enemies, at=V(0,.1,0), e=E.spawn('roach',at), p={speed:1,life:1,dmg:1,shot:'web'};
    E.spit(e,V(0,.1,1),p);const web=E.shots[0].m;web.scale.setScalar(5);E.clear();
    const next=E.spawn('roach',at);E.spit(next,V(0,.1,1),p);
    const reused=E.shots[0].m===web && web.scale.x===1;
    const lady=E.spawn('ladybug',at), config={fuel:1,rocket:1,turn:1,dmg:1};E.launchMissile(lady,config);
    const missile=E.missiles[0].m;missile.scale.setScalar(.001);E.clear();
    E.launchMissile(E.spawn('ladybug',at),config);
    const same=E.missiles[0].m===missile && missile.scale.x===1;
    E.boom(E.missiles[0],V(10,10,10),.01);E.missiles=[];
    E.launchMissile(E.spawn('ladybug',at),config);
    return ok(reused && same && E.missiles[0].m===missile,{web:reused,missile:same,explosion:E.missiles[0].m===missile});
  },
});


story('engine/combat-pools-retain-burning-death-ownership', {
  about: 'Burning corpses are claimed before another same-type spawn and remain owned across enemy clears.',
  setup(){fresh({bubbles:false,lash:false,elites:false});},
  play(){
    const {enemies:E,run,fx}=G(), B=run.bubbles, at=V(0,.1,0), a=E.spawn('roach',at);
    B.ignite(a,1);E.kill(a);
    const b=E.spawn('roach',at), held=b.root!==a.root;
    E.clear();const c=E.spawn('roach',at);fx.clear();
    const alive=c.root.parent===E.scene;
    B.effects(0,run.S);
    return ok(held && alive && c.root.parent===E.scene,{held,alive});
  },
});


story('engine/combat-pools-reuse-lash-and-trap-state', {
  about: 'Tentacles and traps reuse state without released flags or old hit history.',
  setup(){fresh({bubbles:false,lash:false,elites:false});},
  play(){
    const {enemies:E,run}=G(), at=V(0,.1,0), e=E.spawn('roach',at), L=run.lash;
    L.strike(at,e,1,{});const strike=L.strikes[0];strike.released=true;strike.landed=true;L.reset();L.strike(at,e,1,{});
    const lash=L.strikes[0]===strike && !strike.released && !strike.landed && strike.target===e;
    L.reset();give('marble','legoBrick');const g=run.gadgets, c={center:at,feet:at,facing:0,power:run.power,mods:run.mods};
    const effects=run.mods.timed.flatMap(t=>t.effects), marble=effects.find(e=>e.kind==='marble'), brick=effects.find(e=>e.kind==='brick');
    g.fire(marble,c);g.fire(brick,c);const mb=g.marbles[0], br=g.bricks[0];mb.hit.add(e);g.reset();
    const released=mb.hit.size===0;g.fire(marble,c);g.fire(brick,c);
    const traps=released && g.marbles[0]===mb && mb.hit.size===0 && mb.trailT===0 && g.bricks[0]===br && br.age===0;
    return ok(lash && traps,{lash,traps});
  },
});


story('engine/combat-pools-bound-retained-models', {
  about: 'An oversized wave still spawns every model but retains at most 128 per kind for reuse.',
  setup(){},
  play(){
    const pool=new ModelPool(), records=[];
    for(let i=0;i<130;i++)records.push(pool.take('test',()=>({root:new THREE.Group()})));
    const distinct=new Set(records.map(p=>p.root)).size===130;
    records.forEach(p=>pool.release(p));const reused=pool.take('test',()=>{throw new Error('expected reuse');});
    return ok(distinct && pool.entries.length===128 && reused===records[0],{distinct,retained:pool.entries.length});
  },
});

story('engine/ladybug-and-missile-batches-plateau', {
  about: 'Repeated ladybug spawns and missile launches reuse geometry and batches while their animated parts remain independent.',
  setup() {},
  play() {
    const scene = new THREE.Scene(), b = new Batcher(scene), counts = [];
    let independent = true, shared = true;
    const meshes = root => { const out = []; root.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
    try {
      for (let i = 0; i < 6; i++) {
        const a = buildLadybug(), other = buildLadybug(), shot = buildMissile(), loaded = buildMissile(1.25);
        const roots = [a.body, other.body, shot.group, loaded.group];
        const parts = meshes(a.body), peers = meshes(other.body);
        shared &&= parts.every((m, k) => m.geometry === peers[k].geometry && m !== peers[k]);
        other.body.updateMatrixWorld(true);
        const before = peers.map(m => m.matrixWorld.toArray());
        a.anim(0.1, { shellK: 1, flyK: 1, wingK: 1, phase: 0, state: 'aim' });
        other.body.updateMatrixWorld(true);
        independent &&= peers.every((m, k) => m.matrixWorld.toArray().every((n, j) => n === before[k][j]));
        shot.flame.visible = false;
        independent &&= loaded.flame.visible && shot.flame !== loaded.flame;
        roots.forEach(root => { root.traverse(o => { o.visible = true; }); scene.add(root); b.track(root); });
        b.sync();
        roots.forEach(root => root.removeFromParent()); b.sync();
        counts.push([...b.groups.values()].reduce((n, mats) => n + mats.size, 0));
        independent &&= b.roots.size === 0 && [...b.groups.values()].every(mats => [...mats.values()].every(g => g.list.length === 0 && g.mesh.count === 0));
      }
      return ok(shared && independent && counts.every(n => n === counts[0]), { shared, independent, counts });
    } finally {
      for (const mats of b.groups.values()) for (const g of mats.values()) g.mesh?.dispose();
    }
  },
});

// each kind's own draws at rest: its geometry and material pairs, the eyes every bug shares left out (before the merge: mosquito 15, ladybug 17)
const OWN_DRAWS = { roach: 7, ants: 8, mosquito: 11, lanternfly: 6, ladybug: 16, spider: 7, housefly: 10, millipede: 4, cicada: 10, firefly: 6, butterfly: 5 };   // (roach and butterfly: +1, their plain real eyes)
story('engine/bugs-merge-their-rigid-parts', {
  about: 'A bug\'s rigid parts of one material draw as one: each kind has no more of its own instanced draws than OWN_DRAWS (the shared eyes left out), and a loaded missile is one draw a material (7, with its flame). What moves on its own still does: a mosquito\'s three thighs a side share one geometry but swing apart, and a ladybug\'s wing cases and legs move off its merged front.',
  setup() { fresh({ elites: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const eye = new Set();
    angryEyes().traverse((o) => { if (o.isMesh) eye.add(o.geometry); });
    // a ladybug's missile pod shows whenever its wing cases are open (in flight, on any frame), and is counted with the missile below
    const pairs = (root, all = false) => { const p = new Set(), pod = root.getObjectByName('missilePod'), was = pod?.visible; if (pod) pod.visible = false; root[all ? 'traverse' : 'traverseVisible']((o) => { if (o.isMesh && !eye.has(o.geometry)) p.add(o.geometry.id + ':' + o.material.id); }); if (pod) pod.visible = was; return p.size; };
    const draws = {};
    // (two steps: far bugs update on alternate frames, so one step may or may not reach this bug, by where the frame count stood when the story began)
    Object.keys(OWN_DRAWS).forEach((k, i) => { const e = spawn(k, near(-0.6 + (i % 4) * 0.4, 0.4 + Math.floor(i / 4) * 0.4), { still: true }); step(2); draws[k] = pairs(e.root); });
    const missile = pairs(buildMissile(1.25).group, true);
    // a flying mosquito's legs: the thighs sharing a geometry still swing apart, and on their own clocks
    const m = spawn('mosquito', near(0.3, -0.3), { hp: 9999 }), byGeo = new Map();
    m.root.traverse((o) => { if (o.isMesh) byGeo.set(o.geometry, [...(byGeo.get(o.geometry) || []), o]); });
    const thighs = [...byGeo.values()].filter((l) => l.length === 3), q = () => thighs.flat().map((o) => o.parent.quaternion.clone());
    step(10); const a = q(); step(20); const b = q();
    const swing = thighs.length === 2 && a.every((x, i) => x.angleTo(b[i]) > 1e-4) && a.slice(0, 3).some((x, i) => i && x.angleTo(a[0]) > 1e-4);
    // a ladybug opening up: the wing cases and legs move, the merged pronotum and head stay on the body
    const L = buildLadybug(), lb = L.body, rot = () => { const r = []; lb.traverse((o) => { if (o.isGroup) r.push(o.quaternion.clone()); }); return r; };
    const r0 = rot();
    L.anim(0.1, { shellK: 1, flyK: 1, wingK: 1, phase: 0, state: 'aim' });
    const moved = rot().filter((x, i) => x.angleTo(r0[i]) > 1e-4).length, elytra = lb.getObjectByName('elytron').rotation.x > 0.05;
    const within = Object.entries(OWN_DRAWS).every(([k, n]) => draws[k] <= n);
    return ok(within && missile <= 7 && swing && elytra && moved >= 8, { draws, missile, swing, elytra, moved });
  },
});

// Bug parts still mirrored with a negative scale, by kind (instances). Each draws inside out in the batcher's instanced draws; a
// cambered or solid part can't turn over like a flat wing (FLAT_MIRROR in critters.js), and its own mirrored geometry would add
// a draw a kind (OWN_DRAWS above), so they wait for the owner's call. Nothing may join this list, and a fixed kind leaves it.
const STILL_MIRRORED = { lanternfly: 2, spider: 1, housefly: 4, ladybug: 2, dragonfly: 2, butterfly: 2, firefly: 1, mantis: 3, worm: 3, wasp: 5 };   // (the worm's are its Mantis host's)
story('engine/no-mirrored-parts-in-batches', {
  about: 'No bug part drawn through the batcher has a negative determinant (a mirror by scale), which its instanced draw would show inside out; the flat wings (the Mosquito\'s, the Cicada\'s) turn over instead, and only the parts listed in STILL_MIRRORED wait.',
  setup() { fresh({ elites: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const mirrored = {}, m = new THREE.Matrix4(), turned = [];
    let batched = 0, off = 0, twoSided = true;
    Object.keys(CONTENT.enemies).forEach((k, i) => {
      G().enemies.clear();
      const e = spawn(k, near(-0.4 + (i % 5) * 0.2, 0.3 + Math.floor(i / 5) * 0.2), { still: true, hp: 9999 });
      step(2);
      batcher.sync();   // what the next frame draws: count this bug's own instances whose matrix mirrors (not leftovers of other stories)
      const own = new Set(), flipped = new Set(); e.root.traverse((o) => own.add(o));
      for (const g of batcher.all) for (let j = 0; j < g.n; j++) if (own.has(g.list[j]) && m.fromArray(g.mesh.instanceMatrix.array, j * 16).determinant() < 0) flipped.add(g.list[j]);
      const n = flipped.size;   // its parts, each once (a pooled Wasp's wings, put back after a death, can be gathered twice)
      batched += batcher.drawn > 0;
      if (n) mirrored[k] = n;
      // a wing turned over lands every corner where the mirror put it (it is flat), and shows both faces
      e.root.traverse((o) => {
        const h = !o.isMesh ? null : o.rotation.z === Math.PI ? o : o.parent.rotation.z === Math.PI ? o.parent : null;   // turned itself, or its holder
        if (!h) return;
        turned.push(k);
        const mirror = h.parent.matrixWorld.clone().multiply(new THREE.Matrix4().compose(h.position, new THREE.Quaternion(), V(-h.scale.x, h.scale.y, h.scale.z)));
        if (h !== o) mirror.multiply(o.matrix);
        const p = o.geometry.attributes.position, a = V(), b = V();
        for (let j = 0; j < p.count; j++) { a.fromBufferAttribute(p, j).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(p, j).applyMatrix4(mirror); off = Math.max(off, a.distanceTo(b)); }
        twoSided &&= o.material.side === THREE.DoubleSide;
      });
    });
    const extra = Object.entries(mirrored).filter(([k, n]) => n > (STILL_MIRRORED[k] || 0));
    const stale = Object.entries(STILL_MIRRORED).filter(([k, n]) => (mirrored[k] || 0) < n);
    return ok(batched > 10 && !extra.length && !stale.length && !mirrored.mosquito && !mirrored.cicada
      && turned.filter((k) => k === 'mosquito').length === 1 && turned.filter((k) => k === 'cicada').length === 2 && off < 1e-6 && twoSided, { mirrored, extra, stale, batched, turned, off, twoSided });
  },
});

story('engine/far-bugs-animate-at-half-rate', {
  about: 'A bug near the jelly and on screen animates every frame; one far away, or behind the camera, animates on alternate frames with both frames\' time, so its legs keep the same pace.',
  setup() { setupFight({ bubbles: false, lash: false, waves: false }); },
  play() {
    const { fx } = G(), cam = fx.camera;
    step(5);
    const behind = cam.position.clone().addScaledVector(cam.getWorldDirection(V()), -0.25).setY(G().player.position.y);
    const bugs = { near: roachAt(0.15, 0), far: roachAt(2.2, 0), behind: spawn('roach', behind, { still: true, hp: 9999 }) };
    const seen = {};
    for (const [k, e] of Object.entries(bugs)) { const a = e.anim; seen[k] = { calls: 0, t: 0 }; e.anim = (dt, x) => { seen[k].calls++; seen[k].t += dt; a(dt, x); }; }
    step(20);
    const half = (s) => s.calls >= 9 && s.calls <= 11 && Math.abs(s.t - 20 / 60) < 1.5 / 60;
    return ok(seen.near.calls === 20 && half(seen.far) && half(seen.behind), seen);
  },
});

story('engine/crowd-hits-keep-their-flash', {
  about: 'Past --fx-hits-per-frame hit effects in one frame, the rest keep only their flash (no sparks); the next frame has the full budget again. No hit draws a floor ring.',
  setup() { fresh({ bubbles: false, lash: false }); },
  play() {
    const { fx } = G(), budget = fx.hitBudget, at = G().player.position.clone();
    fx.update(0);
    const glow0 = fx.glow.count, rings0 = fx.rings.filter((r) => r.alive).length;
    for (let i = 0; i < budget + 4; i++) fx.impact(at, 0x9fe8ff, 0.02, 10);
    const glow = fx.glow.count - glow0, rings = fx.rings.filter((r) => r.alive).length - rings0;
    fx.update(0);
    const g1 = fx.glow.count; fx.impact(at, 0x9fe8ff, 0.02, 10);
    const fullAgain = fx.glow.count - g1 === 11;
    return ok(glow === budget * 11 + 4 && rings === 0 && fullAgain, { budget, glow, rings, fullAgain });
  },
});

// A see-through two-sided piece is drawn twice (back faces, then front) unless it sets forceSinglePass: a
// program-state change and a draw each, on a phone's CPU. Every moment the phone bench plays has none left
// shown but the exceptions named here (src/apartment.js TWO_PASS: folded curtains sort wrong in one pass).
const twoPass = async (page) => {
  const K = await import('./kit.js'), { nav } = await import('../stages.js'), { MOMENTS } = await import('../bench-moments.js');
  const found = {};
  for (const name of Object.keys(MOMENTS[page])) {
    MOMENTS[page][name]({ K, G: G(), nav }); step(30);
    const on = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    G().APT.scene.traverse((o) => {
      if (!(o.isMesh || o.isPoints || o.isLine) || !on(o) || !o.layers.test(G().APT.camera.layers)) return;
      for (const m of [].concat(o.material)) if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) (found[name] ||= new Set()).add(o.name || o.parent?.name || m.type);
    });
  }
  return Object.fromEntries(Object.entries(found).map(([k, v]) => [k, [...v]]));
};
const draw = (page, exceptions) => async () => {
  const found = await twoPass(page), bad = Object.values(found).flat().filter((n) => !exceptions.test(n));
  return ok(!bad.length, { found, unexpected: bad });
};
const ABOUT = 'No see-through two-sided piece shown in any phone-bench moment of this act is drawn twice, except the named exceptions (folded sheer curtains).';
// The curtains are the exception in every act: the whole apartment loads in each act, and in CI's shard order an
// earlier story can leave the bedroom's curtains shown in an act 1 page.
const TWO_PASS = /^Sheer_curtain/;
story('engine/see-through-pieces-draw-once', { about: ABOUT, setup() {}, play: draw('act1', TWO_PASS) });
story('engine/see-through-pieces-draw-once-act3', { act: 3, about: ABOUT, setup() {}, play: draw('act3', TWO_PASS) });
story('engine/see-through-pieces-draw-once-act4', { act: 4, about: ABOUT, setup() {}, play: draw('night4', TWO_PASS) });
story('engine/see-through-pieces-draw-once-arena', { act: 4, scene: 2, about: ABOUT, setup() {}, play: draw('arena', TWO_PASS) });

// C4 (phone perf): a far or off-screen bug that's only walking sweeps on alternate frames with both frames' time
// walk a Cockroach from 2.2 m off for `secs` at `fps`; lazy: false makes it sweep every frame (its attack words reach that far)
// open floor 2.2 m from the jelly, with nothing in the way: where a far bug walks in from
function openFloor() {
  const { world, player } = G(), P = player.position, eye = V(P.x, P.y + 0.02, P.z), dir = V();
  for (let a = 0; a < 32; a++) {
    dir.set(Math.cos(a / 32 * Math.PI * 2), 0, Math.sin(a / 32 * Math.PI * 2));
    if (world.castAll(eye, dir, 2.5)) continue;
    const at = eye.clone().addScaledVector(dir, 2.2), floor = world.castAll(at, V(0, -1, 0), 0.1);
    if (floor) return at.setY(floor.point.y + 0.001);
  }
  return null;
}
function farWalk(fps, secs, lazy, at) {
  const { enemies, GAME } = G();
  const e = spawn('roach', at);
  e.phase = 0;
  if (!lazy) e.T = { ...e.T, reach: Infinity };
  for (let i = 0; i < Math.round(fps / 3); i++) GAME.step(1 / fps);   // up to speed first (a third of a second)
  const from = e.pos.clone().addScaledVector(e.vel, e.moveDt || 0).setY(0), was = enemies.moveGround;
  let sweeps = 0;
  enemies.moveGround = function (b, ...a) { if (b === e) sweeps++; return was.call(this, b, ...a); };
  try { for (let i = 0; i < Math.round(secs * fps); i++) GAME.step(1 / fps); } finally { enemies.moveGround = was; }
  // (a skipped frame's step is still to come: it's at most one frame behind, so count where that step takes it)
  const k = e.moveDt || 0, r = { went: Math.hypot(e.pos.x + e.vel.x * k - from.x, e.pos.z + e.vel.z * k - from.z), behind: k, sweeps, frames: Math.round(secs * fps) };
  enemies.kill(e, true);
  return r;
}
for (const fps of [30, 60]) story(`engine/far-bugs-walk-as-far-on-alternate-sweeps-${fps}fps`, {
  about: `At ${fps} fps a Cockroach walking 2 m off sweeps on alternate frames with both frames' time, and covers the same distance over two seconds (within 1%) as one that sweeps every frame.`,
  setup() { setupFight({ bubbles: false, lash: false, waves: false }); steadyBugs(); step(5); },
  play() {
    const at = openFloor();
    if (!at) return ok(false, { error: 'no open floor 2.2 m off' });
    // two seconds, not one: a Cockroach's dash-and-stop rhythm puts its pause at a different spot on each sweep pattern, a few mm apart, which is over 1% of a 0.3 m/s bug's first second
    const half = farWalk(fps, 2, true, at), every = farWalk(fps, 2, false, at);
    const same = every.went > 0.2 && Math.abs(half.went - every.went) / every.went < 0.01;
    return ok(same && half.behind <= 1 / fps + 1e-6 && every.sweeps === every.frames && half.sweeps <= Math.ceil(half.frames / 2) + 3, { half, every });
  },
});

story('engine/far-bug-sweeping-alternate-frames-stays-behind-a-wall', {
  about: 'A Cockroach on the far side of a wall from the jelly, too far to be drawn up close, walks into the wall on alternate frames with twice the step, and never comes through it.',
  setup() { setupFight({ bubbles: false, lash: false, waves: false }); step(5); },
  play() {
    const { world, player, enemies, GAME } = G(), P = player.position, eye = V(P.x, P.y + 0.02, P.z);
    // the first wall more than 1.6 m off, looking round the jelly
    let wall = null, dir = V();
    for (let a = 0; a < 32 && !wall; a++) {
      dir.set(Math.cos(a / 32 * Math.PI * 2), 0, Math.sin(a / 32 * Math.PI * 2));
      const h = world.castAll(eye, dir, 4);
      if (h && h.distance > 1.7 && h.normal && Math.abs(h.normal.y) < 0.3) wall = h;
    }
    if (!wall) return ok(false, { error: 'no wall found' });
    const at = wall.point.clone().addScaledVector(dir, 0.3).setY(P.y + 0.02);   // (30 cm: past a thin wall too, the hallway opening's 4 cm, with room to walk up to it)
    const e = spawn('roach', at), from = e.pos.clone();
    let sweeps = 0, frames = 0, through = false;
    const was = enemies.moveGround;
    enemies.moveGround = function (b, ...a) { if (b === e) sweeps++; return was.call(this, b, ...a); };
    try {
      for (; frames < 240; frames++) {
        GAME.step(1 / 60);
        if ((e.pos.x - wall.point.x) * dir.x + (e.pos.z - wall.point.z) * dir.z < -0.005) through = true;
      }
    } finally { enemies.moveGround = was; }
    const walked = Math.hypot(e.pos.x - from.x, e.pos.z - from.z);   // (it really walked up to the wall: not stuck where it started)
    return ok(!through && !e.dead && walked > 0.05 && sweeps < frames * 0.6, { wallAt: +wall.distance.toFixed(2), walked: +walked.toFixed(3), sweeps, frames, through });
  },
});

story('engine/hidden-pieces-wait-to-be-placed-until-they-show', {
  about: "A frame's matrix pass walks every bug's parts once (not again for its batch) and leaves a hidden pooled piece as it was; the frame it shows, it's drawn where it stands.",
  setup() { setupFight({ bubbles: false, lash: false, waves: false }); step(2); },
  play() {
    const { APT, GAME } = G(), scene = APT.scene, e = roachAt(0.2, 0);
    step(1);
    const piece = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial());
    piece.visible = false; scene.add(piece);
    GAME.render();
    piece.position.set(1, 2, 3);
    let bugPart = 0;
    const part = e.mesh.children[0] || e.mesh, own = part.updateMatrixWorld;
    part.updateMatrixWorld = function (f) { bugPart++; return own.call(this, f); };
    try { GAME.render(); } finally { delete part.updateMatrixWorld; }
    const waited = piece.matrixWorld.elements[12] === 0;
    piece.visible = true;
    GAME.render();
    const placed = piece.matrixWorld.elements[12] === 1 && piece.matrixWorld.elements[13] === 2 && piece.matrixWorld.elements[14] === 3;
    scene.remove(piece); piece.geometry.dispose(); piece.material.dispose();
    return ok(bugPart === 1 && waited && placed, { bugPart, waited, placed });
  },
});

story('engine/a-quiet-frame-allocates-little', {
  about: 'A quiet frame makes no new garbage in the per-frame paths that used to: the gadget options and the jelly scratch points are one object frame to frame, the nearby-collider lists are refilled in place, sparks live in typed arrays, and a damage number keeps its text length and last-written styles.',
  setup() { fresh({ bubbles: false, lash: false }); },
  play() {
    // (a heap reading in headless Chromium is too coarse to cap, so this holds the reuse itself)
    const { run, world, fx, player } = G();
    step(5);
    const ctx = run._gadgetCtx, origin = run._origin, mouth = run._mouth, near = world.nearby, spheres = world.nearbySpheres;
    player.position.x += 3; world.focus(player.position, 1);   // far enough for the nearby lists to be rebuilt
    step(5);
    const sameRun = !!ctx && run._gadgetCtx === ctx && run._origin === origin && run._mouth === mouth;
    const sameLists = world.nearby === near && world.nearbySpheres === spheres && near.length > 0 && near.length <= world.colliders.length;
    const markers = run.markers() === run.markers();
    fx.glow.clear(); fx.glow.emit(player.position, new THREE.Color(1, 0.5, 0.2), 0.01, 0, 0.5, 1, V(0, 1, 0), 2);
    const flat = fx.glow.d instanceof Float64Array && fx.glow.count === 1, before = fx.glow.d;
    fx.glow.update(0.1); const alive = fx.glow.count === 1 && fx.glow.d === before; fx.glow.update(1);
    const gone = fx.glow.count === 0 && fx.glow.n === 0;
    fx.number(player.position.clone(), '12', '#fff', 14);
    const n = fx.nums.find((x) => x.alive); fx.update(1 / 60);
    const len = n.len === n.glyph.textContent.length && n.len === 2, cached = typeof n.wrote.transform === 'string' && n.el.style.transform !== '';
    const roach = roachAt(0.2, 0.1); step(3);
    const key = roach.shadowKey === `bug:${roach.T.model || roach.type}` && (roach.shadowKey = 'bug:kept') === 'bug:kept';   // its shadow key is made once, then read back
    const take = world._take; world.sweepNearby(new THREE.Box3(V(-1, 0, -1), V(1, 1, 1))); const out = world.sweepNearby(new THREE.Box3(V(-1, 0, -1), V(1, 1, 1)));
    const sweeps = world._take === take && out === world.sweepCandidates && world.sweepN > 0 && out.slice(0, world.sweepN).every((i, k) => !k || out[k - 1] < i);   // one callback, one list, in index order
    return ok(sameRun && sameLists && markers && flat && alive && gone && len && cached && key && sweeps, { sameRun, sameLists, markers, flat, alive, gone, len, cached, key, sweeps });
  },
});

story('engine/short-casts-skip-colliders-out-of-reach', {
  about: "A ray only looks at the nearby colliders whose box its reach can touch (a prism bolt's step skips nearly all of them), and every hit is the one the full nearby list gives: distance, piece, point and normal.",
  setup() { fresh({ bubbles: false, lash: false }); },
  play() {
    const { world, player } = G();
    step(2); world.focus(player.position, 1);
    const P = player.position, box = world.nearbyBox, hit = (h) => h && [h.distance, h.mesh?.uuid, h.point.x, h.point.y, h.point.z, h.normal.x, h.normal.y, h.normal.z].join();
    let rays = 0, hits = 0, same = 0, reached = 0, shortRays = 0;
    for (let i = 0; i < 400; i++) {   // fixed rays round the jelly: short ones (a bolt's step, a foot probe) and long ones, every way
      const o = V(P.x + Math.sin(i * 1.3) * 0.5, P.y + 0.01 + (i % 7) * 0.04, P.z + Math.cos(i * 0.7) * 0.5);
      const d = V(Math.sin(i * 2.1), Math.cos(i * 1.7) - (i % 3 ? 0.8 : 0), Math.sin(i * 0.9)).normalize(), far = i % 4 ? 0.01 + (i % 5) * 0.03 : 3;
      const a = hit(world.cast(o, d, far));
      world.nearbyBox = null; const b = hit(world.cast(o, d, far)); world.nearbyBox = box;
      rays++; if (a) hits++; if (a === b) same++;
      if (far === 0.01) shortRays++;
      if (far === 0.01) for (let k = 0; k < world.nearby.length; k++) if (!(o.x - far > box[k * 6 + 3] || o.x + far < box[k * 6] || o.y - far > box[k * 6 + 4] || o.y + far < box[k * 6 + 1] || o.z - far > box[k * 6 + 5] || o.z + far < box[k * 6 + 2])) reached++;
    }
    const looked = +(reached / shortRays).toFixed(1), nearby = world.nearby.length;
    return ok(same === rays && hits > 40 && looked < nearby * 0.25, { rays, hits, same, nearby, looked });
  },
});

story('engine/a-steady-glow-uploads-nothing', {
  about: 'A held glow that stays put and keeps its colour, size and alpha is sent to the graphics card once; the second identical frame sends no GlowPoints buffer, and a move sends position again at once.',
  setup() { fresh({ bubbles: false, lash: false }); },
  play() {
    const { fx } = G(), gl = fx.glow, a = gl.points.geometry.attributes, col = new THREE.Color(1, 0.4, 0.2);
    const vers = () => [a.position.version, a.color.version, a.size.version, a.alpha.version];
    const held = (x) => { gl.clear(); gl.hold(V(x, 1, 2), col, 0.05, 0.8); gl.update(1 / 60); return vers(); };
    gl.clear(); gl.update(1 / 60);
    const first = held(0), second = held(0), third = held(0);
    const steady = second.every((v, i) => v === first[i]) && third.every((v, i) => v === first[i]);
    const moved = held(0.5);
    const moveSends = moved[0] > third[0] && moved[1] === third[1] && moved[2] === third[2] && moved[3] === third[3];
    gl.clear(); gl.update(1 / 60);
    const back = held(0.5), regrew = back[0] > moved[0];   // gone a frame and back: sent again
    return ok(steady && moveSends && regrew, { first, second, third, moved, back });
  },
});

story('engine/opaque-pieces-draw-grouped-by-program', {
  about: 'The renderer sorts opaque pieces by shader program before material (boot.js), so materials sharing a program draw back to back: in a drawn frame of a 14-bug crowd, the opaque list never returns to a program it already left within one render order.',
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, GAME } = G();
    for (let i = 0; i < 14; i++) spawn(['roach', 'ants', 'mosquito', 'lanternfly'][i % 4], near(Math.cos(i) * 0.3, Math.sin(i) * 0.3), { hp: 1e6 });
    step(2);
    const R = APT.renderer, props = R.properties, rbd = R.renderBufferDirect;
    const pid = (m) => props.get(m).currentProgram?.id ?? 1e9;
    let list = [];   // the main picture's opaque list as it is drawn (read at once: three reuses its items)
    R.renderBufferDirect = function (cam, scene, ...rest) { const l = scene?.isScene ? R.renderLists.get(scene, 0).opaque : list; if (l.length > list.length) list = l.map((it) => ({ groupOrder: it.groupOrder, renderOrder: it.renderOrder, program: pid(it.material) })); return rbd.call(this, cam, scene, ...rest); };
    try { GAME.render(); } finally { R.renderBufferDirect = rbd; }
    let back = 0, runs = 0;
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1], b = list[i];
      if (a.groupOrder !== b.groupOrder || a.renderOrder !== b.renderOrder) continue;
      if (b.program < a.program) back++;
      if (b.program !== a.program) runs++;
    }
    return ok(list.length > 20 && back === 0, { pieces: list.length, switches: runs, back });
  },
});

story('collision/a-sweep-ignores-triangles-out-of-reach', {
  about: 'A sphere swept into a wall beside tilted boxes (whose bounds overlap the sweep but whose faces stay out of its reach) hits the wall at the same distance, point and normal as with the wall alone, and misses alike: skipping triangles farther than the radius plus the path, and colliders whose box misses the sweep, changes no result.',
  setup() {},
  play() {
    const mat = new THREE.MeshBasicMaterial(), wallGeo = new THREE.BoxGeometry(0.02, 0.4, 0.4), cube = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    const build = (clutter) => {
      const g = new THREE.Group(), wall = new THREE.Mesh(wallGeo, mat); wall.position.set(0.5, 0.2, 0); g.add(wall);
      if (clutter) for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(cube, mat); b.position.set(0.05 + i * 0.045, 0.2, i % 2 ? 0.15 : -0.15); b.rotation.set(0.6, 0.785, 0.5); g.add(b); }
      g.updateMatrixWorld(true);
      const w = new World(g, { staticScene: true }); w.focus(V(0.25, 0.2, 0), 2); return w;
    };
    const sweep = (w, from, d, r) => { const hit = { normal: V(), point: V() }; const h = w.sweepSphere(from, d, r, hit); return { h, d: +(hit.distance ?? 0).toFixed(9), n: hit.normal.toArray().map((x) => +x.toFixed(9)), p: hit.point.toArray().map((x) => +x.toFixed(9)) }; };
    const lone = build(false), busy = build(true), rows = [];
    for (const [from, d, r] of [[V(0, 0.2, 0), V(1, 0, 0), 0.05], [V(0, 0.2, 0.02), V(0.8, 0, -0.04), 0.03], [V(0.47, 0.2, 0), V(0.1, 0, 0), 0.04], [V(0, 0.2, 0), V(0.2, 0, 0), 0.02]]) rows.push([sweep(lone, from, d, r), sweep(busy, from, d, r)]);
    const same = rows.every(([a, b]) => JSON.stringify(a) === JSON.stringify(b));
    const wallAt = Math.abs(rows[0][1].d - 0.44) < 1e-4 && rows[0][1].h && !rows[3][1].h;
    return ok(same && wallAt, { rows });
  },
});
