// Menu presentation must never move the actual player or replay when resuming a run.
import { story, phone, G, fresh, ok, step, stub, give, asPlayer } from './kit.js';
import { BEST_KEY } from '../leaderboard.js';
import { isMuted, setMuted, audio, LEVELS } from '../sfx.js';
import { juice as J } from '../juice.js';
import { SPECIES } from '../character.js';
import { moveSaves, forwardFor, takeSaves, HOME } from '../rename.js';
import { SAVE_KEY } from '../stages.js';

const gameplaySummary = {
  about: 'How to play starts closed, toggles the gameplay summary before Play, fits its text column, and hides when paused.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu } = G(), over = menu.overlay;
    try {
      menu.show(); over.hidden = false; step(1);
      const summary = over.querySelector('.menu-loop'), play = over.querySelector('.play');
      const help = summary.closest('details'), toggle = help.querySelector('summary');
      const icon = toggle.querySelector('.menu-help-icon');
      const closed = !help.open && !summary.checkVisibility() && toggle.textContent.trim() === 'How to play' && icon?.getAttribute('aria-hidden') === 'true';
      toggle.click();
      const text = summary.textContent;
      const loop = ['dodge', 'automatically', 'XP', 'upgrades', 'Treasures', 'countdown', 'Boss', 'next act'].every(word => text.includes(word));
      const r = summary.getBoundingClientRect(), button = play.getBoundingClientRect();
      const fits = r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= button.top && summary.scrollWidth <= summary.clientWidth;
      toggle.click();
      const toggles = !help.open && !summary.checkVisibility();
      over.classList.remove('menu-home');
      const paused = getComputedStyle(help).display === 'none';
      return ok(closed && loop && fits && toggles && paused, { closed, loop, fits, toggles, paused });
    } finally {
      menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
};
story('menu/gameplay-summary', gameplaySummary);
story('menu/portrait-gameplay-summary', { ...gameplaySummary, portrait: true });
phone('gameplay-summary', gameplaySummary);

const versionList = {
  about: 'On the title, a tap on the version opens the last 5 versions, one sentence each and the running one first, inside the screen; a second tap, a tap elsewhere or Escape closes it.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu } = G(), over = menu.overlay;
    try {
      menu.show(); over.hidden = false; step(1);
      const ver = over.querySelector('.ver'), list = over.querySelector('.ver-log'), box = ver.parentElement;
      list.style.transition = 'none';
      const shown = () => getComputedStyle(list).visibility === 'visible' && ver.getAttribute('aria-expanded') === String(box.classList.contains('open'));
      const hiddenAtFirst = !shown();
      ver.click();
      const opens = shown(), r = list.getBoundingClientRect(), target = ver.getBoundingClientRect();
      const onTop = [.1, .5, .9].every((y) => list.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height * y)));   // not under the title's jelly
      const fits = r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.width > 200 && target.height >= 44;
      const numbers = [...list.querySelectorAll('dt')].map((d) => d.textContent), says = [...list.querySelectorAll('dd')].every((d) => d.textContent.length > 5);
      const five = numbers.length === 5 && 'v' + numbers[0] === window.JF_BUILD && ver.textContent === 'Version ' + numbers[0] && says;
      ver.click(); const again = !shown();
      ver.click(); ver.focus({ focusVisible: true }); dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); const escape = !shown();
      ver.click(); over.querySelector('h1').click(); const elsewhere = !shown();   // last: it also ends the count of quick taps that opens Dev
      return ok(hiddenAtFirst && opens && onTop && fits && five && again && elsewhere && escape, { hiddenAtFirst, opens, onTop, fits, numbers, five, again, elsewhere, escape, box: [r.left, r.top, r.width, r.height].map(Math.round), target: target.height });
    } finally {
      over.querySelector('.ver-log').style.transition = ''; over.classList.remove('dev-reveal'); menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
};
story('menu/version-list', versionList);
phone('version-list', versionList);

story('menu/portrait-controls-centered', {
  about: 'In a tall desktop window, the title, Play button, and the row of tiles share the viewport center.',
  portrait: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu } = G(), over = menu.overlay;
    try {
      menu.show(); over.hidden = false; step(1);
      const center = selector => { const r = over.querySelector(selector).getBoundingClientRect(); return r.x + r.width / 2; };
      const centers = ['h1', '.play', '.menu-tiles'].map(center);
      return ok(innerWidth < innerHeight && centers.every(x => Math.abs(x - innerWidth / 2) < 1), { width: innerWidth, centers });
    } finally {
      menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
});

story('menu/underwater-restoration', {
  about: 'The underwater title shows the jelly and its lights, excludes apartment scenery, freezes water under Reduce Effects, and restores render layers when Play finishes.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu, player, APT } = G();
    menu.restore();
    const mask = menu.camera.layers.mask, avatarMask = player.avatar.root.layers.mask;
    stub(menu, 'calm', () => true);
    try {
      menu.show(); menu.overlay.hidden = false; step(1);
      const time = menu.water.material.uniforms.time.value;
      const portrait = menu.camera.layers.test(player.avatar.root.layers) && !menu.camera.layers.test(APT.root.layers);
      step(30);
      const frozen = menu.water.material.uniforms.time.value === time;
      menu.launch();
      const restored = menu.camera.layers.mask === mask && player.avatar.root.layers.mask === avatarMask;
      return ok(portrait && frozen && restored, { portrait, frozen, restored });
    } finally {
      menu.restore(); menu.home = false; menu.overlay.classList.remove('menu-home'); menu.overlay.hidden = true;
    }
  },
});

