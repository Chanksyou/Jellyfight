// Packs the new world's Treasure drawings (assets/ui/wild/<id>.svg, one per Treasure) into the paired icon
// sheets assets/ui/wild-full.webp (136 px cells) and wild-hud.webp (74 px), in the order of the 'wild'
// sheet in src/icons.js. To change one icon: edit its SVG, then run this. A new Treasure: add its SVG and its
// key to that list (cells are row-major, 12 a row; a new row also needs .ui-art--wild's
// background-size in src/ui-kit.css, 100% per column and row).
// Needs the tools' dev dependencies: cd tools && npm install && npx playwright install chromium
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(root, 'src/icons.js'), 'utf8');
const m = src.match(/sheet\('wild', (\d+), (\d+), \[([\s\S]*?)\]\)/);
if (!m) throw new Error("src/icons.js has no sheet('wild', ...)");
const [cols, rows] = [+m[1], +m[2]];
const keys = [...m[3].matchAll(/'([^']*)'|null/g)].map((k) => k[1] ?? null);
const svgs = keys.map((k) => {
  if (!k) return null;
  const file = path.join(root, 'assets/ui/wild', k.split('/').pop() + '.svg');
  if (!fs.existsSync(file)) throw new Error(`${k}: no drawing at ${path.relative(root, file)}`);
  return 'data:image/svg+xml;base64,' + fs.readFileSync(file).toString('base64');
});

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const page = await browser.newPage();
for (const [name, size] of [['full', 136], ['hud', 74]]) {
  const data = await page.evaluate(async ({ svgs, cols, rows, size }) => {
    const c = document.createElement('canvas'); c.width = cols * size; c.height = rows * size;
    const g = c.getContext('2d');
    for (const [i, s] of svgs.entries()) {
      if (!s) continue;
      const img = new Image(); img.src = s; await img.decode();
      g.drawImage(img, (i % cols) * size, Math.floor(i / cols) * size, size, size);
    }
    return c.toDataURL('image/webp', 0.9);
  }, { svgs, cols, rows, size });
  const out = path.join(root, `assets/ui/wild-${name}.webp`);
  fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
  console.log(path.relative(root, out), (fs.statSync(out).size / 1024).toFixed(0) + ' KB');
}
await browser.close();
