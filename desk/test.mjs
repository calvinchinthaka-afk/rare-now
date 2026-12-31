import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import YAML from 'yaml';
import * as L from './lib.mjs';
import { Store } from './store.mjs';
import { addressLabels, packingSlips } from './print.mjs';

const make = () => {
  const root = mkdtempSync(join(tmpdir(), 'desk-')), repo = join(root, 'repo');
  for (const d of ['src/content/books', 'src/assets/images/books', 'src/data']) mkdirSync(join(repo, d), { recursive: true });
  writeFileSync(join(repo, 'src/data/site.json'), JSON.stringify({ categories: ['Fashion', 'Magazines'], tags: ['Rare', 'Signed', 'First Edition'] }));
  return new Store(repo, join(root, 'private'));
};
const full = { title: 'Test Book: Café', author: 'A. Writer', category: 'Fashion', condition: 'Good', conditionNote: 'Worn corners.', price: '20', tags: ['Signed'] };
const ready = (s, f = {}) => { const b = s.saveBook({ ...full, ...f }); writeFileSync(join(s.dir, 'photos', `${b.sku}-1.jpg`), 'x'); b.photos = [`${b.sku}-1.jpg`]; return b; };
const md = (s, b) => s.readMd(b.siteId).d;

// Laid out like eBay UK's orders report: blank first line, one summary row then a row per book, and a footer.
const heads = 'Sales record number,Order number,Buyer username,Buyer name,Post to name,Post to address 1,Post to address 2,Post to city,Post to county,Post to postcode,Post to country,Item number,Item title,Custom label,Quantity,Sold for,Postage and packaging,Paid on date,Post by date,Dispatched on date,Tracking number';
const orders = `\uFEFF\n${heads}\n
101,11-12345-67890,user1,Pat Buyer,"Pat ""P"" Buyer",1 Test Street,"Flat 2, Rear",London,,E1 1AA,United Kingdom,123456789012,Test Book,RN-0001,1,£20.00,£4.50,28-Dec-26,30-Dec-26,,
102,22-22222-22222,user2,Sam Two,Sam Two,2 Test Road,,Leeds,,LS1 1AA,United Kingdom,,,,2,"£1,030.00",£6.00,29-Dec-26,31-Dec-26,,
102,22-22222-22222,user2,,,,,,,,,223456789012,Book A,,1,"£1,000.00",,,,,
102,22-22222-22222,user2,,,,,,,,,323456789012,Book B,,1,£30.00,,,,,
\n3,record(s) downloaded,\nSeller ID : test`;

