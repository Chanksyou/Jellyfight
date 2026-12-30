// Stories: the Look screen's jelly parts. Every bell shows its arms, the second color lights the rim
// and the tentacle tips, the tentacles keep their color, and every arm style, tentacle style, bell
// pattern and new bell (character.js OPTIONS, SPECIES) builds into something you can see.
import * as THREE from 'three';
import { SPECIES, OPTIONS, DEFAULT_LOOK, PRINTS, buildCharacter } from '../character.js';
import { LOOK } from '../look.js';
import { juice } from '../juice.js';
import { WILD_EYES, WILD_TENTACLES, WILD_ARMS } from '../wild.js';
import { blastHits } from '../vfx.js';
import { fresh, ok, story } from './kit.js';

const ACC = '#ff00ff', idle = { speed: 0, walkSpeed: 1, grounded: true, vy: 0 };
const build = (look) => { const c = buildCharacter({ accent: ACC, ...look }, 1); c.update(1 / 60, idle); c.root.updateMatrixWorld(true); return c; };
// the arms: everything drawn in the arm material (the second color, unmixed)
const armsOf = (c) => { const out = []; c.root.traverse((o) => { if (o.isMesh && o.material.side === THREE.DoubleSide && o.material.color?.equals(new THREE.Color(ACC))) out.push(o); }); return out; };
// a mesh's vertices, summed, to tell two shapes apart
const shape = (list) => list.reduce((a, o) => { const p = o.geometry.attributes.position.array; let s = 0; for (let i = 0; i < p.length; i++) s += Math.abs(p[i]) * (1 + (i % 7)); return a + s; }, 0);

story('look/arms-show-on-every-jelly', {
  about: 'Every bell has at least four oral arms, and they hang below the rim and its fringe, so they show from the side.',
  setup() {},
  play() {
    const bad = [], seen = {};
    for (const [id, sp] of Object.entries(SPECIES)) {
      const c = build({ body: id }), arms = armsOf(c), bell = c.root.getObjectByName('Face').parent;
      const rimY = bell.getWorldPosition(new THREE.Vector3()).y, fringe = sp.fringe ? sp.fringe[2] : 0;
      const low = Math.min(...arms.map((o) => new THREE.Box3().setFromObject(o).min.y));
      seen[id] = { arms: arms.length, below: +(rimY - fringe - low).toFixed(3) };
      if (arms.length < 4 || rimY - fringe - low < 0.1) bad.push(id);
      c.dispose();
    }
    return ok(!bad.length, { bad, seen });
  },
});

story('look/second-color-lights-rim-and-tips', {
  about: 'The second color (the arms) also lights the rim and every tentacle tip, while the tentacles glow in the bell color without bleaching to white.',
  setup() {},
  play() {
    const c = build({ body: 'nettle', color: '#2050ff' }), rig = c.tentacles;
    const trim = new THREE.Color(ACC);
    let rim = false;
    c.root.traverse((o) => { if (o.isMesh && o.geometry.type === 'TorusGeometry' && o.material.emissive?.equals(trim)) rim = true; });
    const tips = rig.list.every((T) => T.tipMat !== T.mat && T.tipMat.color.equals(trim));
    const own = rig.list.every((T) => T.mat.color.equals(new THREE.Color('#2050ff')) && T.baseGlow === LOOK.num('jelly-tentacle-glow', 0.75) * 1 && T.baseGlow < 1.3);
    // a Lash still burns the whole tentacle, tip included, and the tip comes back to its color
    rig.aim(0, c.root.localToWorld(new THREE.Vector3(0, 0.2, 2)), 1);
    c.update(1 / 60, idle);
    const strike = rig.list[0].tipMat.emissive.equals(rig.list[0].mat.emissive);
    rig.aim(0, null);
    c.update(1 / 60, idle);
    const back = rig.list[0].tipMat.emissive.equals(rig.list[0].tipEmissive);
    c.dispose();
    return ok(rim && tips && own && strike && back, { rim, tips, own, strike, back });
  },
});

