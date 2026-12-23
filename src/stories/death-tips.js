// The death screen's tip (run.js deathTip): the bug, Elite or Boss that took the most Health, when it took
// 40% of what you lost and at least 5, tells you what to do about it (tip= in content/*.kdl).
import { CONTENT } from '../content.js';
import { STAGES } from '../stages.js';
import { DEATH_HINTS, TYPE_HINTS } from '../first-run.js';
import { DEATHS_KEY } from '../easy.js';
import { G, STORIES, fresh, ok, stub, story } from './kit.js';

// the bugs, Elites and Boss of acts 1 and 2 (the acts that show a death tip)
const act12 = () => ({
  bugs: [...new Set(CONTENT.waves.bugs.filter((b) => b.act <= 2).map((b) => b.id))],
  elites: [...new Set([...STAGES[0].elites, ...STAGES[1].elites].map((e) => e.kind).concat('clock'))].filter((id) => CONTENT.elites[id]),
  bosses: [STAGES[0].boss.kind, STAGES[1].boss.kind],
});

story('content/death-tips-are-proved', {
  about: 'Every tip= in the content names the story that plays it out (proof=), and that story exists. The act 1 and 2 bugs, Elites and Bosses with no tip yet fall back to the general hints; they are listed here.',
  setup() {},
  play() {
    const all = [...Object.values(CONTENT.enemies), ...Object.values(CONTENT.elites), ...Object.values(CONTENT.bosses)].filter((x) => x.tip);
    const unproved = all.filter((x) => !STORIES[x.proof]).map((x) => `${x.id}: ${x.proof}`);
    const short = all.filter((x) => x.tip.length > 110).map((x) => x.id);   // the death screen's hint line on a phone
    const A = act12(), missing = [...A.bugs.filter((id) => !CONTENT.enemies[id]?.tip), ...A.elites.filter((id) => !CONTENT.elites[id].tip), ...A.bosses.filter((id) => !CONTENT.bosses[id]?.tip)];
    return ok(all.length > 0 && !unproved.length && !short.length, { tips: all.length, unproved, tooLong: short, noTipYet: missing });
  },
});

story('end/death-tip-follows-the-top-source', {
  about: 'A death in act 1 or 2 shows the tip of the source that took the most Health when it took 40% of what you lost and at least 5 (a bug, an Elite by its attack, or the Boss); a smaller share or fewer than 5 Health, or a source with no tip, shows a general hint; the Easy offer still wins. One row names who dried you out when that is also who took the most; two rows when they differ.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run, menus } = G(), modal = () => document.querySelector('.jf-modal');
    stub(run, 'board', null);
    const tipOf = (id) => (CONTENT.enemies[id] || CONTENT.elites[id] || CONTENT.bosses[id]).tip;
    const die = (lost, source) => {
      localStorage.removeItem(DEATHS_KEY);   // earlier deaths on this page would bring the Easy offer, which wins over the tip
      run.lost = lost; run.killedBy = { unit: run.unitOf(source), source };
      run.phase = 'dead'; run.endRun('You dried out', 'dead', 'Try again');
      const hint = modal().querySelector('.jf-hint')?.textContent.trim() || '', text = modal().innerText;
      menus.close();
      return { hint, text };
    };
    const general = (h) => [...DEATH_HINTS, ...TYPE_HINTS].some((g) => h.includes(g));
    const bug = die({ mosquito: 8, roach: 2 }, 'mosquito');
    const elite = die({ coffee: 6 }, 'coffee');
    const boss = die({ boss: 12 }, 'boss');
    const small = die({ mosquito: 3, roach: 3, ants: 2 }, 'mosquito');   // 3 of 8 Health: under 40%
    const share = die({ mosquito: 4, roach: 6 }, 'mosquito');           // 4 of 10: roach is the top and has no tip, 60%
    const few = die({ mosquito: 4 }, 'mosquito');                        // under 5 Health
    const same = bug.text.match(/Dried out by/g)?.length === 1 && !/Hurt most by/.test(bug.text) && /Mosquito\s*·\s*80% of the Health you lost/.test(bug.text.replace(/\n/g, ' '));
    const differ = die({ mosquito: 6, roach: 1 }, 'roach').text;
    const two = /Dried out by/.test(differ) && /Hurt most by/.test(differ);
    const good = bug.hint.includes(tipOf('mosquito')) && elite.hint.includes(tipOf('mug')) && boss.hint.includes(tipOf(run.stage.boss.kind));
    const fallbacks = [small, share, few].every((r) => general(r.hint));
    return ok(good && fallbacks && same && two, { good, fallbacks, same, two, hints: [bug, elite, boss, small, share, few].map((r) => r.hint.slice(0, 50)) });
  },
});
