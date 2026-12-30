// Jelly Run's Cloudflare Worker: the public leaderboard. Everything that isn't /api/* is the
// game's own files, served from the CDN by the assets binding (wrangler.jsonc) before this
// code runs at all.
//
//   GET  /api/scores?tab=champions|all|<jelly>&me=<id>   this season's board (`board`): { season, tab, top: [...], mine: {..., place} | null }
//                              champions: the best row of each jelly type (mine null); all: each player's best row of any
//                              type, top 10; a jelly type: that type's top 10. No tab = all. Ties: the earlier run first
//                              (the same list holds Deep End runs, kept in `deep_board` and read through the `open_board` view; a Deep End row carries its depth)
//                              every row says which world it was made in (`world`, src/score.js WORLD_NAMES), taken from the run's log, never from the post
//   GET  /api/scores?season=N&tab=champions|all   a past season (N below the current one), read-only: its Champions, or the top 3 of All;
//                              any other tab reads as all; mine is null
//   POST /api/scores           { id, run, season, name, body, look, score, level, kills, time, won, build, jelly }
//                              (run: the run log's id; the Worker scores that run itself from its logged acts
//                              (src/score.js actScore over each act's details.score) and the score must match it,
//                              and the run must pass checkRun, else why: 'pending' | 'unverified')
//                              (look: the player's jelly descriptor, carried whole so a
//                              board row can draw the jelly it belongs to)
//                              keeps your row for this season and jelly type only when it beats it: { posted, why? }
//                              (depth: a Deep End run's Depth; its score is the logged score times src/score.js depthBonus, and
//                              every act's log must carry the same Pressures adding up to that Depth (checkRun); it goes on deep_board)
//   POST /api/feedback         { id, text, build, act, won, score, device, from, screen }: a player's beta
//                              feedback from an end screen, kept in the feedback table: { sent, why? }
//                              (read it in the D1 console: SELECT * FROM feedback ORDER BY at DESC)
//   POST /api/runs             { id, rows: [{ run, act, outcome, revision, build, score, time, level, kills, body, treasures,
//                              evolutions, lost, bossLeft, device, details: { jelly, upgrades, … } }] }: up to 8 acts of the
//                              owner's run log (src/run-log.js; the run_summaries table, read in the D1 console): { saved, why? }
//
//   POST /api/visits           { id, build, device, step, open, ready, play, move, first, from, app, last, lastF, upright, load, lang }: one
//                              page load's furthest step (src/visit.js; the visits table), only ever moving forward: { saved, why? }
//   POST /api/errors           { visit, where, msg, stack, build, device, act, phase, ms }: an error a page hit (src/errors.js; the errors
//                              table): its message and up to three stack lines, or where 'page died' when the page before never said goodbye: { saved, why? }
//   POST /api/perf             { build, device, bench }: the phone bench's results (src/bench.js Send), under 8 KB
//   POST /api/cloud            { code }: a player's cloud save (src/cloud-save.js): { save | null, rev }
//                              { remembered: true }: the one this browser's cookie remembers: { code, save, rev } or { save: null }
//                              { code, save, rev }: back it up when rev is the one held: { saved, rev }; else 409 { why: 'stale', save, rev }
//                              (the code is the only key: rows hold its SHA-256, never the code; the last save
//                              replaced stays in prev; the save is never read as proof of anything)
//   POST /api/dev              { pass }: { open } — the dev tools' password, checked against the
//                              DEV_PASSWORD secret (set it with `npx wrangler secret put DEV_PASSWORD`)
//                              { pass, hide: { name, score, on } }: take that player's score off the board (on: false puts it back): { open, changed }
//
// A player is a random id the game keeps in localStorage (leaderboard.js), so anyone can post,
// signed in anywhere or not. Scores come from the player's browser, so they can be faked: this
// caps what's believable and how often one browser or one address can post, which stops casual
// cheating, not a determined one.
import { ACHIEVEMENTS } from '../src/achievements.js';
import { MAX_SCORE, SCORE, SEASON, worldOf, actScore, depthBonus, DEPTH_MAX_BONUS } from '../src/score.js';   // the most a run can score, how an act scores, the Deep End's bonus
import { CAUSES } from '../src/field-perf.js';   // what a long frame can be put down to
import { cleanCode, backs, MAX_SAVE } from '../src/cloud-save.js';   // what a cloud save may hold

