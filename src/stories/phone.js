// Stories: on a phone (played in a page that looks like a phone). Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { softwareRenderer } from '../gl-context.js';
import { G, asPlayer, firstMinute, fresh, bossFrame, ok, phone, sharkFight, step, story, tp } from './kit.js';

phone('held-stick-survives-treasure-pick', {
  about: 'A thumb held on the joystick keeps its gesture through a treasure pick. Gameplay pauses for the cards, then movement resumes without lifting; releasing during the pick stops movement. Pause still clears controls.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { run, input } = G(), el = document.querySelector('#touch');
    const capture = el.setPointerCapture;
    el.setPointerCapture = () => {};
    const at = (type) => el.dispatchEvent(new PointerEvent(type, { pointerId: 71, clientX: 40, clientY: type === 'pointerdown' ? 300 : 240, bubbles: true }));
    step(1); at('pointerdown'); at('pointermove');
    run.pickTreasure();
    const before = run.t;
    step(2);
    const held = !el.hidden && input.moveAxes().y > .9 && run.t === before;
    run.ui.modal.querySelector('.jf-card').dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', isPrimary: false, bubbles: true }));
    step(50);
    const resumed = !run.ui.open && input.moveAxes().y > .9 && run.t > before;
    run.pickTreasure(); step(1); at('pointerup');
    run.ui.modal.querySelector('.jf-card').click(); step(50);
    const released = input.moveAxes().y === 0;
    at('pointerdown'); at('pointermove');
    document.querySelector('#g-over').hidden = false; step(1);
    const paused = el.hidden && input.moveAxes().y === 0;
    document.querySelector('#g-over').hidden = true;
    el.setPointerCapture = capture;
    return ok(held && resumed && released && paused, { held, resumed, released, paused });
  },
});

phone('double-taps-cannot-zoom-the-page', {
  about: 'Browser zoom stays blocked during two-thumb play and in the pause menu; single-touch buttons and menu scrolling stay native, and the home menu retains deliberate pinch zoom.',
  setup() { fresh({ elites: false }); },
  play() {
    step(1);
    const action = (el) => getComputedStyle(el).touchAction;
    const root = document.documentElement, overlay = document.getElementById('g-over');
    const nativeTouchBlocked = (el, count = 1) => !el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true,
      touches: Array.from({ length: count }, (_, i) => new Touch({ identifier: i, target: el, clientX: 20 + i * 30, clientY: 20 })) }));
    const surface = document.getElementById('touch');
    const playing = action(root), canvas = action(document.getElementById('c')), controls = action(surface), blocked = nativeTouchBlocked(surface);
    overlay.hidden = false; step(1);
    const menu = action(overlay), menuBlocked = nativeTouchBlocked(overlay), pinchBlocked = nativeTouchBlocked(overlay, 2);
    overlay.classList.add('menu-home');
    const home = action(overlay), homeBlocked = nativeTouchBlocked(overlay, 2);
    overlay.classList.remove('menu-home');
    overlay.hidden = true; step(1);
    const resumed = action(root), resumedBlocked = nativeTouchBlocked(surface);
    return ok(playing === 'none' && menu === 'pan-y' && home === 'auto' && resumed === 'none' && canvas === 'none' && controls === 'none' && blocked && !menuBlocked && pinchBlocked && !homeBlocked && resumedBlocked,
      { playing, menu, home, resumed, canvas, controls, blocked, menuBlocked, pinchBlocked, homeBlocked, resumedBlocked });
  },
});

phone('camera-starts-at-0-6-metres', {
  about: 'Phones start at 0.595 m (15% closer than 0.7); desktop starts at 0.765 m and the outer zoom limit stays 0.9 m.',
  setup() { fresh({ elites: false }); },
  play() {
    const { tpc } = G();
    step(1);
    return ok(tpc.distance === 0.595 && tpc.currentDistance === 0.595 && tpc.cfg.distance === 0.765 && tpc.cfg.maxDistance === 0.9, { distance: tpc.distance, rendered: tpc.currentDistance, desktop: tpc.cfg.distance, max: tpc.cfg.maxDistance });
  },
});

phone('held-upright-pauses-under-the-cover', {
  about: 'Phones play sideways only: held sideways nothing covers the game; turned upright mid-run, the game pauses and the turn-your-phone cover sits over everything. Under the cover the run holds still even with the pause menu gone (a level-up was up when it turned), and turning back takes the cover away.',
  setup() { fresh({ elites: false }); },
  play() {
    const { upright, run } = G(), over = document.getElementById('g-over'), cover = document.getElementById('g-turn');
    step(5);
    const sideways = !upright.on && getComputedStyle(cover).display === 'none' && over.hidden;
    upright.test = true; upright.update();                // the phone turned upright
    const paused = !over.hidden, shown = getComputedStyle(cover).display === 'flex';
    const z = +getComputedStyle(cover).zIndex, onTop = [...document.querySelectorAll('body *')].every((el) => el === cover || !(+getComputedStyle(el).zIndex > z));
    over.hidden = true;                                   // no pause menu over it
    const t = run.t; step(30);
    const still = run.t === t;
    upright.test = false; upright.update();               // turned back sideways
    const cleared = getComputedStyle(cover).display === 'none';
    upright.test = null; upright.update();
    return ok(sideways && paused && shown && onTop && still && cleared, { sideways, paused, shown, onTop, z, still, cleared });
  },
});

phone('resume-counts-3-2-1', {
  about: 'Resuming from the pause menu on a phone shows 3, 2, 1 over the held game: the act clock stands still, nothing hurts the jelly, thumbs on the controls move nothing; then play carries on. Resuming from a pick shows no countdown.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run, player, input } = G(), over = document.getElementById('g-over'), num = document.getElementById('g-count');
    step(5);
    over.hidden = false; step(1);                          // paused
    over.querySelector('.pause-resume').click();           // Resume
    const shown = !num.hidden && over.hidden;
    const t = run.t, hp = run.health, at = player.position.clone();
    input.keys = new Set(['KeyW']);
    step(40);                                              // 0.67 s of 1.5
    const first = num.textContent;
    step(30);
    const second = num.textContent;
    const held = run.t === t && run.health === hp && player.position.distanceTo(at) < 0.01;
    step(40);                                              // past the end
    input.keys = new Set();
    const done = num.hidden, going = run.t > t;
    run.pickTreasure(); step(1);
    document.querySelector('.jf-card').click(); step(5);
    const noneAfterPick = num.hidden;
    return ok(shown && held && done && going && noneAfterPick && first !== second, { shown, held, done, going, noneAfterPick, first, second });
  },
});