story('look/arm-and-tentacle-styles', {
  about: 'Every arm style and tentacle style changes the jelly: pom-poms end in a puff, ribbons are flat, beads bulge, curls wind, and the reach stays the same. The new world\'s are one draw an arm and one for all the tentacles, as the plain ones are, still burn on a Lash, and their lights hold still under Reduce effects.',
  setup() {},
  play() {
    const arms = {}, tents = {};
    for (const [id] of OPTIONS.arms) { const c = build({ body: 'nettle', arms: id }), a = armsOf(c); arms[id] = { n: a.length, shape: shape(a) }; c.dispose(); }
    for (const [id] of OPTIONS.tentacles) {
      const c = build({ body: 'nettle', tentacles: id }), rig = c.tentacles;
      for (let i = 0; i < 30; i++) c.update(1 / 60, idle);
      tents[id] = { shape: shape(rig.list.map((T) => T.mesh)), length: rig.length };
      c.dispose();
    }
    const n = SPECIES.nettle.arms.n;
    const armsOk = arms.pompoms.n === 2 * n && ['curly', 'streamers', 'pompoms'].every((k) => Math.abs(arms[k].shape - arms.frilly.shape) > 1e-3);
    const tentsOk = ['curly', 'beaded', 'ribbon'].every((k) => Math.abs(tents[k].shape - tents.straight.shape) > 1e-3) && Object.values(tents).every((t) => t.length === tents.straight.length);
    // the new world's (wild-limbs.js)
    const draws = (c) => { let k = 0; c.root.traverse((o) => { if (o.isMesh) k++; }); return k; }, plain = build({ body: 'nettle' }), most = draws(plain), wild = {}, calm = juice.calm;
    plain.dispose();
    try {
      for (const id of Object.keys(WILD_ARMS)) {
        const c = build({ body: 'nettle', arms: id }), own = [];
        c.root.traverse((o) => { if (o.isMesh && o.geometry.attributes.armDepth) own.push(o); });
        wild[id] = own.length === n && draws(c) === most && own.every((o) => o.geometry.attributes.position.array.every(Number.isFinite));
        arms[id].shape = shape(own); c.dispose();
      }
      for (const id of Object.keys(WILD_TENTACLES)) {
        const c = build({ body: 'nettle', tentacles: id }), rig = c.tentacles, clock = rig.uniforms.uLimbT, at = (reduced) => { juice.calm = reduced; const t = clock.value; c.update(1 / 60, idle); return clock.value > t; };
        const runs = at(false), still = !at(true);
        rig.aim(0, c.root.localToWorld(new THREE.Vector3(0, 0.2, 2)), 1); c.update(1 / 60, idle);
        const burns = rig.glows[0].w === 1 && rig.glows[1].w === 0;
        wild[id] = runs && still && burns && draws(c) === most; c.dispose();
      }
    } finally { juice.calm = calm; }
    const shapes = new Set([...Object.values(arms), ...Object.values(tents)].map((x) => x.shape.toFixed(3)));
    return ok(armsOk && tentsOk && Object.values(wild).every(Boolean) && shapes.size === OPTIONS.arms.length + OPTIONS.tentacles.length, { arms, tents, wild });
  },
});

story('look/new-world-eyes', {
  about: 'The new world\'s eyes are one flat painted piece each: a pair on every species, inside the bell\'s face, and they blink.',
  setup() {},
  play() {
    const bad = [];
    for (const body of Object.keys(SPECIES)) for (const eyes of Object.keys(WILD_EYES)) {
      const c = build({ body, eyes, mouth: 'none' }), own = [];
      c.root.getObjectByName('Face').traverse((o) => { if (o.isMesh) own.push(o); });
      c.wince(0.2); c.update(1 / 60, idle);
      const shut = own.every((o) => o.parent.scale.y < 0.5);
      if (own.length !== 2 || !own.every((o) => o.material.map && o.geometry.attributes.position.array.every(Number.isFinite)) || !shut) bad.push(`${body}/${eyes}`);
      c.dispose();
    }
    return ok(!bad.length, { bad });
  },
});

story('look/every-pattern-paints-the-bell', {
  about: 'Every bell pattern paints something different on the inner bell.',
  setup() {},
  play() {
    const sums = {};
    for (const [id] of OPTIONS.pattern) {
      const c = build({ body: 'nettle', pattern: id });
      let canvas = null;
      c.root.traverse((o) => { if (!canvas && o.isMesh && o.material.emissiveMap?.image) canvas = o.material.emissiveMap.image; });
      const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7;
      sums[id] = s;
      c.dispose();
    }
    const distinct = new Set(Object.values(sums)).size === OPTIONS.pattern.length;
    return ok(distinct, { sums });
  },
});

