// A portal build (node tools/portal.mjs: a zip for itch.io, CrazyGames…) rewrites this one line inside its zip: where the
// game's API lives (jellyrun.org: a portal's static host has no Worker), the tag its players are counted under (source.js),
// and Streamer-safe music held on (song-track.js). On jellyrun.org it is null: API paths stay relative to the page.
export const PORTAL = null;

// an API path (`api/scores`) for this build: relative on jellyrun.org, on jellyrun.org from a portal
export const api = (path) => (PORTAL?.api ?? '') + path;