const ID = /^[a-z0-9-]{8,48}$/;
const PER_ID_MS = 15000;      // one post per player every 15 s (a run takes minutes)
const PER_IP_MS = 5000;       // and per address every 5 s

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS scores (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, body TEXT, score INTEGER NOT NULL, level INTEGER,
    kills INTEGER, time INTEGER, won INTEGER, build TEXT, at INTEGER NOT NULL, ip TEXT)`,
  'CREATE INDEX IF NOT EXISTS scores_by_score ON scores (score DESC)',
  'CREATE TABLE IF NOT EXISTS posts (key TEXT PRIMARY KEY, at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS player_names (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)',
  'CREATE TABLE IF NOT EXISTS achievement_players (id TEXT PRIMARY KEY, name TEXT NOT NULL, look TEXT)',
  'CREATE TABLE IF NOT EXISTS achievement_unlocks (player_id TEXT NOT NULL, achievement_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (player_id, achievement_id))',
  `CREATE TABLE IF NOT EXISTS runs (at INTEGER NOT NULL, player_id TEXT NOT NULL, run_id TEXT NOT NULL, build TEXT, act INTEGER,
    outcome TEXT, score INTEGER, time INTEGER, level INTEGER, kills INTEGER, body TEXT, treasures TEXT, evolutions TEXT,
    health_lost TEXT, boss_left INTEGER, device TEXT, agent TEXT, ip TEXT)`,
  'CREATE TABLE IF NOT EXISTS feedback (at INTEGER NOT NULL, player_id TEXT NOT NULL, text TEXT NOT NULL, build TEXT, act INTEGER, won INTEGER, score INTEGER, device TEXT, agent TEXT, ip TEXT, from_tag TEXT, screen TEXT)',
  // (`scores` above and `runs`: the old board and the old one-act run log, kept as history; nothing writes them)
  `CREATE TABLE IF NOT EXISTS run_summaries (
    player_id TEXT NOT NULL, run_id TEXT NOT NULL, act INTEGER NOT NULL, at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    revision INTEGER NOT NULL, finalized INTEGER NOT NULL, build TEXT, outcome TEXT, score INTEGER, time INTEGER,
    level INTEGER, kills INTEGER, body TEXT, treasures TEXT, evolutions TEXT, health_lost TEXT, boss_left INTEGER, device TEXT, details TEXT,
    PRIMARY KEY (player_id, run_id, act))`,
  // the phone bench's Send (src/bench.js): a device's results; no player id, one per address every 30 s
  'CREATE TABLE IF NOT EXISTS perf_reports (at INTEGER NOT NULL, build TEXT, device TEXT, ua TEXT, json TEXT NOT NULL)',
  // one row per page load (src/visit.js): how far each visit got before and just after Play; only ever moves forward
  `CREATE TABLE IF NOT EXISTS visits (
    id TEXT PRIMARY KEY, at INTEGER NOT NULL, updated_at INTEGER NOT NULL, build TEXT, device TEXT, ua TEXT, step INTEGER NOT NULL,
    t_open INTEGER, t_ready INTEGER, t_play INTEGER, t_move INTEGER, first INTEGER, from_tag TEXT, app TEXT,
    last_step TEXT, last_f REAL, upright_ms INTEGER, load TEXT, lang TEXT)`,
  // errors a page hit (src/errors.js): the first three different ones of a page load, and a "page died" row when the page before never said goodbye
  `CREATE TABLE IF NOT EXISTS errors (
    at INTEGER NOT NULL, visit TEXT, build TEXT, device TEXT, ua TEXT, act INTEGER, phase TEXT, ms INTEGER, place TEXT, message TEXT, stack TEXT)`,
  'CREATE INDEX IF NOT EXISTS errors_by_build ON errors (build, at)',
  'CREATE INDEX IF NOT EXISTS visits_by_build ON visits (build, device, at)',
  'CREATE INDEX IF NOT EXISTS run_summaries_by_build ON run_summaries (build, act, device, at)',
  // the board: each player's best run per season and jelly type (`scores` is the old one-list board, no longer read or written)
  // acts: the act the run reached (1-4); clean: acts cleared taking no damage; world: src/score.js WORLD_NAMES (null: the apartment)
  `CREATE TABLE IF NOT EXISTS board (season INTEGER NOT NULL, id TEXT NOT NULL, jelly TEXT NOT NULL, name TEXT NOT NULL, body TEXT, look TEXT,
    score INTEGER NOT NULL, level INTEGER, kills INTEGER, time INTEGER, won INTEGER, acts INTEGER, clean INTEGER, build TEXT, at INTEGER NOT NULL, ip TEXT, world TEXT,
    PRIMARY KEY (season, id, jelly))`,
  'CREATE INDEX IF NOT EXISTS board_by_score ON board (season, jelly, score DESC)',
  'CREATE INDEX IF NOT EXISTS board_by_player ON board (id, at)',   // renames, and achievement portraits' latest look
  // the Deep End's board: the same shape, plus the run's Depth and Pressures ({ id: rank } as JSON)
  `CREATE TABLE IF NOT EXISTS deep_board (season INTEGER NOT NULL, id TEXT NOT NULL, jelly TEXT NOT NULL, name TEXT NOT NULL, body TEXT, look TEXT,
    score INTEGER NOT NULL, level INTEGER, kills INTEGER, time INTEGER, won INTEGER, acts INTEGER, clean INTEGER, build TEXT, at INTEGER NOT NULL, ip TEXT,
    depth INTEGER NOT NULL, pressures TEXT, world TEXT, PRIMARY KEY (season, id, jelly))`,
  'CREATE INDEX IF NOT EXISTS deep_board_by_score ON deep_board (season, jelly, score DESC)',
  // scores the owner took off the board (hideScore): the row stays where it is and only the view leaves it out, so it can be shown again
  'CREATE TABLE IF NOT EXISTS hidden_scores (season INTEGER NOT NULL, id TEXT NOT NULL, jelly TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (season, id, jelly, score))',
  'CREATE TABLE IF NOT EXISTS cloud_saves (slot TEXT PRIMARY KEY, rev INTEGER NOT NULL, save TEXT NOT NULL, prev TEXT, player_id TEXT, at INTEGER NOT NULL)',
];
// What the leaderboard reads: both tables as one, each player's best run per season and jelly type, whichever world it was made in
// (a Deep End row carries its depth, a plain one has none). Made after the `world` columns, which older databases gain below.
// A score the owner has hidden (Dev tools, Hide a score) is left out. (`all_board` and `world_board`, the views before this
// one, stay in the live database for a Worker from before it.)
const HIDDEN = (t) => `EXISTS (SELECT 1 FROM hidden_scores h WHERE h.season = ${t}.season AND h.id = ${t}.id AND h.jelly = ${t}.jelly AND h.score = ${t}.score)`;
const BOARD_VIEW = `CREATE VIEW IF NOT EXISTS open_board AS SELECT season, id, name, body, look, jelly, score, level, kills, time, won, acts, clean, at, depth, COALESCE(world, 'apartment') AS world
    FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY season, id, jelly ORDER BY score DESC, at ASC) AS n
      FROM (SELECT season, id, name, body, look, jelly, score, level, kills, time, won, acts, clean, at, NULL AS depth, world FROM board
            UNION ALL SELECT season, id, name, body, look, jelly, score, level, kills, time, won, acts, clean, at, depth, world FROM deep_board) AS r
      WHERE NOT ${HIDDEN('r')}) WHERE n = 1`;
let ready = null;
const setUp = (db) => (ready ||= (async () => {
  await db.batch(SCHEMA.map((s) => db.prepare(s)));
  const players = await db.prepare('PRAGMA table_info(achievement_players)').all();
  if (!players.results.some(c => c.name === 'look')) {
    try { await db.prepare('ALTER TABLE achievement_players ADD COLUMN look TEXT').run(); }
    catch (e) { if (!/duplicate column/i.test(String(e))) throw e; }
  }
  const columns = await db.prepare('PRAGMA table_info(run_summaries)').all();
  if (!columns.results.some(c => c.name === 'details')) {
    try { await db.prepare('ALTER TABLE run_summaries ADD COLUMN details TEXT').run(); }
    catch (e) { if (!/duplicate column/i.test(String(e))) throw e; }   // another cold Worker may have added it first
  }
  const visitColumns = await db.prepare('PRAGMA table_info(visits)').all();
  if (!visitColumns.results.some(c => c.name === 'lang')) {
    try { await db.prepare('ALTER TABLE visits ADD COLUMN lang TEXT').run(); }
    catch (e) { if (!/duplicate column/i.test(String(e))) throw e; }
  }
  const fb = await db.prepare('PRAGMA table_info(feedback)').all();
  for (const col of ['from_tag', 'screen']) if (!fb.results.some(c => c.name === col)) {
    try { await db.prepare(`ALTER TABLE feedback ADD COLUMN ${col} TEXT`).run(); }
    catch (e) { if (!/duplicate column/i.test(String(e))) throw e; }
  }
  for (const table of ['board', 'deep_board']) if (!(await db.prepare(`PRAGMA table_info(${table})`).all()).results.some(c => c.name === 'world')) {
    try { await db.prepare(`ALTER TABLE ${table} ADD COLUMN world TEXT`).run(); }
    catch (e) { if (!/duplicate column/i.test(String(e))) throw e; }
  }
  await db.prepare(BOARD_VIEW).run();
  await migrateNames(db);
  await rekeyNames(db);
  // rate-limit stamps older than a day (every wait is 30 s or less): the table stays small
  await db.prepare('DELETE FROM posts WHERE at < ?').bind(Date.now() - 86400000).run();
})().catch((e) => { ready = null; throw e; }));

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

// a name as the board shows it: printable, trimmed, at most 20 characters; nothing invisible, but for the joiners inside an emoji
const cleanName = (s) => String(s ?? '').normalize('NFKC').replace(/[\u0000-\u001f\u007f<>]/g, '')
  .replace(/(?![\u200d\ufe0f])\p{Default_Ignorable_Code_Point}/gu, '').replace(/(?<![\p{Extended_Pictographic}\p{Emoji_Modifier}]\ufe0f?)[\u200d\ufe0f]/gu, '')
  .replace(/[\s\u2800]+/g, ' ').trim().slice(0, 20).trim() || 'Guest';

// Two names that look the same are the same name: one key for letters drawn alike in either case
// shortcut: the Cyrillic and Greek letters that pass for Latin ones, and 0 / 1 / I / l; add others if they turn up on the board
const [FROM, TO] = ['авеѕіјкмнорстухүһԁԛԝӏ' + 'αβεζηικμνορτυχ' + 'ıɡɑ' + '01i|', 'abesijkmhopctyxyhdqwl' + 'abezhikmnoptyx' + 'iga' + 'olll'].map((s) => [...s]);
const ALIKE = new Map(FROM.map((c, i) => [c, TO[i] === 'i' ? 'l' : TO[i]]));
export const nameKey = name => [...cleanName(name).toLowerCase().replace(/\p{Default_Ignorable_Code_Point}/gu, '')].map((c) => ALIKE.get(c) ?? c).join('');
const claimName = (db, id, name, at) => db.prepare(`INSERT INTO player_names (id, name, name_key, at) VALUES (?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET name = excluded.name, name_key = excluded.name_key,
    at = CASE WHEN player_names.name_key = excluded.name_key THEN player_names.at ELSE excluded.at END`)
  .bind(id, cleanName(name), nameKey(name), at);
// A player who leaves the name empty (the client sends Guest): the name they already have, else
// the first free Guest, Guest 2, Guest 3… ('Guest' is one player's name, so a shared default clashed)
async function nameFor(db, id, asked) {
  const name = cleanName(asked);
  if (nameKey(name) !== 'guest') return name;
  const had = await db.prepare('SELECT name FROM player_names WHERE id = ?').bind(id).first();
  if (had) return had.name;
  const used = new Set((await db.prepare("SELECT name_key FROM player_names WHERE name_key LIKE 'guest%'").all()).results.map(r => r.name_key));
  let n = 1;
  while (used.has(nameKey(n === 1 ? 'Guest' : 'Guest ' + n))) n++;
  return n === 1 ? 'Guest' : 'Guest ' + n;
}
const nameConflict = e => /UNIQUE constraint failed: player_names.name_key/i.test(String(e));
const syncName = (db, id, name) => [
  db.prepare('UPDATE board SET name = ? WHERE id = ?').bind(cleanName(name), id),
  db.prepare('UPDATE deep_board SET name = ? WHERE id = ?').bind(cleanName(name), id),
  db.prepare('UPDATE achievement_players SET name = ? WHERE id = ?').bind(cleanName(name), id),
];

// Historical first-use dates were not retained: the earliest saved score wins.
async function migrateNames(db) {
  if (await db.prepare("SELECT name FROM migrations WHERE name = 'player-names'").first()) return;
  const rows = await db.prepare(`SELECT id, name, at FROM scores UNION ALL
    SELECT p.id, p.name, MIN(u.at) AS at FROM achievement_players p
    JOIN achievement_unlocks u ON u.player_id = p.id WHERE p.id NOT IN (SELECT id FROM scores)
    GROUP BY p.id ORDER BY at, id`).all();
  const used = new Set(), reserved = new Set(rows.results.map(r => nameKey(r.name)));
  const updates = [];
  for (const row of rows.results) {
    let name = cleanName(row.name), n = 2;
    if (used.has(nameKey(name))) {
      const base = name;
      do { const suffix = ' ' + n++; name = base.slice(0, 20 - suffix.length).trim() + suffix; }
      while (used.has(nameKey(name)) || reserved.has(nameKey(name)));
    }
    used.add(nameKey(name));
    // Guard simultaneous cold starts against overwriting a completed migration.
    updates.push(db.prepare(`INSERT OR IGNORE INTO player_names (id, name, name_key, at)
      SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE name = 'player-names')`).bind(row.id, name, nameKey(name), row.at));
    for (const table of ['scores', 'achievement_players']) updates.push(db.prepare(`UPDATE ${table} SET name = (SELECT name FROM player_names WHERE id = ?)
      WHERE id = ? AND NOT EXISTS (SELECT 1 FROM migrations WHERE name = 'player-names')`).bind(row.id, row.id));
  }
  updates.push(db.prepare("INSERT OR IGNORE INTO migrations (name) VALUES ('player-names')"));
  await db.batch(updates);
}

// Names claimed before nameKey told lookalikes apart get their new key; of two that now share one, the later keeps its old key.
// Every cold start looks (one small read), since an older Worker still serving during a deploy can write an old key.
async function rekeyNames(db) {
  const old = (await db.prepare('SELECT id, name, name_key FROM player_names ORDER BY at, id').all()).results.filter((r) => nameKey(r.name) !== r.name_key);
  if (old.length) await db.batch(old.map((r) => db.prepare('UPDATE OR IGNORE player_names SET name_key = ? WHERE id = ? AND name = ?').bind(nameKey(r.name), r.id, r.name)));
}

// a look as the board carries it: only the descriptor's own keys (character.js
// DEFAULT_LOOK), short string values and finite numbers, stored as JSON text
const LOOK_KEYS = ['name', 'body', 'finish', 'color', 'accent', 'pattern', 'arms', 'tentacles', 'eyes', 'eyeColor', 'mouth', 'top', 'topColor', 'size'];
const cleanLook = (l) => {
  if (!l || typeof l !== 'object') return null;
  const out = {};
  for (const k of LOOK_KEYS) {
    const v = l[k];
    if (typeof v === 'string') out[k] = v.slice(0, 24);
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return Object.keys(out).length ? JSON.stringify(out) : null;
};
const int = (v, lo, hi) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : lo);

// addresses are kept only as a salted hash, for the rate limit
async function hashIp(ip, salt) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${ip}`));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const ROW = 'id, name, body, look, jelly, score, level, kills, time, won, acts, clean, at, depth, world';   // depth: a Deep End row's Depth (null for a plain one)
const withLook = (r) => {
  if (!r) return r;
  let look = null;
  try { look = r.look ? JSON.parse(r.look) : null; } catch {}
  return { ...r, look };
};
const shape = r => { if (!r) return r; const o = { ...withLook(r), won: !!r.won }; if (o.depth == null) delete o.depth; return o; };   // a plain row carries no depth

