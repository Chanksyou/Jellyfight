// Stories: the UI kit (src/ui-kit.css, content/look.css --ui-*, src/icons.js) and the guards every
// screen is held to on a phone: no text under 12 px, nothing to tap under 44 px.
import { story, G, fresh, ok, step, offs, give } from './kit.js';
import { CONTENT } from '../content.js';
import { TREASURES, EVOLUTIONS, DISPLAY_STATS } from '../stats.js';
import { art, icon, ICON_NAMES } from '../icons.js';
import { juice } from '../juice.js';
import * as benchMod from '../bench.js';
import { progressCode, takeProgress, undoProgress, hasBackup } from '../move-progress.js';
import { CloudSave, CODE_KEY, rememberSave, welcome } from '../cloud-save.js';
import { fixture, pastFixture, fakeWorker, webBoard } from './board.js';

// --- every piece of the kit on one sheet (index.html?story=ui/kit)
export function kitSheet() {
  const el = document.createElement('div');
  el.id = 'ui-kit-sheet';
  el.style.cssText = 'position:fixed;inset:0;z-index:70;overflow:auto;padding:16px max(16px, env(safe-area-inset-right)) 48px max(16px, env(safe-area-inset-left));background:var(--ui-deep);display:grid;gap:16px;align-content:start;grid-template-columns:repeat(auto-fill,minmax(min(100%,360px),1fr))';
  const box = (title, html) => `<section class="ui-panel"><p class="ui-label" style="margin:0 0 12px">${title}</p>${html}</section>`;
  const row = 'style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"';
  el.innerHTML = [
    box('Type', `<h1 class="ui-display">Jelly Run</h1><h2 class="ui-title">Act 2 complete</h2><h3 class="ui-heading">Choose a treasure</h3>
      <p class="ui-text">Bugs drop <b>XP</b>. Grow strong enough to beat the <b>Vacuum</b> in <b>3:00</b>.</p><p class="ui-label">Night 1 · Kitchen</p>`),
    box('Buttons', `<div ${row}><button class="ui-btn ui-btn--primary" data-kit="primary">${icon('play')}Play</button>
      <button class="ui-btn">${icon('reroll')}Reroll</button><button class="ui-btn ui-btn--ghost">Skip</button>
      <button class="ui-btn ui-btn--icon" aria-label="Settings">${icon('gear')}</button><button class="ui-btn" disabled>${icon('lock')}Locked</button></div>`),
    box('Header and panel', `<div class="ui-panel" style="box-shadow:none"><div class="ui-header"><h2>Treasure book</h2>
      <button class="ui-btn ui-btn--icon" aria-label="Close">${icon('close')}</button></div><p class="ui-text">A panel is solid and a little see-through.</p></div>`),
    box('Cards', `<div style="display:grid;gap:8px">${[['common', '💍', 'Gold Ring', 'Damage <b>+10%</b>.', '2'], ['rare', '🧲', 'Fridge Magnet', 'Pull XP from <b>+40%</b> farther.', ''],
      ['epic', '🕯️', 'Candle', 'Every <b>3 s</b> a ring of fire deals <b>8</b>.', ''], ['legendary', '🌙', 'Night-Light', 'While lit: <b>+40%</b> Fire rate, <b>+0.5</b> Health a second.', '']]
      .map(([r, i, n, t, c]) => `<button class="ui-card" data-rarity="${r}"><span class="ui-card-icon">${i}</span><span class="ui-card-rarity">${r}</span><h3 class="ui-card-name">${n}</h3><p class="ui-card-body">${t}</p>${c ? `<span class="ui-card-count">${c}</span>` : ''}</button>`).join('')}</div>`),
    box('Tiles', `<div ${row}><button class="ui-tile">${icon('book')}Book</button><button class="ui-tile">${icon('medal')}Achievements</button><button class="ui-tile">${icon('trophy')}Leaderboard</button><button class="ui-tile">${icon('pearl')}Shop</button></div>`),
    box('Bars', `<div style="display:grid;gap:10px"><div class="ui-bar ui-bar--tall" data-kind="health" style="--value:.72"><i></i><span>72 / 100</span></div>
      <div class="ui-bar" data-kind="shield" style="--value:.4"><i></i></div><div class="ui-bar" data-kind="xp" style="--value:.55"><i></i></div>
      <div class="ui-bar ui-bar--tall" data-kind="boss" style="--value:.9"><i></i><span>Vacuum</span></div></div>`),
    box('Toast, chips, choice', `<div ${row}><div class="ui-toast" data-kit="toast">${icon('star')}Achievement earned</div></div>
      <div ${row} style="margin-top:12px"><span class="ui-chip">${icon('clock')}2:41</span><span class="ui-chip">${icon('pearl')}120</span><button class="ui-chip" aria-pressed="true">Fire</button></div>
      <div style="margin-top:12px" class="ui-seg" role="group" aria-label="Text size"><button aria-pressed="true">Normal</button><button aria-pressed="false">Large</button></div>`),
    box('Icons', `<div ${row} data-kit="icons">${ICON_NAMES.map((n) => `<span class="ui-chip" title="${n}">${icon(n)}<span>${n}</span></span>`).join('')}</div>`),
    box('Sheet', `<button class="ui-btn" data-kit="sheet-open">${icon('gear')}Open a sheet</button>
      <div class="ui-scrim" hidden data-kit="scrim"></div><section class="ui-sheet" hidden data-kit="sheet" role="dialog" aria-label="Settings">
      <div class="ui-header"><h2>Settings</h2><button class="ui-btn ui-btn--icon" aria-label="Close" data-kit="sheet-close">${icon('close')}</button></div>
      <p class="ui-text">A sheet rises from the bottom on a phone and sits in the middle on a big screen.</p>
      <div class="ui-seg" role="group" aria-label="Music" style="margin-top:12px"><button aria-pressed="true">${icon('music')}On</button><button aria-pressed="false">Off</button></div></section>`),
    box('Motion', `<div ${row}><span class="ui-chip ui-enter" data-kit="enter">enter</span><span class="ui-chip ui-pop">pop</span><span class="ui-chip ui-leave" style="animation-iteration-count:infinite;animation-duration:1.5s">leave</span></div>`),
  ].join('');
  const scrim = el.querySelector('[data-kit=scrim]'), sheet = el.querySelector('[data-kit=sheet]');
  const show = (on) => { for (const x of [scrim, sheet]) { x.hidden = !on; x.classList.toggle('ui-enter', on); } };
  el.querySelector('[data-kit=sheet-open]').onclick = () => show(true);
  el.querySelector('[data-kit=sheet-close]').onclick = scrim.onclick = () => show(false);
  document.body.appendChild(el);
  return el;
}

const seenNow = (e) => e.getClientRects().length > 0;
const px = (el, prop = 'fontSize') => parseFloat(getComputedStyle(el)[prop]);
const token = (name) => getComputedStyle(document.documentElement).getPropertyValue('--ui-' + name).trim();
async function fontsReady() {
  await Promise.all(['600 20px Fredoka', '400 15px Inter', '700 15px Inter'].map((f) => document.fonts.load(f).catch(() => [])));
  return { fredoka: document.fonts.check('600 20px Fredoka'), inter: document.fonts.check('400 15px Inter') };
}