story('look/new-bells', {
  about: 'The Gem bell is cut into flat facets and the Comb Jelly\'s rainbow rows ripple down it as it swims.',
  setup() {},
  play() {
    const g = build({ body: 'gem' });
    let faceted = false;
    g.root.traverse((o) => { if (o.isMesh && !o.geometry.index && o.geometry.attributes.position.count === 6 * 4 * 6) faceted = true; });
    g.dispose();
    const c = build({ body: 'comb' });
    let rows = null;
    c.root.traverse((o) => { if (o.isMesh && o.material.blending === THREE.AdditiveBlending && o.material.map?.wrapT === THREE.RepeatWrapping) rows = o.material.map; });
    const before = rows?.offset.y;
    c.update(0.5, idle);
    const ripples = !!rows && rows.offset.y !== before;
    c.dispose();
    return ok(faceted && ripples, { faceted, ripples });
  },
});

// ---- the rest pose (character.js restPose) -------------------------------------------------------
// A hash of every mesh's world-space vertices, rounded to 1e-5, for one look held in its rest pose.
// src/stories/rest-pose.json has the hashes recorded before any motion change: motion work must
// leave them the same (the LOOK doesn't change, only how it moves).
export function restPoseHash(look) {
  const c = buildCharacter({ accent: ACC, ...look }, 1);
  c.restPose();
  c.root.updateMatrixWorld(true);
  let h = 2166136261 >>> 0, n = 0;
  const v = new THREE.Vector3();
  c.root.traverse((o) => {
    if (!o.isMesh || o.userData.titleOnly) return;   // (the title's finer fringe is not the jelly's look in play)
    n++;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      for (const x of [v.x, v.y, v.z]) { h = Math.imul(h ^ (Math.round(x * 1e5) | 0), 16777619) >>> 0; }
    }
  });
  c.dispose();
  return `${n}:${h.toString(16)}`;
}
export const restPoseKeys = () => Object.keys(SPECIES).flatMap((body) => OPTIONS.arms.flatMap(([arms]) => OPTIONS.tentacles.map(([tentacles]) => ({ body, arms, tentacles }))));

story('look/rest-pose-unchanged', {
  about: 'Every species, arm style and tentacle style, held in its rest pose, still has exactly the vertices it was recorded with: motion work changes how the jelly moves, never how it looks.',
  setup() {},
  async play() {
    const fixture = await (await fetch('src/stories/rest-pose.json')).json();
    const bad = [], keys = restPoseKeys();
    for (const k of keys) { const id = `${k.body}/${k.arms}/${k.tentacles}`; if (restPoseHash(k) !== fixture[id]) bad.push(id); }
    return ok(!bad.length && Object.keys(fixture).length === keys.length, { bad: bad.slice(0, 8), count: bad.length, recorded: Object.keys(fixture).length, looks: keys.length });
  },
});

// Not a timing test (CI boxes vary): counts the chain points a jelly steps in one update at 30 fps,
// so a motion change that makes every jelly several times dearer shows up here, not on a phone.
// Raise it on purpose, with the bench numbers (jelly-motion in the PR), never to make a test pass.
const MOTION_WORK_BUDGET = 1200;   // chain points per avatar.update at dt 1/30 (today's worst species: see `seen`)
story('engine/jelly-motion-budget', {
  about: 'One update of any jelly at 30 fps steps no more chain points than the budget (substeps x points on every tentacle and every oral arm).',
  setup() {},
  play() {
    const seen = {};
    for (const body of Object.keys(SPECIES)) {
      const c = buildCharacter({ accent: ACC, body }, 1);
      c.update(1 / 30, idle);   // the first frame only places the chains
      c.update(1 / 30, idle);
      seen[body] = (c.tentacles ? c.tentacles.work : 0) + (c.arms ? c.arms.work : 0);
      c.dispose();
    }
    const worst = Math.max(...Object.values(seen));
    return ok(worst > 0 && worst <= MOTION_WORK_BUDGET, { worst, budget: MOTION_WORK_BUDGET, seen });
  },
});