phone('leaving-the-game-pauses-it', {
  about: 'Switching to another app or locking the phone mid-run pauses the game, so coming back shows the pause menu instead of a fight already underway.',
  setup() { fresh({ elites: false }); },
  play() {
    const over = document.getElementById('g-over');
    step(5);
    const playing = over.hidden;
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });   // the player left
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
    const paused = !over.hidden;
    return ok(playing && paused, { playing, paused });
  },
});

phone('iphone-home-screen-tip-hides-for-good', {
  about: 'The Add to Home Screen tip is for iPhones only (this page is not one), and its × hides it and remembers that.',
  setup() {},
  play() {
    const tip = document.querySelector('#g-over .home-tip'), notIphone = tip.hidden;
    tip.hidden = false;                                   // as an iPhone would show it
    tip.querySelector('button').click();
    let kept = null; try { kept = localStorage.getItem('jellyrun.homeTip'); localStorage.removeItem('jellyrun.homeTip'); } catch {}
    return ok(notIphone && tip.hidden && kept === 'off', { notIphone, hidden: tip.hidden, kept });
  },
});

// --- on a phone (tests/run.mjs plays these in a page that looks like a phone)
phone('shark-fight-keeps-the-boss-below-the-bar', {
  act: 3,
  about: 'On a phone (a short, wide screen) the shark fight view keeps the boss in frame below the boss bar and the toast that it wakes, with the jelly near the middle of the screen, not at its bottom edge.',
  setup() {},
  play() {
    const B = sharkFight();
    step(150);                                            // eased in
    const { tpc } = G(), view = bossFrame(B);
    return ok(view.good, { distance: +tpc.currentDistance.toFixed(3), pitch: +tpc.viewPitch.toFixed(3), ...view });
  },
});
phone('light-slots-follow-the-jelly', {
  about: 'A phone lights the room with 6 shared lights: the lamps lighting the jelly most fade into them as it swims across the room (and the far ones out), and no shader is rebuilt on the way.',
  setup() { fresh({ elites: false }); tp(4.2, 0.05, 3.5, 0); },
  play() {
    const { pacing, APT, GAME } = G(), S = pacing.lightSlots;
    const pointLights = () => { let n = 0; APT.scene.traverse((o) => { if (o.isPointLight && o.visible) n++; }); return n; };
    step(40); GAME.render();
    const best = () => [...S.lamps].sort((a, b) => b.score - a.score)[0].light;   // the lamp lighting the jelly most
    const east = best(), eastLit = S.lit().includes(east), eastSet = S.lit();
    const programs = APT.renderer.info.programs.length, lights = pointLights();
    const fading = [];
    for (let i = 0; i < 40; i++) {   // swim, not teleport: a few cm a frame
      G().player.position.x = 4.2 - (3.5 * i) / 40; G().player.position.z = 3.5 - (2.2 * i) / 40; GAME.step(1 / 60); }
    for (const s of S.slots) if (s.lamp && s.lamp.w > 0 && s.lamp.w < 1) fading.push(+s.lamp.w.toFixed(2));
    step(60); GAME.render();
    const west = best(), westLit = west !== east && S.lit().includes(west) && eastSet.some((l) => !S.lit().includes(l));
    // the light count never changed, so no shader was rebuilt for it (a rebuild would add ~100
    // programs; a new effect appearing on the way may add one)
    const same = APT.renderer.info.programs.length - programs < 5 && pointLights() === lights;
    return ok(S.slots.length === 6 && S.lit().length <= 6 && eastLit && westLit && fading.length > 0 && same,
      { slots: S.slots.length, lamps: S.lamps.length, lit: S.lit().length, eastLit, westLit, fading, programs, lights, nowPrograms: APT.renderer.info.programs.length });
  },
});
phone('light-slots-rank-when-the-jelly-moves', {
  about: 'The lamps that win the 6 shared lights are ranked again only when the jelly has moved 5 cm (or a quarter second has passed), so a frame spent standing still allocates no arrays; moving more than 5 cm ranks them at once.',
  setup() { fresh({ elites: false }); tp(4.2, 0.05, 3.5, 0); },
  play() {
    const { pacing, GAME, player } = G(), S = pacing.lightSlots, P = player.position;
    step(40);
    const ranked = () => S.picked.x;
    const at = S.picked.clone(), want = S.want;
    P.x += 0.01; GAME.step(1 / 240);                  // 1 cm, a short frame: no new ranking
    const still = S.picked.x === at.x && S.want === want;
    P.x += 0.08; GAME.step(1 / 240);                  // 9 cm in all: ranked again
    const moved = ranked() === P.x;
    const before = S.since; GAME.step(0.3);           // a quarter second passes: ranked again though still
    const timed = S.since < before + 0.3 && S.picked.distanceTo(P) < 1e-9 && S.lit().length <= 6;
    return ok(still && moved && timed && S.want.length <= 6, { still, moved, timed, wanted: S.want.length });
  },
});
phone('glass-loses-its-clearcoat', {
  about: 'On a phone the apartment\'s glass (the coffee table and side table tops) is softened when the apartment loads: no clearcoat (a whole second specular lobe against every lamp) and roughness at least 0.15, look kept. Desktops keep the full glass.',
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G();
    const softened = new Set();
    APT.scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.userData?.softened) softened.add(m); });
    const mats = [...softened];
    return ok(mats.length >= 1 && mats.every((m) => m.clearcoat === 0 && m.roughness >= 0.15),
      { softened: mats.length, clearcoat: mats.map((m) => m.clearcoat), roughness: mats.map((m) => m.roughness) });
  },
});
phone('minimap-is-small', {
  about: 'On a phone the minimap is small (135 px across, a third of a landscape phone\'s height), tucked under the pause button on the right, and still drawn sharp; a desktop keeps its 285 px map (smaller in a short window: 40% of its height).',
  setup() { fresh({ elites: false }); },
  play() {
    const { hud } = G(), map = hud.$('.map');
    hud.showMap(true); step(2);
    const r = map.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
    const sharp = Math.abs(map.width - Math.round(map.clientWidth * dpr)) <= 1;
    document.body.classList.remove('touch');
    const desktop = map.clientWidth;
    document.body.classList.add('touch');
    return ok(r.width === 135 && r.height <= innerHeight * 0.36 && r.right <= innerWidth && sharp && Math.abs(desktop - Math.min(285, innerHeight * 0.4)) <= 1,
      { size: [r.width, r.height], window: [innerWidth, innerHeight], sharp, canvas: map.width, desktop });
  },
});
phone('the-first-minute', {
  about: 'A player\'s first minute on a phone plays in the same order as on desktop: moving only, the Health hint, then the first Treasure with the minimap.',
  setup() {},
  play: firstMinute,
});
phone('graphics-reset-recovers', {
  about: 'When the graphics chip resets (iOS backgrounding), the game pauses with a note, rebuilds once the browser gives the GPU back, and draws again; no error panel.',
  setup() { fresh({ elites: false }); },
  async play() {
    const { APT, GAME, gpu, gfx } = G();
    const ext = APT.renderer.getContext().getExtension('WEBGL_lose_context');
    const wait = (f, ms = 60000) => new Promise((res) => { const t0 = performance.now(); const tick = () => (f() || performance.now() - t0 > ms ? res(f()) : setTimeout(tick, 50)); tick(); });
    const before = gpu.restores;
    ext.loseContext();
    const lost = await wait(() => gpu.lost, 5000);
    const note = document.querySelector('.gpu-note'), noteShown = !note.hidden;
    const paused = !document.querySelector('#g-over').hidden;
    ext.restoreContext();
    const back = await wait(() => gpu.restores > before);
    document.querySelector('#g-over').hidden = true;
    step(5); GAME.render();
    const drew = gfx.frameInfo.calls > 0;
    const panel = [...document.querySelectorAll('.jf-keep')].some((e) => /⚠/.test(e.textContent));
    return ok(lost && noteShown && paused && back && note.hidden && drew && !panel, { lost, noteShown, paused, back, noteHidden: note.hidden, drew, calls: gfx.frameInfo.calls, panel });
  },
});