const kitStory = (phone) => ({
  phone,
  about: phone
    ? 'The kit\'s sizes on a phone held sideways (844x390): display 44, title 24, heading 18, body 14 and label 12 px, every button, tile and choice at least 44 px tall, and the Large text setting scaling them all.'
    : 'Every piece of the UI kit on one sheet: Fredoka headings and Inter text loaded from assets/fonts, the --ui-* colours from look.css (gold primary, rarity frames, bar fills), all 25 icons drawn from the sprite, nothing to tap under 44 px, no text under 12 px, and with Reduce effects on, things only fade in.',
  setup() {
    fresh({ elites: false });
    const sheet = kitSheet();
    offs.push(() => sheet.remove());
  },
  async play() {
    const sheet = document.getElementById('ui-kit-sheet'), $ = (s) => sheet.querySelector(s), $$ = (s) => [...sheet.querySelectorAll(s)];
    const fonts = await fontsReady();
    const family = (s) => getComputedStyle($(s)).fontFamily.split(',')[0].replace(/"/g, '').trim();
    const faces = { display: family('.ui-display'), text: family('.ui-text') };
    const sizes = Object.fromEntries(['display', 'title', 'heading', 'text', 'label'].map((k) => [k, +px($('.ui-' + k)).toFixed(2)]));
    const gold = getComputedStyle($('[data-kit=primary]')).backgroundColor === 'rgb(255, 212, 108)' && token('gold') === '#ffd46c';
    const rarity = $$('.ui-card').map((c) => getComputedStyle(c).borderTopColor);
    const rarities = new Set(rarity).size === 4 && rarity[1] === 'rgb(95, 182, 255)';
    const bar = $('.ui-bar[data-kind="health"] > i').getBoundingClientRect(), track = $('.ui-bar[data-kind="health"]').getBoundingClientRect();
    const filled = Math.abs(bar.width / (track.width - 2) - .72) < .02;
    const drawn = $$('[data-kit=icons] svg.ui-icon').filter((s) => s.querySelector('use').getBBox().width > 4).length;
    const icons = drawn === ICON_NAMES.length && ICON_NAMES.length >= 25;
    $('[data-kit=sheet-open]').click();
    for (const a of $('[data-kit=sheet]').getAnimations()) a.finish();   // where it rests, not mid-rise
    const sh = $('[data-kit=sheet]').getBoundingClientRect();
    const sheetAt = phone ? Math.abs(sh.bottom - innerHeight) < 1 && sh.width === innerWidth : Math.abs((sh.top + sh.bottom) / 2 - innerHeight / 2) < 2 && sh.width < innerWidth;
    const tappable = $$('button').filter(seenNow);
    const small = tappable.filter((b) => { const r = b.getBoundingClientRect(); return r.width < 44 || r.height < 44; }).map((b) => b.className + ' ' + b.textContent.trim());
    $('[data-kit=sheet-close]').click();
    const closed = $('[data-kit=sheet]').hidden;
    const tiny = $$('*').filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && px(e) < 12).map((e) => e.className || e.tagName);
    // Large text: every size grows by --ui-text-large
    const root = document.documentElement;
    root.dataset.textSize = 'large';
    const large = +(px($('.ui-text')) / sizes.text).toFixed(2);
    delete root.dataset.textSize;
    // Reduce effects (body.calm, and the device's reduced motion): arriving only fades
    const calm = document.body.classList.contains('calm');
    document.body.classList.add('calm');
    const fades = getComputedStyle($('[data-kit=enter]')).animationName === 'ui-fade-in';
    document.body.classList.toggle('calm', calm);
    const moves = getComputedStyle($('[data-kit=enter]')).animationName === (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'ui-fade-in' : 'ui-in');
    // hover looks only where there is a mouse: a tapped button on a phone would otherwise stay lit (Reduce effects' reset is fine)
    // (every stylesheet on the page, the screens' own included, not only the kit's)
    const kitRules = [...[...document.styleSheets].find((s) => s.href?.endsWith('ui-kit.css')).cssRules];
    const topRules = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch { return []; } });
    const looseHover = topRules.filter((r) => r.selectorText?.includes(':hover') && !r.selectorText.startsWith('body.calm')).map((r) => r.selectorText);
    const hoverGated = !looseHover.length && kitRules.some((r) => r.media?.mediaText === '(hover: hover)');
    const near = (a, b) => Math.abs(a - b) < .05;
    const scale = phone
      ? near(sizes.display, 44) && near(sizes.title, 24) && near(sizes.heading, 18) && near(sizes.text, 14) && near(sizes.label, 12)
      : sizes.display > 44 && sizes.display <= 64 && sizes.label >= 12 && sizes.label <= 13;
    const good = fonts.fredoka && fonts.inter && faces.display === 'Fredoka' && faces.text === 'Inter' && scale && gold && rarities && filled && icons
      && sheetAt && closed && !small.length && !tiny.length && large === 1.15 && fades && moves && hoverGated;
    return ok(good, { fonts, faces, sizes, gold, rarity, filled, icons: `${drawn}/${ICON_NAMES.length}`, sheetAt, closed, small, tiny, large, fades, moves, looseHover });
  },
});
story('ui/kit', kitStory(false));

story('ui/illustrated-icons', {
  about: 'The HUD and pickup use different sheets, level numbers survive, and matching IDs in other families keep their own symbols.',
  setup() { fresh({ elites: false }); },
  async play() {
    const { run } = G();
    const ring = { id: 'goldRing', name: 'Gold Ring', icon: '💍', count: 2, text: '' };
    run.hud.setItems([ring]);
    run.ui.treasure(ring);
    const tile = document.querySelector('#hud .items [data-id="goldRing"]');
    const read = async (root) => {
      const el = root.querySelector('.ui-art'), css = getComputedStyle(el);
      const img = new Image();
      img.src = css.backgroundImage.split('"')[1];
      await img.decode();
      return [img.naturalWidth, img.naturalHeight, css.backgroundPositionY];
    };
    const small = await read(tile), large = await read(run.ui.pop);
    const distinct = art('jellies', 'prism', 'A') !== 'A' && art('treasures', 'prism', 'B') === 'B';
    return ok(distinct && tile.querySelector('sub')?.textContent === '2'
      && small.join() === '740,370,100%' && large.join() === '1360,680,100%', { small, large, distinct });
  },
});
story('ui/illustrated-feedback', {
  about: 'Treasure toasts and stat gains use illustrations. A recycled damage number and a later plain toast clear the art.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), { hud, fx, player } = run;
    hud.toast('Trade <b>test</b>', 1800, '', [{ id: 'lemon' }, { id: 'goldRing' }]);
    const el = hud.$('.toast'), count = el.querySelectorAll('.ui-art').length;
    const literal = el.textContent.includes('<b>test</b>') && !el.querySelector('b');
    hud.toast('Clock', 1800, 'clock');
    const clock = !!el.querySelector('.ui-icon');
    hud.toast('Plain');
    const plain = !el.children.length && el.textContent === 'Plain';
    const stat = fx.number(player.position, '+8', '#fff', 18, { stat: 'luck' });
    const illustrated = !!stat.glyph.querySelector('.ui-art--small');
    stat.alive = false;
    const next = fx.number(player.position, 15);
    const clean = next === stat && next.glyph.textContent === '15' && !next.glyph.children.length;
    return ok(count === 2 && literal && clock && plain && illustrated && clean,
      { count, literal, clock, plain, illustrated, clean });
  },
});

story('ui/stack-bumps-on-landing', {
  about: 'A second level keeps the original icon visible and waits for the flight before bumping the number.',
  setup() { fresh({ elites: false }); },
  async play() {
    const { run } = G(), h = run.hud, t = TREASURES.find((x) => x.levels.length > 1);
    h.setItems([t]);
    const flight = run.treasureSlot(t);
    h.setItems([{ ...t, count: 2 }]);
    await Promise.resolve();
    const tile = h.$('.items').querySelector('span'), count = tile.querySelector('sub');   // (h.$ keeps what it first found: an icon since replaced)
    const held = tile.classList.contains('jf-landing') && getComputedStyle(tile).opacity === '1' && getComputedStyle(count).animationName === 'none';
    flight?.done();
    const landed = !tile.classList.contains('jf-landing') && count.classList.contains('bump');
    return ok(held && landed, { held, landed });
  },
});

story('ui/reward-frames-and-pulse', {
  about: 'Legendary Treasures and Evolutions keep distinct frames on cards and in the HUD. Only firing, with motion on, pulses a timed icon.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), h = run.hud, old = juice.calm;
    const items = [TREASURES.find((t) => t.rarity === 'legendary'), EVOLUTIONS[0], TREASURES.find((t) => t.rarity !== 'legendary')];
    const framed = (nodes) => nodes.length === 3 && nodes[0].matches('.ui-legendary') && nodes[1].matches('.ui-evolution') && !nodes[2].matches('.ui-legendary, .ui-evolution');
    try {
      run.ui.choose('Treasure', '', items.map((t) => ({ ...t, tier: { name: t.rarity === 'legendary' ? 'Legendary' : 'Rare' } })), () => {});
      const cards = framed(run.ui.modal.querySelectorAll('.ui-card-icon'));
      h.setItems(items);
      const row = h.$('.items').children, hud = framed(row), tile = row[0];
      const cd = (left) => h.setCooldowns({ [items[0].id]: { left } });
      const pulses = () => tile.getAnimations().filter((a) => !a.animationName);
      juice.calm = true;
      cd(0); cd(1);
      const still = !pulses().length;
      juice.calm = false;
      cd(0); cd(1); cd(.98);
      const fired = pulses().length === (h.reduced.matches ? 0 : 1);
      return ok(cards && hud && still && fired, { cards, hud, still, fired });
    } finally { juice.calm = old; run.ui.close(); }
  },
});