// This season's board for one tab (see the top of this file). `best` keeps one row per `per` (player or jelly type):
// its highest score, the earlier run on a tie. A place is how many rows beat yours, plus one.
const TABS = ['champions', 'all'];
const best = (per) => `SELECT ${ROW} FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY ${per} ORDER BY score DESC, at ASC) AS n
  FROM open_board WHERE season = ?) WHERE n = 1`;
const placed = (rows) => `SELECT r.*, (SELECT COUNT(*) FROM (${rows}) b WHERE b.score > r.score OR (b.score = r.score AND b.at < r.at)) + 1 AS place
  FROM (${rows}) r WHERE r.id = ?`;
export const tabOf = (v) => TABS.includes(v) ? v : v ? jellyOf(v) : 'all';
// A past season (1 to SEASON - 1) is read-only: Champions, or the top 3 of All (task: docs/agents/seasons.md)
export const seasonOf = (v, now = SEASON) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n < now ? n : now; };
export async function top(db, me, tab = 'all', season = SEASON, now = SEASON) {
  me = me && ID.test(me) ? me : '';
  const past = season !== now;
  if (past && tab !== 'champions') tab = 'all';
  const rows = tab === 'champions' ? best('jelly') : tab === 'all' ? best('id') : `SELECT ${ROW} FROM open_board WHERE season = ? AND jelly = ?`;
  const args = tab === 'champions' || tab === 'all' ? [season] : [season, tab];
  const [list, mine] = await db.batch([
    db.prepare(`${rows} ORDER BY score DESC, at ASC LIMIT ${tab === 'champions' ? 16 : past ? 3 : 10}`).bind(...args),
    db.prepare(tab === 'champions' || past ? 'SELECT 1 WHERE 0' : placed(rows)).bind(...(tab === 'champions' || past ? [] : [...args, ...args, me])),
  ]);
  // only your own id comes back: an id is all it takes to post as that player
  return { season, tab, top: list.results.map((r) => shape({ ...r, id: r.id === me ? r.id : undefined })), mine: shape(mine.results[0]) || null };
}

// What a real run can't do, from the run log (run_summaries). Generous: the best real runs so far
// (Nov 2026) reached levels 14 / 17 / 20 / 20 by the end of acts 1-4 and took 260 s+ to clear acts 1-3.
// Act 4 now has a 3 minute night in the living room before its arena, so more levels come in it.
const LEVEL_CAP = [0, 18, 24, 28, 32];   // highest believable level at the end of each act
// the run's jelly type (content/jellies.kdl); a client from before jelly types sends none: Normal
export const jellyOf = (v) => String(v ?? '').replace(/[^a-z]/g, '').slice(0, 16) || 'normal';
const MIN_ACT_TIME = 250;                // seconds: acts 1-3 hold the boss back for 260 s
const MIN_NIGHT_4 = 170;                 // seconds: act 4's stage door opens after its 180 s night, so its arena is reached no sooner
const MAX_COPIES = 5;                    // no treasure stacks past 5 (content/treasures.kdl)
// content/jellies.kdl's jelly types (tests check these match)
export const JELLIES = ['normal', 'fire', 'lightning', 'ice', 'poison', 'wind', 'glitter', 'summoner', 'prism', 'plunder', 'tentacle'];
// A run can't have been played for longer than the server saw it last, from its first act's first row (`at`) to its last act's
// newest (`updated_at`). The slack is for that first row: the game holds it back 30 s (src/run-log.js START_HOLD), and a lost signal just then
// delays it up to 100 s.
const CLOCK_SLACK = 120;                 // seconds: the real runs of Nov 19 to Dec 30 2026 were at most 25 s over
const MAX_UPGRADES = 4;                  // a jelly type's Attack upgrades: one at the start of a run (#360), then one after each of acts 1-3's bosses
const MIN_BOSS_SECONDS = 5;              // no boss falls faster than this (the quickest real fights, by Dec 30 2026: 7.4 s in act 1, 9.2 s in act 3)
// content/waves.kdl `spawning rate … grow=…`: bugs a second from the waves (tests check these match). Bugs out in an
// act can't pass BUGS_OUT_ROOM times the waves over the whole act's time: Nests, splits, Elite summons and
// more-bugs Treasures all fit inside (the most kills ever logged in one act, Nov 2026: 654 in 550 s; this allows about 4,740)
export const WAVES = { rate: 0.22, grow: 0.0022 };
const BUGS_OUT_ROOM = 10, BUGS_OUT_FLOOR = 200;
const bugsOutCap = (t) => BUGS_OUT_FLOOR + BUGS_OUT_ROOM * (WAVES.rate * t + WAVES.grow * t * t / 2);
const won = (a) => a.outcome === 'next-act' || a.outcome === 'won';
const detailsOf = (a) => { try { return JSON.parse(a.details || '{}') || {}; } catch { return {}; } };
// one logged act's score facts (src/score.js), or null when they're missing or impossible
function actFacts(a) {
  const d = detailsOf(a), f = d.score, elites = d.elitesBeaten ?? 0;
  const within = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;   // a number (null >= 0 is true in JS)
  if (d.season !== SEASON || !f || typeof f !== 'object') return null;
  if (!within(f.bugsOut, 0, bugsOutCap(a.time)) || !within(f.bugsCleared, 0, f.bugsOut)) return null;
  if (!within(f.damageTaken, 0, Infinity) || !within(f.nightShare, 0, 1) || !within(f.bossShare, 0, 1) || !within(elites, 0, SCORE.elites)) return null;
  if (f.bossSeconds != null && !within(f.bossSeconds, 0, a.time + 1)) return null;   // the fight is part of the act's time (rounded)
  const world = worldOf(d.world);
  if (!world) return null;
  if (won(a) && !within(f.bossSeconds, MIN_BOSS_SECONDS, Infinity)) return null;
  return { ...f, elites, won: won(a), act: a.act, world };
}
// What the board shows of a run the Worker has checked: its score from the log, the act it reached, and
// how many acts it cleared taking no damage, and its world
export const runFacts = (acts) => {
  const facts = acts.map(actFacts);
  return { score: facts.reduce((n, f) => n + actScore(f), 0), acts: acts.at(-1).act, clean: facts.filter((f) => f.won && f.damageTaken === 0).length, world: worldOf(detailsOf(acts[0]).world) };
};
// content/pressures.kdl: each Pressure's rank costs in Depth (tests check these match), for checking a Deep run's Depth
export const PRESSURES = { hardBacks: [1, 1, 1, 1], soreSpots: [1, 1, 1, 1], quickLegs: [2, 2], brushOff: [2, 2], leanPickings: [2, 2], thinSkin: [1, 1, 1],
  noTakeBacks: [1], shortHand: [2], rottenLuck: [1, 1], toughFurniture: [1, 1], bigFinish: [1, 1], badNight: [1, 1, 1, 1] };