phone('text-cannot-be-selected', {
  about: 'A held or double tap on a phone never selects text or pops the copy bubble: the menus, the HUD and the page turn selection and the touch callout off, and only boxes you type in (the feedback box, a name) keep them.',
  setup() { fresh({ elites: false }); },
  play() {
    step(1);
    const css = (el) => { const s = getComputedStyle(el); return [s.userSelect || s.webkitUserSelect, s.webkitTouchCallout]; };
    const box = document.createElement('textarea'), field = document.createElement('input');
    document.querySelector('#g-over').append(box, field);
    const page = [document.body, document.querySelector('#g-over h1'), document.querySelector('#g-over .menu-loop'), document.querySelector('#hud') || document.body].map(css);
    const typing = [box, field].map(css);
    box.remove(); field.remove();
    const locked = page.every(([sel, callout]) => sel === 'none' && (callout === undefined || callout === 'none'));
    const typable = typing.every(([sel]) => sel !== 'none');
    return ok(locked && typable, { page, typing });
  },
});

phone('frame-rate-60-by-default', {
  about: 'Phones draw at most 60 frames a second unless the player picks 30 under Frame rate in the menu (cooler on a long run); the pick is remembered and the sharpness governor aims for it.',
  setup() { fresh({ elites: false }); },
  play() {
    const { pacer, governor } = window.pacing;
    let stored = null; try { stored = localStorage.getItem('jellyrun.fps'); localStorage.removeItem('jellyrun.fps'); } catch {}
    const dflt = pacer.fps === 60 || stored === '30';
    const btn = (f) => document.querySelector(`#g-over [data-fps="${f}"]`);
    const offered = !!btn(30) && !!btn(60);
    btn(30)?.click();
    let kept = null; try { kept = localStorage.getItem('jellyrun.fps'); } catch {}
    const cool = pacer.fps === 30 && Math.round(governor.target) === 33 && kept === '30' && btn(30)?.getAttribute('aria-pressed') === 'true';
    btn(60)?.click();
    const back = pacer.fps === 60 && Math.round(governor.target) === 17 && btn(60)?.getAttribute('aria-pressed') === 'true';
    try { if (stored) localStorage.setItem('jellyrun.fps', stored); else localStorage.removeItem('jellyrun.fps'); } catch {}
    if (stored) { pacer.fps = +stored; governor.base = governor.target = 1000 / +stored; }
    return ok(dflt && offered && cool && back, { dflt, fps: pacer.fps, offered, cool, back, kept });
  },
});

phone('camera-turn-hint-until-first-drag', {
  about: 'A phone that has never turned the camera shows a dashed hint on the right with a finger sweeping across it, and the camera turns along with its first two sweeps, ending where it started. A right-side drag hides it for good; an act that ends with no turn brings it back in the next act.',
  setup() { fresh({ elites: false }); },
  play() {
    const { touch, tpc } = G(), el = document.querySelector('#touch'), hint = el.querySelector('.turn');
    const was = localStorage.getItem('jellyrun.turned');
    const act = () => { touch.turnHint = null; step(1); return !hint.classList.contains('off'); };   // a new act's page
    localStorage.removeItem('jellyrun.turned');
    const newPlayer = act();
    const yaw0 = tpc.yaw; let swing = 0;
    step(60 * 5, () => { swing = Math.max(swing, Math.abs(tpc.yaw - yaw0)); });
    const demo = swing > 0.1, settled = Math.abs(tpc.yaw - yaw0) < 0.02;
    const y1 = tpc.yaw; step(60 * 6); const restStill = Math.abs(tpc.yaw - y1) < 1e-6;   // later loops: the finger only
    const capture = el.setPointerCapture; el.setPointerCapture = () => {};
    const x = innerWidth * 0.75, at = (type, dx) => el.dispatchEvent(new PointerEvent(type, { pointerId: 72, clientX: x + dx, clientY: 200, bubbles: true }));
    at('pointerdown', 0); at('pointermove', 20); at('pointermove', 60); at('pointerup', 60);
    el.setPointerCapture = capture;
    const hidden = hint.classList.contains('off') && localStorage.getItem('jellyrun.turned') === '1';
    const keptHidden = !act() && localStorage.getItem('jellyrun.turned') === 'act';   // turned last act: no hint, but this act checks
    const back = act();                                                              // that act ended with no turn
    if (was === null) localStorage.removeItem('jellyrun.turned'); else localStorage.setItem('jellyrun.turned', was);
    touch.setTurnHint(false);
    return ok(newPlayer && demo && settled && restStill && hidden && keptHidden && back,
      { newPlayer, swing: +swing.toFixed(3), settled, restStill, hidden, keptHidden, back });
  },
});