story('ui/icon-coverage', {
  about: 'All active entries get distinct illustrations in both sizes, including both Big Finishes. Unknown IDs fall back to text.',
  setup() { fresh({ elites: false }); },
  async play() {
    const groups = {
      stats: [...DISPLAY_STATS, 'crit'], jellies: Object.keys(CONTENT.jellies),
      upgrades: CONTENT.upgrades, treasures: TREASURES, evolutions: EVOLUTIONS,
      elites: Object.values(CONTENT.elites).filter((e) => e.id && !e.test), bosses: Object.values(CONTENT.bosses).filter((b) => !b.test).map((b) => b.id), pressures: CONTENT.pressures,
    };
    const probe = document.createElement('div'), seen = new Set(), missing = [], sheets = new Map();
    document.body.append(probe);
    try {
      for (const [family, items] of Object.entries(groups)) for (const item of items) {
        if (item.retired) continue;
        const id = item.id || item;
        for (const small of [true, false]) {
          probe.innerHTML = art(family, id, '?', small);
          const el = probe.firstElementChild;
          if (!el) { missing.push([family, id]); continue; }
          const css = getComputedStyle(el), url = css.backgroundImage.split('"')[1];
          const cell = url + ' ' + css.backgroundPosition;
          if (!url || seen.has(cell)) missing.push([family, id]);
          seen.add(cell);
          sheets.set(url, css.backgroundSize);
        }
      }
      for (const [url, size] of sheets) {
        const img = new Image();
        img.src = url;
        await img.decode();
        const [cols, rows] = size.split(' ').map((v) => parseFloat(v) / 100);
        const side = url.includes('-hud.') ? 74 : 136;
        if (img.width !== cols * side || img.height !== rows * side) missing.push(url);
      }
      const { run } = G(), choices = EVOLUTIONS.filter((e) => !e.retired).slice(0, 3);
      run.dealLegendary('Legendary', '', () => {}, choices, choices);
      const offered = run.ui.modal.querySelectorAll('.jf-pick .ui-art--discoveries').length;
      run.ui.close();
      if (offered !== 3) missing.push({ offered });
      return ok(!missing.length && sheets.size === 6 && art('stats', 'unknown', '?') === '?',
        { missing, entries: seen.size / 2, sheets: sheets.size });
    } finally { probe.remove(); }
  },
});

story('ui/kit-on-a-phone', kitStory(true));

// --- the level-up and Treasure pick fill a phone held sideways (844x390)
story('phone/pick-cards-fill-the-screen', {
  about: 'On a phone held sideways the level-up cards and the Treasure cards each take over 25% of the screen\'s width and over half its height, stay inside the screen, and the Reroll button (and the Attack upgrade pick\'s Skip) stays on screen.',
  phone: true,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  async play() {
    const { run } = G(), shape = () => {
      const cards = [...document.querySelectorAll('.jf-modal .jf-pick .jf-card')].map((c) => c.getBoundingClientRect());
      const btn = document.querySelector('.jf-modal .btns .ui-btn, .jf-modal .jf-skip .ui-btn')?.getBoundingClientRect();
      return { n: cards.length, w: Math.min(...cards.map((r) => r.width)), h: Math.min(...cards.map((r) => r.height)), left: Math.min(...cards.map((r) => r.left)), right: Math.max(...cards.map((r) => r.right)),
        bottom: Math.max(...cards.map((r) => r.bottom)), btnBottom: btn?.bottom ?? 0 };
    };
    const wait = async (ms) => { await new Promise((r) => setTimeout(r, ms)); settle(); };   // (a slow machine is still mid-entrance after 1.5 s: measure the cards where they rest)
    Object.getPrototypeOf(run).levelUp.call(run); await wait(1500);
    const level = shape(); run.ui.close();
    run.pickTreasure(); await wait(1500);
    const treasure = shape(); run.ui.close();
    run.pickUpgrade(null, () => {}); await wait(1500);
    const upgrade = shape(), skipBottom = document.querySelector('.jf-modal .jf-skip .ui-btn')?.getBoundingClientRect().bottom ?? 0; run.ui.close();
    const fits = (x) => x.n >= 3 && x.left >= 0 && x.right <= innerWidth && x.bottom <= innerHeight && x.w > innerWidth * 0.25 && x.h > innerHeight * 0.5;
    return ok(fits(level) && fits(treasure) && fits(upgrade) && level.btnBottom <= innerHeight && skipBottom > 0 && skipBottom <= innerHeight, { level, treasure, upgrade, skipBottom, innerWidth, innerHeight });
  },
});

// --- iPhone home-screen shortcuts read `display` and skip display_override: "fullscreen" there opens in Safari
story('ui/home-screen-opens-as-app', {
  about: 'The web app manifest says display: standalone (what iPhone reads for a home-screen shortcut with no Safari bars), keeps fullscreen first in display_override for Android, and index.html asks for the notch area and an iOS web app.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  async play() {
    const m = await (await fetch('./manifest.webmanifest')).json();
    const meta = (n) => document.querySelector(`meta[name="${n}"]`)?.content || '';
    const got = { display: m.display, first: m.display_override?.[0], capable: meta('apple-mobile-web-app-capable'), cover: /viewport-fit=cover/.test(meta('viewport')) };
    return ok(got.display === 'standalone' && got.first === 'fullscreen' && got.capable === 'yes' && got.cover, got);
  },
});

// --- Settings > Move progress: a code carries the save to the other browser (Safari <-> home-screen app)
function fakeStore(init) {
  const m = new Map(Object.entries(init));
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}
story('ui/move-progress-round-trip', {
  about: 'Copy code in one browser and Use code in another carries every jellyrun.* entry (names, Pearls, Achievements, Easy) and replaces what the other had, but not a run in progress, graphics, frame rate or the dev tools. A code with spaces or line breaks still works; a broken one changes nothing. Use code asks to be tapped twice, and Undo last code puts back the save it replaced.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const from = fakeStore({ 'jellyrun.name': 'Zoë 🐙', 'jellyrun.pearls': '{"n":420}', 'jellyrun.achievements': '["a","b"]', 'jellyrun.run': 'mid-run', 'jellyrun.graphics': 'high', 'jellyrun.dev': '1', 'other': 'x' });
    const to = fakeStore({ 'jellyrun.name': 'Fresh', 'jellyrun.easy': 'on', 'jellyrun.graphics': 'low' });
    const code = progressCode(from);
    const wrote = takeProgress(code.replace(/(.{20})/g, '$1\n '), to);
    const got = Object.fromEntries(to.m);
    const before = JSON.stringify([...to.m]);
    let bad = 0; for (const c of ['nope', 'JR1.!!!', 'JR1.' + btoa('{}')]) { try { takeProgress(c, to); } catch { bad++; } }
    const kept = JSON.stringify([...to.m]) === before;
    // Undo last code brings back what the code replaced, and the backup itself never travels in a code
    const undone = (undoProgress(to), to.m.get('jellyrun.name') === 'Fresh' && to.m.get('jellyrun.easy') === 'on' && !to.m.has('jellyrun.pearls'));
    const backupStays = hasBackup(to) && !atob(progressCode(to).slice(4)).includes('jf-move-backup');
    // the button asks to be tapped twice before it replaces anything
    const use = document.querySelector('[data-act="move-in"]'), input = document.querySelector('[name="move-code"]');
    input.value = 'JR1.x'; use.click(); const asks = use.dataset.sure === '1' && /Tap again/.test(use.textContent);
    input.dispatchEvent(new Event('input')); const resets = !use.dataset.sure; input.value = '';
    const btn = document.querySelector('[data-act="move-copy"]');
    return ok(wrote === 3 && got['jellyrun.name'] === 'Zoë 🐙' && got['jellyrun.pearls'] === '{"n":420}' && !('jellyrun.easy' in got) && got['jellyrun.graphics'] === 'low' && !('jellyrun.run' in got) && !('jellyrun.dev' in got) && !('other' in got) && bad === 3 && kept && !!btn && !!use && undone && backupStays && asks && resets,
      { wrote, got, bad, kept, buttons: !!btn && !!use, undone, backupStays, asks, resets });
  },
});

