// Experiment switches for measuring on a phone: index.html?lights=4, ?rt=packed|half, ?msaa=0|2|4, ?lite=1, ?ambient=0, ?mist=0, ?shimmer=1, ?shine=all|none, ?tone=agx|aces, ?soon=1, ?drop=1, ?bubblesynth=1, ?room=1, ?jungle=1, ?mire=1, ?shore=1, ?coast=1 (these two with &awake=1|2|3; the coast with &homes=1 to 999), ?scans=0 (with ?jungle), ?world=wild.
// Read once at boot like a dev option: never saved, never in a run, and absent means the game as shipped.
// The bench (src/bench.js) shows them in its results. Each is a load-time choice, so none builds a shader in play.
// lights: lamp slots on a phone (overrides --phone-lights); lite: Low's plain materials on any tier (lite-materials.js);
// ambient: 0 = nothing in the room moves by itself (ambient.js);
// mist: 0 = no ground mist (mist.js);
// shine: all = every baked surface keeps its lamps' shine, none = none does (baked-ao.js; else --baked-shine-roughness);
// shimmer: heat shimmer over the vents on Medium and High (heat-shimmer.js);
// rt: packed (R11G11B10F) or half (RGBA16F) picture buffers (graphics.js); msaa: smooth edges on Medium, at --msaa-pixel-ratio on a phone (graphics.js, main.js);
// drop: 1 = the picture's edge samples are thrown away once smoothed instead of saved (graphics.js DropSamplesPass);
// tone: agx or aces tone mapping A/B switch;
// bubblesynth: 1 = the jelly's bubble pop synthesized from the bubble's size; room: 1 = one short room reverb under hits and kills (sfx.js soundX);
// world: wild = the new world's Treasure names (content/worlds/wild.kdl) in any act; the jungle, the bog, the shore and the coast show them anyway;
// jungle: 1 = act 1 is played in a living jungle, a new one each load; any other number is always that jungle (jungle.js). Its runs are dev runs;
// mire: the same for the bog that comes after it, the Sourmere (mire.js); shore: and for the salt the bog runs out into, the Paleshore (shore.js); coast: and for the sand and the open sea at the end of them all, the Morrowstrand (coast.js); awake: how many of its three rivers run, or how far its dawn has come,
// from the start (until its Elites are there to be beaten);
// scans: 0 = the jungle's soil, rock and bark close up are the pictures drawn in code instead of photo scans, to compare (jungle-textures.js loadScans);
// homes: how many lights lie far out at sea on the coast, instead of one for each win there (coast-homes.js);
// soon: 1 = the loading screen builds only what the title shows, the rest is built while the game stands still and
// the run's first moving frame waits for it (main.js warmUp, warm-later.js); 0 = the whole warm-up before Play.
// The start split (Dec 18, splitSoon below) sets soon for a page that didn't choose, so real first loads measure it.
export function readExperiments(search) {
  const q = new URLSearchParams(search);
  const pick = (k, ok) => (ok.includes(q.get(k)) ? q.get(k) : null);
  return {
    lights: pick('lights', ['3', '4', '6']) && +q.get('lights'),   // number or null
    rt: pick('rt', ['packed', 'half']),
    msaa: q.has('msaa') && ['0', '2', '4'].includes(q.get('msaa')) ? +q.get('msaa') : null,
    lite: q.get('lite') === '1' ? 1 : null,
    ambient: q.get('ambient') === '0' ? 0 : null,
    mist: q.get('mist') === '0' ? 0 : null,
    shimmer: q.get('shimmer') === '1' ? 1 : null,
    shine: pick('shine', ['all', 'none']),
    drop: q.get('drop') === '1' ? 1 : null,
    tone: pick('tone', ['agx', 'aces']),
    soon: pick('soon', ['0', '1']) && +q.get('soon'),   // 0, 1 or null
    bubblesynth: q.get('bubblesynth') === '1' ? 1 : null,
    room: q.get('room') === '1' ? 1 : null,
    jungle: /^[1-9]\d{0,8}$/.test(q.get('jungle') || '') ? +q.get('jungle') : null,
    mire: /^[1-9]\d{0,8}$/.test(q.get('mire') || '') ? +q.get('mire') : null,
    shore: /^[1-9]\d{0,8}$/.test(q.get('shore') || '') ? +q.get('shore') : null,
    coast: /^[1-9]\d{0,8}$/.test(q.get('coast') || '') ? +q.get('coast') : null,
    awake: pick('awake', ['1', '2', '3']),
    homes: /^[1-9]\d{0,2}$/.test(q.get('homes') || '') ? +q.get('homes') : null,
    scans: q.get('scans') === '0' ? 0 : null,
    world: pick('world', ['wild']),
  };
}
// Whose words players read (content/worlds/<world>.kdl, content.js applyWorld): the hidden new worlds and ?world=wild
// show the new world's Treasure names; everyone else, null, the apartment's as shipped.
export const worldOf = (x) => x.world ?? (x.jungle || x.mire || x.shore || x.coast ? 'wild' : null);

// The start split: a page that didn't choose ?soon gets it on or off by a coin kept per browser (half and half), so
// real first loads on real phones say whether it starts sooner (the visit row's load.soon is 1 or 0; run-data.md).
// Stories, the bench, the arena and browsers driven by a program (navigator.webdriver: the test pages, most crawlers) never split. A measurement, not a feature: remove it once the numbers are in.
export const SPLIT_KEY = 'jellyrun.soon-split';
const NO_SPLIT = ['story', 'stories', 'bench', 'arena'];
export function splitSoon(x, search, store, coin = Math.random, driven = false) {
  if (x.soon !== null || driven || NO_SPLIT.some((k) => new URLSearchParams(search).has(k))) return x;
  try {
    let arm = store.getItem(SPLIT_KEY);
    if (arm !== '0' && arm !== '1') { arm = coin() < 0.5 ? '1' : '0'; store.setItem(SPLIT_KEY, arm); }
    return { ...x, soon: +arm };
  } catch { return x; }   // storage blocked: the game as shipped
}
export const EXPERIMENTS = splitSoon(readExperiments(location.search), location.search, globalThis.localStorage, Math.random, !!navigator.webdriver);

// the options that are on, as a query string to carry across a bench link ("&lights=4")
export const experimentQuery = (x = EXPERIMENTS) => Object.entries(x).filter(([, v]) => v !== null).map(([k, v]) => `&${k}=${v}`).join('');
// the options that are on, as words for a results card ("lights=4 msaa=2"), or "" when none
export const experimentWords = () => experimentQuery().slice(1).replaceAll('&', ' ');
