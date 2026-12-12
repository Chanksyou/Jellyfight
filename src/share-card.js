// The share card: a 1080x1920 picture of how a run ended (the player's jelly, score, time, what dried it
// out or the win, jellyrun.org), made only when the player taps Share on the end screen (run.js endRun).
// It holds nothing that names the player or their device: no name, ids, build or numbers beyond the
// ones printed on it. Sent through the share sheet where the browser has one for files, else downloaded.
import { LOOK } from './look.js';

const W = 1080, H = 1920;
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const load = (url) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; });

// `card`: { score, time, won, line (what dried it out, or the win), jelly (the type's name), face (a portrait's data URL, or null) }
export async function drawShareCard(card) {
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d');
  const deep = LOOK.color('menu-water-deep', '#06162e'), shallow = LOOK.color('menu-water-shallow', '#175c70'), glow = LOOK.color('menu-water-glow', '#70ddc7');
  const ink = LOOK.color('share-ink', '#f1fbff'), gold = LOOK.color('share-gold', '#ffc94a');
  const display = '"Fredoka", "Trebuchet MS", system-ui, sans-serif', text = '"Inter", system-ui, sans-serif';
  try { await Promise.all([document.fonts.load(`600 80px ${display}`), document.fonts.load(`500 40px ${text}`)]); } catch {}
  const water = g.createLinearGradient(0, 0, 0, H);
  water.addColorStop(0, shallow); water.addColorStop(0.55, deep); water.addColorStop(1, deep);
  g.fillStyle = water; g.fillRect(0, 0, W, H);
  const halo = g.createRadialGradient(W / 2, 640, 80, W / 2, 640, 620);
  halo.addColorStop(0, glow + '66'); halo.addColorStop(1, glow + '00');
  g.fillStyle = halo; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = ink;
  g.font = `600 84px ${display}`; g.fillText('Jelly Run', W / 2, 190);
  // the jelly, in the round
  const face = card.face && await load(card.face), R = 330;
  if (face) {
    g.save(); g.beginPath(); g.arc(W / 2, 640, R, 0, Math.PI * 2); g.clip();
    g.drawImage(face, W / 2 - R, 640 - R, R * 2, R * 2); g.restore();
    g.lineWidth = 8; g.strokeStyle = glow; g.beginPath(); g.arc(W / 2, 640, R, 0, Math.PI * 2); g.stroke();
  }
  g.font = `500 44px ${text}`; g.fillStyle = glow; g.fillText(card.jelly || '', W / 2, 1060);
  g.fillStyle = ink; g.font = `600 70px ${display}`; g.fillText(card.won ? 'You won!' : 'You dried out', W / 2, 1180);
  g.fillStyle = gold; g.font = `600 190px ${display}`; g.fillText(card.score.toLocaleString(), W / 2, 1400);
  g.fillStyle = ink; g.font = `500 44px ${text}`; g.fillText('score', W / 2, 1480);
  g.font = `500 52px ${text}`; g.fillText(`Time ${clock(card.time)}`, W / 2, 1590);
  g.fillText(card.line, W / 2, 1670, W - 160);
  g.fillStyle = glow; g.font = `600 56px ${display}`; g.fillText('jellyrun.org', W / 2, 1810);
  return new Promise((ok) => c.toBlob(ok, 'image/png'));
}

// Share it, or save it. A closed share sheet is the player's choice, not a failure.
export async function shareCard(card) {
  const blob = await drawShareCard(card);
  if (!blob) return false;
  const file = new File([blob], 'jelly-run.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: `I scored ${card.score.toLocaleString()} in Jelly Run. jellyrun.org` }); return true; }
    catch (e) { if (e?.name === 'AbortError') return true; }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'jelly-run.png' });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}