// --- Settings > Cloud save: progress backed up under a restore code; Restore joins a backup into what is here
story('ui/cloud-save', {
  about: 'Settings shows this browser\'s restore code (16 letters and numbers, in fours) and Restore asks to be tapped twice. Restoring a backup on a phone that has played since its wipe keeps both: the Treasure book joins, the Pearls are the most earned less what was bought, the player\'s name and id come back, the phone\'s graphics stay its own, and Undo last code can put the phone back. (The Worker side: tests/cloud-save.test.mjs.)',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  async play() {
    // a pretend Worker holding one backup
    const backup = { 'jellyrun.player': 'player-oldphone', 'jellyrun.name': 'Marlin', 'jellyrun.found': '{"treasures":["candle"]}', 'jellyrun.pearls': '{"pearls":300,"bought":[]}' };
    const send = async (body) => Response.json(body.save ? { saved: true, rev: 2 } : { save: body.code === 'ABCDEFGHJKMNPQRS' ? backup : null, rev: 1 });
    const phone = fakeStore({ 'jellyrun.player': 'player-newphone', 'jellyrun.name': 'Guest', 'jellyrun.found': '{"treasures":["sock"]}', 'jellyrun.pearls': '{"pearls":40,"bought":[]}', 'jellyrun.graphics': 'low' });
    const c = new CloudSave(phone, send);
    let wrong = ''; try { await c.restore('ZZZZ-ZZZZ-ZZZZ-ZZZZ'); } catch (e) { wrong = e.message; }
    await c.restore('abcd efgh jkmn pqrs');
    const book = JSON.parse(phone.getItem('jellyrun.found')).treasures.sort().join();
    const kept = phone.getItem('jellyrun.player') === 'player-oldphone' && phone.getItem('jellyrun.name') === 'Marlin' && book === 'candle,sock'
      && JSON.parse(phone.getItem('jellyrun.pearls')).pearls === 300 && phone.getItem('jellyrun.graphics') === 'low' && phone.getItem(CODE_KEY) === 'ABCDEFGHJKMNPQRS';
    undoProgress(phone);
    const undone = phone.getItem('jellyrun.player') === 'player-newphone' && phone.getItem(CODE_KEY) !== 'ABCDEFGHJKMNPQRS';
    // the Settings rows: this browser's code shows, and Restore asks before it joins anything
    const over = document.getElementById('g-over');
    over.hidden = false; over.querySelector('[data-act="settings"]').click();
    const shown = over.querySelector('.cloud-code').textContent;
    const use = over.querySelector('[data-act="cloud-in"]'), input = over.querySelector('[name="cloud-code"]');
    input.value = 'ABCD'; use.click(); const asks = use.dataset.sure === '1' && /Tap again/.test(use.textContent);
    input.dispatchEvent(new Event('input')); const resets = !use.dataset.sure; input.value = '';
    over.querySelector('.menu-settings [data-act="sheet-close"]').click(); over.hidden = true;
    return ok(/No backup/.test(wrong) && kept && undone && /^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/.test(shown) && asks && resets, { wrong, kept, undone, shown, asks, resets, book });
  },
});