// the Depth a set of Pressures ({ id: rank }) adds up to, or null if any is unknown or past its top rank
export const depthOfSet = (set) => {
  let n = 0;
  for (const [id, rank] of Object.entries(set || {})) {
    const costs = Object.hasOwn(PRESSURES, id) ? PRESSURES[id] : null;
    if (!costs || !Number.isInteger(rank) || rank < 1 || rank > costs.length) return null;
    n += costs.slice(0, rank).reduce((a, b) => a + b, 0);
  }
  return n;
};
// the bonuses a Deep run's score may carry: today's, or (until every open copy of the game updates) the one before
// Dec 24 2026 that stopped growing at Depth 20. It is never more than today's, so it lets no score in that couldn't be earned.
const OLD_PAID_TO = 20;
const paysAt = (depth) => [depthBonus(depth), depthBonus(Math.min(depth, OLD_PAID_TO))];
const sameSet = (a, b) => JSON.stringify(Object.entries(a || {}).sort()) === JSON.stringify(Object.entries(b || {}).sort());
// null when the run backs the score; 'pending' while its last act hasn't been logged yet; else 'unverified'
// depth: a Deep End run's Depth (0: the plain game). Its acts log the score before the bonus; the posted score is that times the bonus.
export function checkRun(acts, score, jelly = 'normal', season = SEASON, depth = 0) {
  const last = acts.at(-1);
  if (!last || !last.finalized || last.outcome === 'next-act') return 'pending';
  // logged acts follow on from each other (an older build's or a lost upload's first acts may be missing)
  if (acts.some((a, i) => a.act !== acts[0].act + i || !a.finalized || (a !== last && a.outcome !== 'next-act'))) return 'unverified';
  if (!Number.isInteger(depth) || depth < 0 || !(depth ? paysAt(depth).some((k) => Math.round(last.score * k) === score) : last.score === score)) return 'unverified';
  // this season's run, logged from act 1, each act's facts believable, and its score is what they add up to
  if (season !== SEASON || acts[0].act !== 1 || acts.some((a) => !actFacts(a)) || runFacts(acts).score !== last.score) return 'unverified';
  if (!((last.updated_at - acts[0].at) / 1000 + CLOCK_SLACK >= acts.reduce((n, a) => n + a.time, 0))) return 'unverified';
  if (!JELLIES.includes(jellyOf(jelly))) return 'unverified';
  const { pressures: set, world } = detailsOf(acts[0]);
  if (!worldOf(world)) return 'unverified';
  for (const a of acts) {
    const d = detailsOf(a);
    if (d.world !== world) return 'unverified';   // one world the whole run
    if (d.easy) return 'unverified';   // an Easy run's score is never posted (src/easy.js)
    if (jellyOf(d.jelly) !== jellyOf(jelly)) return 'unverified';   // one jelly type the whole run
    // the Deep End: the same Pressures every act, adding up to the Depth posted (a Depth 0 run logs none)
    if ((d.depth ?? 0) !== depth || !sameSet(d.pressures, set) || depthOfSet(d.pressures) !== depth) return 'unverified';
    if (a.level > (LEVEL_CAP[a.act] ?? 0)) return 'unverified';
    if (a !== last && a.act < 4 && a.time < MIN_ACT_TIME) return 'unverified';
    if (a.act === 4 && (a.outcome === 'won' || a.boss_left != null) && a.time < MIN_NIGHT_4) return 'unverified';   // won or fought the Encore: through the night first
    let held = [];
    try { held = JSON.parse(a.treasures || '[]'); } catch {}
    if (held.some((t) => !(t?.[1] <= MAX_COPIES))) return 'unverified';
    if (Array.isArray(d.upgrades) && d.upgrades.length > MAX_UPGRADES) return 'unverified';
  }
  if (acts.some((a, i) => i && a.score < acts[i - 1].score)) return 'unverified';
  return null;
}

const changes = (r) => r?.meta?.changes ?? r?.changes ?? 0;
// A rate limit in one statement, so requests sent at the same moment can't all pass: true when `key` last passed `wait` ms ago or more
const take = async (db, key, now, wait) => changes(await db.prepare('INSERT INTO posts (key, at) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET at = excluded.at WHERE posts.at <= ?')
  .bind(key, now, now - wait).run()) > 0;

// The dev tools' password lives in the Worker's DEV_PASSWORD secret, never in the game's files
async function devUnlock(request, env) {
  let b;
  try { b = await request.json(); } catch { return json({ open: false }, 400); }
  const now = Date.now(), db = env.DB;
  const ip = await hashIp(request.headers.get('cf-connecting-ip') || 'unknown', env.IP_SALT || 'jelly-fight');
  if (!await take(db, 'dev:ip:' + ip, now, DEV_TRY_MS)) return json({ open: false, why: 'slow' }, 429);
  const want = typeof env.DEV_PASSWORD === 'string' ? env.DEV_PASSWORD.trim() : '', pass = typeof b?.pass === 'string' ? b.pass.trim() : '';
  if (!want) return json({ open: false, why: 'unset' });   // the Worker can't see a DEV_PASSWORD: say so instead of "wrong"
  const open = await same(pass, want);
  return json(open && b.hide ? { open, changed: await hideScore(db, b.hide, now) } : { open });
}
// Takes one player's score off the board, or (on: false) puts it back: how many rows that changed. Another run of theirs still posts,
// and takes the hidden row's place for good.
async function hideScore(db, { name, score, on }, now) {
  const who = await db.prepare('SELECT id FROM player_names WHERE name_key = ?').bind(nameKey(name)).first(), n = int(score, 0, 1e6);
  if (!who) return 0;
  return changes(await (on === false ? db.prepare(`DELETE FROM hidden_scores WHERE id = ? AND score = ? AND EXISTS (SELECT 1 FROM (SELECT season, id, jelly, score FROM board UNION SELECT season, id, jelly, score FROM deep_board) b
        WHERE b.season = hidden_scores.season AND b.id = hidden_scores.id AND b.jelly = hidden_scores.jelly AND b.score = hidden_scores.score)`).bind(who.id, n)
    : db.prepare(`INSERT INTO hidden_scores (season, id, jelly, score, at) SELECT season, id, jelly, score, ? FROM (SELECT season, id, jelly, score FROM board UNION SELECT season, id, jelly, score FROM deep_board)
        WHERE id = ? AND score = ? ON CONFLICT DO UPDATE SET at = excluded.at`).bind(now, who.id, n)).run());
}
const DEV_TRY_MS = 3000;   // one password try per address every 3 s
async function same(a, b) {   // compares digests, so the time taken says nothing about the password
  const h = async (v) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  return x.every((v, i) => v === y[i]);
}

async function post(request, env) {
  let b;
  try { b = await request.json(); } catch { return json({ posted: false, why: 'bad' }, 400); }
  if (!ID.test(b?.id || '')) return json({ posted: false, why: 'bad' }, 400);
  if (!ID.test(b.run || '')) return json({ posted: false, why: 'unverified' }, 422);
  const depth = int(b.depth, 0, 99), table = depth ? 'deep_board' : 'board';   // a Deep End run is kept in its own table; the leaderboard reads both (open_board)
  const score = int(b.score, 0, depth ? Math.round(MAX_SCORE * DEPTH_MAX_BONUS) : MAX_SCORE);
  const now = Date.now();
  const ip = await hashIp(request.headers.get('cf-connecting-ip') || 'unknown', env.IP_SALT || 'jelly-fight');
  const db = env.DB;
  // rate limits: one row per player and per address, holding when they last posted
  const recent = await db.prepare('SELECT key, at FROM posts WHERE key IN (?, ?)').bind('id:' + b.id, 'ip:' + ip).all();
  for (const r of recent.results) {
    if (r.key.startsWith('id:') && now - r.at < PER_ID_MS) return json({ posted: false, why: 'slow' }, 429);
    if (r.key.startsWith('ip:') && now - r.at < PER_IP_MS) return json({ posted: false, why: 'slow' }, 429);
  }
  // the score must be the end of a run this player logged act by act, and that run must look playable
  const acts = (await db.prepare('SELECT act, at, updated_at, outcome, finalized, score, time, level, kills, body, treasures, details, boss_left FROM run_summaries WHERE player_id = ? AND run_id = ? ORDER BY act')
    .bind(b.id, b.run).all()).results;
  const check = checkRun(acts, score, b.jelly, b.season ?? null, depth);
  if (check) return json({ posted: false, why: check }, check === 'pending' ? 409 : 422);
  const jelly = jellyOf(b.jelly), run = runFacts(acts), last = acts.at(-1);   // what the row says of the run comes from its log, not the post
  const was = await db.prepare(`SELECT score FROM open_board WHERE season = ? AND id = ? AND jelly = ?`).bind(SEASON, b.id, jelly).first();
  if (await db.prepare('SELECT 1 FROM hidden_scores WHERE season = ? AND id = ? AND jelly = ? AND score = ?').bind(SEASON, b.id, jelly, score).first()) return json({ posted: false, why: 'unverified' }, 422);
  const stamp = db.prepare('INSERT INTO posts (key, at) VALUES (?, ?), (?, ?) ON CONFLICT(key) DO UPDATE SET at = excluded.at')
    .bind('id:' + b.id, now, 'ip:' + ip, now);
  if (was && was.score >= score) { await stamp.run(); return json({ posted: false, why: 'lower' }); }
  const name = await nameFor(db, b.id, b.name);
  try { await db.batch([
    claimName(db, b.id, name, now),
    db.prepare(`INSERT INTO ${table} (season, id, jelly, name, body, look, score, level, kills, time, won, acts, clean, build, at, ip, world${depth ? ', depth, pressures' : ''})
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?${depth ? ', ?, ?' : ''})
                ON CONFLICT(season, id, jelly) DO UPDATE SET name = excluded.name, body = excluded.body, look = excluded.look, score = excluded.score,
                  level = excluded.level, kills = excluded.kills, time = excluded.time, won = excluded.won, acts = excluded.acts, clean = excluded.clean,
                  build = excluded.build, at = excluded.at, ip = excluded.ip, world = excluded.world${depth ? ', depth = excluded.depth, pressures = excluded.pressures' : ''}
                WHERE excluded.score > ${table}.score OR ${HIDDEN(table)}`)
      .bind(SEASON, b.id, jelly, name, last.body || 'nettle', cleanLook(b.look), score, last.level,
        last.kills, last.time, last.outcome === 'won' ? 1 : 0, run.acts, run.clean, String(b.build || '').slice(0, 12), now, ip, run.world,
        ...(depth ? [depth, JSON.stringify(detailsOf(acts[0]).pressures)] : [])),
    ...syncName(db, b.id, name),
    stamp,
  ]); } catch (e) { if (nameConflict(e)) return json({ posted: false, why: 'taken' }, 409); throw e; }
  return json({ posted: true });
}