for (const phone of [true, false]) story(`${phone ? 'phone/' : 'look/'}jelly-drawn-bigger-picture-only`, {
  phone,
  about: `On a ${phone ? 'phone' : 'desktop'} the jelly is drawn bigger by --${phone ? 'phone-' : ''}jelly-draw (the picture only): its Evolution pieces and the shield follow the drawn height, and its hit size does not change.`,
  setup() {},
  play() {
    const G = window, run = G.run, want = LOOK.num(phone ? 'phone-jelly-draw' : 'jelly-draw', 1), root = G.player.avatar.root;
    const drawn = run.adorn.h / run.cfg.height;
    const box = new THREE.Box3().setFromObject(root), tall = box.max.y - box.min.y;
    const hit = G.player.cfg.radius, same = Math.abs(hit - 0.0306 * LOOK.num('jelly-scale', 1)) < 1e-9;
    return ok(want > 1 && Math.abs(root.scale.x - want) < 1e-6 && Math.abs(drawn - want) < 1e-6 && tall > 0 && same, { scale: root.scale.x, drawn, tall, hit });
  },
});

// (the apartment's own size and view: the two above, camera/ and phone/)
for (const world of ['jungle', 'mire', 'shore', 'coast']) story(`${world}/the-jelly-is-as-big-as-it-looks`, {
  about: 'In the new world the view is further back and flatter, and the jelly is really as big as it is drawn (--new-world-* in look.css): a Blast that stops just short of an apartment-sized jelly hits it, one that stops short of what you see does not, and from level ground you see at least 0.95 m ahead on a phone.',
  [world]: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { player, tpc } = window, C = player.cfg, k = LOOK.num('jelly-scale', 1), P = player.position, from = (d) => new THREE.Vector3(P.x + d, P.y + 0.05, P.z);
    const small = { radius: 0.0306, height: 0.08925 }, r = 0.1, near = from(r + 0.035), far = from(r + C.radius + 0.002);
    const hits = [blastHits(near, r, P, small), blastHits(near, r, P, C), blastHits(far, r, P, C)];
    const view = tpc.distance === LOOK.num('camera-distance-phone', 0) && tpc.cfg.pitch === LOOK.num('camera-tilt', 0);
    const d = tpc.distance, tilt = tpc.cfg.pitch, ahead = (d * Math.sin(tilt) + tpc.cfg.height) / Math.tan(tilt - tpc.cfg.fov * Math.PI / 360) - d * Math.cos(tilt);   // where the top of the screen meets level ground
    return ok(k > 1.2 && Math.abs(C.radius - 0.0306 * k) < 1e-9 && player.avatar.root.scale.x === 1 && hits.join() === 'false,true,false' && view && ahead > 0.95, { k, radius: C.radius, drawn: player.avatar.root.scale.x, hits, view, ahead });
  },
});

story('look/wardrobe-draft-and-gift', {
  about: 'Try looks safely, pin a species, keep a name, save a slot and claim one gift. Cancel reverts only the draft.',
  setup() {},
  async play() {
    const { bank, FEATS_KEY, PEARLS_KEY, claim, GOAL } = await import('../cosmetics.js');
    const keys = [FEATS_KEY,PEARLS_KEY,GOAL,'jellyrun.outfit.0','jellyrun.look.v2','jf.wardrobeCounts','jellyrun.found','jellyrun.best'];
    const was = keys.map(k=>localStorage.getItem(k));
    const over = document.querySelector('#g-over'), hidden = over.hidden, panel = document.querySelector('#creator');
    const tap = s => panel.querySelector(s).click(), act = a => tap('[data-act="'+a+'"]');
    const tab = t => tap('[data-tab="'+t+'"]');
    const avatar = () => window.player.avatar.look;
    const info = {};
    try {
      localStorage.setItem(FEATS_KEY,JSON.stringify({runs:1}));
      localStorage.setItem(PEARLS_KEY,JSON.stringify({pearls:0,bought:['pattern:rings']}));
      // (a player who has beaten nobody: a Boss an earlier story beat gives the headset, and then it can't be tracked)
      for (const k of ['jellyrun.outfit.0','jellyrun.found','jellyrun.best']) localStorage.removeItem(k);
      const original = JSON.stringify(avatar());
      over.hidden=false; over.querySelector('[data-act=creator]').click();
      act('gift');
      info.gift = bank().pearls===100 && !claim('eyes:googly') && avatar().top==='paperboat';
      const input = panel.querySelector('input[type=text]'), model = window.player.avatar;
      input.value='Jellina'; input.dispatchEvent(new Event('input',{bubbles:true}));
      info.name = model===window.player.avatar && avatar().name==='Jellina';
      tap('[data-act=jump][data-i="1"]');
      info.jump = document.activeElement.textContent==='Signature sets';
      const { signatures } = await import('../wardrobe.js');
      const { unlocked } = await import('../cosmetics.js');
      info.sets = signatures.length === 7 && signatures.every((look,i) => {
        tap('[data-act="signature"][data-i="'+i+'"]');
        return avatar().name==='Jellina' && Object.keys(OPTIONS).every(k =>
          avatar()[k]===look[k] && unlocked(k,look[k],{},[]));
      });
      tab('Face'); tap('[data-v=purr]');
      info.mixed = avatar().mouth==='purr' && avatar().body==='parasol';
      act('undo'); info.reverted = avatar().mouth==='grin';
      tab('Looks'); act('start'); act('store'); tab('Body'); act('lock'); act('random');
      info.pinned = avatar().body==='moon' && avatar().name==='Jellina';
      tab('Face'); tap('[data-v=angry]'); act('undo');
      info.undo = avatar().eyes!=='angry'; act('redo'); info.redo = avatar().eyes==='angry';
      tab('Looks'); act('load'); info.slot=avatar().eyes==='big' && avatar().name==='Jellina';
      tab('Hats'); tap('[data-v=headset]'); act('track'); tab('Looks'); tap('[data-v=sassy]');
      info.safe=avatar().top==='sprout' && avatar().mood==='sassy' && localStorage.getItem(GOAL)==='top:headset';
      act('view'); act('view'); act('cancel');
      info.cancel = JSON.stringify(avatar())===original && bank().bought.includes('gift:top:paperboat');
      return ok(Object.values(info).every(Boolean), info);
    } finally {
      if (!panel.hidden) act('cancel');
      over.hidden=hidden;
      keys.forEach((k,i)=>was[i]===null?localStorage.removeItem(k):localStorage.setItem(k,was[i]));
    }
  },
});

