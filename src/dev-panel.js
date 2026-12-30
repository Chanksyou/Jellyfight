// The dev panel: one sheet of dev tools in four groups (Play, Tune, Build, Check), opened by the Dev
// button once the password has unlocked it (main.js). The last group you used stays open next time.
import { WORLDS, goToWorld } from './stages.js';
const GROUP_KEY = 'jellyrun.dev-group';
const GROUPS = [
  ['play', 'Play', [['world', '🌿 New world'], ['boss', '👹 Fight boss'], ['duel', '🐞 1 on 1'], ['roam', '🚶 Free roam'], ['arena4', 'Act 4 preview']]],
  ['tune', 'Tune', [['kit', '🧪 Test kit'], ['tuner', '⚖️ Tuner']]],
  ['build', 'Build', [['layout', '🛠 Layout']]],
  ['check', 'Check', [['diag', '🩺 Diagnostics'], ['bench', '📈 Phone bench'], ['hide', '🙈 Hide a score']]],
];
const PASSES = [['ao', 'AO'], ['bloom', 'Bloom'], ['lamps', 'Lamps'], ['bake', 'Baked light'], ['overdraw', 'Overdraw'], ['nav', 'Bug map']];   // costly parts of drawing, switched off to feel what they cost on a phone; Overdraw On shows how many layers each pixel gets (overdraw.js); Bug map On shows the bugs' floor map and walking distances (bug-nav.js)

export function devSheetHtml(icon) {
  const pane = ([id, , tools]) => `<div class="dev-pane" data-pane="${id}" hidden>${tools.map(([act, text]) => `<button class="ui-btn" data-act="${act}">${text}</button>`).join('')}${id === 'check'
    ? PASSES.map(([p, label]) => `<div class="set-row"><span class="ui-label">${label}</span><div class="ui-seg" role="group" aria-label="${label}">${[['on', 'On'], ['off', 'Off']].map(([v, t]) => `<button type="button" data-pass="${p}" data-on="${v}" aria-pressed="false">${t}</button>`).join('')}</div></div>`).join('') : ''}</div>`;
  return `<section class="ui-sheet menu-dev" role="dialog" aria-modal="true" aria-label="Dev tools" hidden>
  <div class="ui-header"><h2>Dev tools</h2><button class="ui-btn ui-btn--icon" data-act="sheet-close" aria-label="Close">${icon('close')}</button></div>
  <div class="ui-seg" role="group" aria-label="Group">${GROUPS.map(([id, label]) => `<button type="button" data-group="${id}" aria-pressed="false">${label}</button>`).join('')}</div>
  ${GROUPS.map(pane).join('')}
</section>`;
}