story('menu/title-draws-sharp', {
  about: 'The title and Change your look draw without the focus blur, and a phone draws the title at 30 fps (a desktop at 60) where other menus draw at 20; the desktop title\'s pixel ratio is up to 2 and never past 4K across.',
  setup() { fresh({ elites: false }); },
  async play() {
    const { mainMenu: menu, GAME, gfx, pacer } = G(), over = menu.overlay;
    const { titlePixelRatio } = await import('../pacing.js');
    try {
      menu.show(); over.hidden = false; GAME.frame(performance.now());
      const blur = gfx.dof ? gfx.dof.uniforms.strength.value : 0;
      const rate = pacer.menuFps;   // a desktop: 60
      menu.home = false; over.classList.remove('menu-home'); over.hidden = true; GAME.frame(performance.now() + 100);
      const back = gfx.dof ? gfx.dof.uniforms.strength.value : 1;
      const ratios = [titlePixelRatio(1280, 2, 3840), titlePixelRatio(2560, 2, 3840), titlePixelRatio(5000, 2, 3840)];
      return ok(blur === 0 && rate === 60 && back === 1 && ratios[0] === 2 && ratios[1] === 1.5 && ratios[2] === 1, { blur, rate, back, ratios });
    } finally {
      menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
});

story('menu/title-jelly-floats', {
  about: 'On the title and Change your look the jelly hangs free in the water (its tentacles and arms have no floor) and the room\'s reflections are lifted so its gold catches light; Play puts both back.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu, player } = G(), scene = menu.scene, over = menu.overlay, av = player.avatar;
    const was = scene.environmentIntensity;
    try {
      menu.show(); over.hidden = false; step(2);
      const up = { rig: av.tentacles?.float, arms: av.arms?.float, env: scene.environmentIntensity };
      menu.launch(); step(1);
      const down = { rig: av.tentacles?.float, arms: av.arms?.float, env: scene.environmentIntensity };
      return ok(up.rig && up.arms && up.env > was && !down.rig && !down.arms && down.env === was, { was, up, down });
    } finally {
      menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
});

story('menu/title-jelly-finer', {
  about: 'On the title the jelly\'s fringe hairs are drawn with more sides and its tentacle tips stay straight when it floats; Play brings the cheap hairs back.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu, player } = G(), over = menu.overlay, av = player.avatar;
    const tris = () => { let n = 0; av.root.traverse((o) => { let v = o.visible; for (let p = o.parent; v && p; p = p.parent) v = p.visible; if (v && o.isMesh && o.geometry) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; }); return n; };
    try {
      av.finer?.(false); const plain = tris();
      menu.show(); over.hidden = false; step(90);
      const fine = tris();
      // a hanging tentacle's last points still run downward (no hook): the tip is the lowest point
      const T = av.tentacles?.list[0], low = T ? Math.min(...T.pts.map((p) => p.y)) : 0, tip = T ? T.pts[T.pts.length - 1].y : 0;
      menu.launch(); step(1);
      const back = tris();
      return ok(fine > plain && back === plain && (!T || tip - low < 0.01), { plain, fine, back, tip, low });
    } finally {
      menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
});

story('menu/change-your-look', {
  about: 'The Change your look tile on the title opens customization without poking the jelly.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu } = G(), over = menu.overlay;
    let pokes = 0;
    stub(menu, 'onPoke', () => pokes++);
    try {
      menu.show(); over.hidden = false; step(1);
      const button = over.querySelector('.menu-tiles [data-act="creator"]');
      const visible = button.getClientRects().length > 0;
      const label = button.textContent === 'Change your look';
      button.click();
      const opened = !document.querySelector('#creator').hidden && over.hidden;
      document.querySelector('#creator [data-act="done"]').click();
      return ok(visible && label && opened && pokes === 0, { visible, label, opened, pokes });
    } finally {
      menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
});

const customizeWater = {
  about: 'Customization reuses the home water and excludes apartment scenery. Every jelly rebuild remains visible; Reduce Effects freezes the water, and Done and Escape restore scene layers.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu, player, APT } = G(), over = menu.overlay;
    const oldBody = player.avatar.look.body, checked = [], distances = [];
    const position = player.position.clone();
    let calm = false;
    stub(menu, 'calm', () => calm);
    menu.restore(); const mask = menu.camera.layers.mask, env = menu.scene.environmentIntensity;
    const open = () => { over.hidden = false; over.querySelector('[data-act="creator"]').click(); document.querySelector('#creator [data-tab=Body]').click(); step(1); };
    try {
      menu.show(); over.hidden = false; step(1);
      const water = menu.water, time = water.material.uniforms.time.value;
      open();
      const spot = water.material.uniforms.studio.value;
      const centered = spot.z > 0 && (spot.x < 0.5 || spot.y > 0.5);
      const shared = centered && menu.water === water && water.mesh.visible && water.material.uniforms.time.value > time;
      for (const body of Object.keys(SPECIES)) {
        document.querySelector(`#creator [data-k="body"][data-v="${body}"]`).click(); step(1);
        checked.push(menu.camera.layers.test(player.avatar.root.layers) && !menu.camera.layers.test(APT.root.layers));
        distances.push(Math.hypot(menu.camera.position.x - player.position.x, menu.camera.position.z - player.position.z) / player.avatar.look.size);
      }
      calm = true; const held = water.material.uniforms.time.value; step(30);
      const frozen = water.material.uniforms.time.value === held;
      document.querySelector('#creator [data-act="done"]').click();
      const done = menu.scene.environmentIntensity===env && !water.mesh.visible && menu.camera.layers.mask === mask && player.avatar.root.layers.mask === 1;
      open(); dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      const escaped = !water.mesh.visible && menu.camera.layers.mask === mask && document.querySelector('#creator').hidden;
      const enlarged = distances.every(d => d < 0.27) && player.position.equals(position);
      return ok(shared && checked.every(Boolean) && enlarged && frozen && done && escaped, { shared, checked, distances, enlarged, frozen, done, escaped });
    } finally {
      if (document.querySelector('#creator').hidden) open();
      document.querySelector(`#creator button[data-k="body"][data-v="${oldBody}"]`).click();
      document.querySelector('#creator [data-act="done"]').click();
      menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
};
story('menu/customize-underwater-background', customizeWater);
phone('customize-underwater-background', customizeWater);

story('menu/living-jelly', {
  about: 'Poking the title jelly stays bounded, changes no gameplay position, and returns its model and camera when Play finishes. Pause Play does not repeat the launch. Reduce Effects starts immediately.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu, player } = G(), over = menu.overlay;
    menu.restore();
    const position = player.position.clone(), root = player.avatar.root;
    const scale = root.scale.clone(), local = root.position.clone();
    let reduced = false;
    stub(menu, 'calm', () => reduced);
    stub(menu, 'onPoke', () => {});
    try {
      menu.show(); over.hidden = false; step(1);
      for (let i = 0; i < 100; i++) menu.poke();
      step(1);
      const bounded = root.scale.y >= scale.y * 0.8 && root.scale.y <= scale.y * 1.2;
      const notMoved = player.position.equals(position);
      menu.launch(); step(30);
      const restored = root.scale.equals(scale) && root.position.equals(local) && !menu.launching && over.hidden;
      over.hidden = false; menu.launch();
      const resume = !menu.launching && !menu.home;
      menu.show(); reduced = true; step(1); menu.poke(); step(1);
      const calm = root.scale.equals(scale) && root.position.equals(local);
      menu.launch();
      const immediate = !menu.launching && over.hidden;
      return ok(bounded && notMoved && restored && resume && calm && immediate, { bounded, notMoved, restored, resume, calm, immediate });
    } finally {
      menu.restore(); menu.cancelLaunch(); menu.home = false;
      over.classList.remove('menu-home'); over.hidden = true;
    }
  },
});

story('menu/welcomes-a-returning-player-by-name', {
  about: 'A returning player (a saved best) who has put a name on the board is greeted by it over their jelly: "Welcome back, <name>". A new player gets no greeting.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu } = G(), over = menu.overlay;
    const keys = ['jellyrun.name', 'jellyrun.best', 'jellyrun.played'];
    const saved = keys.map((k) => [k, localStorage.getItem(k)]);
    try {
      localStorage.setItem('jellyrun.name', 'Marlin');
      localStorage.setItem('jellyrun.best', JSON.stringify({ score: 1234 }));
      menu.show(); over.hidden = false; step(1);
      const el = over.querySelector('.menu-greet');
      const greeted = !!el && !el.hidden && el.textContent === 'Welcome back, Marlin';
      for (const k of keys) localStorage.removeItem(k);
      menu.show(); step(1);
      const ungreeted = el.hidden && el.textContent === '';
      return ok(greeted && ungreeted, { greeted, ungreeted, text: el.textContent });
    } finally {
      for (const [k, v] of saved) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
      menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
});

story('main-menu/no-pause-menu-behind-the-end-screen', {
  about: 'When a run ends (dying, or winning) the game lets go of the mouse; that must not open the pause menu (with its treasure list) behind the end screen. Mid-run, letting go of the mouse still opens it.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { run } = G(), overlay = document.getElementById('g-over'), unlock = () => document.dispatchEvent(new Event('pointerlockchange'));
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => null });   // let go (a real lock an earlier story's click took may still be held: picks no longer let it go)
    try {
      overlay.hidden = true; unlock();
      const midRun = !overlay.hidden;                       // paused, as before
      overlay.hidden = true; run.phase = 'dead'; unlock();
      const dead = overlay.hidden;
      run.phase = 'won'; unlock();
      const won = overlay.hidden;
      run.phase = 'explore';
      return ok(midRun && dead && won, { midRun, dead, won });
    } finally { delete document.pointerLockElement; }
  },
});


story('main-menu/picks-keep-the-mouse-held-and-point-with-their-own-cursor', {
  about: 'Every new mouse lock makes the browser show its "has control of your cursor" banner (Firefox and Chrome), so a level-up pick never lets the mouse go: it draws its own cursor, which the held mouse moves instead of the camera, lights the card it points at, and picks it on a click. The lock is never asked for again when the pick closes, and the cursor goes with it. A lock that lands after a pick opened (the run\'s first Attack upgrade) is kept too.',
  setup() { fresh({ elites: false, bubbles: false, lash: false, levels: true }); },
  play() {
    const { run, input } = G(), canvas = document.querySelector('canvas'), cursor = document.querySelector('.menu-cursor');
    let released = 0, asked = 0, lockedBy = canvas;
    stub(document, 'exitPointerLock', () => { released++; lockedBy = null; });
    stub(canvas, 'requestPointerLock', () => { asked++; return Promise.resolve(); });
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => lockedBy });
    const move = (dx, dy) => dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: dy }));
    try {
      input.locked = true; input.consumeMouse();
      run.pendingLevels = 1; run.levelUp();
      step(1);
      const held = lockedBy === canvas && released === 0, shown = !cursor.hidden && input.pointing;
      const card = document.querySelector('.jf-modal .jf-card'), r = card.getBoundingClientRect();
      move(r.left + r.width / 2 - innerWidth / 2, r.top + r.height / 2 - innerHeight / 2);
      const aimed = card.classList.contains('ui-aim'), still = input.consumeMouse().x === 0;
      const before = run.choosingCard;
      canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 }));   // under a lock the click lands on the canvas
      const took = before && !run.choosingCard;
      step(60);
      const gone = cursor.hidden && !input.pointing && !run.ui.open;
      const kept = lockedBy === canvas && released === 0 && asked === 0;
      // the run's first Attack upgrade: the lock lands after the pick opened, and stays
      lockedBy = null; step(1);
      run.pickUpgrade(null, () => {});
      lockedBy = canvas; document.dispatchEvent(new Event('pointerlockchange')); step(1);
      const late = released === 0 && !cursor.hidden;
      return ok(held && shown && aimed && still && took && gone && kept && late, { held, shown, aimed, still, took, gone, kept, late, released, asked });
    } finally {
      delete document.pointerLockElement;
      input.locked = false; run.ui.close(); step(1);
    }
  },
});


