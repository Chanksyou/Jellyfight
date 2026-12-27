// The Credits sheet (Settings > Credits): who made the game and what it stands on. Plain data, so a new
// source is one line here. Audio is credited from assets/audio/credits.json (the full per-file record);
// what is not cleared to ship stays out of this list until the owner decides (polish-1.0/audio-inventory.md).
export const CREDITS = [
  ['Made by', ['Chan']],
  ['Music', ['Act and Boss music, and the voice over each opening of Again, Little Light, generated with Soundza (AI-generated), soundza.com']],
  ['Sound effects', ['Soundza library, soundza.com', 'Recordings from Freesound by AGFX, Angel_Perez_Grandi, Benboncan, dheming, Dynamicell, HerbertBoland and InspectorJ, edited for the game (CC BY 3.0, creativecommons.org/licenses/by/3.0; some CC0)', 'Original sounds made for the game']],
  ['Fonts', ['Inter and Fredoka, SIL Open Font License']],
  ['Built with', ['three.js', 'n8ao', 'three-mesh-bvh']],
];

const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
export const creditsHtml = () => CREDITS.map(([title, lines]) => `<dt>${esc(title)}</dt>${lines.map((l) => `<dd>${esc(l)}</dd>`).join('')}`).join('');