// `h` is what main.js lends: overlay, run, play, endContinue, kit, tuner, openLayout, enableDebug,
// openSheet, and the drawing passes (passOn(name), togglePass(name))
export function initDevPanel(sheet, h) {
  const { overlay, run } = h;
  const showGroup = (id) => {
    for (const b of sheet.querySelectorAll('[data-group]')) b.setAttribute('aria-pressed', String(b.dataset.group === id));
    for (const p of sheet.querySelectorAll('.dev-pane')) p.hidden = p.dataset.pane !== id;
    try { localStorage.setItem(GROUP_KEY, id); } catch {}
  };
  const syncPasses = () => { for (const b of sheet.querySelectorAll('[data-pass]')) b.setAttribute('aria-pressed', String(h.passOn(b.dataset.pass) === (b.dataset.on === 'on'))); };
  let last = GROUPS[0][0];
  try { last = localStorage.getItem(GROUP_KEY) || last; } catch {}
  showGroup(GROUPS.some(([id]) => id === last) ? last : GROUPS[0][0]);
  syncPasses();
  const back = () => { overlay.hidden = false; h.openSheet('dev'); };   // the pause menu hides the sheet; Back brings it back
  const picker = (title, text, picks, start) => {
    overlay.hidden = true;
    run.ui.message(title, text, [], [...picks.map((p) => ({ label: p.name, onClick: () => { start(p); h.play(); } })), { label: 'Back', go: true, onClick: back }]);
  };
  // take a score off the leaderboard, or put it back: the Worker asks for the dev password again (worker/index.js hideScore)
  const hideScore = (note = 'Type the name and score as the leaderboard shows them. It stays hidden until you show it again. If they post another run of that jelly, the hidden one is gone.', was = {}) => {
    overlay.hidden = true;
    const field = (label, name, more) => [label, `<input name="${name}" class="jf-name" autocomplete="off" aria-label="${label}" ${more}>`];
    const send = (on) => async (v) => {
      const score = v.hideScore.replace(/\D/g, '');
      run.ui.message('🙈 Hide a score (dev)', 'Sending…', [], [{ label: 'Back', go: true, onClick: back }]);
      let a = {};
      try { a = await (await fetch('api/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pass: v.hidePass, hide: { name: v.hideName, score, on } }) })).json(); } catch {}
      if (!overlay.hidden) return;   // left meanwhile
      hideScore(a.why === 'slow' ? 'Wait 3 s, then try again.' : a.open ? (a.changed ? (on ? 'Hidden.' : 'Back on the leaderboard.') : on ? 'No score like that on the leaderboard.' : 'No hidden score like that, or a newer run took its place.') : a.open === false ? 'Wrong password.' : 'Couldn\'t reach the leaderboard.', v);
    };
    run.ui.message('🙈 Hide a score (dev)', note, [field('Name', 'hideName', 'maxlength="20"'), field('Score', 'hideScore', 'inputmode="numeric"'), field('Dev password', 'hidePass', 'type="password"')],
      [{ label: 'Hide', enter: true, onClick: send(true) }, { label: 'Show again', onClick: send(false) }, { label: 'Back', go: true, onClick: back }]);
    for (const k of ['hideName', 'hideScore', 'hidePass']) run.ui.modal.querySelector(`[name="${k}"]`).value = was[k] || '';
  };
  const toTool = (show) => { overlay.hidden = true; show(run, { onPlay: () => { h.play(); h.endContinue(); }, onBack: back }); };
  sheet.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.group) showGroup(b.dataset.group);
    else if (b.dataset.pass) { if (h.passOn(b.dataset.pass) !== (b.dataset.on === 'on')) h.togglePass(b.dataset.pass); syncPasses(); }
    else if (b.dataset.act === 'layout') h.openLayout();
    else if (b.dataset.act === 'arena4') location.href = '?arena=act4';
    else if (b.dataset.act === 'duel') picker('🐞 1 on 1 (dev)', 'Pick an enemy to face alone: a fresh run with nothing else in it. It comes back after you beat it.', run.duelChoices(), (p) => run.startDuel(p));
    else if (b.dataset.act === 'roam') picker('🚶 Free roam (dev)', 'Pick an act: walk its room with no bugs, no damage and the clock stopped. Another act reloads the game into it first.', run.roamChoices(), (p) => run.startRoam(p));
    else if (b.dataset.act === 'boss') picker('👹 Fight boss (dev)', 'Pick a boss: a fresh run straight to its intro. A boss from another act reloads the game into that act first.', run.bossChoices(), (p) => run.startBossFight(p));
    else if (b.dataset.act === 'world') {   // the new world's acts (stages.js WORLDS): each its own address, so a pick loads the page there, on its title
      overlay.hidden = true;
      run.ui.message('🌿 New world (dev)', 'Pick an act to play it from its start. The game reloads into it: a new one grows each time. The apartment takes you back.', [],
        [...[...WORLDS, { id: null, name: 'The apartment' }].map((w) => ({ label: w.name, onClick: () => goToWorld(w.id, null, { seed: 1 }) })), { label: 'Back', go: true, onClick: back }]);
    }
    else if (b.dataset.act === 'bench') {   // the phone bench (bench.js): a page per act, then Copy or Send results
      overlay.hidden = true;
      const go = (q) => () => { location.href = location.pathname + '?bench' + q; };
      run.ui.message('📈 Phone bench (dev)', 'Pick an act to measure on this device: it plays that act\'s busiest moments, then offers Copy and Send. Another act reloads the game into it.', [],
        [...[['Act 1', ''], ['Act 2', '&act=2'], ['Act 3', '&act=3'], ['Act 4', '&act=4'], ['The Encore', '&act=4&scene=2']].map(([label, q]) => ({ label, onClick: go(q) })), { label: 'Back', go: true, onClick: back }]);
    }
    else if (b.dataset.act === 'hide') hideScore();
    else if (b.dataset.act === 'kit') toTool((r, o) => h.kit.show(r, o));    // try any treasure or evolution on this run (test-kit.js)
    else if (b.dataset.act === 'tuner') toTool((r, o) => h.tuner.show(r, o));  // edit bug and treasure numbers, live (balance-editor.js)
    else if (b.dataset.act === 'diag') { h.enableDebug(); b.disabled = true; b.textContent = '🩺 Diagnostics on'; }
  });
}