story('menu/old-saves-move-to-the-new-name', {
  about: 'The game is called Jelly Run. Saves kept under its old name (jellyfight.*) move to jellyrun.* at startup, so a returning player keeps their best score and Pearls; a key already saved under the new name is kept.',
  setup() { fresh({ elites: false }); },
  play() {
    const keys = ['jellyfight.best', 'jellyfight.pearls', 'jellyrun.best', 'jellyrun.pearls'];
    const saved = keys.map((k) => [k, localStorage.getItem(k)]);
    try {
      localStorage.removeItem('jellyrun.best');
      localStorage.setItem('jellyfight.best', '{"score":4321}');
      localStorage.setItem('jellyfight.pearls', '7');
      localStorage.setItem('jellyrun.pearls', '9');
      moveSaves(localStorage);
      const best = localStorage.getItem('jellyrun.best'), pearls = localStorage.getItem('jellyrun.pearls');
      const gone = localStorage.getItem('jellyfight.best') === null && localStorage.getItem('jellyfight.pearls') === null;
      const { mainMenu: menu } = G(), over = menu.overlay;
      menu.show(); over.hidden = false; step(1);
      const heading = over.querySelector('h1').textContent;
      menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
      const named = document.title === 'Jelly Run' && heading === 'Jelly Run';
      return ok(best === '{"score":4321}' && pearls === '9' && gone && named, { best, pearls, gone, title: document.title, heading });
    } finally {
      for (const [k, v] of saved) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
    }
  },
});