phone('title-fits-short-landscape', {
  about: 'On an 844x390 phone the title screen fits without scrolling, even with the Share tip and a Continue button showing.',
  setup() { fresh({ elites: false }); },
  play() {
    const over = document.getElementById('g-over'), box = over.firstElementChild, resume = over.querySelector('.resume'), tip = over.querySelector('.home-tip');
    over.classList.add('menu-home'); over.hidden = false;
    tip.hidden = false; resume.hidden = false; resume.textContent = 'Continue run'; step(1);
    const m = { scroll: box.scrollHeight, shown: box.clientHeight, window: innerHeight };
    over.classList.remove('menu-home'); over.hidden = true; tip.hidden = true; resume.hidden = true;
    return ok(m.scroll <= m.shown && m.shown <= m.window, m);
  },
});

phone('achievements-footer-is-solid', {
  about: 'The Achievements list scrolls above its own footer: the cards never run under the Share, Top 5 and Back buttons, and the footer is not see-through.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G();
    run.showAchievements(() => {}); step(1);
    const list = document.querySelector('.jf-achievements .jf-scroll'), foot = document.querySelector('.jf-achievements .btns');
    const l = list.getBoundingClientRect(), f = foot.getBoundingClientRect();
    const alpha = getComputedStyle(foot).backgroundColor.match(/[\d.]+/g)[3] ?? '1';
    const m = { listBottom: Math.round(l.bottom), footTop: Math.round(f.top), scrolls: list.scrollHeight > list.clientHeight, alpha, listHeight: Math.round(l.height) };
    run.ui.close();
    return ok(l.bottom <= f.top + 0.5 && m.scrolls && +alpha === 1 && l.height > 120, m);
  },
});

phone('creator-hides-touch-controls', {
  about: 'Opening Change your look hides the thumb controls, even if they were showing, so no dashed move ring sits over the creator.',
  setup() { fresh({ elites: false }); },
  play() {
    const over = document.getElementById('g-over');
    step(1);
    const shown = !document.getElementById('touch').hidden;
    over.hidden = false;
    over.querySelector('[data-act="creator"]').click(); step(2);
    const hidden = document.getElementById('touch').hidden;
    document.querySelector('#creator [data-act="done"]').click(); over.hidden = true; step(2);
    const back = !document.getElementById('touch').hidden;
    return ok(shown && hidden && back, { shown, hidden, back });
  },
});

phone('book-has-close-button', {
  about: 'The Treasure book has a 44 px close button at its top right and a compact header, so a phone player can always leave it.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(); let left = 0;
    run.showBook(() => { left++; }); step(1);
    const book = document.querySelector('.jf-book'), x = book.querySelector('.jf-x'), head = book.querySelector('.jf-head');
    const b = book.getBoundingClientRect(), r = x.getBoundingClientRect();
    const m = { size: [Math.round(r.width), Math.round(r.height)], rightGap: Math.round(b.right - r.right), topGap: Math.round(r.top - b.top), head: Math.round(head.getBoundingClientRect().height) };
    x.click();
    return ok(r.width >= 44 && r.height >= 44 && m.rightGap < 20 && m.topGap < 20 && m.head <= 90 && left === 1, { ...m, left });
  },
});

phone('book-close-is-in-view-and-sections-are-tabs', {
  about: 'The Treasure book opens with its close button in view without scrolling, the sections are tabs (one shown at a time), and an unfound tile says where to find it instead of "???".',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G();
    run.showBook(() => {}); step(1);
    const book = document.querySelector('.jf-book'), x = book.querySelector('.jf-x').getBoundingClientRect(), tabs = [...book.querySelectorAll('.jf-tabs [data-tab]')];
    const panes = () => [...book.querySelectorAll('[data-pane]')].map((p) => !p.hidden);
    const inView = x.top >= 0 && x.bottom <= innerHeight && x.right <= innerWidth && book.querySelector('.jf-scroll').scrollTop === 0;
    const first = panes();
    tabs[2].click();
    const second = panes(), pressed = tabs.map((t) => t.getAttribute('aria-pressed'));
    const unfound = book.querySelector('.jf-book-grid button:disabled'), where = unfound?.textContent.trim() || '';
    const m = { inView, tabs: tabs.length, first, second, pressed, where };
    run.ui.close();
    return ok(inView && tabs.length >= 4 && first[0] && first.filter(Boolean).length === 1 && second[2] && second.filter(Boolean).length === 1 && pressed[2] === 'true' && /^(Find in a run|Beat an Elite|Beat a Boss|After a Boss)$/.test(where), m);
  },
});

phone('change-your-look-uses-kit-buttons', {
  about: 'Change your look is headed "Change your look", its Mix and Save look are kit buttons, and every option chip is a kit chip at least 44 px tall.',
  setup() { fresh({ elites: false }); },
  play() {
    const over = document.getElementById('g-over');
    over.hidden = false;
    over.querySelector('[data-act="creator"]').click(); step(2);
    document.querySelector('#creator [data-tab=Hats]').click();
    const panel = document.querySelector('#creator'), chips = [...panel.querySelectorAll('.chips button')];
    const m = { heading: panel.querySelector('h2').textContent, chips: chips.length, short: chips.filter((c) => c.getBoundingClientRect().height < 43.5).length, kit: !!panel.querySelector('footer .ui-btn--primary[data-act="done"]') && !!panel.querySelector('footer .ui-btn[data-act="random"]') && chips.every((c) => c.classList.contains('ui-chip')) };
    panel.querySelector('[data-act="done"]').click(); over.hidden = true; step(2);
    return ok(m.heading === 'Change your look' && m.chips > 20 && m.short === 0 && m.kit, m);
  },
});

