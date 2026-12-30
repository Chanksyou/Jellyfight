// Stories: the description formula (docs/agents/descriptions.md). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
// To check another kind of text (Attack upgrades, jelly cards...), push one more function onto DESCRIPTION_SOURCES.

import { CONTENT } from '../content.js';
import { parse } from '../kdl.js';
import { TREASURES, EVOLUTIONS } from '../stats.js';
import { ATTACK_WORDS, BUGS_PART, REACH, REACH_BY, TIMED_WORDS, TREASURE_WORDS } from '../words.js';
import { ok, story } from './kit.js';

// [paraphrase, what the doc says instead]: one line for each wording the rules name
export const BANNED = [
  [/\d+% of (hits|kills|attacks)/, 'a chance reads "1 in N hits:"'],
  [/\bnearby\b|\bnear\b|\baround you\b/, '"within N cm"'],
  [/\bBosses\b|\b[Tt]he boss\b/, '"Elites and the Boss"'],
  [/\b(double|twice|half)\b|\b(two|three|four) times\b|\bseconds\b/i, '"2x", "50%", "s"'],
  [/\bXP (gems?|drips?)\b|\bgems?\b/i, '"XP droplets"'],
  [/\b(deals?|dealt|stings?|stung|stinging|hurts|hurting|cuts|cutting|slams?|strikes?|burns)\b/, '"hits"'],
  [/\b(pushes|pushing|knocks?|throws? back|shoves? back|pins?|pinned|held|stuck)\b/, '"shoves", "Stuns"'],
  [/\(.*cooldown\)|\(up to \d+\)|\bup to \d+ times\b/, '"4 s cooldown." as its own sentence; a cap reads ", up to 5 at once."'],
  [/\d+(\.\d+)?x (Attack|Tentacle) damage\b|\bfor \d+(\.\d+)?x damage\b/, '"200% Attack damage"'],
  [/\bCrits? (do|does|for) \d/, '"+100% Crit damage", and nothing at the base 2x'],
  [/\b(lasts?|lasting)\b/i, '"for N s" straight after the thing it times'],
  [/\b(finish(es|ed)? off|clear(s|ed)?|falls)\b/i, '"kill", "dies"'],
  [/\bStand still\b|\b(After each|Each|Every) level-up\b/i, '"After 1 s standing still:", "On a level-up:"'],
  [/\b(this run|nonstop|continuously)\b/i, 'cut the filler'],
  [/: (an?|\d+) [^.,:;]{1,40}? (for \d+(\.\d+)? s|at your feet|where you are)(?= [A-Z]|[.,]|$| that)|: a chance equal/, 'a verb after the trigger: "leaves", "drops", "summons", "fires"'],
];

// each source lists its live texts as [where, text]
export const DESCRIPTION_SOURCES = [
  () => TREASURES.filter((t) => !t.retired).flatMap((t) => (t.levelText || [t.text]).map((x, i) => [`treasure ${t.id}${i ? ` level ${i + 1}` : ''}`, x])),
  () => EVOLUTIONS.filter((e) => !e.retired).flatMap((e) => (e.levelText || [e.text]).map((x, i) => [`evolution ${e.id}${i ? ` level ${i + 1}` : ''}`, x])),
];

export function formulaOffenders(texts = DESCRIPTION_SOURCES.flatMap((s) => s())) {
  const hits = [];
  for (const [where, text] of texts) for (const [re, say] of BANNED) { const m = text.match(re); if (m) hits.push(`${where}: "${m[0]}" (say ${say})`); }
  return hits;
}

story('vocabulary/descriptions-follow-the-formula', {
  about: 'No live Treasure, level or evolution text uses a paraphrase docs/agents/descriptions.md rules out.',
  setup() {},
  play() {
    const texts = DESCRIPTION_SOURCES.flatMap((s) => s()), hits = formulaOffenders(texts);
    const caught = formulaOffenders([['sample', 'Every 6 s: a bath bomb stings nearby enemies for 2x damage (4 s cooldown).'], ['verbless', 'Every 8 s: a little jelly for 8 s. It has 35 Health.'], ['crit total', '+10% Crit chance. Crits do 3x damage, not 2x.']]).length;   // the check itself bites
    return ok(texts.length > 100 && caught >= 6 && !hits.length, { texts: texts.length, caught, hits: hits.slice(0, 12) });
  },
});