// Only identity changes: score, look and ranking timestamps remain intact.
async function rename(request, env) {
  let b;
  try { b = await request.json(); } catch { return json({ renamed: false, why: 'bad' }, 400); }
  if (!ID.test(b?.id || '') || typeof b.name !== 'string' || !b.name.trim()) return json({ renamed: false, why: 'bad' }, 400);
  const db = env.DB, now = Date.now(), name = cleanName(b.name);
  if (!(await db.prepare('SELECT id FROM player_names WHERE id = ?').bind(b.id).first())) return json({ renamed: false, why: 'missing' }, 404);
  const key = 'rename:' + b.id;
  const recent = await db.prepare('SELECT at FROM posts WHERE key = ?').bind(key).first();
  if (recent && now - recent.at < PER_ID_MS) return json({ renamed: false, why: 'slow' }, 429);
  try { await db.batch([
    claimName(db, b.id, name, now), ...syncName(db, b.id, name),
    db.prepare('INSERT INTO posts (key, at) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET at = excluded.at').bind(key, now),
  ]); } catch (e) { if (nameConflict(e)) return json({ renamed: false, why: 'taken' }, 409); throw e; }
  return json({ renamed: true, name });
}

async function achievementTop(db, me) {
  // a player who shared no look yet shows the one from their latest board run
  const latest = (col) => `(SELECT ${col} FROM board b WHERE b.id = p.id ORDER BY b.at DESC LIMIT 1)`;
  const ranked = `SELECT p.id, p.name, COALESCE(p.look, ${latest('look')}) AS look, ${latest('body')} AS body, COUNT(*) AS count, MAX(u.at) AS at
    FROM achievement_players p JOIN achievement_unlocks u ON u.player_id = p.id GROUP BY p.id, p.name`;
  const [list, mine] = await db.batch([
    db.prepare(`${ranked} ORDER BY count DESC, at ASC, p.id ASC LIMIT 5`),
    db.prepare(`SELECT * FROM (${ranked}) WHERE id = ?`).bind(ID.test(me || '') ? me : ''),
  ]);
  return { top: list.results.map(r => withLook({ ...r, id: r.id === me ? r.id : undefined })), mine: withLook(mine.results[0]) || null };
}

async function postAchievements(request, env) {
  let b;
  try { b = await request.json(); } catch { return json({ posted: false, why: 'bad' }, 400); }
  const allowed = new Set(ACHIEVEMENTS.map(a => a.id));
  if (!ID.test(b?.id || '') || !Array.isArray(b.achievements) || !b.achievements.length || b.achievements.length > allowed.size
    || b.achievements.some(id => typeof id !== 'string' || !allowed.has(id))) return json({ posted: false, why: 'bad' }, 400);
  const ids = [...new Set(b.achievements)], now = Date.now(), db = env.DB;
  const ip = await hashIp(request.headers.get('cf-connecting-ip') || 'unknown', env.IP_SALT || 'jelly-fight');
  const keys = ['achievements:id:' + b.id, 'achievements:ip:' + ip];
  const recent = await db.prepare('SELECT key, at FROM posts WHERE key IN (?, ?)').bind(...keys).all();
  if (recent.results.some(r => now - r.at < (r.key === keys[0] ? PER_ID_MS : PER_IP_MS))) return json({ posted: false, why: 'slow' }, 429);
  // Achievements (and the name they claim) are for players: someone with a finished act in the run log that the server's own clock saw take a minute
  if (!(await db.prepare('SELECT 1 FROM run_summaries WHERE player_id = ? AND finalized = 1 AND updated_at - at >= 60000 LIMIT 1').bind(b.id).first())) return json({ posted: false, why: 'unplayed' }, 422);
  const name = await nameFor(db, b.id, b.name);
  try { await db.batch([
    claimName(db, b.id, name, now),
    db.prepare(`INSERT INTO achievement_players (id, name, look) VALUES (?, (SELECT name FROM player_names WHERE id = ?), ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, look = COALESCE(excluded.look, achievement_players.look)`).bind(b.id, b.id, cleanLook(b.look)),
    ...syncName(db, b.id, name),
    ...ids.map(id => db.prepare('INSERT OR IGNORE INTO achievement_unlocks (player_id, achievement_id, at) VALUES (?, ?, ?)').bind(b.id, id, now)),
    db.prepare('INSERT INTO posts (key, at) VALUES (?, ?), (?, ?) ON CONFLICT(key) DO UPDATE SET at = excluded.at').bind(keys[0], now, keys[1], now),
  ]); } catch (e) { if (nameConflict(e)) return json({ posted: false, why: 'taken' }, 409); throw e; }
  return json({ posted: true, ...(await achievementTop(db, b.id)) });
}

// Beta feedback (the end screens' bubble, run.js showFeedback): plain text up to 1000 characters,
// line breaks kept, one send per player every 30 s and per address every 10 s
const FEEDBACK_MAX = 1000, FEEDBACK_ID_MS = 30000, FEEDBACK_IP_MS = 10000;
async function postFeedback(request, env) {
  let b;
  try { b = await request.json(); } catch { return json({ sent: false, why: 'bad' }, 400); }
  const text = String(b?.text ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, FEEDBACK_MAX);
  if (!ID.test(b?.id || '') || !text) return json({ sent: false, why: 'bad' }, 400);
  const now = Date.now(), db = env.DB;
  const ip = await hashIp(request.headers.get('cf-connecting-ip') || 'unknown', env.IP_SALT || 'jelly-fight');
  const keys = ['feedback:id:' + b.id, 'feedback:ip:' + ip];
  const recent = await db.prepare('SELECT key, at FROM posts WHERE key IN (?, ?)').bind(...keys).all();
  if (recent.results.some(r => now - r.at < (r.key === keys[0] ? FEEDBACK_ID_MS : FEEDBACK_IP_MS))) return json({ sent: false, why: 'slow' }, 429);
  await db.batch([
    db.prepare('INSERT INTO feedback (at, player_id, text, build, act, won, score, device, agent, ip, from_tag, screen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(now, b.id, text, String(b.build || '').slice(0, 12), int(b.act, 0, 9), b.won ? 1 : 0, int(b.score, 0, MAX_SCORE),
        b.device === 'phone' ? 'phone' : 'desktop', (request.headers.get('user-agent') || '').slice(0, 200), ip,
        String(b.from ?? '').replace(/[^a-z0-9_-]/gi, '').slice(0, 32) || null, ['end', 'pause', 'title'].includes(b.screen) ? b.screen : null),
    db.prepare('INSERT INTO posts (key, at) VALUES (?, ?), (?, ?) ON CONFLICT(key) DO UPDATE SET at = excluded.at').bind(keys[0], now, keys[1], now),
  ]);
  return json({ sent: true });
}