story('look/finish-render-budget', {
  about: 'Finishes reuse the existing bell meshes, vertex count and materials, without adding lights or passes.',
  setup() {},
  play() {
    const stats = OPTIONS.finish.map(([id])=>{
      const c = build({finish:id}), budget = [0,0,0];
      c.root.traverse(o=>{ if (o.isMesh) { budget[0]++; budget[1]+=o.geometry.attributes.position.count; } if (o.isLight) budget[2]++; });
      c.dispose(); return budget.join('/');
    });
    return ok(new Set(stats).size===1,stats);
  },
});

story('look/signature-budget', {
  about: 'With the same hat and finish, new faces and shells stay within the default rig and rendering budget.',
  setup() {},
  async play() {
    const { signatures } = await import('../wardrobe.js');
    const budget = look => {
      const c = build(look), totals = [0,0,0];
      c.root.traverse(o => {
        if (o.isMesh) { totals[0]++; totals[1] += o.geometry.index?.count ?? o.geometry.attributes.position.count; }
        if (o.isLight) totals[2]++;
      });
      c.dispose();
      return totals;
    };
    const bad = [];
    for (const look of signatures) {
      const sp = SPECIES[look.body], base = SPECIES.nettle;
      const limit = budget({...look,body:'nettle',eyes:'big',mouth:'open'});
      if (sp.arms !== base.arms || sp.tentacles !== base.tentacles || sp.R !== base.R ||
          sp.profile[0][0] !== 1 || sp.sides || budget(look).some((v,i)=>v>limit[i])) bad.push(look.name);
    }
    return ok(!bad.length,{bad});
  },
});

