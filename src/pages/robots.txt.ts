import type { APIRoute } from 'astro';

// Points search engines at the sitemap for whichever address the site is on.
export const GET: APIRoute = ({ site }) => {
  const sitemap = new URL(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/sitemap-index.xml`, site);
  return new Response(`User-agent: *\nAllow: /\nSitemap: ${sitemap}\n`);
};