const PERF_IP_MS = 30000, PERF_MAX = 8192;
// Cloud saves: a row per restore code (its hash), written only with the revision last read, so a
// device that hasn't merged the newest backup can't replace it. Reads are limited per address (codes
// hold 80 random bits; at one guess per address every 2 s none is found), writes per code, and new codes per address.
const CLOUD_READ_MS = 2000, CLOUD_WRITE_MS = 5000, CLOUD_NEW_MS = 60000, CLOUD_KEYS = 300;
const slotOf = async (code) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('jelly-run-cloud:' + code)))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');
const cleanSave = (save) => {
  if (!save || typeof save !== 'object' || Array.isArray(save)) return null;
  const out = {};
  for (const [k, v] of Object.entries(save)) if (backs(k) && typeof v === 'string') out[k] = v;
  const n = Object.keys(out).length;
  return n && n <= CLOUD_KEYS && JSON.stringify(out).length <= MAX_SAVE ? out : null;
};
// The browser remembers its restore code in a cookie only the server reads, so a wipe of what scripts can write
// (Safari deletes it after 7 days without a visit; a cookie the server sets is not capped) leaves a way back:
// a read with no code ({ remembered: true }) answers from the cookie. The cookie never moves to a different code
// while it names one that holds a backup, unless the player chose the new one (`typed`: a code typed in Restore,
// a Move progress code, Undo last code); a device that read with another code gets the remembered backup instead.
const COOKIE = 'jr_cloud', COOKIE_DAYS = 400;
const cookieCode = (request) => cleanCode((request.headers.get('cookie') || '').match(/(?:^|;\s*)jr_cloud=([^;]*)/)?.[1]);
const remember = (res, code) => {
  res.headers.append('set-cookie', `${COOKIE}=${code}; Max-Age=${COOKIE_DAYS * 86400}; Path=/api/cloud; HttpOnly; Secure; SameSite=Lax`);
  return res;
};
async function cloud(request, env) {
  let b;
  try { b = await request.json(); } catch { return json({ why: 'bad' }, 400); }
  const kept = cookieCode(request), asked = b?.remembered === true;
  const code = asked ? kept : cleanCode(b?.code);
  if (!code && !asked) return json({ why: 'bad' }, 400);
  const db = env.DB, now = Date.now();
  const held = async (c) => {
    const row = await db.prepare('SELECT rev, save FROM cloud_saves WHERE slot = ?').bind(await slotOf(c)).first();
    return { save: row ? JSON.parse(row.save) : null, rev: row?.rev || 0 };
  };
  const stamp = (key) => db.prepare('INSERT INTO posts (key, at) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET at = excluded.at').bind(key, now);
  // the backup the cookie remembers, when it is another code's and the player didn't choose this one
  const other = async () => (kept && kept !== code && b.typed !== true ? (await held(kept)) : null);
  if (asked || !('save' in b)) {
    const key = 'cloud:ip:' + await hashIp(request.headers.get('cf-connecting-ip') || 'unknown', env.IP_SALT || 'jelly-fight');
    const recent = await db.prepare('SELECT at FROM posts WHERE key = ?').bind(key).first();
    if (recent && now - recent.at < CLOUD_READ_MS) return json({ why: 'slow' }, 429);
    await stamp(key).run();
    if (!code) return json({ save: null, rev: 0 });   // nothing remembered (no cookie, or cookies blocked)
    const was = await other();
    if (was?.save) return remember(json({ ...was, code: kept, remembered: true }), kept);
    const got = await held(code);
    // a code with no backup takes the cookie only from no cookie at all (a typo in Restore mustn't point it at an empty slot);
    // a chosen code with no backup yet takes it with its first backup, below
    return got.save || !kept ? remember(json(asked ? { ...got, code } : got), code) : json(asked ? { save: null, rev: 0 } : got);
  }
  const slot = await slotOf(code);
  const save = cleanSave(b.save), rev = Number.isSafeInteger(b.rev) && b.rev >= 0 ? b.rev : null;
  if (!save || rev === null) return json({ why: 'bad' }, 400);
  const current = await held(code);
  if (current.rev !== rev) return json({ why: 'stale', ...current }, 409);   // first, so a device behind another merges at once
  const key = 'cloud:slot:' + slot;
  const recent = await db.prepare('SELECT at FROM posts WHERE key = ?').bind(key).first();
  if (recent && now - recent.at < CLOUD_WRITE_MS) return json({ why: 'slow' }, 429);
  // (a refused first backup goes with the page's next one)
  if (rev === 0 && !await take(db, 'cloud:new:' + await hashIp(request.headers.get('cf-connecting-ip') || 'unknown', env.IP_SALT || 'jelly-fight'), now, CLOUD_NEW_MS)) return json({ why: 'slow' }, 429);
  const player = /^[a-z0-9-]{8,48}$/.test(save['jellyrun.player'] || '') ? save['jellyrun.player'] : null;
  const text = JSON.stringify(save);
  const wrote = await (rev === 0
    ? db.prepare('INSERT INTO cloud_saves (slot, rev, save, prev, player_id, at) VALUES (?, 1, ?, NULL, ?, ?) ON CONFLICT(slot) DO NOTHING').bind(slot, text, player, now)
    : db.prepare('UPDATE cloud_saves SET rev = rev + 1, prev = save, save = ?, player_id = ?, at = ? WHERE slot = ? AND rev = ?').bind(text, player, now, slot, rev)).run();
  if (!changes(wrote)) return json({ why: 'stale', ...(await held(code)) }, 409);
  await stamp(key).run();
  const res = json({ saved: true, rev: rev + 1 });
  return (await other())?.save ? res : remember(res, code);   // each backup keeps the cookie fresh
}

// A page load's visit (src/visit.js): the furthest step it reached and when. The row only moves forward: a step's time and
// the first facts stay as first told, the step and the upright time only grow. Per address one post every 300 ms.
const VISIT_MAX = 4096, VISIT_IP_MS = 300, VISIT_MS = 3600000;
async function postVisit(request, env) {
  let raw, b;
  try { raw = await request.text(); } catch { return json({ saved: false, why: 'bad' }, 400); }
  if (new TextEncoder().encode(raw).length > VISIT_MAX) return json({ saved: false, why: 'large' }, 413);   // before parsing
  try { b = JSON.parse(raw); } catch { return json({ saved: false, why: 'bad' }, 400); }
  if (!b || typeof b !== 'object' || Array.isArray(b) || typeof b.id !== 'string' || !ID.test(b.id)) return json({ saved: false, why: 'bad' }, 400);
  const now = Date.now(), db = env.DB;
  const key = 'visit:ip:' + await hashIp(request.headers.get('cf-connecting-ip') || 'unknown', env.IP_SALT || 'jelly-fight');
  const last = await db.prepare('SELECT at FROM posts WHERE key = ?').bind(key).first();
  if (last && now - last.at < VISIT_IP_MS) return json({ saved: false, why: 'slow' }, 429);
  const t = (v) => (v == null ? null : int(v, 0, VISIT_MS));
  const load = loadFacts(b.load);
  const last_f = Number.isFinite(+b.lastF) ? Math.max(0, Math.min(1, +b.lastF)) : 0;
  await db.batch([
    db.prepare(`INSERT INTO visits (id, at, updated_at, build, device, ua, step, t_open, t_ready, t_play, t_move, first, from_tag, app, last_step, last_f, upright_ms, load, lang)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at, step = MAX(visits.step, excluded.step),
        build = COALESCE(visits.build, excluded.build), t_open = COALESCE(visits.t_open, excluded.t_open), t_ready = COALESCE(visits.t_ready, excluded.t_ready),
        t_play = COALESCE(visits.t_play, excluded.t_play), t_move = COALESCE(visits.t_move, excluded.t_move), first = COALESCE(visits.first, excluded.first),
        from_tag = COALESCE(visits.from_tag, excluded.from_tag), app = COALESCE(visits.app, excluded.app),
        last_step = CASE WHEN excluded.last_f >= visits.last_f THEN COALESCE(excluded.last_step, visits.last_step) ELSE visits.last_step END,
        last_f = MAX(visits.last_f, excluded.last_f), upright_ms = MAX(visits.upright_ms, excluded.upright_ms), load = COALESCE(visits.load, excluded.load), lang = COALESCE(visits.lang, excluded.lang)`)
      .bind(b.id, now, now, String(b.build ?? '').replace(/[^a-z0-9]/gi, '').slice(0, 12) || null, b.device === 'phone' ? 'phone' : 'desktop',
        (request.headers.get('user-agent') || '').slice(0, 200), int(b.step, 0, 3), t(b.open), t(b.ready), t(b.play), t(b.move),
        b.first === 1 || b.first === 0 ? b.first : null, word(b.from) || null, word(b.app) || null,
        typeof b.last === 'string' ? b.last.replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, 40) || null : null, last_f, int(b.upright, 0, VISIT_MS), load ? JSON.stringify(load) : null,
        typeof b.lang === 'string' ? b.lang.replace(/[^a-z0-9-]/gi, '').slice(0, 12) || null : null),
    db.prepare('INSERT INTO posts (key, at) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET at = excluded.at').bind(key, now),
  ]);
  return json({ saved: true });
}

// An error a page hit (src/errors.js): its message and up to three stack lines, where it was caught, and the visit it belongs to.
// Capped by size and, per address, one post every 250 ms (a page sends at most three, plus one "page died").
const ERROR_MAX = 4096, ERROR_IP_MS = 250;
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, n);
async function postError(request, env) {
  let raw, b;
  try { raw = await request.text(); } catch { return json({ saved: false, why: 'bad' }, 400); }
  if (new TextEncoder().encode(raw).length > ERROR_MAX) return json({ saved: false, why: 'large' }, 413);
  try { b = JSON.parse(raw); } catch { return json({ saved: false, why: 'bad' }, 400); }
  if (!b || typeof b !== 'object' || Array.isArray(b) || typeof b.msg !== 'string' || !b.msg) return json({ saved: false, why: 'bad' }, 400);
  const now = Date.now(), db = env.DB;
  const key = 'error:ip:' + await hashIp(request.headers.get('cf-connecting-ip') || 'unknown', env.IP_SALT || 'jelly-fight');
  const last = await db.prepare('SELECT at FROM posts WHERE key = ?').bind(key).first();
  if (last && now - last.at < ERROR_IP_MS) return json({ saved: false, why: 'slow' }, 429);
  const stack = typeof b.stack === 'string' ? b.stack.split('\n').slice(0, 3).map((l) => clean(l, 200)).join('\n') : null;
  await db.batch([
    db.prepare('INSERT INTO errors (at, visit, build, device, ua, act, phase, ms, place, message, stack) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(now, typeof b.visit === 'string' && ID.test(b.visit) ? b.visit : null, String(b.build ?? '').replace(/[^a-z0-9]/gi, '').slice(0, 12) || null,
        b.device === 'phone' ? 'phone' : 'desktop', (request.headers.get('user-agent') || '').slice(0, 200),
        b.act == null ? null : int(b.act, 1, 4), pick(b.phase, ['loading', 'menu', 'run']), int(b.ms, 0, 86400000), clean(b.where, 24) || null,
        clean(b.msg, 200), stack),
    db.prepare('INSERT INTO posts (key, at) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET at = excluded.at').bind(key, now),
  ]);
  return json({ saved: true });
}

