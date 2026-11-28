import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getJournal } from '../lib/content';
import site from '../data/site.json';

export async function GET(context: APIContext) {
  const posts = await getJournal();
  return rss({
    title: `${site.name} Journal`,
    description: site.description,
    site: context.site!,
    items: posts.map((p) => ({ title: p.data.title, description: p.data.description, pubDate: p.data.date, link: `/journal/${p.id}/`, author: p.data.author })),
    customData: '<language>en-gb</language>',
  });
}
