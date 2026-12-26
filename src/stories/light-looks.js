// Stories: the new world's cosmetics ("Again, Little Light"): what opens each (src/cosmetics.js LIGHT), that a deed there
// comes first, and that every piece is cheap enough to wear in play (src/wild-looks.js, wild-finishes.js).
import * as THREE from 'three';
import { OPTIONS, SPECIES, buildCharacter } from '../character.js';
import { LIGHT, NEEDS, PRICES, FEATS_KEY, PEARLS_KEY, bank, buy, closed, feats, needText, nextAward, opened, price, requirement, shown, unlocked, unlockedAwards } from '../cosmetics.js';
import { FOUND_KEY } from '../collection.js';
import { WILD_HATS, WILD_PATTERNS } from '../wild.js';
import { WILD_FINISHES } from '../wild-finishes.js';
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
    const F = feats(), info = {}, all = [...Object.keys(WILD_HATS).map((id) => ['top', id]), ...Object.keys(WILD_PATTERNS).map((id) => ['pattern', id]), ...Object.keys(WILD_FINISHES).map((id) => ['finish', id])];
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