async function postPerf(request, env) {
  let b, raw;
  try { raw = await request.text(); } catch { return json({ sent: false, why: 'bad' }, 400); }
  if (new TextEncoder().encode(raw).length > PERF_MAX + 1024) return json({ sent: false, why: 'large' }, 413);   // before parsing
  try { b = JSON.parse(raw); } catch { return json({ sent: false, why: 'bad' }, 400); }
  if (!b?.bench || typeof b.bench !== 'object' || Array.isArray(b.bench)) return json({ sent: false, why: 'bad' }, 400);
  const text = JSON.stringify(b.bench);
  if (new TextEncoder().encode(text).length > PERF_MAX) return json({ sent: false, why: 'large' }, 413);
  const now = Date.now(), db = env.DB;
  const key = 'perf:ip:' + await hashIp(request.headers.get('cf-connecting-ip') || 'unknown', env.IP_SALT || 'jelly-fight');
  const last = await db.prepare('SELECT at FROM posts WHERE key = ?').bind(key).first();
  if (last && now - last.at < PERF_IP_MS) return json({ sent: false, why: 'slow' }, 429);
  await db.batch([
    db.prepare('INSERT INTO perf_reports (at, build, device, ua, json) VALUES (?, ?, ?, ?, ?)')
      .bind(now, String(b.build || '').slice(0, 12), b.device === 'phone' ? 'phone' : 'desktop', (request.headers.get('user-agent') || '').slice(0, 200), text),
    db.prepare('INSERT INTO posts (key, at) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET at = excluded.at').bind(key, now),
  ]);
  return json({ sent: true });
}

// The run log (run.js recordRun): one row per act played. Lists are kept as short JSON text:
// treasures [[id, count]], evolutions [id], health_lost { source: Health }. One per player every 5 s,
// per address every 2 s (an act takes minutes)
const RUNS_ID_MS = 5000, RUNS_IP_MS = 2000, OUTCOMES = ['died', 'won', 'ended', 'next-act'];
const word = (v) => String(v ?? '').replace(/[^a-z0-9_-]/gi, '').slice(0, 32);
const pairs = (list) => JSON.stringify((Array.isArray(list) ? list : []).slice(0, 80)
  .filter((p) => Array.isArray(p) && word(p[0])).map(([id, n]) => [word(id), int(n, 1, 99)]));
const wordList = (list) => (Array.isArray(list) ? list : []).slice(0, 10).map(word).filter(Boolean);
const words = (list) => JSON.stringify(wordList(list));
const amounts = (o) => JSON.stringify(Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).slice(0, 40)
  .filter(([k, v]) => word(k) && Number.isFinite(+v)).map(([k, v]) => [word(k), Math.round(Math.max(0, Math.min(1e6, +v)) * 10) / 10])));
const events = (list, max, counts = false) => (Array.isArray(list) ? list : []).slice(0, max)
  .filter(p => Array.isArray(p) && word(p[0]) && Number.isFinite(p[1]) && (!counts || Number.isFinite(p[2])))
  .map(p => [word(p[0]), Math.round(Math.max(0, Math.min(100000, p[1])) * 10) / 10, ...(counts ? [int(p[2], 1, 99)] : [])]);
// Frame numbers from real play (src/field-perf.js) and the player's Settings picks: numbers clamped, words from a fixed list
const num = (v, lo, hi, dp = 0) => Number.isFinite(+v) ? Math.round(Math.max(lo, Math.min(hi, +v)) * 10 ** dp) / 10 ** dp : null;
const pick = (v, list) => list.includes(v) ? v : null;
const omitNull = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null));   // older clients send none: the key stays out
// the longest frames: [ms, act second, script ms, cause]
const worstOf = (list) => list.slice(0, 5).filter((w) => Array.isArray(w) && w[0] > 0)
  .map((w) => [int(w[0], 0, 60000), num(w[1], 0, 100000, 1) ?? 0, int(w[2], 0, 60000), pick(w[3], CAUSES) || 'none']);
const perf = (p) => !p || typeof p !== 'object' ? null : {
  ms: num(p.ms, 0, 128, 1), p95: num(p.p95, 0, 128, 1), slow: num(p.slow, 0, 1, 3), n: int(p.n, 0, 1e7), minRatio: num(p.minRatio, 0, 4, 3),
  tier: pick(p.tier, ['low', 'medium', 'high']), cap: int(p.cap, 0, 240), dpr: num(p.dpr, 0, 8, 2), w: int(p.w, 0, 10000), h: int(p.h, 0, 10000),
  loadMs: int(p.loadMs, 0, 600000), lost: int(p.lost, 0, 99),
  ...omitNull({
    work: num(p.work, 0, 64, 1), workP95: num(p.workP95, 0, 64, 1), raf: num(p.raf, 0, 64, 1), held: num(p.held, 0, 1, 3),
    longest: p.longest == null ? null : int(p.longest, 0, 250), gaps: p.gaps == null ? null : int(p.gaps, 0, 1e6),
    over50: p.over50 == null ? null : int(p.over50, 0, 1e6), over100: p.over100 == null ? null : int(p.over100, 0, 1e6),
    slowFirst: p.slowFirst == null ? null : num(p.slowFirst, 0, 1, 3), slowLast: p.slowLast == null ? null : num(p.slowLast, 0, 1, 3),
    skips: p.skips == null ? null : int(p.skips, 0, 1e6), skipMs: p.skipMs == null ? null : int(p.skipMs, 0, 1e7),   // sound that fell behind
    worst: Array.isArray(p.worst) ? worstOf(p.worst) : null, load: loadFacts(p.load),
  }),   // an older client sends none
};
// the first minute's input (src/thumbs.js): when the first move came (s), seconds moving, whether the camera turned, jump presses
const thumbsOf = (t) => !t || typeof t !== 'object' ? null : {
  first: t.first == null ? null : num(t.first, 0, 60, 1), move: num(t.move, 0, 60, 1) ?? 0, turned: t.turned ? 1 : 0, jumps: int(t.jumps, 0, 999),
};
// how a load went (src/field-perf.js loadFacts): the begin time of each step, time hidden, first of its build, files from the network and from cache
const loadFacts = (l) => !l || typeof l !== 'object' ? null : {
  steps: (Array.isArray(l.steps) ? l.steps : []).slice(0, 16).map((v) => int(v, 0, 600000)), hiddenMs: int(l.hiddenMs, 0, 600000),
  first: l.first === 1 || l.first === 0 ? l.first : null, net: int(l.net, 0, 1e4), cache: int(l.cache, 0, 1e4), bytes: int(l.bytes, 0, 1e9),
  ...omitNull(loadWhere(l)),
};
// where the wait went (src/field-perf.js loadSplit and what main.js adds): ms per part, programs built, parallel compile offered, the GPU's name, how the bug floor map came
const SPLIT = ['import', 'spawn', 'prep', 'upload', 'composer', 'map'];
const loadWhere = (l) => ({
  split: l.split && typeof l.split === 'object' ? Object.fromEntries(SPLIT.filter((k) => Number.isFinite(l.split[k])).map((k) => [k, int(l.split[k], 0, 600000)])) : null,
  programs: l.programs == null ? null : int(l.programs, 0, 9999), parallel: l.parallel == null ? null : l.parallel ? 1 : 0,
  gpu: typeof l.gpu === 'string' ? l.gpu.replace(/[^\w .,()\/:+-]/g, '').slice(0, 60) : null,
  map: pick(l.map, ['stored', 'marked']), mapMs: l.mapMs == null ? null : int(l.mapMs, 0, 600000),
  soon: pick(l.soon, [0, 1]), soft: l.soft === 1 ? 1 : null,   // the start split's side; drawn by the processor
});
const settings = (s) => !s || typeof s !== 'object' ? null : {
  graphics: pick(s.graphics, ['low', 'medium', 'high']), fps: pick(s.fps, [0, 30, 60]), text: pick(s.text, ['normal', 'large']),
  easy: !!s.easy, music: !!s.music, sound: !!s.sound, calm: !!s.calm, calmOs: !!s.calmOs,
};
// the score's facts for one act (src/score.js): counts and shares, clamped; an older client sends none
const scoreFacts = (f) => !f || typeof f !== 'object' ? null : {
  bugsOut: int(f.bugsOut, 0, 100000), bugsCleared: int(f.bugsCleared, 0, 100000), damageTaken: num(f.damageTaken, 0, 1e6, 1),
  bossSeconds: f.bossSeconds == null ? null : num(f.bossSeconds, 0, 100000, 1), nightShare: num(f.nightShare, 0, 1, 2), bossShare: num(f.bossShare, 0, 1, 2),
};
// Balance facts: [kind, seconds, [offered ids], picked id], [seconds, [stat-rarity shown], stat-rarity picked]
const offers = (list) => (Array.isArray(list) ? list : []).slice(0, 48).filter((o) => Array.isArray(o) && Array.isArray(o[2]))
  .map((o) => [pick(o[0], ['chest', 'legendary', 'upgrade']) || 'chest', num(o[1], 0, 100000, 1) ?? 0, o[2].slice(0, 6).map(word).filter(Boolean), word(o[3])]);
