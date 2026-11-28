import { getCollection } from 'astro:content';

export const fmtDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });

export const gbp = (n: number) => `£${n.toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0 })}`;

/** All books, newest first ("Just in"). */
export const getBooks = async () =>
  (await getCollection('books')).sort((a, b) => b.data.added.valueOf() - a.data.added.valueOf());

export const clusters: Record<string, string> = {
  collecting: 'Collecting',
  'book-care': 'Book care & condition',
  zines: 'Zines & small press',
  sustainability: 'Sustainability',
  donating: 'Donating books',
  'sri-lanka': 'Sri Lanka outreach',
};

export const getJournal = async () =>
  (await getCollection('journal', (j) => import.meta.env.DEV || !j.data.draft))
    .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