story('look/photo-preview-and-share', {
  readback: true,
  about: 'A photo preserves the draft, skips locked previews, shares only on request and includes the Jelly name only by choice.',
  setup() {},
  async play() {
    const panel = document.querySelector('#creator'), dialog = panel.querySelector('.studio');
    const over = document.querySelector('#g-over'), hidden = over.hidden, sent = [];
    const before = window.player.avatar.look, tap = s=>panel.querySelector(s).click();
    const real = [navigator.share,navigator.canShare];
    const ready = async()=> {
      for(let i=0;i<150 && dialog.querySelector('[data-act=share]').disabled;i++) await new Promise(r=>setTimeout(r,50));
      await dialog.querySelector('img').decode();
    };
    try {
      navigator.canShare=()=>true;
      navigator.share=async data=>{sent.push(data);};
      over.hidden=false; over.querySelector('[data-act=creator]').click();
      tap('[data-tab=Colors]'); tap('[data-v=clover]');
      const locked = !panel.querySelector('[data-v=clover]').classList.contains('locked') || panel.querySelector('[data-act=photo]').disabled;
      tap('[data-tab=Looks]');
      const name = panel.querySelector('[data-k=name]');
      name.value='Secret jelly'; name.dispatchEvent(new Event('input',{bubbles:true}));
      tap('[data-act=photo]'); await ready();
      const image=dialog.querySelector('img'), check=dialog.querySelector('input');
      const preview=dialog.open && !check.checked && !sent.length && image.naturalWidth===1080 && image.naturalHeight===1350;
      tap('[data-act=share]');
      const privateFile=sent[0]?.files[0];
      check.click(); await ready(); tap('[data-act=share]');
      const namedFile=sent[1]?.files[0];
      const shared=sent.length===2 && privateFile?.type==='image/png' && !sent[0].text.includes(name.value) && namedFile?.size>0 && privateFile.size!==namedFile.size;
      tap('[data-act=back]');
      const draft=!dialog.open && !panel.hidden && window.player.avatar.look.name===name.value;
      tap('[data-act=cancel]');
      return ok(locked && preview && shared && draft && window.player.avatar.look.name===before.name,{locked,preview,shared,draft});
    } finally {
      [navigator.share,navigator.canShare]=real;
      if (!panel.hidden) tap('[data-act=cancel]');
      over.hidden=hidden;
    }
  },
});

story('look/wardrobe-sheet-matches-atlas', {
  about: 'assets/ui/wardrobe.webp holds one TILE px tile for every atlas entry in src/wardrobe.js, so no tile is cropped from the wrong place. When this fails, run node tools/wardrobe.mjs.',
  setup() {},
  async play() {
    const { atlas, atlasRows, TILE } = await import('../wardrobe.js');
    const image = new Image();
    image.src = 'assets/ui/wardrobe.webp';
    await image.decode();
    return ok(image.naturalWidth === 12 * TILE && image.naturalHeight === atlasRows * TILE, { tiles: atlas.length, rows: atlasRows, sheet: `${image.naturalWidth}x${image.naturalHeight}` });
  },
});

story('look/tiles-are-framed-by-kind', {
  about: 'On the Look screen a free item has a plain tile, a shop item a pearl rim and a golden award a gold one. A hat starts in its own colour unless the player picked one.',
  setup() {},
  async play() {
    const { FEATS_KEY, PEARLS_KEY } = await import('../cosmetics.js');
    const { wearHat, HAT_COLORS } = await import('../wardrobe.js');
    const keys = [FEATS_KEY, PEARLS_KEY], was = keys.map(k => localStorage.getItem(k));
    const over = document.querySelector('#g-over'), hidden = over.hidden, panel = document.querySelector('#creator');
    const info = {};
    try {
      over.hidden = false; over.querySelector('[data-act=creator]').click();
      panel.querySelector('[data-tab="Hats"]').click();
      const kind = v => panel.querySelector(`.chips [data-k=top][data-v=${v}]`)?.dataset.kind;
      info.kinds = [kind('bow'), kind('fishbowl'), kind('goldcrown')].join() === 'free,shop,award';
      const own = { ...DEFAULT_LOOK, top: 'bow', topColor: HAT_COLORS.bow };
      info.suited = wearHat(own, 'tophat').topColor === HAT_COLORS.tophat;
      info.hop = wearHat(wearHat(own, 'goldcrown'), 'tophat').topColor === HAT_COLORS.tophat;
      info.kept = wearHat({ ...own, topColor: '#123456' }, 'tophat').topColor === '#123456';
      return ok(Object.values(info).every(Boolean), info);
    } finally {
      panel.querySelector('[data-act=cancel]')?.click();
      over.hidden = hidden;
      keys.forEach((k, i) => was[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[i]));
    }
  },
});