story('menu/old-address-hands-saves-to-jellyrun-org', {
  about: 'The game lives at jellyrun.org. The old Cloudflare address sends a player there with their saves in the link, and jellyrun.org keeps each save it does not already have; any other address (previews, claude.ai) stays put.',
  setup() { fresh({ elites: false }); },
  play() {
    const mem = (o = {}) => ({ ...o, getItem(k) { return k in this ? this[k] : null; }, setItem(k, v) { this[k] = String(v); } });
    const old = mem({ 'jellyrun.best': '{"score":4321}', 'jellyrun.pearls': '7', other: 'x' });
    Object.defineProperties(old, { getItem: { enumerable: false }, setItem: { enumerable: false } });
    const link = forwardFor('jelly-fight.nycjfc.workers.dev', old);
    const stays = forwardFor('claude-project-thread-x-jelly-fight.nycjfc.workers.dev', old) === null && forwardFor('jellyrun.org', old) === null;
    const fresh2 = mem({ 'jellyrun.pearls': '9' });
    Object.defineProperties(fresh2, { getItem: { enumerable: false }, setItem: { enumerable: false } });
    const took = takeSaves(link.slice(HOME.length), fresh2);
    const kept = fresh2['jellyrun.best'] === '{"score":4321}' && fresh2['jellyrun.pearls'] === '9' && !('other' in fresh2);
    const ignores = !takeSaves('', fresh2) && !takeSaves('#saves=%7Bbroken', fresh2);
    return ok(link.startsWith(HOME + '#saves=') && stays && took && kept && ignores, { link: link.slice(0, 60), stays, took, kept, ignores });
  },
});

story('menu/install-app-button', {
  about: 'The title screen shows "Install app" only once the browser offers to install the game; tapping it opens the browser\'s install prompt and the button goes, as it does when the game gets installed.',
  setup() {},
  play() {
    const btn = document.querySelector('#g-over [data-act="install"]'), before = btn.hidden;
    let asked = 0;
    const offer = new Event('beforeinstallprompt'); offer.prompt = () => asked++;
    dispatchEvent(offer);                                 // what Chrome sends when the game can be installed
    const offered = !btn.hidden;
    btn.click();
    const used = asked === 1 && btn.hidden;
    dispatchEvent(offer); dispatchEvent(new Event('appinstalled'));
    return ok(before && offered && used && btn.hidden, { before, offered, asked, hidden: btn.hidden });
  },
});