phone('dev-button-and-fps-hidden-from-players', {
  about: 'The title screen shows no Dev button and no fps readout to a player. Five quick taps on the version bring up the Dev button; the fps readout appears only once dev is unlocked.',
  setup() { fresh({ elites: false }); try { sessionStorage.removeItem('jellyrun.dev'); } catch {} },
  play() {
    const over = document.getElementById('g-over'), shown = (sel) => getComputedStyle(over.querySelector(sel)).display !== 'none';
    over.classList.remove('dev-ask', 'dev-open', 'dev-reveal'); over.hidden = false;
    const hiddenAtFirst = !shown('.dev-btn') && !shown('#g-fps');
    const ver = over.querySelector('.ver');
    for (let i = 0; i < 4; i++) ver.click();
    const stillHidden = !shown('.dev-btn');
    ver.click();
    const revealed = shown('.dev-btn');
    over.classList.add('dev-open');
    const fps = shown('#g-fps');
    over.classList.remove('dev-open', 'dev-reveal'); over.hidden = true;
    return ok(hiddenAtFirst && stillHidden && revealed && fps, { hiddenAtFirst, stillHidden, revealed, fps });
  },
});

phone('picker-and-book-fit-a-short-phone', {
  about: 'On a short landscape phone the jelly picker\'s art sits clear of the name and the description (no overlap), and the Treasure book stays inside the screen with its title, tabs and Close on one row.',
  setup() { fresh({ elites: false }); },
  play() {
    const { picker, run } = G(), back = asPlayer(true);   // every jelly open: the picker shows a real card
    document.body.style.minHeight = '0';
    const r = (el) => el.getBoundingClientRect();
    const out = {};
    picker.open({ start: 'summoner', onPlay() {}, onBack() {} });
    const q = (s) => r(document.querySelector('#type-pick ' + s));
    const spot = q('.tp-spot'), art = q('.tp-art'), name = q('.tp-name'), about = q('.tp-about'), bars = q('.tp-bars');
    out.pickerClear = art.top >= name.bottom - 1 && art.right <= bars.left + 1 && art.bottom <= about.top + 1 && name.left >= spot.left && about.left >= spot.left && about.bottom <= spot.bottom + 1;
    picker.close();
    run.showBook(() => {});
    const book = r(document.querySelector('.jf-book')), grid = r(document.querySelector('.jf-book-grid')), tabs = r(document.querySelector('.jf-tabs')), title = r(document.querySelector('.jf-book h2')), x = r(document.querySelector('.jf-x'));
    out.bookInside = book.left >= 0 && book.right <= innerWidth && book.bottom <= innerHeight && grid.right <= book.right && grid.left >= book.left;
    out.oneRow = Math.abs(tabs.top - title.top) < title.height && x.left >= tabs.right - 1;
    run.ui.close(); back();
    return ok(out.pickerClear && out.bookInside && out.oneRow, out);
  },
});

phone('picture-keeps-its-shape-through-a-stale-resize', {
  about: 'Chrome on Android going fullscreen from a tab can fire its resize while the window still reports the size from before. The picture is sized from the canvas as laid out, so it keeps the screen\'s shape (not squeezed sideways); and a canvas resized with no event at all is caught too, with the graphics buffers following.',
  setup() { fresh({ elites: false }); },
  async play() {
    const { APT, gfx } = G(), c = APT.renderer.domElement, frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
    const shape = () => {
      const box = c.clientWidth / c.clientHeight, buf = c.width / c.height, cam = APT.camera.aspect;
      const passes = gfx.composer ? gfx.composer.readBuffer.width / gfx.composer.readBuffer.height : buf;
      return { box: +box.toFixed(3), buf: +buf.toFixed(3), cam: +cam.toFixed(3), passes: +passes.toFixed(3), good: Math.abs(buf - box) < 0.02 && Math.abs(cam - box) < 0.001 && Math.abs(passes - box) < 0.02 };
    };
    // the window reports a smaller, older size (Chrome's bars still counted) when the resize comes
    const stale = { innerWidth: innerWidth - 80, innerHeight: innerHeight - 100 };
    const real = {};
    for (const k in stale) { real[k] = Object.getOwnPropertyDescriptor(window, k); Object.defineProperty(window, k, { value: stale[k], configurable: true }); }
    dispatchEvent(new Event('resize'));
    for (const k in stale) Object.defineProperty(window, k, real[k]);
    await frame();
    const staleEvent = shape();
    // the canvas changes size with no window resize at all
    c.style.height = '70%';
    await frame(); await frame();
    const noEvent = shape();
    c.style.height = '';
    await frame(); await frame();
    const back = shape();
    return ok(staleEvent.good && noEvent.good && noEvent.box > back.box + 0.3 && back.good, { staleEvent, noEvent, back });
  },
});

phone('picture-keeps-its-shape-after-play-from-the-title', {
  about: 'A first run goes straight from the title\'s Play into the game, while Chrome going fullscreen still reports the window\'s old size. The title view and its hand-off to play set the camera\'s view offset from that size, and three.js sets the camera\'s shape from it too: the picture stayed squeezed (angled and zoomed out) until a pause. The camera keeps the canvas\'s shape through the title, the hand-off and after it.',
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, mainMenu: menu } = G(), c = APT.renderer.domElement, over = menu.overlay;
    const shape = () => ({ box: +(c.clientWidth / c.clientHeight).toFixed(3), cam: +APT.camera.aspect.toFixed(3) });
    const good = (s) => Math.abs(s.cam - s.box) < 0.001;
    // the window reports Chrome's tab size (its bars still counted), the canvas already fills the screen
    const stale = { innerWidth: innerWidth, innerHeight: innerHeight - 80 }, real = {};
    for (const k in stale) { real[k] = Object.getOwnPropertyDescriptor(window, k); Object.defineProperty(window, k, { value: stale[k], configurable: true }); }
    let title, launching, played;
    try {
      menu.show(); over.hidden = false; step(2);
      title = shape();
      menu.launch(); step(2);
      launching = shape();
      step(60);
      played = { ...shape(), done: !menu.launching };
    } finally {
      for (const k in stale) Object.defineProperty(window, k, real[k]);
      menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
    return ok(good(title) && good(launching) && played.done && good(played), { title, launching, played });
  },
});

