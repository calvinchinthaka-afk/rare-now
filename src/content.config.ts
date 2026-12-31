import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import site from './data/site.json';

// Each collection is a folder of Markdown files in src/content/<name>/.
// The file name becomes the URL: books/paper-silhouettes.md -> /books/paper-silhouettes
// Files starting with _ are templates and are ignored.
const md = (dir: string) => glob({ pattern: '**/[^_]*.md', base: `./src/content/${dir}` });

const books = defineCollection({
  loader: md('books'),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      author: z.string().optional(),
      edition: z.string().optional(), // short line under the title, e.g. "Magazine, issue 4"
      widthMm: z.number().default(220), // real width of the book: sets its size on the shelf
      sample: z.boolean().default(false), // made-up book: shown as a sample, can't be bought
      publisher: z.string().optional(),
      year: z.number().optional(),
      category: z.enum(site.categories as [string, ...string[]]),
      tags: z.array(z.enum(site.tags as [string, ...string[]])).default([]),
      condition: z.enum(['As new', 'Fine', 'Very good', 'Good', 'Fair']),
      conditionNote: z.string(), // honest note on wear
      whySpecial: z.string().optional(), // a line from Calvin on why it's special
      price: z.number(), // in pounds, e.g. 45
      photos: z.array(z.object({ src: image(), alt: z.string() })).min(1), // first = cover
      ebayUrl: z.string().url().optional(),
      stripeUrl: z.string().regex(/^https:\/\/buy\.stripe\.com\//).optional(), // Stripe payment link, limited to 1 payment
      sku: z.string().optional(), // stock number, added by the stock desk
      status: z.enum(['available', 'sold']).default('available'),
      added: z.coerce.date(), // used for "Just in" sorting and the latest drops feed
      bestseller: z.boolean().default(false), // adds the Best seller label and page
      collections: z.array(z.enum(['Icons', 'London'])).default([]), // hand-picked collections, see src/lib/collections.ts
      featured: z.boolean().default(false), // shows in "Featured rare finds" on the home page
      isbn: z.string().optional(),
    }),
});

const events = defineCollection({
  loader: md('events'),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      date: z.coerce.date(),
      location: z.string(),
      summary: z.string(),
      link: z.string().url().optional(),
      photos: z.array(z.object({ src: image(), alt: z.string() })).default([]),
    }),
});

// Sri Lanka outreach updates: deliveries, partner schools and libraries.
const outreach = defineCollection({
  loader: md('outreach'),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      date: z.coerce.date(),
      place: z.string(),
      books: z.number().optional(), // how many books this update delivered
      photo: image().optional(),
      photoAlt: z.string().optional(),
    }),
});

const journal = defineCollection({
  loader: md('journal'),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string(),
      date: z.coerce.date(),
      updated: z.coerce.date().optional(),
      author: z.string().default('Calvin'),
      cluster: z.enum(['collecting', 'book-care', 'zines', 'sustainability', 'donating', 'sri-lanka']),
      pillar: z.boolean().default(false),
      cover: image(),
      coverAlt: z.string(),
      cta: z.enum(['shop', 'donate', 'organisations', 'mission']).default('shop'),
      shopCategory: z.enum(site.categories as [string, ...string[]]).optional(), // shows books from this category under the article
      target: z.array(z.string()).default([]),
      draft: z.boolean().default(false),
    }),
});

export const collections = { books, events, outreach, journal };
