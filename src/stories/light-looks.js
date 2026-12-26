// Stories: the new world's cosmetics ("Again, Little Light"): what opens each (src/cosmetics.js LIGHT), that a deed there
// comes first, and that every piece is cheap enough to wear in play (src/wild-looks.js, wild-finishes.js).
import * as THREE from 'three';
import { OPTIONS, SPECIES, buildCharacter } from '../character.js';
import { LIGHT, NEEDS, PRICES, FEATS_KEY, PEARLS_KEY, bank, buy, closed, feats, needText, nextAward, opened, price, requirement, shown, unlocked, unlockedAwards } from '../cosmetics.js';
import { FOUND_KEY } from '../collection.js';
import { WILD_HATS, WILD_PATTERNS, WILD_EYES, WILD_TENTACLES, WILD_ARMS } from '../wild.js';
import { WILD_FINISHES } from '../wild-finishes.js';
import { tintSkin } from '../bell-flex.js';
import { G, fresh, ok, step, story, stub } from './kit.js';

const each = Object.entries(LIGHT).flatMap(([key, ids]) => Object.entries(ids).map(([id, rule]) => [key, id, rule]));
// the player's own bank, feats and finds put away, f(), and back
const clean = (f) => {
  const keys = [FEATS_KEY, PEARLS_KEY, FOUND_KEY], was = keys.map((k) => localStorage.getItem(k));
  try { keys.forEach((k) => localStorage.removeItem(k)); return f(); } finally { keys.forEach((k, i) => (was[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[i]))); }
};

story('light-looks/a-deed-there-comes-first', {
  about: 'Every new world cosmetic is a real option with one rule: a deed there earns it, or opens it for sale. Pearls alone buy none of them, the deed alone gives only the awards, and the apartment\'s golden set asks for none of them.',
  setup() {},
  play: () => clean(() => {
    const F = feats(), info = {}, all = [...Object.keys(WILD_HATS).map((id) => ['top', id]), ...Object.keys(WILD_PATTERNS).map((id) => ['pattern', id]), ...Object.keys(WILD_FINISHES).map((id) => ['finish', id]), ...Object.keys(WILD_EYES).map((id) => ['eyes', id]), ...Object.keys(WILD_TENTACLES).map((id) => ['tentacles', id]), ...Object.keys(WILD_ARMS).map((id) => ['arms', id])];
    info.real = each.filter(([k, id, r]) => !OPTIONS[k].some(([v]) => v === id) || !!r.need === !!(r.opens && r.cost) || PRICES[k]?.[id] || NEEDS[k]?.[id]).map(([k, id]) => `${k}:${id}`);
    info.ruled = all.filter(([k, id]) => !LIGHT[k]?.[id]).map((a) => a.join(':'));   // (a piece with no rule would be free)
    localStorage.setItem(PEARLS_KEY, JSON.stringify({ pearls: 99999, bought: [] }));
    info.early = each.filter(([k, id]) => unlocked(k, id) || buy(k, id)).map(([k, id]) => `${k}:${id}`);
    const kept = bank().pearls === 99999, none = !unlockedAwards(F).length && !opened(F).length;
    // each deed done, one at a time: an award is yours, a look for sale can be bought, for its price
    info.late = each.filter(([k, id, { need, opens, cost }]) => {
      const deed = need || opens, { boss, ...counts } = deed;
      localStorage.setItem(FEATS_KEY, JSON.stringify(counts)); localStorage.setItem(FOUND_KEY, JSON.stringify({ bosses: [].concat(boss || []) }));
      const f = feats(), before = bank().pearls;
      if (need) return !(unlocked(k, id) && unlockedAwards(f).includes(`${k}:${id}`) && !price(k, id));
      return !(!unlocked(k, id) && !closed(k, id) && opened(f).includes(`${k}:${id}`) && buy(k, id) && unlocked(k, id) && before - bank().pearls === cost);
    }).map(([k, id]) => `${k}:${id}`);
    const gold = Object.values(NEEDS).every((ids) => Object.values(ids).every((n) => !each.some(([, , r]) => r.need === n))), next = nextAward(F);
    info.words = [requirement('top', 'tanglecrown'), requirement('top', 'lastdark'), LIGHT.top.fernring.opens, LIGHT.body.elderbell.opens, requirement('finish', 'saltglass')].map((n) => needText(n));
    const said = info.words.join('|') === 'beat the Tanglecrown|beat the Farbell without losing Health|beat the Veilcrane|beat the Veilcrane, the Lampback and the Loomwalker|beat the Saltwright 5 times';
    return ok(!info.real.length && !info.ruled.length && !info.early.length && !info.late.length && kept && none && gold && !!NEEDS[next.key]?.[next.id] && said && each.every(([k, id]) => shown(k, id)), info);
  }),
});