// --- Settings and the pause menu (UI overhaul M1)
const settingsSheet = {
  about: 'The gear on the title (the Settings button in the pause menu) opens Settings as a sheet over a scrim: Sound, Music, Graphics and Text size (and Frame rate on a phone) as choices, then Cloud save and Move progress, that show what is on, and Sound and Music change it. Close, the scrim and Escape shut it. A phone\'s sheet rises from the bottom edge; a desktop\'s sits in the middle. Install app waits for the browser\'s offer.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu, gfx } = G(), over = menu.overlay, $ = (s) => over.querySelector(s), sheet = $('.menu-settings'), scrim = $('.ui-scrim');
    const phoneSized = matchMedia('(pointer: coarse)').matches;
    const pressed = (attr) => [...sheet.querySelectorAll(`[${attr}]`)].find((b) => b.getAttribute('aria-pressed') === 'true')?.getAttribute(attr);
    const wasMuted = isMuted(), wasMusic = localStorage.getItem('jellyrun.music'), wasSound = localStorage.getItem('jellyrun.sound');
    try {
      menu.show(); over.hidden = false; step(1);
      const shut = sheet.hidden && scrim.hidden;
      $('.menu-gear').click();
      for (const a of sheet.getAnimations()) a.finish();
      const r = sheet.getBoundingClientRect();
      const open = !sheet.hidden && !scrim.hidden && r.height > 0;
      const placed = phoneSized ? Math.abs(r.bottom - innerHeight) < 1 && r.width === innerWidth : Math.abs((r.top + r.bottom) / 2 - innerHeight / 2) < 2 && r.width < innerWidth;
      const rows = [...sheet.querySelectorAll('.set-row .ui-label')].filter((l) => !l.closest('[hidden]')).map((l) => l.textContent).join();   // (Sound on silent shows only on an iPhone)
      const wanted = phoneSized ? 'Sound,Music,Graphics,Frame rate,Camera speed,Invert Y,Text size,Reduce effects,Easy mode,Cloud save,Move progress' : 'Sound,Music,Graphics,Camera speed,Invert Y,Text size,Reduce effects,Easy mode,Cloud save,Move progress';
      const shows = pressed('data-sound') === (wasSound ?? 'full') && pressed('data-q') === gfx.choice && pressed('data-text') === 'normal';
      sheet.querySelector('[data-sound="off"]').click();
      const muted = isMuted() && pressed('data-sound') === 'off';
      sheet.querySelector('[data-sound="full"]').click();
      const unmuted = !isMuted() && pressed('data-sound') === 'full';
      sheet.querySelector('[data-music="off"]').click();
      const musicOff = localStorage.getItem('jellyrun.music') === 'off' && pressed('data-music') === 'off';
      sheet.querySelector('[data-music="full"]').click();
      const musicOn = localStorage.getItem('jellyrun.music') === 'full' && pressed('data-music') === 'full';
      const install = $('[data-act="install"]').hidden;
      const closes = [];
      sheet.querySelector('[data-act="sheet-close"]').click(); closes.push(sheet.hidden && scrim.hidden);
      $('.menu-gear').click(); scrim.click(); closes.push(sheet.hidden && scrim.hidden);
      $('.menu-gear').click(); dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); closes.push(sheet.hidden && scrim.hidden);
      // the pause menu's own Settings button opens the same sheet
      over.classList.remove('menu-home'); step(1);
      const gear = getComputedStyle($('.menu-gear')).display === 'none';
      $('.pause-actions [data-act="settings"]').click();
      const fromPause = !sheet.hidden;
      sheet.querySelector('[data-act="sheet-close"]').click();
      return ok(shut && open && placed && rows === wanted && shows && muted && unmuted && musicOff && musicOn && install && closes.every(Boolean) && gear && fromPause,
        { shut, open, placed, rows, shows, muted, unmuted, musicOff, musicOn, install, closes, gear, fromPause });
    } finally {
      setMuted(wasMuted);
      sheet.querySelector(`[data-sound="${wasSound ?? 'full'}"]`).click(); if (wasSound === null) localStorage.removeItem('jellyrun.sound');
      if (wasMusic === null) localStorage.removeItem('jellyrun.music'); else localStorage.setItem('jellyrun.music', wasMusic);
      menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
};
// Sound on silent (iPhone Safari's audio session: sfx.js soundOnSilent). Neither test browser has one, so the story
// lends the page a stand-in and takes it back.
const soundOnSilent = {
  about: 'On a phone whose browser lets the page choose (an iPhone), Settings shows Sound on silent: Off follows the silent switch, On plays sound anyway, and the pick is kept. The first Play says once where it is (as play starts, not under the first pick), and never to a player who already turned it on. A computer, or a browser with no choice, never shows it or says it.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu, GAME } = G(), over = menu.overlay, $ = (q) => over.querySelector(q), sheet = $('.menu-settings');
    const phoneSized = matchMedia('(pointer: coarse)').matches, session = { type: 'auto' };
    const row = () => sheet.querySelector('[data-silent]').closest('.set-row');
    const pressed = () => sheet.querySelector('[data-silent][aria-pressed="true"]')?.dataset.silent;
    const open = () => { $('.menu-gear').click(); return !row().hidden; }, shut = () => sheet.querySelector('[data-act="sheet-close"]').click();
    const toast = () => document.querySelector('#hud .toast').textContent;
    const was = { silent: localStorage.getItem('jellyrun.silent'), told: localStorage.getItem('jellyrun.silent-told') };
    try {
      menu.show(); over.hidden = false; step(1);
      localStorage.removeItem('jellyrun.silent-told');
      const without = { row: open(), told: GAME.tellSilent() }; shut();
      Object.defineProperty(navigator, 'audioSession', { value: session, configurable: true });
      const shown = open(), off = pressed() === 'off' && session.type === 'auto';
      sheet.querySelector('[data-silent="on"]').click();
      const on = session.type === 'playback' && pressed() === 'on' && localStorage.getItem('jellyrun.silent') === 'on';
      const quietWhenOn = GAME.tellSilent();   // already on: nothing to tell
      sheet.querySelector('[data-silent="off"]').click();
      const back = session.type === 'auto' && pressed() === 'off' && localStorage.getItem('jellyrun.silent') === 'off';
      shut();
      const told = [GAME.tellSilent(), GAME.tellSilent()];
      const waits = !GAME.noteSilent(false);   // a pick or menu still covers the HUD: not yet
      const shows = [GAME.noteSilent(true), GAME.noteSilent(true)], said = toast();
      const pass = phoneSized
        ? !without.row && !without.told && shown && off && on && !quietWhenOn && back && told[0] && !told[1] && waits && shows[0] && !shows[1] && said.includes('Sound on silent')
        : !without.row && !without.told && !shown && !told[0] && !told[1] && !shows[0];
      return ok(pass, { phoneSized, without, shown, off, on, quietWhenOn, back, told, waits, shows, said });
    } finally {
      delete navigator.audioSession;
      for (const [k, v] of [['jellyrun.silent', was.silent], ['jellyrun.silent-told', was.told]]) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
      menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
};
story('menu/sound-on-silent', soundOnSilent);
phone('sound-on-silent', soundOnSilent);
story('menu/settings-levels-camera-effects', {
  about: 'Settings: Sound and Music take Off, Low, Medium or Full (Full is what an old On was) and set the master and the music\'s own bus, a pick is kept, M mutes and brings back the chosen level; Camera speed scales how far a drag turns the view and Invert Y flips the tilt; Reduce effects On sets calm and Auto goes back to the device.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu } = G(), over = menu.overlay, sheet = over.querySelector('.menu-settings');
    const click = (attr, v) => sheet.querySelector(`[${attr}="${v}"]`).click();
    const keep = Object.fromEntries(['sound', 'music', 'view', 'calm'].map((k) => [k, localStorage.getItem('jellyrun.' + k)])), calmWas = J.calm;
    try {
      menu.show(); over.hidden = false; step(1);
      click('data-sound', 'full'); const A = audio(), full = A.master.gain.value;
      click('data-sound', 'low'); const low = A.master.gain.value;
      click('data-music', 'medium'); const bus = A.music.gain.value;
      click('data-music', 'full');
      const levels = full > low && low > 0 && Math.abs(bus - LEVELS.medium) < 1e-6 && localStorage.getItem('jellyrun.sound') === 'low';
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' })); const muted = A.master.gain.value === 0;
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' })); const back = Math.abs(A.master.gain.value - low) < 1e-6;
      click('data-sound', 'off'); const off = A.master.gain.value === 0 && isMuted();
      click('data-sound', 'full');
      // the view
      const cam = G().run.tpc, turn = () => { const y = cam.yaw, p = cam.pitch; cam.update(0.016, { x: 100, y: 40, wheel: 0 }, G().player.position); return [y - cam.yaw, cam.pitch - p]; };
      click('data-cam', 'normal'); click('data-inv', 'off'); cam.pitch = 0.9; const [yn, pn] = turn();
      click('data-cam', 'fast'); cam.pitch = 0.9; const [yf] = turn();
      click('data-inv', 'on'); cam.pitch = 0.9; const [, pi] = turn();
      const look = yf / yn > 1.4 && yf / yn < 1.6 && pn > 0 && pi < 0 && JSON.parse(localStorage.getItem('jellyrun.view')).invert === true;
      click('data-cam', 'normal'); click('data-inv', 'off');
      // Reduce effects
      click('data-calm', 'on'); const on = J.calm && document.body.classList.contains('calm') && localStorage.getItem('jellyrun.calm') === 'on';
      click('data-calm', 'auto'); const auto = J.calm === matchMedia('(prefers-reduced-motion: reduce)').matches && localStorage.getItem('jellyrun.calm') === null;
      return ok(levels && muted && back && off && look && on && auto, { levels, muted, back, off, look, on, auto, full, low, bus, yn, yf, pn, pi });
    } finally {
      for (const [k, v] of Object.entries(keep)) { if (v === null) localStorage.removeItem('jellyrun.' + k); else localStorage.setItem('jellyrun.' + k, v); }
      click('data-sound', keep.sound ?? 'full'); click('data-music', keep.music ?? 'full'); click('data-cam', 'normal'); click('data-inv', 'off'); click('data-calm', calmWas ? 'on' : 'auto');
      for (const [k, v] of Object.entries(keep)) { if (v === null) localStorage.removeItem('jellyrun.' + k); }
      menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
});
story('menu/settings-sheet', settingsSheet);
phone('settings-sheet', settingsSheet);

story('menu/text-size', {
  about: 'Settings\' Text size is Normal or Large: Large scales every kit size by 15% and is kept in this browser (jellyrun.textSize); Normal puts it back.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu } = G(), over = menu.overlay, root = document.documentElement, was = localStorage.getItem('jellyrun.textSize');
    const probe = document.createElement('p'); probe.className = 'ui-text'; probe.textContent = 'size';
    try {
      document.body.appendChild(probe);
      menu.show(); over.hidden = false; over.querySelector('.menu-gear').click();
      const size = () => parseFloat(getComputedStyle(probe).fontSize), normal = size();
      over.querySelector('[data-text="large"]').click();
      const large = +(size() / normal).toFixed(2), kept = localStorage.getItem('jellyrun.textSize'), set = root.dataset.textSize;
      const pressed = over.querySelector('[data-text="large"]').getAttribute('aria-pressed') === 'true';
      over.querySelector('[data-text="normal"]').click();
      const back = size() === normal && localStorage.getItem('jellyrun.textSize') === 'normal' && root.dataset.textSize === 'normal';
      return ok(large === 1.15 && kept === 'large' && set === 'large' && pressed && back, { normal, large, kept, set, pressed, back });
    } finally {
      probe.remove(); root.dataset.textSize = 'normal';
      if (was === null) localStorage.removeItem('jellyrun.textSize'); else localStorage.setItem('jellyrun.textSize', was);
      over.querySelector('[data-act="sheet-close"]').click();
      menu.restore(); menu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
});

story('menu/pause-summary', {
  about: 'The pause menu is its own screen, not the title: a big Resume, Settings and Main menu, then the character sheet (Health, Level, the time to the Boss, and each Treasure taken as an icon on the shelf). The title\'s Play, tiles and gear are not there, and neither is the version. Main menu asks to be tapped twice before it leaves the run.',
  setup() { fresh({ elites: false }); },
  async play() {
    const { run, mainMenu: menu } = G(), over = menu.overlay, $ = (s) => over.querySelector(s), shown = (s) => $(s).getClientRects().length > 0;
    give('lemon', 'lemon', 'trophy');
    run.health = Math.max(1, Math.round(run.S.health / 2));
    let left = 0;
    stub(run, 'onMainMenu', () => { left++; });
    over.classList.remove('menu-home'); over.hidden = false;
    await Promise.resolve();                              // the menu fills as it opens
    const pause = shown('.pause-resume') && shown('[data-act="main-menu"]') && shown('.pz-cards');
    const title = shown('.play') || shown('.menu-tiles') || shown('.menu-gear') || shown('.ver') || shown('h1');
    const text = $('.pz-cards').textContent + ' Level ' + $('.pz-lv').textContent + ' ' + $('.pz-boss').textContent;
    const health = text.includes(`${run.health} / ${Math.ceil(run.S.health)}`) && +$('.pz-cards .ui-bar').style.getPropertyValue('--value') > 0.4;
    const facts = text.includes('Level 1') && /Boss in \d+:\d\d/.test(text);
    const icons = $('.pz-shelf').querySelectorAll('.pz-t').length === 2 && $('.pz-shelf').querySelector('sub')?.textContent === '2';
    const leave = $('[data-act="main-menu"]');
    leave.click();
    const asks = left === 0 && /Tap again/.test(leave.textContent);
    leave.click();
    const leaves = left === 1 && leave.textContent.trim() === 'Main menu';
    leave.click(); over.hidden = true; await Promise.resolve();
    const forgets = leave.textContent.trim() === 'Main menu';   // the question doesn't wait on the next pause
    return ok(pause && !title && health && facts && icons && asks && leaves && forgets, { pause, title, text, health, facts, icons, asks, leaves, forgets });
  },
});

story('menu/trophies-career-totals', {
  about: 'Trophies ends with the career totals read from what is already saved (runs, wins, bugs, Elites, best score, best Level, most bugs in a run); a browser that has never played shows none.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu: menu } = G(), over = menu.overlay, career = () => over.querySelector('.menu-trophies .career');
    const open = () => { menu.show(); over.hidden = false; over.querySelector('[data-act="trophies"]').click(); };
    const shut = () => over.querySelector('.menu-trophies [data-act="sheet-close"]').click();
    const bestWas = localStorage.getItem(BEST_KEY);
    let back = asPlayer(false), none, text;
    try {
      open(); none = career().hidden; shut(); back();
      back = asPlayer(true, { feats: { runs: 12, wins: 3, kills: 4210, elites: 17 } });
      localStorage.setItem(BEST_KEY, JSON.stringify({ score: 31250, level: 19, kills: 612, won: true }));
      open(); text = career().textContent; const shown = !career().hidden; shut();
      return ok(none && shown && /Runs12/.test(text) && /Runs won3/.test(text) && /Bugs beaten4,210/.test(text) && /Elites beaten17/.test(text) && /Best score \(this device\)31,250/.test(text) && /Best Level19/.test(text) && /Most bugs in a run612/.test(text), { none, shown, text });
    } finally { back(); bestWas === null ? localStorage.removeItem(BEST_KEY) : localStorage.setItem(BEST_KEY, bestWas); }
  },
});

story('menu/settings-credits', {
  about: 'Settings has a Credits button: the sheet names who made the game, the music and sound sources, the fonts and the libraries, every Freesound author the audio record credits, and closes again.',
  setup() { fresh({ elites: false }); },
  async play() {
    const { mainMenu: menu } = G(), over = menu.overlay, sheet = over.querySelector('.menu-credits');
    menu.show(); over.hidden = false;
    over.querySelector('[data-act="settings"]').click();
    over.querySelector('.menu-settings [data-act="credits"]').click();
    const opened = !sheet.hidden && over.querySelector('.menu-settings').hidden, text = sheet.textContent;
    const record = await (await fetch('assets/audio/credits.json')).text();
    const authors = ['AGFX', 'Angel_Perez_Grandi', 'Benboncan', 'dheming', 'Dynamicell', 'HerbertBoland', 'InspectorJ'];
    const missing = authors.filter((a) => !text.includes(a) || !record.includes(a));
    const names = ['Chan', 'Soundza', 'Inter', 'Fredoka', 'three.js', 'n8ao', 'three-mesh-bvh'].filter((n) => !text.includes(n));
    over.querySelector('.menu-credits [data-act="sheet-close"]').click();
    return ok(opened && !missing.length && !names.length && sheet.hidden, { opened, missing, names });
  },
});


// --- Play and Resume when the browser won't capture the mouse (main.js lockPointer / Drag to look) ---
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
// paused mid-run with the browser's lock stubbed; fn gets the pieces and a click on Resume (a kept run is put back after)
async function withRefusedLock(request, fn) {
  const { input } = G(), over = document.getElementById('g-over'), canvas = document.querySelector('canvas');
  const msg = over.querySelector('.lock-msg'), save = localStorage.getItem(SAVE_KEY);
  let lockedBy = null;
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => lockedBy });
  stub(canvas, 'requestPointerLock', request);
  stub(document, 'exitPointerLock', () => { lockedBy = null; document.dispatchEvent(new Event('pointerlockchange')); });
  input.locked = false;   // as an earlier story's stubbed lock may have left it
  over.hidden = false;   // paused
  const resume = () => over.querySelector('.pause-resume').click();
  const lockOn = () => { lockedBy = canvas; document.dispatchEvent(new Event('pointerlockchange')); };
  try { return await fn({ input, over, canvas, msg, resume, lockOn, shown: () => !msg.hidden && !over.hidden }); }
  finally {
    delete document.pointerLockElement;
    input.drag = false; input.dragging = false; document.body.classList.remove('drag-look');
    try { sessionStorage.removeItem('jellyrun.dragLook'); } catch {}
    if (save === null) localStorage.removeItem(SAVE_KEY); else localStorage.setItem(SAVE_KEY, save);
    msg.hidden = true; over.hidden = true;
  }
}

