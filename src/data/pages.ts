import { colls } from '../lib/collections';
const links = (kind: string) => colls.filter((c) => c.kind === kind).map((c) => [c.title, `/collections/${c.slug}`]);

export const policyPages = [
  ['All policies', '/policies'], ['Environmental responsibility', '/environmental-responsibility'], ['Privacy and cookies', '/privacy'], ['Terms', '/terms'],
  ['Delivery', '/delivery'], ['Returns', '/returns'], ['Accessibility', '/accessibility'], ['Images and AI', '/images-and-ai'],
];
export const enquiries = [['Contact', '/contact'], ['Partnerships', '/partnerships'], ['Wholesale', '/wholesale'], ['Zines and collaborations', '/zines']];

// Used by the site map page.
export const siteMap: [string, string[][]][] = [
  ['Books', [['Shop all books', '/shop'], ['All collections', '/collections'], ...links('edit')]],
  ['Featured collections', links('featured')],
  ['Subjects', links('subject')],
  ['Give', [['Donate or recycle books', '/donate'], ['Sell your books', '/sell-books'], ['Book collection in London', '/book-collection-london'], ['Buy one, give one', '/#give'], ['Sri Lanka', '/sri-lanka']]],
  ['Guides', [['All guides', '/guides']]], // the guides themselves are added on the page
  ['Rare Now', [['Home', '/'], ['About', '/about'], ['Our mission', '/mission'], ['Events', '/events']]],
  ['Enquiries', enquiries],
  ['Policies', policyPages],
];
