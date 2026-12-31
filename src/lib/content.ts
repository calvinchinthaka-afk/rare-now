import { getCollection } from 'astro:content';

export const fmtDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });

export const gbp = (n: number) => `£${n.toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0 })}`;

/** All books, newest first ("Just in"). */
export const getBooks = async () =>
  (await getCollection('books')).sort((a, b) => b.data.added.valueOf() - a.data.added.valueOf());

/** Which books are made-up samples. Notices change by themselves as real books come in. */
export const sampleState = async (): Promise<'all' | 'some' | 'none'> => {
  const books = await getCollection('books');
  return books.every((b) => b.data.sample) ? 'all' : books.some((b) => b.data.sample) ? 'some' : 'none';
};

/** True once a real book can be bought through Stripe. The policies mention Stripe only then. */
export const takesStripe = async () => (await getCollection('books')).some((b) => !b.data.sample && b.data.stripeUrl);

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