story('main-menu/resume-refused-offers-try-again-or-drag-to-look', {
  about: 'Resume pressed right after Escape: Chrome refuses the mouse lock. The pause menu stays up and says so, with Try again and Drag to look. Drag to look starts play without the lock; the camera turns only while a mouse button is held on the game, Escape pauses, and Resume then plays on without asking for the lock again.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  async play() {
    let asked = 0;
    return withRefusedLock(() => { asked++; return Promise.reject(new Error('refused')); }, async ({ input, over, canvas, msg, resume, shown }) => {
      resume();
      await tick();
      const told = shown() && !msg.querySelector('[data-act="lock-retry"]').hidden;
      msg.querySelector('[data-act="lock-drag"]').click();
      const playing = over.hidden && msg.hidden && input.drag;
      input.consumeMouse();
      dispatchEvent(new MouseEvent('mousemove', { movementX: 9 }));
      const loose = input.consumeMouse().x;   // no button held: no turn
      canvas.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      dispatchEvent(new MouseEvent('mousemove', { movementX: 9 }));
      dispatchEvent(new MouseEvent('mouseup'));
      dispatchEvent(new MouseEvent('mousemove', { movementX: 9 }));
      const held = input.consumeMouse().x;
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape' }));
      const paused = !over.hidden;
      const before = asked;
      resume();
      await tick();
      const back = over.hidden && asked === before && msg.hidden;
      return ok(told && playing && loose === 0 && held === 9 && paused && back, { told, playing, loose, held, paused, back, asked });
    });
  },
});