story('light-looks/the-wardrobe-shows-the-way', {
  about: 'In the wardrobe the new world\'s looks sit under the others in a group of their own. One not yet opened shows its price and a lock, and tapping it tries it on and says which deed opens it, with no Buy; once the deed is done, Buy appears.',
  setup() { fresh({ elites: false }); },
  play: () => clean(() => {
    const over = document.querySelector('#g-over'), hidden = over.hidden, panel = document.querySelector('#creator'), info = {};
    const chip = () => panel.querySelector('[data-k="top"][data-v="fernring"]'), open = () => { over.hidden = false; over.querySelector('[data-act="creator"]').click(); panel.querySelector('[data-tab=Hats]').click(); step(2); };
    try {
      localStorage.setItem(PEARLS_KEY, JSON.stringify({ pearls: 500, bought: [] }));
      open();
      info.group = !!chip()?.closest('.chips')?.previousElementSibling?.matches('.light') && chip().classList.contains('locked');
      chip().click(); step(2);
      info.says = panel.querySelector('.need, [data-for="top"]')?.textContent;
      info.shut = /150 Pearls, once you beat the Veilcrane/.test(info.says) && !panel.querySelector('[data-buy]') && G().run.player.avatar.look.top === 'fernring';
      panel.querySelector('[data-act=cancel]').click();
      localStorage.setItem(FEATS_KEY, JSON.stringify({ elite_veilcrane: 1 }));
      open(); chip().click(); step(2);
      const b = panel.querySelector('[data-buy="top"][data-v="fernring"]'); b?.click(); step(2);
      info.bought = !!b && bank().pearls === 350 && unlocked('top', 'fernring') && !chip().classList.contains('locked');
      return ok(info.group && info.shut && info.bought, info);
    } finally { if (!panel.hidden) panel.querySelector('[data-act=cancel]').click(); over.hidden = hidden; }
  }),
});

story('light-looks/light-enough-to-wear', {
  about: 'Every new world hat is one draw (two, if some of it is see-through), at most 6,000 triangles, sits on every species\' bell, sways in the water, and holds still in the rest pose.',
  setup() {},
  play() {
    const bad = [], seen = {}, idle = { speed: 0, walkSpeed: 1, grounded: true, vy: 0 };
    for (const id of Object.keys(WILD_HATS)) for (const body of Object.keys(SPECIES)) {
      const c = buildCharacter({ body, top: id }, 1), top = c.root.getObjectByName('Top'), box = new THREE.Box3();
      let draws = 0, tris = 0;
      c.restPose(); c.root.updateMatrixWorld(true);
      top.traverse((o) => { if (o.isMesh) { draws++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; box.expandByObject(o); } });
      const T = [], hat = top.children.find((o) => o.material?.userData.wild)?.material.userData.wild;
      T.push(hat?.wildT.value); c.update(0.5, idle); T.push(hat?.wildT.value); c.restPose(); T.push(hat?.wildT.value);
      if (body === 'nettle') seen[id] = `${draws} / ${tris}`;
      if (!draws || draws > 2 || tris > 6000 || box.isEmpty() || !isFinite(box.min.x) || T[0] !== 0 || !(T[1] > 0) || T[2] !== 0) bad.push(`${id} on ${body}: ${draws} draws, ${tris} triangles, ${T}`);
      c.dispose();
    }
    return ok(!bad.length, { bad: bad.slice(0, 8), seen });
  },
});