story('look/finishes-keep-the-bell-colour', {
  about: 'A red bell stays red under Glow and under each finish that used to wash it out (Pearlescent, Frosted, Neon, Gummy, Opal): a finish changes the surface, not the colour the player picked.',
  readback: true,
  setup() {},
  async play() {
    const { jellyPortrait } = await import('../jelly-portrait.js');
    const ids = ['glow', 'pearl', 'frost', 'neon', 'gummy', 'opal'], seen = {};
    for (const finish of ids) {
      const url = jellyPortrait(window.APT.renderer, { ...DEFAULT_LOOK, color: '#e8323a', accent: '#ffb0b8', eyes: 'round', mouth: 'none', finish });
      const img = new Image(); img.src = url; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      // the bell's upper middle, above the face
      const d = g.getImageData(img.width * 0.35, img.height * 0.18, img.width * 0.3, img.height * 0.12).data;
      let r = 0, gr = 0, b = 0, l2 = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; b += d[i + 2]; l2 += (d[i] + d[i + 1] + d[i + 2]) ** 2 / 9; }
      const n = d.length / 4, l = (r + gr + b) / 3 / n;
      seen[finish] = [r / n, gr / n, b / n, Math.sqrt(Math.max(0, l2 / n - l * l))].map(Math.round);   // mean colour, and how much it varies (shown, not judged)
    }
    const red = Object.entries(seen).filter(([, [r, g, b]]) => !(r > g * 1.25 && r > b * 1.15)).map(([id]) => id);
    return ok(!red.length, { notRed: red, seen });
  },
});

story('look/gilded-gilds-arms-and-tentacles', {
  about: 'The Gilded finish turns the oral arms and the hunting tentacles polished gold, so it never reads as a yellow bell.',
  setup() {},
  play() {
    const c = build({ finish: 'gilded', color: '#2050ff', accent: '#20ff50' }), plain = build({ color: '#2050ff', accent: '#20ff50' });
    const metal = (x) => { let arms = 0; x.root.traverse((o) => { if (o.isMesh && o.material.side === THREE.DoubleSide && o.material.metalness > 0.5) arms++; }); return arms; };
    const info = { arms: metal(c), plainArms: metal(plain), tentacles: c.tentacles.tubeMat.metalness, plainTentacles: plain.tentacles.tubeMat.metalness };
    c.dispose(); plain.dispose();
    return ok(info.arms >= 4 && !info.plainArms && info.tentacles > 0.5 && !info.plainTentacles, info);
  },
});

story('look/hat-surfaces-only-for-the-worn-hat', {
  about: 'The Top hat, Beanie, Cowboy hat, Party hat and Witch hat wear a drawn surface (felt, knit, straw, foil) in the hat colour, and only the worn hat\'s surface is drawn: another hat costs no canvas.',
  setup() {},
  play() {
    const make = document.createElement.bind(document);
    let canvases = 0;
    document.createElement = (tag, ...rest) => { if (String(tag).toLowerCase() === 'canvas') canvases++; return make(tag, ...rest); };
    const info = {};
    try {
      const drawn = (look) => { canvases = 0; const c = build(look); const n = canvases; let mapped = false; c.root.traverse((o) => { if (o.isMesh && o.material.map && o.material.color?.equals(new THREE.Color(look.topColor || '#ffffff').convertSRGBToLinear())) mapped = true; }); c.dispose(); return [n, mapped]; };
      const [plain] = drawn({ top: 'bow' });
      for (const top of ['tophat', 'beanie', 'cowboy', 'partyhat', 'witch']) { const [n, mapped] = drawn({ top, topColor: '#2050ff' }); info[top] = [n - plain, mapped]; }
      info.none = drawn({ top: 'none' })[0] - plain;
    } finally { document.createElement = make; }
    const ok1 = ['tophat', 'beanie', 'cowboy', 'partyhat', 'witch'].every((k) => info[k][0] >= 1 && info[k][0] <= 2 && info[k][1]);
    return ok(ok1 && info.none === 0, info);
  },
});

story('look/prints-go-round-the-bell', {
  about: 'A trophy print is stamped all round the bell in gold foil (seen from the front, the sides and behind), and spots scatter in three sizes, not two neat rows.',
  setup() {},
  play() {
    // the inner bell's canvas (the bell pattern is painted on it), as pixels
    const ink = (look) => {
      const c = build(look); let img = null;
      c.root.traverse((o) => { const m = o.material; if (o.isMesh && m?.map && m.map === m.emissiveMap) img = m.map.image; });
      const px = img.getContext('2d').getImageData(0, 0, img.width, img.height); c.dispose(); return px;
    };
    // the share of each quarter of the way round the bell whose pixels the pattern changed
    const quarters = (look) => {
      const a = ink({ ...look, pattern: 'none' }), b = ink(look), w = a.width, q = [0, 0, 0, 0], rgb = [0, 0, 0];
      for (let i = 0; i < a.data.length; i += 4) if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 30) {
        q[Math.floor(((i / 4) % w) / w * 4)]++; for (let k = 0; k < 3; k++) rgb[k] += b.data[i + k];
      }
      const n = q.reduce((s, v) => s + v, 0) || 1;
      return { round: q.map((v) => +(v / (w * a.height / 4)).toFixed(3)), gold: rgb[0] / n - rgb[2] / n };
    };
    const print = Object.keys(PRINTS)[0];
    const info = { print: quarters({ pattern: print }), spots: quarters({ pattern: 'spots' }) };
    // gold foil, not the arms' colour (magenta here): the ink runs well redder than blue
    return ok(info.print.round.every((s) => s > 0.04) && info.print.gold > 60 && info.spots.round.filter((s) => s > 0.02).length >= 3, info);
  },
});