story('ui/cloud-save-survives-a-wipe', {
  about: 'Safari deletes everything a page stored after 7 days without a visit, the restore code too. The server remembers the code in a cookie it sets on each backup, so a browser with no code asks it first, before the game reads its save: the backup comes back (the player id, name and Treasure book; this browser\'s graphics stay), it backs up to the same code again, and the title says "Your progress is restored from its backup." until a run starts (beside its usual "Welcome back, name"). A browser the server remembers nothing for gets nothing and no line. (The Worker side, the cookie and when it may change code: tests/cloud-save.test.mjs.)',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  async play() {
    // a pretend Worker: backups by code, and this browser's cookie (what a backup last set)
    const held = new Map(); let cookie = null;
    const send = async (body) => {
      if (body.remembered) return Response.json(cookie && held.has(cookie) ? { code: cookie, save: held.get(cookie), rev: 1 } : { save: null, rev: 0 });
      if (body.save) { held.set(body.code, body.save); cookie = body.code; return Response.json({ saved: true, rev: 1 }); }
      cookie ||= body.code; return Response.json({ save: held.get(body.code) || null, rev: held.has(body.code) ? 1 : 0 });
    };
    const phone = fakeStore({ 'jellyrun.player': 'player-safari01', 'jellyrun.name': 'Marlin', 'jellyrun.found': '{"treasures":["candle","sock"]}', 'jellyrun.graphics': 'low' });
    await new CloudSave(phone, send).sync();
    const code = phone.getItem(CODE_KEY);
    const wiped = fakeStore({ 'jellyrun.graphics': 'high' });   // eight days later: only what the game wrote since this visit began
    const was = welcome.back; welcome.back = false;
    const { GAME, mainMenu } = G(), over = document.getElementById('g-over'), line = over.querySelector('.welcome-back');
    try {
      const back = await rememberSave(wiped, send);
      const kept = wiped.getItem(CODE_KEY) === code && wiped.getItem('jellyrun.player') === 'player-safari01' && wiped.getItem('jellyrun.name') === 'Marlin'
        && JSON.parse(wiped.getItem('jellyrun.found')).treasures.length === 2 && wiped.getItem('jellyrun.graphics') === 'high';
      const stranger = fakeStore({}); cookie = null;
      const nothing = !(await rememberSave(stranger, send)) && !stranger.getItem(CODE_KEY);
      // the title says it once
      GAME.sayWelcome(); mainMenu.show(); over.hidden = false;
      const said = welcome.back && !line.hidden && getComputedStyle(line).display !== 'none' && /Your progress is restored from its backup\./.test(line.textContent);
      welcome.back = false; GAME.sayWelcome();
      const quiet = line.hidden;
      return ok(back && kept && nothing && said && quiet, { back, kept, nothing, said, quiet });
    } finally {
      welcome.back = was; line.hidden = true;
      mainMenu.restore(); mainMenu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
});

// --- the guards: the main screens on a phone, measured as a player sees them. Screens are opened the
// way the game opens them and closed again; each returns what to measure.
const over = () => document.getElementById('g-over');
// the dev layout editor, opened from the pause screen's dev panel the way a person does
const layoutOpen = () => { over().hidden = false; over().querySelector('[data-act="layout"]').click(); step(30); };
const layoutClose = () => { G().layout.onDone(); over().hidden = true; };
// open a pick with the reward spin on: `frames` into the roll and held there, or (landed) tapped to land and kept on the landed machine
function spinOpen(open, frames, landed = false) {
  const { menus } = G();
  menus.spinOn = true;
  open();
  const sp = menus._spin;
  sp.stay = true;
  if (landed) { sp.tap(); step(20); return; }
  step(frames);
  sp.tick = () => true;   // its clock stops here, and every reel stands where that clock says
  for (const a of document.getAnimations()) if (a.effect?.target?.closest?.('.jf-spin') && a.playState !== 'finished') { a.pause(); a.currentTime = sp.t; }
}
// the leaderboard on the game's own site: its tabs (Champions; a jelly type's board with your row pinned below the top 10)
let boardWorker = null;
const boardOpen = (tab, pin = false) => {
  const { run } = G(), boards = fixture();
  if (pin) boards.ice = { ...boards.ice, top: Array.from({ length: 10 }, (_, i) => ({ ...boards.ice.top[i % 5], name: 'Jelly ' + i, at: i, id: undefined, score: 57000 - i * 900 })), mine: { ...boards.ice.mine, score: 9100, won: false, acts: 2, clean: 0, place: 14 } };
  boardWorker = fakeWorker(boards); run.realBoard = run.board; run.board = webBoard(boards); run.showBoard(() => {}, tab);
};
const pastOpen = () => { const { run } = G(), boards = { ...fixture(), ...pastFixture() }; boardWorker = fakeWorker(boards); run.realBoard = run.board; run.board = webBoard(boards); run.board.season = 2; run.showPast(() => {}, 'champions'); };
const boardClose = () => { const { run } = G(); run.board.onChange = null; run.ui.close(); run.board = run.realBoard; boardWorker?.restore(); };
const spinClose = () => { const { menus } = G(); menus.close(); menus.spinOn = false; };
let easySaved = [];
export const SCREENS = {
  title: { open() { const m = G().mainMenu; m.show(); over().hidden = false; }, close() { const m = G().mainMenu; m.restore(); m.home = false; over().classList.remove('menu-home'); over().hidden = true; } },
  pause: { open() { over().hidden = false; }, close() { over().hidden = true; } },
  settings: { open() { const m = G().mainMenu; m.show(); over().hidden = false; over().querySelector('[data-act="settings"]').click(); }, close() { const m = G().mainMenu; over().querySelector('[data-act="sheet-close"]').click(); m.restore(); m.home = false; over().classList.remove('menu-home'); over().hidden = true; } },
  trophies: { open() { const m = G().mainMenu; m.show(); over().hidden = false; over().querySelector('[data-act="trophies"]').click(); }, close() { const m = G().mainMenu; over().querySelector('[data-act="sheet-close"]').click(); m.restore(); m.home = false; over().classList.remove('menu-home'); over().hidden = true; } },
  hud: { open() {}, close() {} },
  'dev-panel': { open() { const m = G().mainMenu; m.show(); over().classList.add('dev-open'); over().hidden = false; over().querySelector('[data-act="dev"]').click(); }, close() { const m = G().mainMenu; over().querySelector('[data-act="sheet-close"]').click(); over().classList.remove('dev-open'); m.restore(); m.home = false; over().classList.remove('menu-home'); over().hidden = true; } },
  layout: { open() { layoutOpen(); const L = G().layout; L.sel = L.items.find((x) => x.key === 'Lounge_chair#1'); L.stamp = { id: 'pothos' }; L.refresh(); }, close: layoutClose },
  'layout-add': { open() { layoutOpen(); G().layout.ui.showAdd(); }, close: layoutClose },
  'type-pick': { open() { G().picker.open({ start: 'normal', onPlay() {}, onBack() {} }); }, close() { G().picker.close(); } },
  'level-up': { open() { const { run } = G(); Object.getPrototypeOf(run).levelUp.call(run); }, close() { G().run.ui.close(); } },
  'treasure-pick': { open() { G().run.pickTreasure(); }, close() { G().run.ui.close(); } },
  // the reward spin (spin-screen.js): rolling (its clock and reels held mid-roll, so a shot shows it) and landed
  'treasure-spin': { open() { spinOpen(() => G().run.pickTreasure('A treasure!', 'Choose a treasure.', 'room'), 40); }, close: spinClose },
  'level-up-spin': { open() { spinOpen(() => { const { run } = G(); Object.getPrototypeOf(run).levelUp.call(run); }, 30); }, close: spinClose },
  'treasure-spin-landed': { open() { spinOpen(() => G().run.pickTreasure('A treasure!', 'Choose a treasure.', 'room'), 0, true); }, close: spinClose },
  book: { open() { G().run.showBook(() => {}); }, close() { G().run.ui.close(); } },
  achievements: { open() { G().run.showAchievements(() => {}); }, close() { G().run.ui.close(); } },
  leaderboard: { open() { G().run.showBoard(() => {}); }, close() { G().run.board.onChange = null; G().run.ui.close(); } },
  'leaderboard-champions': { open() { boardOpen('champions'); }, close: boardClose },
  'leaderboard-past': { open: pastOpen, close: boardClose },
  'leaderboard-type': { open() { boardOpen('ice', true); }, close: boardClose },
  'change-look': { open() { over().hidden = false; over().querySelector('[data-act="creator"]').click(); }, close() { document.querySelector('#creator [data-act="done"]').click(); over().hidden = true; } },
  'act-complete': { open() { const { run } = G(); run.devRun(); run.actComplete({ id: 2, subtitle: 'the bathroom', clock: [120, 240] }); }, close() { G().run.ui.close(); } },
  death: { open() { const { run } = G(); run.devRun(); run.phase = 'dead'; run.driedOut.begin(); run.endRun('You dried out', 'Back to a polyp. Another run awaits.', 'Try again'); }, close() { G().run.ui.close(); G().run.start(); } },
  // a second death in act 1, never cleared: the death screen offers Easy mode (easy.js)
  'death-easy-offer': { open() { const { run } = G(); easySaved = Object.entries(localStorage); localStorage.setItem('jellyrun.act1deaths', '2'); localStorage.removeItem('jellyrun.found'); localStorage.removeItem('jellyrun.easy'); run.phase = 'dead'; run.driedOut.begin(); run.endRun('You dried out', 'Back to a polyp. Another run awaits.', 'Try again'); },
    close() { G().run.ui.close(); G().run.start(); localStorage.clear(); for (const [k, v] of easySaved) localStorage.setItem(k, v); } },
  win: { open() { const { run } = G(); run.devRun(); run.phase = 'won'; run.endRun('Run complete', '', 'Play again', { parts: true }); }, close() { G().run.ui.close(); } },
  'win-sea': { open() { const { run } = G(); run.devRun(); run.victory.begin(() => {}); step(120); }, close() { G().run.victory.cancel(); } },
  'bench-start': { open() { benchMod.offer(); }, close() { document.querySelector('.jf-bench')?.remove(); } },
  'bench-results': { open() { benchMod.showResults({ env: { build: 'v1', act: 1, tier: 'medium', screen: '844x390', dpr: 3, raf: { fps: 60 }, gpuTime: 'not offered' },
    moments: [{ name: 'bugs + Controller', frames: 400, ms: 16.7, p95: 33.4, over33: 0.05, over50: 0.01, stepMs: 4.2, renderMs: 6.1, gpuMs: null, draws: 230 }, { name: 'bugs + Controller, Low', skipped: true }] }); },
    close() { document.querySelector('.jf-bench')?.remove(); } },
  'turn-sideways': { phone: true, open() { const { upright } = G(); upright.test = true; upright.update(); }, close() { const { upright } = G(); upright.test = null; upright.update(); over().hidden = true; } },
};
// a short, stable name for an element: its tag and classes, under its parent's
const tagOf = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + [...e.classList].filter((c) => !/^(menu-pop|ui-enter|ui-leave)$/.test(c)).map((c) => '.' + c).join('');
const nameOf = (e) => (e.parentElement && e.parentElement !== document.body ? tagOf(e.parentElement) + ' > ' : '') + tagOf(e);
const seen = (e) => {
  if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
  const r = e.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
};
const TAPPABLE = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [tabindex]:not([tabindex="-1"])';
// the HUD shows behind most screens: it's measured as its own screen only
const mine = (screen) => (e) => screen === 'hud' || !e.closest('#hud');
const MEASURE = {
  text: (screen) => [...document.body.querySelectorAll('*')].filter(mine(screen)).filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && seen(e) && px(e) < 12)
    .map((e) => [nameOf(e), `${+px(e).toFixed(1)} px`]),
  targets: (screen) => [...document.body.querySelectorAll(TAPPABLE)].filter(mine(screen)).filter((e) => seen(e) && !e.disabled).map((e) => [e, e.getBoundingClientRect()])
    .filter(([e, r]) => e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)))   // on top, not under another screen
    .filter(([, r]) => r.width < 44 || r.height < 44).map(([e, r]) => [nameOf(e), `${Math.round(r.width)}x${Math.round(r.height)}`]),
};
// Offenders allowed for now, as "screen: element" (an entry also covers the same element with more
// classes: its states, .on, .locked). The UI overhaul's redo cleared every one; a new offender fails the
// story, so fix it rather than listing it here.
const KNOWN = { text: [], targets: [] };
// a screen is measured where it comes to rest: arriving animations (.ui-enter, a card's deal-in) start
// see-through, and an element at opacity 0 isn't seen, so skip them to their end (looping ones run on)
const settle = () => { for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish(); };
const guard = (kind, about) => story('ui/' + (kind === 'text' ? 'text-at-least-12px' : 'targets-at-least-44px'), {
  phone: true,
  about,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const found = {}, failed = [];
    for (const [screen, s] of Object.entries(SCREENS)) {
      try { s.open(); step(2); settle(); found[screen] = MEASURE[kind](screen); }
      catch (e) { failed.push(`${screen}: ${e.message}`); }
      finally { try { s.close(); } catch {} step(1); }
    }
    const all = [...new Map(Object.entries(found).flatMap(([screen, list]) => list.map(([name, size]) => [`${screen}: ${name}`, size]))).entries()];
    const covers = (k, a) => a === k || a.startsWith(k + '.');
    const added = all.filter(([a]) => !KNOWN[kind].some((k) => covers(k, a))).map(([a, size]) => `${a} (${size})`);
    const fixed = KNOWN[kind].filter((k) => !all.some(([a]) => covers(k, a)));   // not seen any more: take it off the list
    return ok(!failed.length && !added.length, { new: added, failed, fixed, known: KNOWN[kind].length, screens: Object.keys(found).length });
  },
});
guard('text', 'On a phone held sideways, no text on the main screens (title, pause, HUD, type pick, level-up, treasure pick, book, achievements, leaderboard, Change your look, act complete, death, win, turn your phone) is smaller than 12 px, apart from today\'s known offenders, which their screen\'s redo removes.');
guard('targets', 'On a phone held sideways, nothing to tap on the main screens is smaller than 44 x 44 px, apart from today\'s known offenders, which their screen\'s redo removes.');