story('light-looks/finishes-tell-how-you-are', {
  about: 'The three new world finishes hide most of the inner bell, so their own light dims with a wince and low Health and dulls as the jelly dries, as every other bell does; Reduce effects holds their drifting lights still.',
  setup() {},
  async play() {
    const { juice } = await import('../juice.js'), calm = juice.calm, out = {}, idle = { speed: 0, walkSpeed: 1, grounded: true, vy: 0 };
    try {
      for (const id of Object.keys(WILD_FINISHES)) {
        const c = buildCharacter({ finish: id }, 1); let u = null;
        const probe = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <emissivemap_fragment>' };
        c.root.traverse((o) => { if (!u && o.isMesh && o.material.transparent && o.material.isMeshPhysicalMaterial && o.material.customProgramCacheKey().includes(id)) { o.material.onBeforeCompile(probe); u = probe.uniforms; } });
        juice.calm = false; c.update(0.1, idle); const well = u.uLive.value, ran = u.uSkinT.value;
        c.wince(); c.update(0.01, idle); const hurt = u.uLive.value;
        c.dry(1); const dry = u.uDry.value;
        juice.calm = true; const at = u.uSkinT.value; c.update(0.5, idle); const held = u.uSkinT.value === at;
        out[id] = well === 1 && ran > 0 && hurt < 0.95 && dry === 1 && held;
        c.dispose();
      }
      return ok(Object.keys(out).length === 3 && Object.values(out).every(Boolean), out);
    } finally { juice.calm = calm; }
  },
});

story('light-looks/a-boss-untouched-is-remembered-by-name', {
  about: 'A Boss beaten without losing Health counts for that Boss by name as well, so the Farbell\'s award asks for the Farbell; a dev run counts nothing.',
  setup() { fresh({ elites: false }); },
  play: () => clean(() => {
    const { run } = G(), kind = run.stage.boss.kind, count = () => JSON.parse(localStorage.getItem(FEATS_KEY) || '{}')['flawless_' + kind] || 0;
    stub(run, 'dropTreasure', () => {}); stub(run, 'boss', { center: () => new THREE.Vector3() }); stub(run, 'fx', { puff() {} });
    const dev = run.dev; run.bossHurt = false; run.dev = true; run.onBossDead({ impact: false }); const none = count();
    run.dev = dev; run.bossWon = false; run.bossHurt = false; run.onBossDead({ impact: false });
    return ok(none === 0 && count() === 1, { none, count: count() });
  }),
});

story('light-looks/the-end-names-what-is-for-sale', {
  about: 'The end screen names the new world looks this run\'s deeds put up for sale ("New to buy"), and not the ones that already were.',
  setup() { fresh({ elites: false }); },
  play: () => clean(() => {
    const { run, menus } = G();
    try {
      localStorage.setItem(FEATS_KEY, JSON.stringify({ elite_veilcrane: 1 })); run.openedBefore = opened(); run.awardsBefore = unlockedAwards();
      localStorage.setItem(FEATS_KEY, JSON.stringify({ elite_veilcrane: 2, elite_barrowback: 1 }));
      stub(run, 'board', null); run.phase = 'dead'; run.endRun('You were popped', 'dead', 'Try again');
      const end = document.querySelector('.jf-modal')?.innerText || '';
      return ok(/New to buy\s*Ghost caps/.test(end) && !/Fern ring/.test(end), { end: end.slice(0, 300) });
    } finally { menus.close(); }
  }),
});