story('main-menu/mouse-lock-that-never-answers-shows-the-message', {
  about: 'Where the browser neither grants nor refuses the mouse lock, the menu says so after about a second. Try again asks once more; an answer that comes late from the first try is ignored, and when the lock lands the menu goes and play starts.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  async play() {
    const tries = [];
    return withRefusedLock(() => new Promise((_ok, no) => tries.push(no)), async ({ over, msg, resume, lockOn, shown }) => {
      resume();
      const early = shown();
      await tick(1150);
      const late = shown();
      msg.querySelector('[data-act="lock-retry"]').click();
      const cleared = msg.hidden;
      tries[0](new Error('late'));   // the first try's late refusal
      await tick();
      const ignored = msg.hidden;
      lockOn();
      await tick(1150);
      const playing = over.hidden && msg.hidden;
      return ok(!early && late && cleared && ignored && playing && tries.length === 2, { early, late, cleared, ignored, playing, tries: tries.length });
    });
  },
});

story('main-menu/drag-to-look-survives-a-pick', {
  about: 'Playing with Drag to look, an Attack upgrade pick closing (run.onResume) never asks for the mouse lock and never pauses, and a lock that lands late is let go without opening the pause menu.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  async play() {
    let asked = 0;
    return withRefusedLock(() => { asked++; return new Promise(() => {}); }, async ({ input, over, msg, lockOn }) => {
      msg.querySelector('[data-act="lock-drag"]').click();
      const { run } = G();
      run.pickUpgrade(null, () => {});
      const open = run.ui.open;
      run.ui.close?.();
      run.onResume();
      lockOn();   // a lock from some earlier try lands now
      await tick(1150);
      const still = over.hidden && msg.hidden && asked === 0 && !document.pointerLockElement && input.drag;
      return ok(open && still, { open, still, asked, hidden: over.hidden });
    });
  },
});