// what a card says when it leaves someone out (docs/agents/descriptions.md rule 8), for each kind in REACH (words.js) that does
const LEAVES_OUT = {
  bugs: { say: 'bug', re: /\bbugs?\b/i, just: /\bNot (Shots from |[^.]+, )?Elites( or|,) the Boss\b/ },   // "bug" is ordinary bugs only, so the word is enough
  'no-boss': { say: 'Not the Boss." or "Elites too.', re: /\bNot the Boss\.|\bElites too\./ },
};
const kindOf = (word) => Object.keys(REACH).find((k) => REACH[k].includes(word));
// one level's effect words, those in { blocks } too, as [word, who it reaches]; a stat or while that raises pierce is the pierce word's
const reachOf = (nodes) => nodes.flatMap((n) => {
  const word = n.args.includes('pierce') ? 'pierce' : n.name;
  return [[word, REACH_BY[word]?.(n) ?? (n.props.elites === true ? 'all' : n.props.elites === false ? 'bugs' : kindOf(word))], ...reachOf(n.children)];
});
// no word shoves or throws an Elite or the Boss, and their deaths are no "When a Burning bug dies:"
const BUGS_ONLY = /\b(shoves?|throws?) enem(y|ies)\b|\bWhen an? [^:]*\benem(y|ies)\b[^:]* dies\b/;
// what a card gets wrong about who it reaches: `nodes` is that level's words as the .kdl has them
export function reachOffenders(where, text, nodes) {
  const all = reachOf(nodes), words = all.filter(([, kind]) => kind !== 'none'), of = (kind) => words.filter(([, k]) => k === kind).map(([w]) => w), out = [];
  for (const [kind, { say, re, just }] of Object.entries(LEAVES_OUT)) {
    if (of(kind).length && !re.test(text) && !just?.test(text)) out.push(`${where}: lacks "${say}" (${of(kind).join(', ')})`);
    if (just && /\b[Bb]ugs?\b[^.]*\. Not Elites or the Boss\./.test(text)) out.push(`${where}: "bug" already leaves Elites and the Boss out: cut "Not Elites or the Boss."`);
    if (!of(kind).length && (just || re).test(text)) out.push(`${where}: says "${text.match(just || re)[0]}", but no word on it leaves them out (${words.map(([w]) => w).join(', ') || 'none reaches an enemy'})`);
  }
  const wide = text.match(BUGS_ONLY);
  if (wide) out.push(`${where}: "${wide[0]}", but that is only ever bugs`);
  if (!of('all').length) return out;
  const both = /\benem(y|ies)\b|\bElites and the Boss\b/.test(text);
  if (words.length > of('all').length) { if (!both) out.push(`${where}: some of it reaches Elites and the Boss (${of('all').join(', ')}): say what hits "enemies"`); return out; }
  const rest = all.reduce((t, [w]) => (BUGS_PART[w] ? t.replace(BUGS_PART[w], '') : t), text), bug = rest.match(/\bbugs?\b/i);
  if (bug && !/\bElites and the Boss (too|for)\b/.test(text)) out.push(`${where}: says "${bug[0]}", but ${of('all').join(', ')} reaches Elites and the Boss (say "enemies")`);
  return out;
}
// a jelly type's card: its attack hits Elites and the Boss, so only a part BUGS_PART names says "bugs" (one sentence, so no "Not Elites or the Boss.")
export function jellyReachOffenders(where, text) {
  const bug = Object.values(BUGS_PART).reduce((t, re) => t.replace(re, ''), text).match(/\bbugs?\b/i), wide = text.match(BUGS_ONLY);
  return [...(bug ? [`${where}: says "${bug[0]}", but its attack reaches Elites and the Boss (say "enemies")`] : []), ...(wide ? [`${where}: "${wide[0]}", but that is only ever bugs`] : [])];
}