phone('next-act-starts-full-screen', {
  about: 'Each act is a page load, where Android\'s Chrome drops full screen and gives it back only on a tap. The next act, loaded without one, waits behind Tap to dive in and starts as the tap brings full screen; loaded in full screen already (tapped while it loaded), or on a phone that has none, it starts by itself.',
  setup() { fresh({ elites: false }); },
  play() {
    const { GAME, mainMenu: menu } = G(), over = menu.overlay, btn = over.querySelector('.play'), label = btn.textContent, root = document.documentElement;
    let full = null, enabled = true, asked = 0;
    Object.defineProperty(document, 'fullscreenElement', { get: () => full, configurable: true });
    Object.defineProperty(document, 'fullscreenEnabled', { get: () => enabled, configurable: true });
    root.requestFullscreen = async () => { asked++; };
    const media = window.matchMedia;   // an earlier story's Resume can have put this page in real full screen, which the query still sees
    window.matchMedia = (q) => (q === '(display-mode: fullscreen)' ? { matches: false } : media.call(window, q));
    const arrive = () => { over.classList.add('cont'); over.hidden = false; GAME.diveIn(); return over.hidden; };
    const out = {};
    try {
      out.waits = !arrive() && btn.textContent === 'Tap to dive in' && getComputedStyle(btn).display !== 'none' && asked === 0;
      full = root; document.dispatchEvent(new Event('fullscreenchange'));   // a tap anywhere brought it
      out.starts = over.hidden && !over.classList.contains('cont');
      full = null; arrive(); btn.click();
      out.button = over.hidden && asked === 1;
      full = root; document.dispatchEvent(new Event('fullscreenchange'));
      out.already = arrive() && asked === 1;
      full = null; enabled = false;   // an iPhone
      out.none = arrive() && asked === 1;
    } finally {
      delete document.fullscreenElement; delete document.fullscreenEnabled; delete root.requestFullscreen; window.matchMedia = media;
      btn.textContent = label; menu.restore(); menu.home = false; over.classList.remove('menu-home', 'cont'); over.hidden = true;
    }
    return ok(out.waits && out.starts && out.button && out.already && out.none, out);
  },
});

// the new world's card over the loading screen, as a page on into one of its acts opens it, on this page; `at` reads what it says
const placed = async (f) => {
  const { placeCard: card } = await import('../place-card.js'), S = await import('../sfx.js'), { GAME, mainMenu: menu } = G(), over = menu.overlay, box = document.getElementById('loading'), p = box.querySelector('p'), was = p.textContent;
  const arrive = (world) => {
    over.classList.add('cont'); over.hidden = false; box.hidden = false; box.classList.remove('gone', 'ready');
    card.open(world); card.over = () => { box.classList.add('gone'); box.hidden = true; };   // (boot.js hideLoading)
    return box.querySelector('.place-card');
  };
  const at = () => ({ says: box.querySelector('.pc-hint').textContent, up: !box.classList.contains('gone'), drawn: getComputedStyle(box).display !== 'none', waits: !over.hidden });
  try { return await f({ card, S, GAME, over, box, arrive, at }); } finally {
    card.close(); box.querySelector('.place-card')?.remove(); box.classList.remove('place', 'ready', 'still'); box.classList.add('gone'); delete box.dataset.place; box.hidden = true; p.textContent = was;
    menu.restore(); menu.home = false; over.classList.remove('menu-home', 'cont'); over.hidden = true;
  }
};

phone('a-place-of-the-new-world-waits-for-one-tap', {
  about: 'While a land of the new world loads, a card with its name covers the loading screen. One tap at any time counts, and one made with the phone upright waits for it to be turned: it turns sound on and asks for full screen in the tap, says Waking, and the act starts by itself once the land is ready. With no tap the ready land waits, on an iPhone too, and the first tap then starts it. No Tap to dive in button follows. If loading fails nothing invites a tap.',
  setup() { fresh({ elites: false }); },
  play: () => placed(async ({ card, S, GAME, over, box, arrive, at }) => {
    const root = document.documentElement, out = {}; let enabled = true, asked = 0;
    Object.defineProperty(document, 'fullscreenElement', { get: () => null, configurable: true });
    Object.defineProperty(document, 'fullscreenEnabled', { get: () => enabled, configurable: true });
    root.requestFullscreen = async () => { asked++; };
    const media = window.matchMedia; window.matchMedia = (q) => (q === '(display-mode: fullscreen)' ? { matches: false } : media.call(window, q));
    try {
      S.unlock(); const ctx = S.audio().ctx; await ctx.suspend();
      let btn = arrive('mire');
      out.first = { ...at(), name: btn.querySelector('.pc-name').textContent, covers: document.elementFromPoint(40, 40) === btn || btn.contains(document.elementFromPoint(40, 40)), jelly: getComputedStyle(box.querySelector('.jelly')).display };
      btn.click();
      const during = { ...at(), asked };
      for (let i = 0; i < 40 && ctx.state !== 'running'; i++) await new Promise((r) => setTimeout(r, 50));
      out.tapped = { ...during, sound: ctx.state };
      GAME.diveIn(); out.started = { ...at(), cont: over.classList.contains('cont') };
      enabled = false;   // an iPhone, or the game opened from the home screen
      btn = arrive('coast'); GAME.diveIn(); await new Promise((r) => setTimeout(r, 200));
      out.untapped = at(); out.said = box.querySelector('[role=status]').textContent;
      btn.click(); out.then = at();
      upright.test = true; upright.update(); btn = arrive('jungle'); btn.click(); GAME.diveIn(); out.upright = at(); upright.test = false; upright.update(); out.turned = at(); upright.test = null;
      btn = arrive('shore'); card.fail(); btn.click(); out.failed = { ...at(), off: btn.disabled };
    } finally { delete document.fullscreenElement; delete document.fullscreenEnabled; delete root.requestFullscreen; window.matchMedia = media; }
    const { first: a, tapped: b, started: c, untapped: d, then: e, failed: f } = out;
    return ok(a.name === 'The Sourmere' && a.says === 'Tap to wake' && a.covers && a.jelly === 'none' && b.says === 'Waking…' && b.up && b.waits && b.asked === 1 && b.sound === 'running' && !c.up && !c.waits && !c.cont
      && d.says === 'Tap to wake' && d.up && d.waits && out.said === 'The Morrowstrand is ready. Tap to wake' && !e.up && !e.drawn && !e.waits && out.upright.up && !out.turned.up && !out.turned.waits && f.says === '' && f.waits && f.off, out);
  }),
});