story('menu/personality-preview', {
  about: 'All eight title poses preview immediately, hold still with Reduce effects and reset when leaving the preview.',
  setup() { fresh({ elites:false }); },
  play() {
    const { mainMenu:menu, player } = G(), over=menu.overlay, hidden=over.hidden;
    const tap=selector=>document.querySelector('#creator '+selector).click();
    const pose=()=>{
      const root=player.avatar.root;
      return [root.position.y,root.rotation.x,root.rotation.y,root.rotation.z,root.scale.y].map(n=>n.toFixed(5)).join('/');
    };
    const position=player.position.clone();
    let reduced=false;
    stub(menu,'calm',()=>reduced);
    try {
      over.hidden=false; over.querySelector('[data-act=creator]').click(); step(1);
      const base=pose(), poses=new Set(), actions=[];
      for(const id of ['chill','curious','sleepy','sassy','goofy','shy','royal','chaotic']) {
        tap('[data-k=mood][data-v='+id+']'); step(1); poses.add(pose());
        const root = player.avatar.root;
        menu.previewTime=0.82; step(1);
        if (id==='chaotic') {
          step(1);
          const plane=player.avatar.tentacles.uniforms.uFloorPlane.value;
          actions.push(Math.abs(root.rotation.z)>3 && Number.isFinite(plane.x) && plane.x<0 && plane.y===0 && plane.z===0);
        }
        if (id==='sleepy') actions.push(root.rotation.x>0.4);
        if (id==='shy') {
          const away = Math.abs(root.rotation.y)>2;
          menu.previewTime=2.7; step(1);
          actions.push(away && Math.abs(root.rotation.y)<0.5);
        }
        if (id==='goofy') {
          const tall=root.scale.y;
          menu.previewTime=1.1; step(1);
          actions.push(tall>root.scale.y*1.35);
        }
      }
      tap('[data-act=view]'); step(1);
      const rear = menu.previewRoom && !menu.water.mesh.visible && pose()===base;
      tap('[data-act=view]'); step(1);
      const back = !menu.previewRoom && menu.water.mesh.visible && pose()!==base;
      reduced=true; step(1); const still=pose(); step(20);
      const held=pose()===still;
      tap('[data-tab=Body]'); step(1);
      const reset=pose()===base && player.position.equals(position);
      return ok(poses.size===8 && actions.every(Boolean) && rear && back && held && reset,{actions,poses:[...poses],held,reset,rear,back,base});
    } finally {
      tap('[data-act=cancel]'); over.hidden=hidden;
    }
  },
});