// --- the death screen at Large text on a phone held sideways: the fullest end screen on the smallest one
story('ui/death-screen-fits-at-large-text', {
  phone: true,
  about: 'On a phone held sideways with Large text, the death screen holds every hint whole: the hint, the time/Level/bugs chips and the numbers all fit above the buttons with nothing scrolled out of sight or overlapping, and "Time to the Vacuum · 4:20" stays on one line.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  async play() {
    const root = document.documentElement, was = root.dataset.textSize;
    root.dataset.textSize = 'large';
    try {
      await document.fonts.ready;
      G().run.t = G().run.duration - 260;   // 4:20 before the boss
      SCREENS.death.open(); step(2); settle();
      const { DEATH_HINTS, TYPE_HINTS } = await import('../first-run.js');
      const $ = (s) => document.querySelector('.jf-end ' + s), box = (e) => e.getBoundingClientRect();
      const meet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const body = $('.jf-end-body'), hint = $('.jf-hint'), btns = box($('.btns')), bad = [];
      const tips = [...Object.values(CONTENT.enemies), ...Object.values(CONTENT.elites), ...Object.values(CONTENT.bosses)].map((x) => x.tip).filter(Boolean);   // the death tips (run.js deathTip)
      for (const h of new Set([...DEATH_HINTS, ...TYPE_HINTS, ...tips])) {
        hint.lastChild.textContent = ' ' + h;   // after its icon
        const parts = { hint, chips: $('.jf-chips'), numbers: $('.jf-stats') };
        if (body.scrollHeight > body.clientHeight + 1) bad.push(`scrolls ${body.scrollHeight - body.clientHeight} px: ${h}`);
        for (const [k, e] of Object.entries(parts)) if (box(e).bottom > btns.top || box(e).bottom > box(body).bottom + 1) bad.push(`${k} under the buttons: ${h}`);
        if (meet(box(hint), box(parts.chips)) || meet(box(parts.chips), box(parts.numbers))) bad.push(`overlap: ${h}`);
      }
      const close = [...document.querySelectorAll('.jf-end .jf-stats > b')].find((b) => /^Time to/.test(b.previousElementSibling?.textContent || ''));
      const oneLine = !!close && box(close).height < 2 * px(close);   // one line of text is ~1.35 its size
      return ok(!bad.length && oneLine, { bad: bad.slice(0, 5), close: close?.textContent, height: Math.round(close ? box(close).height : 0) });
    } finally { try { SCREENS.death.close(); } catch {} step(1); root.dataset.textSize = was || 'normal'; }
  },
});

// --- the fullest death screen and the Achievements list, on a phone held sideways (844 x 390 here; 667 x 375 by hand)
story('ui/end-screens-fit-a-phone', {
  phone: true,
  about: 'On a phone held sideways, a death with every row (who dried you out, most damage, hurt most by, so close, Next unlock) keeps each label on one line with nothing scrolled out of sight, and the Achievements footer sits below the cards instead of over them.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  async play() {
    const { run } = G(), bad = [];
    const box = (e) => e.getBoundingClientRect(), meet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    try {
      await document.fonts.ready;
      run.t = run.duration - 260; run.phase = 'dead'; run.driedOut.begin();
      run.killedBy = { unit: 'mosquito' }; run.lost = { mosquito: 6, bubble: 2 }; run.dealt = { bubble: 54, tentacle: 30, marble: 9 };
      run.endRun('You dried out', 'Back to a polyp. Another run awaits.', 'Try again'); step(2); settle();
      const body = document.querySelector('.jf-end-body'), labels = [...document.querySelectorAll('.jf-end .jf-stats > span')];
      if (body.scrollHeight > body.clientHeight + 1) bad.push(`death scrolls ${body.scrollHeight - body.clientHeight} px`);
      for (const l of labels) if (box(l).height > 1.8 * px(l)) bad.push(`label wraps: ${l.textContent.trim()}`);
      if (labels.length < 6) bad.push(`only ${labels.length} rows`);
      const chips = box(document.querySelector('.jf-chips')), stats = box(document.querySelector('.jf-stats')), hint = document.querySelector('.jf-hint');
      if (meet(chips, stats)) bad.push('chips cover the numbers');
      if (hint && meet(box(hint), chips)) bad.push('hint covers the chips');
      if (chips.bottom > box(document.querySelector('.jf-end > .btns')).top) bad.push('chips under the buttons');
      run.ui.close();
      run.showAchievements(() => {}); step(2); settle();
      const cards = box(document.querySelector('.jf-achievements .jf-scroll')), sub = box(document.querySelector('.jf-achievements .sub')), foot = box(document.querySelector('.jf-achievements .btns'));
      if (meet(cards, sub)) bad.push('count line over the cards');
      if (meet(cards, foot) || meet(sub, foot)) bad.push('footer over the cards');
      if (foot.bottom > innerHeight + 1) bad.push('footer off the screen');
      return ok(!bad.length, { bad });
    } finally { try { run.ui.close(); } catch {} step(1); }
  },
});