phone('a-place-of-the-new-world-is-a-photograph-with-your-jelly-in-it', {
  about: "Each land's card is that land photographed in three layers, all there, with the player's jelly swimming in the colour it wears; a tap rings where it lands, and as the act starts the picture dives in. Reduce effects holds the layers still.",
  setup() { fresh({ elites: false }); },
  play: () => placed(async ({ card, box, arrive }) => {
    const LOOK = 'jellyrun.look.v2', CALM = 'jellyrun.calm', was = localStorage.getItem(LOOK), calm = localStorage.getItem(CALM), out = {};
    const until = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 50)); return !!f(); };
    try {
      localStorage.setItem(LOOK, JSON.stringify({ color: '#ff3020' })); localStorage.removeItem(CALM);
      for (const id of ['jungle', 'mire', 'shore', 'coast']) {
        const btn = arrive(id), imgs = [...btn.querySelectorAll('.pc-layer img')];
        out[id] = imgs.length === 3 && await until(() => imgs.every((i) => i.naturalWidth === 1600)) && await until(() => btn.querySelector('.pc-me.in canvas'));
      }
      const c = box.querySelector('.pc-body canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let r = 0, g = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i] * d[i + 3]; g += d[i + 1] * d[i + 3]; }
      out.red = r > g * 1.3;
      const btn = box.querySelector('.place-card'), drifts = () => getComputedStyle(btn.querySelector('.pc-drift')).animationName;
      out.moves = drifts() === 'pc-in'; btn.click(); out.ring = !!btn.querySelector('.pc-tap'); out.before = !btn.classList.contains('dive');
      card.ready(() => card.close()); out.dives = btn.classList.contains('dive'); out.name = btn.querySelector('.pc-name').getAttribute('aria-label') === 'The Morrowstrand';
      localStorage.setItem(CALM, 'on'); arrive('coast'); out.still = getComputedStyle(box.querySelector('.pc-drift')).animationName === 'none'; box.querySelector('.place-card').click(); out.quiet = !box.querySelector('.pc-tap');
    } finally { for (const [k, v] of [[LOOK, was], [CALM, calm]]) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
    return ok(Object.values(out).every(Boolean), out);
  }),
});

story('menu/a-place-of-the-new-world-waits-for-one-click', {
  about: "On a computer a click on the new world's card counts once the land is ready, since only a fresh click can lock the mouse: one before that only turns sound on. Under the waiting card the menu and its C key do nothing. The card stays up until the mouse is the game's, then the act starts; a mouse the browser refuses takes the card away, with the menu's message under it. In the apartment there is no card and its loading screen is as it was.",
  setup() { fresh({ elites: false }); },
  async play() {
    const { APT, mainMenu } = G(), canvas = APT.renderer.domElement, box = document.getElementById('loading'), msg = mainMenu.overlay.querySelector('.lock-msg');
    const { placeCard } = await import('../place-card.js');
    const plain = !placeCard.on && !box.classList.contains('place') && !box.querySelector('.place-card') && !!box.querySelector('.jelly') && !!box.querySelector('.how') && box.querySelector('h1').textContent === 'Jelly Run';
    let asks = 0, no = null, held = null;
    canvas.requestPointerLock = () => { asks++; return new Promise((_, r) => { no = r; }); };
    Object.defineProperty(document, 'pointerLockElement', { get: () => held, configurable: true });
    try {
      return await placed(async ({ GAME, arrive, at }) => {
        const out = { plain };
        let btn = arrive('jungle'); out.loading = at().says; btn.click(); out.early = { ...at(), asks };
        GAME.diveIn(); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' })); out.ready = { ...at(), asks, mode: document.querySelector('#creator').hidden ? 'play' : 'creator', under: mainMenu.overlay.closest('[inert]') !== null };
        btn.click(); btn.click(); out.clicked = { ...at(), asks };
        held = canvas; document.dispatchEvent(new Event('pointerlockchange')); out.started = { ...at(), under: mainMenu.overlay.closest('[inert]') !== null }; held = null;
        btn = arrive('jungle'); GAME.diveIn(); btn.click(); no(new Error('refused')); await new Promise((r) => setTimeout(r, 0)); out.refused = { ...at(), msg: !msg.hidden };
        const { early: a, ready: b, clicked: c, started: d, refused: e } = out;
        return ok(plain && out.loading === '' && a.up && a.asks === 0 && a.says === '' && b.says === 'Click to wake' && b.asks === 0 && b.mode === 'play' && b.under && !d.under && !d.drawn && c.up && c.asks === 1 && !d.up && !d.waits && !e.up && e.waits && e.msg, out);
      });
    } finally { delete canvas.requestPointerLock; delete document.pointerLockElement; msg.hidden = true; }
  },
});

phone('first-run-stop-fits-and-ignores-a-held-thumb', {
  about: 'A first run\'s stop card fits a 844 x 390 phone with its Skip tips button at least 44 px tall; a thumb already on the stick neither closes it nor loses the stick, and a fresh tap closes it.',
  setup() { fresh({ elites: false, bubbles: false, lash: false, firstRun: true, stops: true }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { run, input, teach } = G(), el = document.querySelector('#touch');
    el.setPointerCapture = () => {};
    const at = (type, id, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: 40, clientY: y, bubbles: true }));
    step(2); at('pointerdown', 71, 300); at('pointermove', 71, 240);
    step(60 * 8, () => teach.open);
    const opened = teach.open, text = teach.card.querySelector('.teach-text').textContent;
    step(60);
    const r = teach.card.getBoundingClientRect(), skip = teach.card.querySelector('.teach-skip').getBoundingClientRect();
    const fits = r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && skip.height >= 44;
    at('pointerup', 71, 240);                              // (it lands on the stick, not the card)
    const held = teach.open;
    for (const type of ['pointerdown', 'pointerup']) teach.el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 72, pointerType: 'touch' }));
    return ok(opened && /Drag on the left/.test(text) && fits && held && !teach.open, { opened, text, fits, held, card: [r.left, r.top, r.right, r.bottom], skip: skip.height });
  },
});

