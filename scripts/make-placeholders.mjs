// Generates quiet, paper-toned placeholder photos (book covers, spines, spreads, scenes).
// Run: node scripts/make-placeholders.mjs   (never overwrites existing files unless --force)
// Replace any image with a real photo of the same file name.
import sharp from 'sharp';
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const esc = (s) => s.replace(/&/g, '&amp;');
const paper = '#ece7dc';

// [file, kind, cover colour, title]
const books = [
  ['paper-silhouettes', '#1f1e1c', 'PAPER SILHOUETTES'],
  ['concrete-poems', '#b9b2a3', 'CONCRETE POEMS'],
  ['the-quiet-grid', '#8a3b2e', 'THE QUIET GRID'],
  ['studio-notes-zine', '#e9d9a8', 'STUDIO NOTES'],
  ['colour-field', '#3d4a5c', 'COLOUR FIELD'],
  ['salt-and-light', '#d6cfc2', 'SALT & LIGHT'],
];

const cover = (w, h, c, title) => {
  const dark = ['#1f1e1c', '#8a3b2e', '#3d4a5c'].includes(c);
  const fg = dark ? '#f6f3ec' : '#161513';
  const bw = w * 0.56, bh = bw * 1.32, x = (w - bw) / 2, y = (h - bh) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="100%" height="100%" fill="${paper}"/>
  <rect x="${x + w * 0.012}" y="${y + w * 0.016}" width="${bw}" height="${bh}" fill="#00000022"/>
  <rect x="${x}" y="${y}" width="${bw}" height="${bh}" fill="${c}"/>
  <rect x="${x}" y="${y}" width="${bw * 0.03}" height="${bh}" fill="#00000018"/>
  <text x="${w / 2}" y="${y + bh * 0.42}" text-anchor="middle" font-family="Georgia, serif" font-size="${bw / 11}" fill="${fg}" letter-spacing="${bw / 120}">${esc(title)}</text>
  <line x1="${w / 2 - bw * 0.12}" x2="${w / 2 + bw * 0.12}" y1="${y + bh * 0.48}" y2="${y + bh * 0.48}" stroke="${fg}" stroke-width="1.5"/>
  <text x="${w / 2}" y="${y + bh * 0.88}" text-anchor="middle" font-family="Helvetica, sans-serif" font-size="${bw / 28}" fill="${fg}" letter-spacing="${bw / 60}">AUTHOR NAME</text>
  <text x="${w / 2}" y="${h * 0.96}" text-anchor="middle" font-family="Helvetica, sans-serif" font-size="${w / 60}" fill="#00000055">PLACEHOLDER — REPLACE WITH REAL PHOTO</text>
</svg>`;
};
const spine = (w, h, c, title) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="100%" height="100%" fill="${paper}"/>
  <rect x="${w * 0.42}" y="${h * 0.08}" width="${w * 0.16}" height="${h * 0.84}" fill="${c}"/>
  <text transform="translate(${w * 0.515} ${h * 0.5}) rotate(90)" text-anchor="middle" font-family="Georgia, serif" font-size="${w / 30}" fill="#f6f3ec" stroke="#00000033" stroke-width=".5">${esc(title)}</text>
  <text x="${w / 2}" y="${h * 0.97}" text-anchor="middle" font-family="Helvetica, sans-serif" font-size="${w / 60}" fill="#00000055">SPINE — PLACEHOLDER</text>
</svg>`;
const spread = (w, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="100%" height="100%" fill="#d9d3c6"/>
  <rect x="${w * 0.08}" y="${h * 0.12}" width="${w * 0.84}" height="${h * 0.76}" fill="#fbf9f3"/>
  <line x1="${w / 2}" x2="${w / 2}" y1="${h * 0.12}" y2="${h * 0.88}" stroke="#00000022" stroke-width="3"/>
  <rect x="${w * 0.13}" y="${h * 0.2}" width="${w * 0.32}" height="${h * 0.45}" fill="#b9b2a3"/>
  ${Array.from({ length: 9 }, (_, i) => `<rect x="${w * 0.55}" y="${h * (0.22 + i * 0.06)}" width="${w * (0.3 - (i % 3) * 0.04)}" height="${h * 0.012}" fill="#00000030"/>`).join('')}
  <text x="${w / 2}" y="${h * 0.96}" text-anchor="middle" font-family="Helvetica, sans-serif" font-size="${w / 60}" fill="#00000055">SPREAD — PLACEHOLDER</text>
</svg>`;
const scene = (w, h, title, sub) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="100%" height="100%" fill="${paper}"/>
  ${Array.from({ length: 14 }, (_, i) => {
    const bw = w * (0.025 + ((i * 7) % 5) * 0.006), bh = h * (0.3 + ((i * 5) % 7) * 0.03);
    const cs = ['#1f1e1c', '#b9b2a3', '#8a3b2e', '#3d4a5c', '#d6cfc2', '#e9d9a8'];
    return `<rect x="${w * 0.12 + i * w * 0.054}" y="${h * 0.78 - bh}" width="${bw}" height="${bh}" fill="${cs[i % 6]}"/>`;
  }).join('')}
  <rect x="${w * 0.08}" y="${h * 0.78}" width="${w * 0.84}" height="${h * 0.012}" fill="#161513"/>
  <text x="${w * 0.08}" y="${h * 0.2}" font-family="Georgia, serif" font-size="${w / 22}" fill="#161513">${esc(title)}</text>
  <text x="${w * 0.08}" y="${h * 0.2 + w / 30}" font-family="Helvetica, sans-serif" font-size="${w / 60}" fill="#8a3b2e" letter-spacing="${w / 400}">${esc(sub)}</text>
  <text x="${w * 0.08}" y="${h * 0.93}" font-family="Helvetica, sans-serif" font-size="${w / 75}" fill="#00000055">PLACEHOLDER — REPLACE WITH REAL PHOTO</text>
</svg>`;

const jobs = [];
for (const [slug, c, title] of books) {
  jobs.push([`src/assets/images/books/${slug}-cover.jpg`, cover(1200, 1500, c, title)]);
  jobs.push([`src/assets/images/books/${slug}-spine.jpg`, spine(1200, 1500, c, title)]);
  jobs.push([`src/assets/images/books/${slug}-spread.jpg`, spread(1500, 1000)]);
}
const scenes = [
  ['src/assets/images/hero.jpg', 1920, 1100, 'Rare Now', 'HERO — A BOOK, SHOT FLAT OR OPEN'],
  ['src/assets/images/mission.jpg', 1600, 1000, 'Saved from landfill', 'MISSION'],
  ['src/assets/images/sorting.jpg', 1600, 1000, 'Sorting', 'SELLABLE / UNSELLABLE'],
  ['src/assets/images/sri-lanka.jpg', 1600, 1000, 'Sri Lanka', 'BOOKS ARRIVING'],
  ['src/assets/images/sri-lanka-2.jpg', 1600, 1000, 'Sri Lanka', 'SCHOOL LIBRARY'],
  ['src/assets/images/donate.jpg', 1600, 1000, 'Donate your books', 'COLLECTIONS'],
  ['src/assets/images/wholesale.jpg', 1600, 1000, 'Wholesale', 'BULK STOCK'],
  ['src/assets/images/zines.jpg', 1600, 1000, 'Zines', 'SMALL PRESS'],
  ['src/assets/images/events/fair-1.jpg', 1600, 1000, 'Book fair', 'STALL'],
  ['src/assets/images/events/fair-2.jpg', 1600, 1000, 'Book fair', 'TABLE'],
  ['src/assets/images/about/calvin.jpg', 1200, 1500, 'Calvin', 'FOUNDER'],
  ['src/assets/images/journal/donate-books.jpg', 1600, 900, 'Where to donate books', 'JOURNAL'],
  ['src/assets/images/journal/sell-books.jpg', 1600, 900, 'Sell old books', 'JOURNAL'],
  ['src/assets/images/journal/first-edition.jpg', 1600, 900, 'First editions', 'JOURNAL'],
  ['src/assets/images/journal/unwanted-books.jpg', 1600, 900, 'Unwanted books', 'JOURNAL'],
  ['src/assets/images/journal/schools-donate.jpg', 1600, 900, 'Schools & councils', 'JOURNAL'],
  ['public/og-default.jpg', 1200, 630, 'Rare Now', 'RARE BOOKS, SECOND LIVES'],
];
for (const [p, w, h, t, s] of scenes) jobs.push([p, scene(w, h, t, s)]);

for (const [path, svg] of jobs) {
  const file = out(path);
  mkdirSync(new URL('.', new URL(`../${path}`, import.meta.url)), { recursive: true });
  if (existsSync(file) && !process.argv.includes('--force')) continue;
  await sharp(Buffer.from(svg)).jpeg({ quality: 84 }).toFile(file);
}
console.log(`placeholders ready (${jobs.length})`);

const fav = out('public/favicon.svg');
if (!existsSync(fav))
  writeFileSync(fav, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#f6f3ec"/><text x="16" y="23" text-anchor="middle" font-family="Georgia, serif" font-size="20" fill="#161513">R</text><rect x="9" y="25" width="14" height="1.6" fill="#8a3b2e"/></svg>`);
