// From the repo root. One static atlas, never a per-item WebGL render on players' devices.
import { start, openGame } from '../tests/lib.mjs';
import fs from 'node:fs';
const app = await start();
try {
  const { page, errors } = await openGame(app);
  const data = await page.evaluate(async () => {
    const { atlas, atlasRows, TILE } = await import('./src/wardrobe.js');
    const { jellyPortrait } = await import('./src/jelly-portrait.js');
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    canvas.width = 12*TILE; canvas.height = atlasRows*TILE;
    for (const [i,[key,id,look]] of atlas.entries()) {
      const image = new Image();
      image.src = jellyPortrait(window.APT.renderer, look, {turn: key === 'pattern' ? 3.64 : 0.5, room: key === 'top' ? 1.45 : 1.24, size: 512});
      await image.decode();
      const [width,y] = ({ eyes:[0.52,0.11], mouth:[0.44,0.21], top:[0.62,0.02], pattern:[0.56,0.17], finish:[0.63,0.14], arms:[0.57,0.43], tentacles:[0.57,0.43] })[key] || [1,0];
      const n = image.width;
      ctx.drawImage(image,n*(1-width)/2,n*y,n*width,n*width,(i%12)*TILE,Math.floor(i/12)*TILE,TILE,TILE);
    }
    return canvas.toDataURL('image/webp',0.91).split(',')[1];
  });
  if (errors.length) console.warn(errors);
  fs.writeFileSync('assets/ui/wardrobe.webp', Buffer.from(data,'base64'));
} finally { await app.close(); }
