// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { readdirSync, readFileSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { llms } from './llms.mjs';

// ── Where the site lives ──────────────────────────────────────────────
// true  = https://rarenow.online (needs public/CNAME and the DNS records)
// false = GitHub's address https://calvinchinthaka-afk.github.io/rare-now/
//         (also delete public/CNAME and remove the custom domain in repo → Settings → Pages)
const USE_CUSTOM_DOMAIN = true;

const site = USE_CUSTOM_DOMAIN ? 'https://rarenow.online' : 'https://calvinchinthaka-afk.github.io';
const base = USE_CUSTOM_DOMAIN ? '/' : '/rare-now';

// Links in the pages and articles are written from the root ("/shop").
// When the site sits under a sub-path, this adds the sub-path to them after the build.
function prefixRootLinks(basePath) {
  return {
    name: 'prefix-root-links',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        if (basePath === '/') return;
        const root = fileURLToPath(dir);
        const re = /(\s(?:href|src|action|poster)=["'])\/(?!\/)(?!rare-now\/|rare-now["'])/g;
        const walk = async (d) => {
          for (const e of await readdir(d, { withFileTypes: true })) {
            const p = join(d, e.name);
            if (e.isDirectory()) await walk(p);
            else if (e.name.endsWith('.html')) {
              const html = await readFile(p, 'utf8');
              const out = html.replace(re, `$1${basePath}/`);
              if (out !== html) await writeFile(p, out);
            }
          }
        };
        await walk(root);
      },
    },
  };
}

// Sample books are noindex, so they and their collection pages stay out of the sitemap until real books are in.
const bookDir = new URL('./src/content/books/', import.meta.url);
const bookFiles = readdirSync(bookDir).filter((f) => f.endsWith('.md') && !f.startsWith('_'));
const samples = bookFiles.filter((f) => /^sample: true/m.test(readFileSync(new URL(f, bookDir), 'utf8'))).map((f) => f.replace('.md', ''));
const inSitemap = (/** @type {string} */ url) => !/\/journal\/$/.test(url) && !samples.some((id) => url.includes(`/books/${id}`)) && !(samples.length === bookFiles.length && /\/collections\/./.test(url));

// Pages live at /page/, so point links straight there and save visitors a redirect.
const trailingSlashes = {
  name: 'trailing-slashes',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const root = fileURLToPath(dir);
      for (const f of await readdir(root, { recursive: true })) {
        if (!f.endsWith('.html')) continue;
        const html = await readFile(join(root, f), 'utf8');
        await writeFile(join(root, f), html.replace(/(<a\b[^>]*?\shref=")(\/[^"?#.]*[^"?#./])(?=["?#])/g, '$1$2/'));
      }
    },
  },
};

const stripeOn = bookFiles.some((f) => !samples.includes(f.replace('.md', '')) && /^stripeUrl:/m.test(readFileSync(new URL(f, bookDir), 'utf8')));
const formsOn = !readFileSync(new URL('./src/data/site.json', import.meta.url), 'utf8').includes('YOUR_FORM_ID');

export default defineConfig({
  site,
  base,
  integrations: [sitemap({ filter: inSitemap }), trailingSlashes, llms(site, { samplesOnly: samples.length === bookFiles.length, formsOn, stripeOn }), prefixRootLinks(base)],
  vite: { plugins: [tailwindcss()] },
});