test('eBay orders report', () => {
  const o = L.readOrders(orders);
  assert.equal(o.length, 2);
  assert.deepEqual([o[0].buyer.name, o[0].buyer.a2, o[0].date, o[0].postBy, o[0].postage], ['Pat "P" Buyer', 'Flat 2, Rear', '2026-12-28', '2026-12-30', 4.5]);
  assert.deepEqual(o[1].lines.map((l) => [l.title, l.price]), [['Book A', 1000], ['Book B', 30]]);
  assert.equal(L.readOrders('a,b\n1,2'), null);
});
test('dates are read the UK way', () => {
  for (const d of ['28-Dec-26', '28 Dec 2026', 'Dec-28-26', '28/12/2026', '2026-12-28T10:00:00Z']) assert.equal(L.readDate(d), '2026-12-28', d);
  assert.equal(L.readDate('31/02/2026'), ''); assert.equal(L.addDays('2026-12-28', 14), '2027-01-11');
});
test('orders mark books sold, once', () => {
  const s = make(), b = ready(s, { ebayUrl: 'https://www.ebay.co.uk/itm/some-title/123456789012?hash=1' });
  assert.equal(b.ebayUrl, 'https://www.ebay.co.uk/itm/123456789012');
  s.putOnSite(b); assert.equal(md(s, b).status, 'available');
  const r = s.importOrders(orders);
  assert.equal(r.added, 2); assert.equal(r.notes.length, 2); assert.equal(b.status, 'sold'); assert.equal(md(s, b).status, 'sold');
  assert.deepEqual([s.importOrders(orders).added, s.data.orders.length], [0, 2]);
  s.cancelOrder(s.data.orders[0]);
  assert.equal(b.status, 'stock'); assert.equal(b.ebayUrl, undefined, 'the ended listing is unlinked'); assert.equal(md(s, b).ebayUrl, undefined);
});
test('a second sale of the same copy is flagged', () => {
  const s = make(), b = ready(s, { ebayUrl: '123456789012' });
  s.recordSale({ sku: b.sku, channel: 'stripe', price: '20' });
  assert.match(s.importOrders(orders).notes.join(), /sold twice/);
  s.cancelOrder(s.data.orders[1]); assert.equal(b.status, 'sold', 'cancelling the second sale keeps the first');
  assert.throws(() => s.recordSale({ sku: b.sku, channel: 'fair', price: 1 }), /already/);
});
test('active listings report', () => {
  const s = make(), b = s.saveBook({ title: 'Mine' });
  const csv = `Item number,Title,Variation details,Custom label (SKU),Available quantity,Currency,Start price,Current price\n123456789012,Mine on eBay,,${b.sku},1,GBP,£9.00,£9.00\n223456789012,"New, one",,X1,3,GBP,£5.00,£5.00`;
  const r = s.importListings(csv);
  assert.deepEqual([r.linked, r.added, r.notes.length], [1, 1, 1]);
  assert.equal(s.data.items[1].title, 'New, one'); assert.equal(s.importListings(csv).same, 2); assert.equal(s.data.items.length, 2);
  assert.throws(() => s.putOnSite(s.data.items[1]), /a category, a condition, a note on wear, a photo/);
});
test('eBay drafts file', () => {
  const b = { sku: 'RN-0001', ...full, price: 20, conditionNote: '<b>5" tear</b>', description: 'x\ny' };
  const rows = L.parseCsv(L.ebayDrafts([b], { bookCategory: '1', magazineCategory: '2', photoUrls: () => ['https://a/1.jpg', 'https://a/2.jpg'] }));
  assert.ok(rows.filter((r) => r.length > 1).every((r) => r.length === 11));
  const d = rows.at(-2)[0] === 'Draft' ? rows.at(-2) : rows.at(-1);
  assert.deepEqual([d[0], d[1], d[2], d[5], d[6], d[7], d[8], d[10]], ['Draft', 'RN-0001', '1', '20.00', '1', 'https://a/1.jpg|https://a/2.jpg', 'USED', 'FixedPrice']);
  assert.ok(d[9].includes('&lt;b&gt;5&quot; tear') && d[9].includes('x<br>y'));
  assert.ok(L.ebayTitle({ title: 'word '.repeat(30) }).length <= 80); assert.equal(L.ebayTitle({ ...b, year: 1995 }), 'Test Book: Café A. Writer 1995 Signed');
});
test('exports can’t run as spreadsheet formulas', () => {
  assert.match(L.toCsv([['=HYPERLINK("x")', '-5', '@a', '-cmd']]), /^"'=HYPERLINK.*,-5,'@a,'-cmd/);
});
test('website file keeps hand-made details', () => {
  const s = make(), b = ready(s); s.putOnSite(b);
  const f = join(s.books, `${b.siteId}.md`);
  assert.equal(b.siteId, 'test-book-cafe');
  writeFileSync(f, readFileSync(f, 'utf8').replace('price: 20', 'price: 25\ncollections: [Icons]\nwhySpecial: Nice'));
  s.sync(); assert.equal(b.price, 25);
  s.saveBook({ sku: b.sku, title: 'New title', price: '30' });
  const d = md(s, b); assert.deepEqual([d.price, d.collections, d.whySpecial, d.title, d.sku], [30, ['Icons'], 'Nice', 'New title', b.sku]);
  s.takeOffSite(b); assert.ok(!existsSync(f)); assert.equal(readdirSync(join(s.dir, 'taken-off-website')).length, 1);
  const c = ready(s), e = ready(s); s.putOnSite(c); s.putOnSite(e); assert.notEqual(c.siteId, e.siteId);
});
test('sample books are left alone, real hand-made ones are picked up', () => {
  const s = make();
  writeFileSync(join(s.books, 'fake.md'), '---\ntitle: Fake\nsample: true\n---\n');
  writeFileSync(join(s.books, 'real.md'), '---\ntitle: Real\nprice: 5\nstatus: sold\nadded: 2026-12-01\n---\nHello');
  s.sync(); s.sync();
  assert.deepEqual(s.data.items.map((b) => [b.title, b.status, b.description]), [['Real', 'sold', 'Hello']]);
});
test('buy links are checked', () => {
  const s = make();
  for (const l of ['https://evil.example/itm/123456789012', 'javascript:alert(1)', 'https://www.ebay.co.uk/str/shop']) assert.throws(() => s.saveBook({ title: 'x', ebayUrl: l }), /eBay listing link/);
  assert.throws(() => s.saveBook({ title: 'x', stripeUrl: 'https://buy.stripe.com.evil.example/a' }), /Stripe/);
  assert.throws(() => s.saveBook({ title: 'x', stripeUrl: 'https://buy.stripe.com/test_abc' }), /test link/);
  s.saveBook({ title: 'x', stripeUrl: 'https://buy.stripe.com/abc123' });
  assert.throws(() => s.saveBook({ title: 'y', stripeUrl: 'https://buy.stripe.com/abc123' }), /already uses/);
});
test('returns follow the website’s dates', () => {
  const s = make(), b = ready(s, { stripeUrl: 'https://buy.stripe.com/abc' }); s.putOnSite(b);
  const o = s.recordSale({ sku: b.sku, channel: 'stripe', price: '20', postage: '4', name: 'Pat', a1: '1 St' });
  assert.throws(() => s.startReturn({ order: o.id, reason: 'changed' }), /posted first/);
  o.status = 'posted';
  const r = s.startReturn({ order: o.id, line: '0', reason: 'changed', delivered: '2026-12-01', told: '2026-12-15' });
  assert.deepEqual(L.returnDates(r), { toldInTime: true, window: 14, sendBackBy: '2026-12-29', refundBy: '', weAreToPay: false });
  assert.equal(L.returnDates({ ...r, told: '2026-12-16' }).toldInTime, false);
  assert.throws(() => s.startReturn({ order: o.id, line: '0', reason: 'changed' }), /already has/);
  assert.equal(s.totals().sold, 1);
  s.updateReturn({ id: r.id, received: '2026-12-20', outcome: 'stock' });
  assert.equal(L.returnDates(r).refundBy, '2027-01-03'); assert.deepEqual([b.status, b.stripeUrl, md(s, b).status, s.totals().sold], ['stock', undefined, 'available', 0]);
  s.updateReturn({ id: r.id, refunded: '2026-12-21', amount: '24' }); assert.equal(r.status, 'done');
});
test('impact counts', () => {
  const s = make(); for (const k of ['sold', 'sold', 'given', 'lanka', 'recycled']) s.setStatus(s.saveBook({ title: k }), k);
  s.addLog({ kind: 'recycled', count: '10' });
  assert.deepEqual(s.totals(), { sold: 2, given: 1, lanka: 1, recycled: 11, rehomed: 3, owed: 1 });
  assert.throws(() => s.addLog({ kind: 'sold', count: 1 })); assert.throws(() => s.addLog({ kind: 'given', count: '1.5' }));
});
test('print pages escape what buyers type', () => {
  const o = { id: 'S-1', orderNo: '1', channel: 'ebay', date: '2026-12-28', postage: 1, buyer: { name: '<script>x</script>', a1: '1 St', postcode: 'e1 1aa', country: 'United Kingdom' }, lines: [{ sku: 'RN-0001', title: '<i>', price: 2 }] };
  for (const h of [addressLabels([o], { name: 'Rare Now' }), packingSlips([o], {}, 'rarenow.online')]) { assert.ok(!h.includes('<script>x')); assert.ok(h.includes('E1 1AA')); assert.ok(!h.includes('UNITED KINGDOM')); }
});
test('ISBN and saving', () => {
  assert.ok(L.isbnOk('978-0-306-40615-7') && L.isbnOk('0-8044-2957-X') && !L.isbnOk('9780306406158'));
  const s = make(); s.saveBook({ title: 'a' }); s.save(); s.save();
  assert.equal(new Store(s.repo, s.dir).data.items.length, 1); assert.equal(readdirSync(join(s.dir, 'backups')).length, 1);
});