story('light-looks/copies-fade-and-dry-out', {
  about: 'A copy of the jelly fades and changes colour in a new world finish or a hat with clear parts, as in any other: a Mirage at a tenth of its strength is nearly gone, and a dried-out jelly\'s bell loses its glow.',
  setup() {},
  readback: true,
  play() {
    const size = 64, R = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50), out = {}, gl = R.getContext();
    R.setPixelRatio(1); R.setSize(size, size, false); scene.background = new THREE.Color('#101010'); scene.add(new THREE.HemisphereLight('#ffffff', '#808080', 2));
    cam.position.set(0.6, 1.3, 3); cam.lookAt(0, 0.8, 0);
    const shot = () => { R.render(scene, cam); const d = new Uint8Array(size * size * 4); gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; };
    const apart = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) n = Math.max(n, Math.abs(a[i] - b[i])); return n; };
    try {
      const none = shot(), empty = none.reduce((n, v, i) => n + (i % 4 < 3 ? v : 0), 0) / 1000;
      for (const look of [...Object.keys(WILD_FINISHES).map((finish) => ({ finish })), ...['saltspires', 'ghostshell', 'stillclaw'].map((top) => ({ top })), ...Object.keys(WILD_EYES).map((eyes) => ({ eyes })), ...Object.keys(WILD_TENTACLES).map((tentacles) => ({ tentacles })), ...Object.keys(WILD_ARMS).map((arms) => ({ arms }))]) {
        const c = buildCharacter({ ...look }, 1), id = Object.values(look)[0], mats = [], T = look.tentacles && c.tentacles;
        c.update(0.01, { speed: 0, walkSpeed: 1, grounded: true, vy: 0 });
        c.root.traverse((o) => { if (o.material) { mats.push(o.material); const mine = look.top ? o.material.userData.wild : look.finish ? o.material.customProgramCacheKey?.().includes(id) : T ? T.list.some((t) => t.mesh === o) || o.material === T.tubeMat : look.arms ? o.geometry.attributes.armDepth : o.geometry.attributes.faceBend && o.material.map; o.visible = true; if (!mine) o.layers.set(30); } });
        scene.add(c.root);
        const own = mats.map((m) => m.opacity), whole = shot(), full = apart(whole, none), fade = (k) => mats.forEach((m, i) => { m.transparent = true; m.depthWrite = false; m.needsUpdate = true; m.opacity = own[i] * k; });
        // (a hat's clear parts lie over one another: what tells is that nothing of it shows brighter, faded, than it did whole)
        fade(0.03); const faint = apart(shot(), none); let husk = 0, over = 0;
        if (look.top) { fade(0.38); const d = shot(); for (let i = 0; i < d.length; i++) over = Math.max(over, d[i] - whole[i]); }
        if (look.finish) { mats.forEach((m, i) => { m.opacity = own[i]; m.emissive?.set('#000000'); tintSkin(m, new THREE.Color('#000000'), 1, 0); }); const d = shot(); for (let i = 0; i < d.length; i += 4) husk = Math.max(husk, d[i], d[i + 1], d[i + 2]); }
        // (a Mirage's colours reach dark limbs too, and a strike burns white in the picture)
        let ghost = 255, burn = 255;
        const light = () => { const d = shot(); let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] + d[i + 1] + d[i + 2]; return n / 1000; };
        if (id === 'wardenarms' || id === 'kelp') { fade(0.38); for (const m of mats) { m.color?.lerp(new THREE.Color('#bcecff'), 0.6); m.emissive?.set('#bcecff'); if (m.emissive) m.emissiveIntensity = 1.1; } ghost = light() - empty; }
        if (T) { fade(1); const before = light(); T.glows.forEach((g) => g.set(1, 1, 1, 1)); burn = light() - before; }
        out[id] = { ghost, burn, full, faint, husk, over, ok: full > 60 && faint < (look.finish ? 25 : 80) && husk < 60 && over < 110 && ghost > (id === 'kelp' ? 24 : 45) && burn > 20 };
        scene.remove(c.root); c.dispose();
      }
      return ok(Object.values(out).every((o) => o.ok), out);
    } finally { R.dispose(); R.forceContextLoss(); }
  },
});

story('light-looks/a-run-from-before-carries-on', {
  about: 'A run saved before the new world\'s looks existed carries on, and its end screen doesn\'t name what was already for sale.',
  setup() { fresh({ elites: false }); },
  play: () => clean(() => {
    const { run, menus } = G();
    try {
      localStorage.setItem(FEATS_KEY, JSON.stringify({ elite_veilcrane: 1 }));
      const C = run.carryOver(); delete C.openedBefore; stub(run, 'carry', C);
      run.start();
      stub(run, 'board', null); run.phase = 'dead'; run.endRun('You were popped', 'dead', 'Try again');
      const end = document.querySelector('.jf-modal')?.innerText || '';
      return ok(!!C && end && !/New to buy/.test(end), { carried: !!C, end: end.slice(0, 200) });
    } finally { menus.close(); }
  }),
});

story('light-looks/a-new-look-is-ready-for-its-mirage', {
  about: 'A look put on after the game has loaded has its Mirage, and the Mirage\'s shaders, built there and then, not in the middle of a run.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run, APT } = G(), was = run.playerLook(), kept = localStorage.getItem('jellyrun.look.v2');
    try {
      run.onWear('finish', 'nacre');
      const M = run.mirage, bare = M.materials.filter((m) => !APT.renderer.properties.get(m).currentProgram).length;
      return ok(M.avatar.look.finish === 'nacre' && M.source === run.player.avatar && M.materials.length > 5 && !bare, { bare, of: M.materials.length });
    } finally { run.onWear('finish', was.finish); if (kept === null) localStorage.removeItem('jellyrun.look.v2'); else localStorage.setItem('jellyrun.look.v2', kept); }
  },
});
