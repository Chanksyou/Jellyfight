// The share card: a 1080x1920 picture of how a run ended (the player's jelly, score, time, what dried it
// out or the win, jellyrun.org), made only when the player taps Share on the end screen (run.js endRun).
// It holds nothing that names the player or their device: no name, ids, build or numbers beyond the
// ones printed on it. Sent through the share sheet where the browser has one for files, else downloaded.
import { LOOK } from './look.js';
import { shareUrl } from './source.js';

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
  return sendPicture(await drawShareCard(card), 'jelly-run.png', `I scored ${card.score.toLocaleString()} in Jelly Run. ${shareUrl('share-end')}`);
}

export async function sendPicture(blob, filename, text, download = false) {
  if (!blob) return false;
  if (!download && navigator.share && navigator.canShare) {
    try {
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text });
        return true;
      }
    } catch (e) { if (e?.name === 'AbortError') return true; }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: filename });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}

// A 4:5 wardrobe portrait. The player sees the exact PNG before saving or sharing.
export async function portraitCard(face, look, species, includeName) {
  const photo = face && await load(face);
  if (!photo) throw Error('No portrait');
  const c = Object.assign(document.createElement('canvas'), { width: W, height: 1350 });
  const g = c.getContext('2d'), ink = LOOK.color('share-ink','#f1fbff');
  const deep = LOOK.color('portrait-paper','#091633'), rim = LOOK.color('portrait-rim','#abf9e9');
  const display = '"Fredoka","Trebuchet MS",system-ui,sans-serif';
  const water = g.createLinearGradient(0,0,W,c.height);
  water.addColorStop(0,look.color); water.addColorStop(0.48,deep); water.addColorStop(1,look.accent);
  g.fillStyle = water; g.fillRect(0,0,W,c.height);
  g.fillStyle = deep+'ad'; g.fillRect(0,0,W,c.height);
  g.strokeStyle = ink+'66'; g.lineWidth = 2;
  g.beginPath(); g.roundRect(32,32,W-64,c.height-64,68); g.stroke();
  const circle = (x,y,r) => { g.beginPath(); g.arc(x,y,r,0,Math.PI*2); };
  const aura = g.createRadialGradient(540,572,280,540,572,560);
  aura.addColorStop(0,look.color); aura.addColorStop(1,look.color+'00');
  g.fillStyle = aura; g.fillRect(0,0,W,1140);
  g.save(); circle(540,572,414); g.clip(); g.drawImage(photo,126,158,828,828); g.restore();
  const edge = g.createLinearGradient(130,158,940,990);
  edge.addColorStop(0,rim); edge.addColorStop(0.5,look.color); edge.addColorStop(1,look.accent);
  g.strokeStyle = edge; g.lineWidth = 9; circle(540,572,414); g.stroke();
  g.strokeStyle = ink+'70'; g.lineWidth = 2; circle(540,572,436); g.stroke();
  for (const [x,y,r] of [[178,306,36],[138,360,11],[903,833,31],[943,774,13]]) {
    g.fillStyle = ink; g.beginPath(); g.moveTo(x,y-r);
    for (const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]) g.quadraticCurveTo(x,y,x+dx*r,y+dy*r);
    g.fill();
  }
  g.textAlign='center'; g.fillStyle=ink;
  g.font='600 58px '+display; g.fillText('Jelly Run',540,106);
  g.font='600 90px '+display; g.fillText(includeName ? look.name : species,540,1110,896);
  const mood = look.mood[0].toUpperCase()+look.mood.slice(1);
  g.font='500 42px '+display; g.fillStyle=rim;
  g.fillText(includeName ? species+'  ·  '+mood : mood,540,1176,900);
  g.font='500 36px '+display; g.fillStyle=ink; g.fillText('jellyrun.org',540,1274);
  return new Promise(resolve=>c.toBlob(resolve,'image/png'));
}