story('look/hats-come-alive-and-hold-still-when-calm', {
  about: 'A worn hat has small life: the propeller spins, the Halo bobs and gems glint. Under Reduce effects all of it holds still.',
  setup() {},
  async play() {
    const { juice } = await import('../juice.js');
    const was = juice.calm, swim = { speed: 1, walkSpeed: 1, grounded: false, vy: 0.3 };
    // the hat's own parts, relative to the hat (so the bell's swimming doesn't count), and its gems' glow
    const watch = (top, calm) => {
      juice.calm = calm;
      const c = build({ top }), hat = c.root.getObjectByName('Top'), parts = [];
      hat.traverse((o) => { if (o !== hat) parts.push(o); });
      const pose = () => parts.map((o) => { o.updateMatrix(); return o.matrix.elements.map((v) => v.toFixed(4)).join() + (o.material?.emissiveIntensity ?? 0).toFixed(3); }).join('|');
      const a = pose();
      let moved = false;
      for (let i = 0; i < 90 && !moved; i++) { c.update(1 / 30, swim); moved = pose() !== a; }
      c.dispose();
      return moved;
    };
    const info = {};
    try {
      for (const top of ['propeller', 'halo', 'goldcrown']) info[top] = { moves: watch(top, false), calm: watch(top, true) };
    } finally { juice.calm = was; }
    return ok(Object.values(info).every((k) => k.moves && !k.calm), info);
  },
});

story('look/buying-is-a-moment', {
  about: 'Buying a piece puts it on with a burst of Pearls from its price, and its tile keeps a New mark until the wardrobe is next opened.',
  setup() {},
  async play() {
    const { FEATS_KEY, PEARLS_KEY } = await import('../cosmetics.js');
    const keys = [FEATS_KEY, PEARLS_KEY, 'jellyrun.freshLooks', 'jellyrun.look.v2'], was = keys.map((k) => localStorage.getItem(k));
    const over = document.querySelector('#g-over'), hidden = over.hidden, panel = document.querySelector('#creator');
    const open = () => { over.hidden = false; over.querySelector('[data-act=creator]').click(); panel.querySelector('[data-tab="Hats"]').click(); };
    const tile = () => panel.querySelector('.chips [data-k=top][data-v=bottlecap]');
    const info = {};
    const calm = document.body.classList.contains('calm');
    document.body.classList.remove('calm');
    try {
      localStorage.setItem(FEATS_KEY, JSON.stringify({ runs: 1 }));
      localStorage.setItem(PEARLS_KEY, JSON.stringify({ pearls: 500, bought: ['gift:none'] }));
      localStorage.removeItem('jellyrun.freshLooks');
      open();
      tile().click();
      panel.querySelector('[data-act=buy]').click();
      info.worn = window.player.avatar.look.top === 'bottlecap';
      info.burst = document.querySelectorAll('.cr-pearl').length > 0;
      info.markNow = !!tile()?.querySelector('.new');
      // (Cancel, not Done: the jelly goes back to the look it had, so no later story draws the bought hat)
      panel.querySelector('[data-act=cancel]').click();
      open(); info.markNext = !!tile()?.querySelector('.new');
      panel.querySelector('[data-act=cancel]').click();
      open(); info.goneAfter = !tile()?.querySelector('.new');
      return ok(Object.values(info).every(Boolean), info);
    } finally {
      panel.querySelector('[data-act=cancel]')?.click();
      if (calm) document.body.classList.add('calm');
      over.hidden = hidden;
      keys.forEach((k, i) => was[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[i]));
    }
  },
});