// --- motion guards (the motion-design plan): what moves on each screen, and how
// A Treasure the jelly has, offered at its next level
const offerNext = () => { const { run } = G(), t = TREASURES.find((x) => x.id === 'iceCube'); run.ui.choose('A Treasure', '', [{ ...run.atNext(t), at: 2, was: t.levelText[0], text: t.levelText[1] }], (c) => run.ui.treasure(c, 2)); };
// The HUD's own moving states, set going the way the game does; each screen's own animations come from SCREENS.
const HUD_STATES = {
  'hud: low Health': { open() { const h = G().hud; h.resetHealth(); h.setHealth(100, 100); h.setHealth(20, 100); h.setHealth(60, 100); h.setHealth(20, 100); const e = h.hpNodes['hp-edge-track']; e.style.transitionDuration = '180ms'; e.style.transform = 'translateX(90%)'; }, close() { G().hud.resetHealth(); } },
  'hud: Shield charging': { open() { const h = G().hud; h.setShield({ hp: 1, max: 3, state: 'broken', charging: false }); h.setShield({ hp: 1, max: 3, state: 'charging', charging: true }); h.setShield({ hp: 3, max: 3, state: 'full', charging: false }); h.setShield({ hp: 1, max: 3, state: 'charging', charging: true }); }, close() { G().hud.setShield({ hp: 0, max: 0, state: null, charging: false }); } },
  'hud: Treasure pop': { open() { const items = G().hud.$('.items'), el = items.firstElementChild || items.appendChild(document.createElement('span')); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }, close() { G().hud.$('.items').querySelectorAll('.pop').forEach((e) => e.classList.remove('pop')); } },
  'treasure pick: outro': { open() { G().run.pickTreasure(); const cards = [...G().run.ui.modal.querySelectorAll('.jf-card')]; cards[0]?.classList.add('jf-sheen'); cards[0]?.click(); }, close() { G().run.ui.close(); document.querySelectorAll('.jf-flyer').forEach((e) => e.remove()); } },   // (a flyer outlives the screen by a moment: not into the next guard)
  'treasure level-up: offer': { open: offerNext, close() { G().run.ui.close(); } },
  'treasure level-up: taken': { open() { offerNext(); G().run.ui.modal.querySelector('.jf-card').click(); G().hud.$('.items').lastElementChild?.classList.add('up'); }, close() { G().run.ui.close(); document.querySelectorAll('.jf-flyer').forEach((e) => e.remove()); } },
  'hud: level ding': { open() { G().hud.levelDing(innerWidth / 2, innerHeight / 2); }, close() { document.querySelectorAll('.jf-ding-ring').forEach((e) => e.remove()); G().hud.$('.lvl').classList.remove('ding'); } },
};
// Everything animating (CSS animations and transitions) while each screen is open, as "<name>: <property>".
// Read straight after the screen opens and again two steps in, so short and delayed ones are both caught.
function motionOf() {
  const found = new Map(), failed = [];
  for (const [screen, s] of Object.entries({ ...SCREENS, ...HUD_STATES })) {
    const read = () => { for (const a of document.getAnimations()) {
      const target = a.effect?.target; if (!target) continue;
      const name = a.animationName || (a.transitionProperty ? 'transition ' + a.transitionProperty : 'script ' + nameOf(target));
      for (const kf of a.effect.getKeyframes()) for (const prop of Object.keys(kf)) {
        if (!['offset', 'computedOffset', 'easing', 'composite'].includes(prop)) found.set(`${screen} | ${name}: ${prop}`, true);
      }
    } };
    try { s.open(); read(); step(2); read(); }
    catch (e) { failed.push(`${screen}: ${e.message}`); }
    finally { try { s.close(); } catch {} step(1); }
  }
  return { list: [...found.keys()], failed };
}
// Allowed for now, as "animation name: property" tagged by the task that removes it (a name matches on any screen).
// A new offender fails the story: use transform and opacity (a glow is a pre-painted layer whose opacity moves).
const KNOWN_MOTION = {
};
const KNOWN_CALM = {
};
const motionGuard = (name, about, calm, bad, known) => story(name, {
  phone: true,
  about,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const was = document.body.classList.contains('calm'), wasJuice = juice.calm;
    document.body.classList.toggle('calm', calm); juice.calm = calm;
    let r;
    try { r = motionOf(); } finally { document.body.classList.toggle('calm', was); juice.calm = wasJuice; }
    const key = (k) => k.split(' | ')[1];
    const hits = r.list.filter((k) => bad.test(key(k).split(': ').pop()));
    const added = [...new Set(hits.filter((k) => !(key(k) in known)).map(key))];
    const fixed = Object.keys(known).filter((k) => !hits.some((h) => key(h) === k));
    const byTask = {}; for (const k of Object.keys(known)) (byTask[known[k]] ||= []).push(k);
    return ok(!r.failed.length && !added.length, { new: added, failed: r.failed, fixed, known: byTask, animating: r.list.length });
  },
});
motionGuard('ui/motion-is-cheap', 'On every main screen and the HUD\'s moving states (low Health, Shield charging, a Treasure pop, a level ding), nothing animates box-shadow, filter, left, top, width, height or background-position (they repaint every frame on a phone), apart from today\'s known offenders, each listed under the task that removes it.', false, /^(boxShadow|filter|left|top|width|height|backgroundPosition[XY]?)$/, KNOWN_MOTION);
motionGuard('ui/calm-only-fades', 'With Reduce effects on, everything that animates on the main screens only fades: opacity (and colour) are the only properties that change, apart from today\'s known offenders.', true, /^(?!opacity$|color$|backgroundColor$|borderColor$|visibility$|display$)/, KNOWN_CALM);

story('ui/book-tabs-show-whole', {
  about: 'On a desktop-sized page the Treasure book\'s tab row shows every label whole: no scroll box of its own, and the row is as tall as its buttons.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G();
    run.showBook(() => {}); step(1);
    document.querySelector('.jf-book .jf-tabs [data-tab="1"]').click(); step(1);   // Upgrades: the tallest list, which squeezed the row
    const row = document.querySelector('.jf-book .jf-tabs'), b = row.querySelector('button');
    const m = { rowH: row.offsetHeight, scrollH: row.scrollHeight, btnH: Math.round(b.getBoundingClientRect().height) };
    run.ui.close();
    return ok(m.scrollH <= m.rowH + 1 && m.rowH >= m.btnH, m);
  },
});

// --- the pause menu's character sheet (src/pause-summary.js)
story('ui/pause-sheet-fits-a-phone-and-reads-one-treasure-at-a-time', {
  phone: true,
  about: 'The pause menu on a phone held sideways is a character sheet that fits the screen with nothing scrolled out of sight, even with 24 Treasures: a stat tile for each changed stat with its gain, a Health bar, and a Treasure shelf where tapping one Treasure shows only its own description.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  async play() {
    const { run } = G(), over = document.getElementById('g-over');
    give('lemon', 'coffeeBean', 'sock', 'flipFlop', 'nailClipper', 'whale', 'guitarPick', 'trophy', 'dice', 'bobbyPin', 'goldRing', 'stickyNote', 'penSpring', 'cottonBall', 'rubberDuck', 'babyBottle', 'bathSalt', 'bathBomb', 'iceCube', 'remote', 'legoBrick', 'marble', 'fairyLights', 'magnet');
    run.stats.luck += 30; run.stats.shield += 3; step(2);
    over.hidden = false; await Promise.resolve(); step(2); await document.fonts.ready;
    try {
      const col = over.querySelector('.menu-col'), $$ = (q) => [...over.querySelectorAll(q)];
      const tiles = $$('.pz-stat'), shelf = $$('.pz-t'), shown = () => $$('.pz-detail').filter((d) => !d.hidden);
      const gain = (k) => over.querySelector(`.pz-stat[data-k="${k}"] em`)?.textContent || '';
      const before = shown()[0]?.querySelector('.n')?.textContent;
      shelf[3]?.click();
      const after = shown(), picked = shelf.filter((t) => t.getAttribute('aria-pressed') === 'true');
      const sheet = { fits: col.scrollHeight <= col.clientHeight + 1, scroll: col.scrollHeight - col.clientHeight, tiles: tiles.length, luck: gain('luck'), shield: gain('shield'), treasures: shelf.length, shown: after.length, picked: picked.length, before, now: after[0]?.querySelector('.n')?.textContent };
      // the description box sits under the shelf and is the same height for every Treasure, so it never covers an icon and the shelf never changes size
      const box = (e) => e.getBoundingClientRect(), shelfEl = over.querySelector('.pz-shelf'), heights = new Set(), covered = [];
      shelf.forEach((t, i) => {
        t.click();
        heights.add(Math.round(box(shelfEl).height)); heights.add(Math.round(box(shown()[0]).height));
        const r = box(shown()[0]), s = box(shelfEl);
        if (r.top < s.bottom - 0.5 && r.bottom > s.top + 0.5) covered.push(i);
      });
      sheet.heights = [...heights]; sheet.covered = covered.length;
      return ok(sheet.fits && heights.size === 2 && !covered.length && tiles.length >= 6 && sheet.luck === '+30' && sheet.shield === '+3' && shelf.length === 24 && after.length === 1 && picked.length === 1 && picked[0] === shelf[3] && before !== sheet.now, sheet);
    } finally { over.hidden = true; step(1); }
  },
});

