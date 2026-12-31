// After each build: fills in the {{status}} line in llms.txt, and writes llms-full.txt from the finished pages.
// Every page linked in llms.txt goes into the full file, except the ones in `skip`.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const skip = ['/shop/', '/collections/', '/site-map/', '/contact/', '/events/'];
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'", '#x27': "'" };
const inline = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&(#?\w+);/g, (m, e) => entities[e] ?? m).replace(/\s+/g, ' ').replace(/ ([.,;:?!)])/g, '$1').trim();

export function toText(html, site) {
  let h = html.match(/<main[^>]*>([\s\S]*?)<\/main>/)?.[1] ?? '';
  h = h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|svg|form|nav|button)\b[\s\S]*?<\/\1>/g, '')
    .replace(/<p[^>]*role="note"[^>]*>[\s\S]*?<\/p>/g, '')
    .replace(/<section class="sorter"[\s\S]*?<\/section>/g, '')
    .split(/<section[^>]*>\s*<h2>Got books to pass on\?/)[0];
  h = h.replace(/<a\b[^>]*?href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (_, u, t) => (u.startsWith('#') ? (/class="btn/.test(_) ? '' : t) : `[${inline(t)}](${new URL(u, site)})`));
  h = h.replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/g, (_, t) => { let n = 0; return `\n\n${t.replace(/<li[^>]*>/g, () => `\n${++n}. `)}\n\n`; });
  h = h.replace(/<h([1-4])[^>]*>([\s\S]*?)<\/h\1>/g, (_, n, t) => `\n\n${'#'.repeat(+n + 1)} ${inline(t)}\n\n`)
    .replace(/<summary[^>]*>([\s\S]*?)<\/summary>/g, (_, t) => `\n\n#### ${inline(t)}\n\n`)
    .replace(/<li[^>]*>/g, '\n- ').replace(/<\/(b|dt|strong)>(?=\s*(<(p|dd)\b|[A-Z]))/g, ': ').replace(/<dt[^>]*>/g, '\n- ').replace(/<br\s*\/?>/g, ' ')
    .replace(/((?:-|\d+\.) [^\n]*?: )\s*<(p|dd)\b[^>]*>/g, '$1').replace(/<\/?(p|div|section|article|ul|ol|dl|details|figure|table|tr)\b[^>]*>/g, '\n\n');
  return h.split('\n').map(inline).join('\n').replace(/\)\[/g, ') [').replace(/^-\s*$/gm, '').replace(/^- *\n+(?=\S)/gm, '- ').replace(/\n{3,}/g, '\n\n').replace(/(?<=^(?:-|\d+\.) [^\n]*)\n\n(?=(?:-|\d+\.) )/gm, '\n').trim();
}

export const llms = (site, { samplesOnly, formsOn, stripeOn }) => ({
  name: 'llms',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const root = fileURLToPath(dir);
      const status = [
        samplesOnly && 'The site is new. The books, covers and prices in the shop are samples and are not for sale yet.',
        !formsOn && 'The contact, donation, selling and collection forms are not switched on yet.',
      ].filter(Boolean).join(' ');
      const short = (await readFile(join(root, 'llms.txt'), 'utf8')).replace('{{status}}\n\n', status ? `${status}\n\n` : '')
        .replace('{{selling}}', stripeOn ? 'sales go through this site, paid by Stripe, and through eBay' : 'sales go through eBay');
      await writeFile(join(root, 'llms.txt'), short);
      const paths = [...short.matchAll(/\]\(https:\/\/rarenow\.online(\/[^)]*\/)\)/g)].map((m) => m[1]).filter((p) => !skip.includes(p));
      const pages = await Promise.all(paths.map(async (p) => `---\n\nSource: ${new URL(p, site)}\n\n${toText(await readFile(join(root, p, 'index.html'), 'utf8'), new URL(p, site))}`));
      await writeFile(join(root, 'llms-full.txt'), `${short.split('\n## ')[0].trim()}\n\n${pages.join('\n\n')}\n`);
    },
  },
});