phone('rotation-lock-line-comes-after-a-while-upright', {
  about: 'Held upright for a few seconds with no turn, the turn-sideways cover adds a line on switching rotation lock off, worded for iPhone or Android; turning the phone clears it.',
  setup() { fresh({ elites: false }); },
  async play() {
    const { upright } = G(), line = document.querySelector('#g-turn .turn-lock'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
    upright.hintMs = 40; upright.test = true; upright.update();
    const early = line.hidden;
    await wait(200);
    const shown = !line.hidden && /rotation lock|Auto-rotate/.test(line.textContent);
    upright.test = false; upright.update();
    const cleared = line.hidden;
    upright.test = null; upright.hintMs = 4000; upright.update();
    const words = /rotation lock/.test(upright.lockLine('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')) && /Auto-rotate/.test(upright.lockLine('Mozilla/5.0 (Linux; Android 14; Pixel 8)'));
    return ok(early && shown && cleared && words, { early, shown, cleared, words });
  },
});

phone('in-app-browser-notice-does-not-block-play', {
  about: 'In Instagram, Facebook or TikTok\'s browser the title screen shows a notice (progress stays in this app, open jellyrun.org in Safari or Chrome) with Copy link, plus Open in Chrome on Android only; dismissing it keeps it away for the session. A normal browser shows nothing, and Play still works.',
  setup() { fresh({ elites: false }); },
  play() {
    const { GAME } = G(), note = document.querySelector('#g-over .app-note'), chrome = note.querySelector('[data-act="open-chrome"]'), play = document.querySelector('#g-over .play');
    const IG_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 Instagram 300.0.0.0', IG_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605 Mobile/15E148 Instagram 300.0.0.0';
    sessionStorage.removeItem('jellyrun.appNote');
    GAME.showAppNote('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1');
    const quiet = note.hidden;
    GAME.showAppNote(IG_ANDROID);
    const android = !note.hidden && /Instagram/.test(note.textContent) && /Safari or Chrome/.test(note.textContent) && !chrome.hidden;
    GAME.showAppNote(IG_IPHONE);
    const iphone = !note.hidden && chrome.hidden;
    GAME.showAppNote('Mozilla/5.0 (Linux; Android 14) FBAN/FB4A;FBAV/440');
    const facebook = /Facebook/.test(note.textContent);
    note.querySelector('[data-act="app-note"]').click();
    const gone = note.hidden;
    GAME.showAppNote(IG_ANDROID);
    const stays = note.hidden;
    sessionStorage.removeItem('jellyrun.appNote'); GAME.showAppNote();
    return ok(quiet && android && iphone && facebook && gone && stays && !play.disabled, { quiet, android, iphone, facebook, gone, stays, play: !play.disabled });
  },
});

phone('software-graphics-notice-does-not-block-play', {
  about: 'A browser drawing on the processor instead of a graphics card (Chrome with acceleration off says "Microsoft Basic Render Driver"; SwiftShader, llvmpipe) gets a title notice that Jelly Run will run slowly, with that browser\'s steps to turn acceleration on and a Play anyway button that hides it. A real graphics card shows nothing, and the test browser (itself software) never sees it on its own.',
  setup() { fresh({ elites: false }); },
  play() {
    const { GAME } = G(), note = document.querySelector('#g-over .soft-note'), play = document.querySelector('#g-over .play');
    const names = softwareRenderer('ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11)')
      && softwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)') && softwareRenderer('llvmpipe (LLVM 15.0.7, 256 bits)')
      && !softwareRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)') && !softwareRenderer('Apple GPU') && !softwareRenderer('Adreno (TM) 740') && !softwareRenderer('');
    const quiet = note.hidden;   // the test browser draws in software, but never gets the notice
    GAME.showGpuNote(true, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36');
    const chrome = !note.hidden && /isn't using your graphics card/.test(note.textContent) && /graphics acceleration/.test(note.textContent) && /Play anyway/.test(note.textContent);
    GAME.showGpuNote(true, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0');
    const edge = /In Edge/.test(note.textContent);
    GAME.showGpuNote(true, 'Mozilla/5.0 (Windows NT 10.0; rv:133.0) Gecko/20100101 Firefox/133.0');
    const firefox = /In Firefox/.test(note.textContent);
    play.disabled = true;   // (Play anyway only hides it while loading; here it must not start a run mid-story)
    note.querySelector('[data-act="soft-note"]').click();
    play.disabled = false;
    const gone = note.hidden;
    GAME.showGpuNote(false);
    return ok(names && quiet && chrome && edge && firefox && gone && note.hidden, { names, quiet, chrome, edge, firefox, gone });
  },
});

phone('loading-bar-creeps-and-never-goes-back', {
  about: 'The loading bar keeps easing toward the next step while the page is blocked, never goes back, and never reaches the next mark by itself. Fading the loading screen out hides its own "Jelly Run" so the title is not shown twice. The controls picture and the sideways line are on the loading screen.',
  setup() { fresh({ elites: false }); },
  play() {
    const loading = document.getElementById('loading'), bar = loading.querySelector('.bar i'), at = (f, to, s) => window.JF_LOAD.at(f, undefined, to, s);
    const scale = () => new DOMMatrix(getComputedStyle(bar).transform).a;
    loading.hidden = false;   // (a hidden element has no transform to read)
    bar.style.transition = 'none'; bar.style.transform = 'scaleX(0)';   // (the real load left it full)
    at(0.3, 0.6, 600);
    const started = scale(), creeping = bar.style.transition.includes('600s') && started >= 0.3 && started < 0.6;
    at(0.7, 0.5, 600);   // the step ended past the creep mark: the bar stays there, never eases back
    const kept = scale() >= 0.7 - 0.001;
    const parked = parseFloat(bar.style.transform.slice(7)) === 0.7;
    loading.classList.add('gone');
    const oneTitle = getComputedStyle(loading.querySelector('h1')).visibility === 'hidden';
    loading.classList.remove('gone'); loading.hidden = true;
    const there = !!loading.querySelector('.how .phone') && !!loading.querySelector('.turn b');
    return ok(creeping && kept && parked && oneTitle && there, { started, creeping, kept, parked, oneTitle, there });
  },
});
