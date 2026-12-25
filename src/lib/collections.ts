import type { CollectionEntry } from 'astro:content';
import site from '../data/site.json';

type Book = CollectionEntry<'books'>;
export interface Coll { slug: string; title: string; line: string; tone: string; kind: 'edit' | 'featured' | 'subject'; pick: (books: Book[]) => Book[] }

const subject: Record<string, [string, string]> = {
  Fashion: ['Monographs, lookbooks and the books stylists hide from each other.', '#ff2e93'],
  Design: ['Furniture, type and things worth staring at.', '#f26430'],
  Architecture: ['Buildings, plans and a lot of concrete.', '#8fc3f7'],
  Art: ['Exhibition catalogues and artists’ books.', '#e6ff00'],
  Photography: ['Books where the order of the pictures matters.', '#f9d34c'],
  Magazines: ['Back issues, first issues and one-offs.', '#f7a8d4'],
  Zines: ['Small runs, staples and strong opinions.', '#e6ff00'],
};

// `books` always arrives newest first.
export const colls: Coll[] = [
  { slug: 'new-arrivals', kind: 'edit', title: 'New arrivals', line: 'The latest books on the shelf.', tone: '#e6ff00', pick: (b) => b.slice(0, 8) },
  { slug: 'best-sellers', kind: 'edit', title: 'Best sellers', line: 'The ones that never stay long.', tone: '#ff2e93', pick: (b) => b.filter((x) => x.data.bestseller) },
  { slug: 'signed-and-special-editions', kind: 'edit', title: 'Signed and special editions', line: 'Signed copies, first editions and last copies.', tone: '#f9d34c', pick: (b) => b.filter((x) => x.data.tags.some((t) => ['Signed', 'First Edition', 'Last Copy'].includes(t))) },
  { slug: 'coffee-table-books', kind: 'featured', title: 'Coffee table books', line: 'Big, heavy and made to be left open.', tone: '#8fc3f7', pick: (b) => b.filter((x) => x.data.widthMm >= 230) },
  { slug: 'icons', kind: 'featured', title: 'The icons', line: 'Books people keep going back to.', tone: '#f26430', pick: (b) => b.filter((x) => x.data.collections.includes('Icons')) },
  { slug: 'london', kind: 'featured', title: 'The London shelf', line: 'Night buses, tower blocks and club kids.', tone: '#f7a8d4', pick: (b) => b.filter((x) => x.data.collections.includes('London')) },
  ...site.categories.map((c): Coll => ({ slug: c.toLowerCase(), kind: 'subject', title: c, line: subject[c]?.[0] ?? '', tone: subject[c]?.[1] ?? '#e6ff00', pick: (b) => b.filter((x) => x.data.category === c) })),
];

/** The small label in the corner of a book tile. */
export const labelFor = (b: Book) => {
  const d = b.data;
  if (d.status === 'sold') return 'Found a new home';
  const tag = (['Signed', 'First Edition', 'Last Copy'] as const).find((t) => d.tags.includes(t));
  if (tag) return { Signed: 'Signed', 'First Edition': 'First edition', 'Last Copy': 'Last copy' }[tag];
  return d.bestseller ? 'Best seller' : undefined;
};