story('vocabulary/cards-say-who-they-reach', {
  about: 'Every Treasure effect word says whether it reaches Elites and the Boss (REACH in words.js), and every live Treasure, level, evolution, Attack upgrade and jelly type text agrees: "enemies" where it reaches all of them, "bug" where it leaves both out (with no "Not Elites or the Boss." after it), "Not the Boss." where it leaves only the Boss out.',
  setup() {},
  play() {
    const listed = Object.values(REACH).flat(), all = Object.keys({ ...TREASURE_WORDS, ...TIMED_WORDS, ...ATTACK_WORDS });
    const problems = [
      ...all.filter((w) => !listed.includes(w)).map((w) => `${w}: not in REACH (words.js): who does it reach?`),
      ...listed.filter((w, i) => !all.includes(w) || listed.indexOf(w) !== i).map((w) => `${w}: in REACH, but no such word, or twice`),
    ];
    const card = (src) => { const [n] = parse(`t "x" {\n${src}\n}`, 'story.kdl'); return n.children; };
    const live = [['treasure', CONTENT.nodes.treasures], ['evolution', CONTENT.nodes.evolutions], ['upgrade', CONTENT.nodes.upgrades]].flatMap(([kind, nodes]) => nodes.filter((n) => !n.props.retired).flatMap((n) => {
      const levels = n.children.filter((c) => c.name === 'level');
      return [[`${kind} ${n.args[0]}`, n.props.text, n.children.filter((c) => c.name !== 'level')], ...levels.map((L) => [`${kind} ${n.args[0]} level ${L.args[0]}`, L.props.text, L.children])];
    }));
    const jellies = CONTENT.nodes.jellies.map((n) => [`jelly ${n.args[0]}`, n.props.about]);
    const hits = [...live.flatMap((c) => reachOffenders(...c)), ...jellies.flatMap((c) => jellyReachOffenders(...c))];
    // the check itself: each wrong card is caught, each right variant is let by
    const wrong = [
      ['Hits bugs within 9 cm.', 'every 5 { ring 0.09; }'], ['Hits enemies and shoves enemies. Not Elites or the Boss.', 'every 5 { ring 0.09; }'], ['On a kill: a burst hits enemies.', 'burst-on-kill 0.08'],
      ['Drops a brick. Not Elites or the Boss.', 'every 4 { brick; }'], ['Hits kill bugs under 15% Health.', 'execute'], ['Attacks pierce 1 more bug.', 'while "rooted" "pierce" 1'],
      ['A ring hits bugs. Pulls bugs.', 'every 5 { ring 0.09; whirl; }'], ['+10% Crit chance. Not the Boss.', 'crit'],
      ['When hit: shoves bugs within 15 cm. Not Elites or the Boss.', 'when-hit { ring 0.15 dmg=0 push=0.1; }'], ['When a Burning bug dies: bugs within 12 cm Burn.', 'element-up "fire" spread=2'],
      ['When a Burning enemy dies: a ring hits enemies.', 'on-kill-of status="burning" { ring 0.1; }'], ['+20% Fire rate per Burning bug.', 'per "fire-rate" 20 of="burning-nearby"'],
    ], right = [
      ['Hits enemies within 9 cm and shoves bugs.', 'every 5 { ring 0.09; }'], ['Hits bugs within 9 cm.', 'every 5 { ring 0.09 elites=#false; }'], ['Swats Shots back. Not Shots from Elites or the Boss.', 'swat 3'],
      ['Poisoned bugs lose 1%. Elites too.', 'percent-dot "poisoned"'], ['Stuns the bug for 1 s. Elites and the Boss for 0.1 s.', 'pin-on-crit 0.8'],
      ['Pulls bugs. A ring hits enemies.', 'every 5 { ring 0.09; whirl; }'], ['+10% Crit chance.', 'crit'],
      ['When a Burning bug dies: a ring hits enemies.', 'on-kill-of status="burning" { ring 0.1; }'], ['When a Burning bug dies: enemies within 12 cm Burn.', 'element-up "fire" spread=2'], ['When hit: shoves bugs, +50% Move speed.', 'when-hit { ring 0.15 dmg=0 push=0.1; dash 0.5; }'],
    ], count = (cards) => cards.filter(([t, src]) => reachOffenders('sample', t, card(src)).length).length;
    const types = jellyReachOffenders('sample', 'Gusts pierce bugs.').length === 1 && !jellyReachOffenders('sample', 'Gusts pierce enemies and shove bugs.').length;
    const caught = count(wrong), let_ = right.length - count(right);
    return ok(live.length > 280 && jellies.length > 10 && types && !problems.length && !hits.length && caught === wrong.length && let_ === right.length, { cards: live.length, jellies: jellies.length, types, problems, hits, caught: `${caught}/${wrong.length}`, let: `${let_}/${right.length}` });
  },
});
