// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// ── Where the site lives ──────────────────────────────────────────────
// For now the site is served from GitHub's address:
//   https://calvinchinthaka-afk.github.io/rare-now/
// To switch to rarenow.online once its DNS points at GitHub:
//   1. set USE_CUSTOM_DOMAIN = true
//   2. create public/CNAME containing: rarenow.online
//   3. in the repo: Settings → Pages → Custom domain → rarenow.online
const USE_CUSTOM_DOMAIN = false;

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

export default defineConfig({
  site,
  base,
  integrations: [sitemap(), prefixRootLinks(base)],
  vite: { plugins: [tailwindcss()] },
});