// a first run's stop cards shown (src/first-run.js): [id, seconds the card was up, 1 if Skip tips closed it]
const stopsOf = (list) => (Array.isArray(list) ? list : []).slice(0, 8).filter((x) => Array.isArray(x) && word(x[0]))
  .map((x) => [word(x[0]), num(x[1], 0, 3600, 1) ?? 0, x[2] ? 1 : 0]);
const cardPicks = (list) => (Array.isArray(list) ? list : []).slice(0, 48).filter((c) => Array.isArray(c) && Array.isArray(c[1]))
  .map((c) => [num(c[0], 0, 100000, 1) ?? 0, c[1].slice(0, 6).map(word).filter(Boolean), word(c[2]), int(c[3], 0, 9)]);   // [time, shown, picked, rerolls spent]
// a Deep End run's { depth, pressures: { id: rank } }: known-shaped words and small whole numbers only (checkRun judges them)
const deepOf = (d) => {
  if (!(int(d.depth, 0, 99) > 0) || !d.pressures || typeof d.pressures !== 'object') return { depth: null, pressures: null };
  const p = Object.fromEntries(Object.entries(d.pressures).slice(0, 16).filter(([k, v]) => word(k) && Number.isInteger(v) && v >= 1 && v <= 9).map(([k, v]) => [word(k), v]));
  return { depth: int(d.depth, 0, 99), pressures: p };
};
const details = (d, outcome) => !d || typeof d !== 'object' || Array.isArray(d) ? null : JSON.stringify({
  ...omitNull({ perf: perf(d.perf), settings: settings(d.settings) }),
  ...omitNull({ from: word(d.from) || null, thumbs: thumbsOf(d.thumbs) }),   // the link tag the player arrived by (src/source.js)
  ...omitNull({ season: d.season == null ? null : int(d.season, 0, 1e6) }),   // src/score.js SEASON; an older client sends none
  ...omitNull({ world: d.world == null ? null : word(d.world) }),   // src/score.js WORLD_NAMES; an apartment run sends none, so its row is as before (checkRun refuses one we don't know)
  ...omitNull({ easy: d.easy === true || null }),   // an Easy run (checkRun refuses its score); any other run's row is as before
  ...omitNull(deepOf(d)),   // a Deep End run's Depth and Pressures; a Depth 0 run sends none, so its row is as before
  jelly: jellyOf(d.jelly), upgrades: wordList(d.upgrades), elitesBeaten: int(d.elitesBeaten, 0, 1000), elites: events(d.elites, 32),
  treasuresObtained: int(d.treasuresObtained, 0, 10000), pickups: events(d.pickups, 128, true),
  ...omitNull({ score: scoreFacts(d.score) }),
  ...omitNull({ stops: stopsOf(d.stops).length ? stopsOf(d.stops) : null }),
  offers: offers(d.offers), cards: cardPicks(d.cards), dealt: JSON.parse(amounts(d.dealt)), ...omitNull({ healed: d.healed ? JSON.parse(amounts(d.healed)) : null, overheal: d.overheal ? JSON.parse(amounts(d.overheal)) : null, prevented: d.prevented ? JSON.parse(amounts(d.prevented)) : null, shieldRefilled: d.shieldRefilled == null ? null : num(d.shieldRefilled, 0, 1e6, 1) }), ...omitNull({ bossDoor: d.bossDoor ? JSON.parse(amounts(d.bossDoor)) : null }),
  killedBy: outcome === 'died' && d.killedBy && typeof d.killedBy === 'object'
    ? { unit: word(d.killedBy.unit) || 'unknown', source: word(d.killedBy.source) || 'other' } : null,
});
async function postRun(request, env) {
  let b;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).length > 48000) return json({ saved: false, why: 'large' }, 413);
    b = JSON.parse(text);
  } catch { return json({ saved: false, why: 'bad' }, 400); }
  if (!b || typeof b !== 'object') return json({ saved: false, why: 'bad' }, 400);
  return postSummaries(b, request, env);   // (the old one-act format, without rows, is refused: why 'bad')
}

// A bounded batch amortizes the existing two rate-limit writes over up to eight pending acts.
// Checkpoints update one row; an acknowledged final result is never replaced by an unfinished one, and a run
// that died stays dead. (A cleared act's row may still change: the run goes on from it, and a page dropped during the
// last Boss's ending comes back to that fight.)
async function postSummaries(b, request, env) {
  if (!ID.test(b.id || '') || !Array.isArray(b.rows) || !b.rows.length || b.rows.length > 8 || b.rows.some(r =>
    !r || !ID.test(r.run || '') || !Number.isInteger(r.act) || r.act < 1 || r.act > 4
    || ![...OUTCOMES, 'started', 'in-progress'].includes(r.outcome)
    || !Number.isSafeInteger(r.revision) || r.revision < 1)) return json({ saved: false, why: 'bad' }, 400);
  const now = Date.now(), db = env.DB;
  const ip = await hashIp(request.headers.get('cf-connecting-ip') || 'unknown', env.IP_SALT || 'jelly-fight');
  const keys = ['runs:id:' + b.id, 'runs:ip:' + ip];
  const recent = await db.prepare('SELECT key, at FROM posts WHERE key IN (?, ?)').bind(...keys).all();
  if (recent.results.some(r => now - r.at < (r.key === keys[0] ? RUNS_ID_MS : RUNS_IP_MS))) return json({ saved: false, why: 'slow' }, 429);
  await db.batch([
    ...b.rows.map(r => db.prepare(`INSERT INTO run_summaries
      (player_id, run_id, act, at, updated_at, revision, finalized, build, outcome, score, time, level, kills, body, treasures, evolutions, health_lost, boss_left, device, details)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(player_id, run_id, act) DO UPDATE SET
        updated_at = excluded.updated_at, revision = excluded.revision, finalized = excluded.finalized, build = excluded.build,
        outcome = excluded.outcome, score = excluded.score, time = excluded.time, level = excluded.level, kills = excluded.kills,
        body = excluded.body, treasures = excluded.treasures, evolutions = excluded.evolutions, health_lost = excluded.health_lost,
        boss_left = excluded.boss_left, device = excluded.device, details = COALESCE(excluded.details, run_summaries.details)
      WHERE excluded.finalized > run_summaries.finalized
         OR (excluded.finalized = run_summaries.finalized AND excluded.revision > run_summaries.revision
           AND (run_summaries.finalized = 0 OR run_summaries.outcome IN (excluded.outcome, 'next-act', 'won')))`)
      .bind(b.id, r.run, r.act, now, now, r.revision, OUTCOMES.includes(r.outcome) ? 1 : 0, String(r.build || '').slice(0, 12),
        r.outcome, int(r.score, 0, MAX_SCORE), int(r.time, 0, 100000), int(r.level, 1, 999), int(r.kills, 0, 100000),
        word(r.body).slice(0, 16), pairs(r.treasures), words(r.evolutions), amounts(r.lost), r.bossLeft == null ? null : int(r.bossLeft, 0, 100),
        r.device === 'phone' ? 'phone' : 'desktop', details(r.details, r.outcome))),
    db.prepare('INSERT INTO posts (key, at) VALUES (?, ?), (?, ?) ON CONFLICT(key) DO UPDATE SET at = excluded.at').bind(keys[0], now, keys[1], now),
  ]);
  return json({ saved: true });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!['/api/scores', '/api/name', '/api/achievements', '/api/feedback', '/api/runs', '/api/perf', '/api/visits', '/api/errors', '/api/dev', '/api/cloud'].includes(url.pathname)) return env.ASSETS.fetch(request);
    try {
      await setUp(env.DB);
      if (url.pathname === '/api/cloud') return request.method === 'POST' ? await cloud(request, env) : json({ error: 'method' }, 405);
      if (url.pathname === '/api/dev') return request.method === 'POST' ? await devUnlock(request, env) : json({ error: 'method' }, 405);
      if (url.pathname === '/api/name') return request.method === 'POST' ? await rename(request, env) : json({ error: 'method' }, 405);
      if (url.pathname === '/api/perf') return request.method === 'POST' ? await postPerf(request, env) : json({ error: 'method' }, 405);
      if (url.pathname === '/api/visits') return request.method === 'POST' ? await postVisit(request, env) : json({ error: 'method' }, 405);
      if (url.pathname === '/api/errors') return request.method === 'POST' ? await postError(request, env) : json({ error: 'method' }, 405);
      if (url.pathname === '/api/runs') return request.method === 'POST' ? await postRun(request, env) : json({ error: 'method' }, 405);
      if (url.pathname === '/api/feedback') return request.method === 'POST' ? await postFeedback(request, env) : json({ error: 'method' }, 405);
      if (url.pathname === '/api/achievements') {
        if (request.method === 'GET') return json(await achievementTop(env.DB, url.searchParams.get('me')));
        if (request.method === 'POST') return await postAchievements(request, env);
        return json({ error: 'method' }, 405);
      }
      if (request.method === 'GET') return json(await top(env.DB, url.searchParams.get('me'), tabOf(url.searchParams.get('tab')), seasonOf(url.searchParams.get('season')), SEASON));
      if (request.method === 'POST') return await post(request, env);
      return json({ error: 'method' }, 405);
    } catch (e) {
      return json({ error: 'unavailable' }, 503);
    }
  },
};