// a sparse sheet (few stats, one Treasure) used to leave the shelf a strip a few pixels tall, the description box over the icon
const coveredIcons = async (upgrades) => {
  const { run } = G(), over = document.getElementById('g-over'), box = (e) => e.getBoundingClientRect();
  give('trophy'); if (upgrades) run.upgrades.push('flashpoint', 'slowBurn'); step(2);
  over.hidden = false; await Promise.resolve(); step(2); await document.fonts.ready;
  try {
    const detail = [...over.querySelectorAll('.pz-detail')].find((d) => !d.hidden), shelf = over.querySelector('.pz-shelf'), d = box(detail), s = box(shelf);
    const bad = [...over.querySelectorAll('.pz-t')].filter((t) => { const r = box(t); return r.height < 40 || r.top < s.top - 8 && t.closest('.pz-shelf') || r.bottom > s.bottom + 8 && t.closest('.pz-shelf') || r.top < d.bottom && r.bottom > d.top && r.left < d.right && r.right > d.left; });
    return ok(!!detail && s.height >= 44 && !bad.length, { shelfH: Math.round(s.height), bad: bad.length });
  } finally { over.hidden = true; step(1); }
};
story('ui/pause-sheet-never-covers-a-treasure-on-a-phone', {
  phone: true,
  about: 'With few stats and one Treasure (and Attack upgrades), the phone pause sheet keeps every icon whole and clear of the description box.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() { return coveredIcons(true); },
});
story('ui/pause-sheet-never-covers-a-treasure-on-desktop', {
  about: 'With few stats and one Treasure, the desktop pause sheet keeps every icon whole and clear of the description box.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() { return coveredIcons(false); },
});

story('ui/pause-sheet-pulses-the-stats-that-moved-since-the-last-pause', {
  phone: true,
  about: 'The first pause of a run pulses no stat tile, even after the title screen opened the overlay; after Luck goes up (and the act loading screen opens it) and Move speed stays, the next pause pulses only the Luck tile, and a pause after that pulses none.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  async play() {
    const { run } = G(), over = document.getElementById('g-over');
    const pause = async () => { over.hidden = false; await Promise.resolve(); step(2); const c = [...over.querySelectorAll('.pz-stat.changed')].map((t) => t.dataset.k); over.hidden = true; step(1); return c; };
    // the title and the act's loading screen open the same overlay: they must not use up what changed before the first pause
    over.classList.add('menu-home'); over.hidden = false; await Promise.resolve(); over.hidden = true; over.classList.remove('menu-home'); step(1);
    run.stats.luck += 2; step(2);
    const first = await pause();
    run.stats.luck += 5; step(2);
    over.classList.add('cont'); over.hidden = false; await Promise.resolve(); over.hidden = true; over.classList.remove('cont'); step(1);
    const second = await pause(), third = await pause();
    return ok(!first.length && second.join() === 'luck' && !third.length, { first, second, third });
  },
});

story('ui/pause-sheet-lists-attack-upgrades-above-the-treasures', {
  phone: true,
  about: 'With Attack upgrades taken, the pause sheet shows them as a short row above the Treasure shelf; tapping one reads it in the same description box, and the Treasures keep their own shelf.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  async play() {
    const { run } = G(), over = document.getElementById('g-over'), box = (e) => e.getBoundingClientRect();
    give('lemon', 'trophy'); run.upgrades.push('flashpoint', 'slowBurn'); step(2);
    over.hidden = false; await Promise.resolve(); step(2);
    try {
      const ups = [...over.querySelectorAll('.pz-ups .pz-t')], shelf = [...over.querySelectorAll('.pz-shelf .pz-t')];
      const shown = () => [...over.querySelectorAll('.pz-detail')].filter((d) => !d.hidden);
      ups[1]?.click();
      const name = shown()[0]?.querySelector('.n')?.textContent || '', one = shown().length;
      const above = ups.length && box(ups[0]).bottom <= box(shelf[0]).top;
      shelf[0]?.click();
      const treasure = shown()[0]?.querySelector('.n')?.textContent || '';
      return ok(ups.length === 2 && shelf.length === 2 && above && one === 1 && name.includes('Slow Burn') && name.includes('Attack upgrade') && treasure.includes('Lemon'), { ups: ups.length, shelf: shelf.length, above, name, treasure });
    } finally { over.hidden = true; step(1); }
  },
});

// --- the beta feedback box from the title screen and the pause menu's Settings, and tagged share links
story('ui/feedback-from-title-and-pause', {
  about: 'Send feedback opens the beta box from the title screen and from Settings (the pause menu\'s way in); what is sent carries the link tag the player arrived with and the screen it was sent from (title or pause); the title\'s Share and the end screen\'s share text use the game\'s link tagged with where it was shared.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  async play() {
    const { run } = G(), over = document.getElementById('g-over'), sent = [], real = window.fetch, realBoard = run.board, was = localStorage.getItem('jf-from');
    window.fetch = async (url, opts = {}) => { if (String(url).startsWith('api/feedback')) { sent.push(JSON.parse(opts.body)); return Response.json({ sent: true }); } return Response.json({}); };
    run.board = webBoard(fixture());
    localStorage.setItem('jf-from', 'friends');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), modal = () => document.querySelector('.jf-modal');
    const sendFrom = async (cls, text) => {
      over.hidden = false; over.classList.toggle('menu-home', cls === 'title');
      over.querySelectorAll('[data-act="feedback"]').forEach((b) => { b.hidden = false; });   // (the title hides them off the game's own site)
      if (cls === 'pause') over.querySelector('.pause-actions [data-act="settings"]').click();   // the pause menu's way in is its Settings sheet
      const btns = [...over.querySelectorAll('[data-act="feedback"]')].filter((b) => b.offsetParent !== null);
      btns[0]?.click(); await wait(50);
      const box = modal()?.querySelector('textarea[name="feedback"]');
      if (box) { box.value = text; modal().querySelector('button.go')?.click(); }
      await wait(100);
      const thanks = /Message received/.test(modal()?.textContent || '');
      modal()?.querySelector('button')?.click(); await wait(50);
      return { visible: btns.length, box: !!box, thanks };
    };
    try {
      const title = await sendFrom('title', 'from the title'), pause = await sendFrom('pause', 'from the pause menu');
      const { shareUrl } = await import('../source.js');
      const tagged = shareUrl('share-title') === 'https://jellyrun.org/?from=share-title';
      const rows = sent.map((s) => [s.text, s.from, s.screen]);
      return ok(title.box && pause.box && title.thanks && pause.thanks && title.visible >= 1 && pause.visible >= 1 && tagged
        && JSON.stringify(rows) === JSON.stringify([['from the title', 'friends', 'title'], ['from the pause menu', 'friends', 'pause']]), { title, pause, rows, tagged });
    } finally {
      window.fetch = real; run.board = realBoard; over.hidden = true; over.classList.remove('menu-home');
      if (was === null) localStorage.removeItem('jf-from'); else localStorage.setItem('jf-from', was);
    }
  },
});

story('ui/no-notice-behind-a-pick', {
  about: 'The notice of a Treasure just taken, and any other note, never shows behind a pick or a dialog that opens after it: hidden while one is up, there again if it closes in time. The pick just taken, on its way out, does not hide its own.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run, hud } = G(), pop = document.querySelector('.jf-pop'), note = document.querySelector('#hud .toast'), seen = () => [pop, note].map((e) => getComputedStyle(e).visibility === 'visible' && !e.hidden).join();
    const t = TREASURES.find((x) => x.id === 'lemon'), u = CONTENT.upgrades.find((x) => x.jelly === run.jelly);
    let taken = 0; const open = (list, then) => run.ui.choose('Pick', '', list, then);
    open([t], () => { taken++; run.ui.treasure(t); hud.toast('A note', 60000); }); run.ui.modal.querySelector('.jf-card').click();
    const leaving = seen(), closing = run.ui.closing;
    open([u], () => {}); const pick = seen();
    run.ui.message('Act 1 complete', '', [], [{ label: 'On', go: true, onClick() {} }]); const dialog = seen();
    run.ui.close(); const after = seen(); hud.untoast();
    return ok(taken === 1 && closing && leaving === 'true,true' && pick === 'false,false' && dialog === 'false,false' && after === 'true,true', { leaving, closing, pick, dialog, after });
  },
});
