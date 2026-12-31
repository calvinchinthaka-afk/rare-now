// The stock desk's records. Books are kept in a private folder next to the website's folder, because the website's
// code is public. A book that is "on the website" also has a Markdown file in src/content/books, like any other book.
import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync, copyFileSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import YAML from 'yaml';
import { slug, itemNo, ebayUrl, readListings, readOrders, addDays, isbnOk, reasons } from './lib.mjs';

export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
const oops = (m) => { throw Object.assign(new Error(m), { friendly: true }); };
const publicFields = ['title', 'author', 'edition', 'publisher', 'year', 'isbn', 'category', 'tags', 'condition', 'conditionNote', 'whySpecial', 'price', 'widthMm', 'ebayUrl', 'stripeUrl'];
const privateFields = ['location', 'source', 'cost', 'weightKg', 'notes'];

export class Store {
  constructor(repo, dir) {
    this.repo = repo; this.dir = dir;
    this.books = join(repo, 'src/content/books'); this.images = join(repo, 'src/assets/images/books');
    this.site = JSON.parse(readFileSync(join(repo, 'src/data/site.json'), 'utf8'));
    for (const d of ['photos', 'backups', 'taken-off-website']) mkdirSync(join(dir, d), { recursive: true, mode: 0o700 });
    this.file = join(dir, 'desk.json');
    this.data = existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8'))
      : { next: 1, items: [], orders: [], returns: [], log: [], settings: { name: 'Rare Now', returnAddress: '', bookCategory: '', magazineCategory: '', labelSize: '100x150' } };
  }

  save() {
    if (existsSync(this.file)) { const b = join(this.dir, 'backups', `desk-${today()}.json`); if (!existsSync(b)) copyFileSync(this.file, b); }
    writeFileSync(`${this.file}.new`, JSON.stringify(this.data, null, 1), { mode: 0o600 });
    renameSync(`${this.file}.new`, this.file);
  }

  // ── Website files ──
  readMd(id) {
    const m = readFileSync(join(this.books, `${id}.md`), 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!m) oops(`${id}.md has no details at the top.`);
    return { d: YAML.parse(m[1], { schema: 'core' }) ?? {}, body: m[2].trim() };
  }
  /** Picks up books added or changed by hand in src/content/books. The website's file wins. */
  sync() {
    let changed = false;
    const ids = readdirSync(this.books).filter((f) => f.endsWith('.md') && !f.startsWith('_')).map((f) => f.slice(0, -3));
    for (const id of ids) {
      const { d, body } = this.readMd(id);
      if (d.sample) continue;
      let b = this.data.items.find((x) => x.siteId === id);
      if (!b) { b = { sku: this.newSku(), siteId: id, status: 'stock', added: String(d.added ?? today()).slice(0, 10), photos: [] }; this.data.items.push(b); changed = true; }
      const before = JSON.stringify(b);
      for (const k of publicFields) { if (d[k] == null || d[k] === '') delete b[k]; else b[k] = d[k]; }
      b.description = body; b.onSite = true;
      b.sitePhotos = (d.photos ?? []).map((p) => basename(p.src));
      if (d.status === 'sold' && b.status === 'stock') b.status = 'sold';
      if (JSON.stringify(b) !== before) changed = true;
    }
    for (const b of this.data.items) if (b.onSite && !ids.includes(b.siteId)) { b.onSite = false; changed = true; }
    if (changed) this.save();
  }
  missing(b) {
    const need = [['title', 'a title'], ['category', 'a category'], ['condition', 'a condition'], ['conditionNote', 'a note on wear'], ['price', 'a price']].filter(([k]) => !b[k]).map(([, n]) => n);
    if (!b.photos?.length && !b.sitePhotos?.length) need.push('a photo');
    return need;
  }
  putOnSite(b) {
    const need = this.missing(b);
    if (need.length) oops(`Before this book can go on the website it needs ${need.join(', ')}.`);
    let old = { d: {}, body: '' };
    if (b.siteId && existsSync(join(this.books, `${b.siteId}.md`))) old = this.readMd(b.siteId);
    else {
      const base = slug(b.title); let id = base, n = 2;
      while (existsSync(join(this.books, `${id}.md`)) || this.data.items.some((x) => x !== b && x.siteId === id)) id = `${base}-${n++}`;
      b.siteId = id;
    }
    // Photos: the first is the cover. File names never repeat, so an old photo is never shown by mistake.
    let photos = old.d.photos ?? [];
    if (b.photos?.length) {
      photos = b.photos.map((f, i) => {
        const name = `${b.siteId}-${f.replace(/^.*?-(?=\d+\.)/, '')}`;
        if (!existsSync(join(this.images, name))) copyFileSync(join(this.dir, 'photos', f), join(this.images, name));
        const src = `../../assets/images/books/${name}`;
        return photos.find((p) => p.src === src) ?? { src, alt: i === 0 ? `Front cover of ${b.title}` : `${b.title}, photo ${i + 1}` };
      });
    }
    const d = { ...old.d };
    for (const k of publicFields) { if (b[k] == null || b[k] === '' || (Array.isArray(b[k]) && !b[k].length)) delete d[k]; else d[k] = b[k]; }
    Object.assign(d, { sku: b.sku, photos, status: b.status === 'stock' ? 'available' : 'sold', added: String(d.added ?? today()).slice(0, 10) });
    writeFileSync(join(this.books, `${b.siteId}.md`), `---\n${YAML.stringify(d, { lineWidth: 0 })}---\n${b.description ? `\n${b.description}\n` : ''}`);
    b.onSite = true; b.sitePhotos = photos.map((p) => basename(p.src));
  }
  /** Moves the book's page to the private folder. Nothing is deleted. */
  takeOffSite(b) {
    if (!b.onSite) return;
    renameSync(join(this.books, `${b.siteId}.md`), join(this.dir, 'taken-off-website', `${b.siteId}-${Date.now()}.md`));
    if (!b.photos?.length) b.photos = (b.sitePhotos ?? []).map((f, i) => { const n = `${b.sku}-${Date.now() + i}.${f.split('.').pop()}`; copyFileSync(join(this.images, f), join(this.dir, 'photos', n)); return n; });
    b.onSite = false; b.sitePhotos = [];
  }

  // ── Books ──
  newSku() { return `RN-${String(this.data.next++).padStart(4, '0')}`; }
  item(sku) { return this.data.items.find((b) => b.sku === sku) ?? oops('That book isn’t in the stock list.'); }
  order(id) { return this.data.orders.find((o) => o.id === id) ?? oops('That order isn’t in the list.'); }

  saveBook(f) {
    const v = {};
    for (const k of [...publicFields, 'description', ...privateFields]) if (k in f) v[k] = typeof f[k] === 'string' ? f[k].trim() : f[k];
    if (!v.title) oops('Give the book a title.');
    for (const [k, n] of [['price', 'price'], ['cost', 'cost'], ['weightKg', 'weight'], ['year', 'year'], ['widthMm', 'width']]) {
      if (v[k] === '' || v[k] == null) { delete v[k]; f[k] = ''; continue; }
      v[k] = Number(v[k]); if (!Number.isFinite(v[k]) || v[k] < 0) oops(`The ${n} needs to be a number.`);
    }
    if (v.isbn && !isbnOk(v.isbn)) oops('That ISBN doesn’t add up. Check the digits.');
    if (v.ebayUrl) {
      const no = /^\d{9,14}$/.test(v.ebayUrl) ? v.ebayUrl : /^https:\/\/(www\.|m\.)?ebay\.(co\.uk|com)\//.test(v.ebayUrl) ? itemNo(v.ebayUrl) : '';
      if (!no) oops('That isn’t an eBay listing link. It should look like https://www.ebay.co.uk/itm/123456789012.');
      v.ebayUrl = ebayUrl(no);
    }
    if (v.stripeUrl && !/^https:\/\/buy\.stripe\.com\/[\w-]+$/.test(v.stripeUrl)) oops('That isn’t a Stripe payment link. It should start with https://buy.stripe.com/.');
    if (/^https:\/\/buy\.stripe\.com\/test_/.test(v.stripeUrl ?? '')) oops('That’s a Stripe test link, so nobody could really pay. Copy the live link.');
    for (const k of ['ebayUrl', 'stripeUrl']) { const o = v[k] && this.data.items.find((x) => x.sku !== f.sku && x.status === 'stock' && x[k] === v[k]); if (o) oops(`${o.sku} (${o.title}) already uses that link.`); }
    if (v.category && !this.site.categories.includes(v.category)) oops('Choose a category from the list.');
    if (v.tags) v.tags = v.tags.filter((t) => this.site.tags.includes(t));
    let b;
    if (f.sku) b = this.item(f.sku);
    else { b = { sku: this.newSku(), status: 'stock', added: today(), photos: [] }; this.data.items.push(b); }
    for (const k of [...publicFields, 'description', ...privateFields]) if (k in f) { if (k in v && v[k] !== '') b[k] = v[k]; else delete b[k]; }
    if (b.onSite) this.putOnSite(b);
    return b;
  }
  setStatus(b, status) {
    if (!['stock', 'sold', 'given', 'lanka', 'recycled'].includes(status)) oops('Choose what happened to the book.');
    b.status = status; b.statusDate = today();
    if (status === 'stock') { // the listing it sold through has ended, so its link would lead nowhere
      if (b.soldVia === 'ebay' || b.linksClosed) delete b.ebayUrl;
      if (b.soldVia === 'stripe' || b.linksClosed) delete b.stripeUrl;
      delete b.linksClosed;
    }
    if (status !== 'sold') delete b.soldVia;
    if (b.onSite) status === 'stock' || status === 'sold' ? this.putOnSite(b) : this.takeOffSite(b);
  }

  // ── eBay files in ──
  importListings(text) {
    const rows = readListings(text) ?? oops('This doesn’t look like eBay’s active listings report. It needs “Item number” and “Title” columns.');
    const out = { linked: 0, added: 0, same: 0, notes: [] };
    for (const l of rows) {
      const url = ebayUrl(l.no);
      const b = this.data.items.find((x) => x.ebayUrl === url) ?? this.data.items.find((x) => x.status === 'stock' && l.label && (x.sku === l.label || x.ebayLabel === l.label));
      if (b) {
        if (b.status !== 'stock') out.notes.push(`${b.sku} ${b.title} is marked ${b.status === 'sold' ? 'sold' : 'gone'} here but is still listed on eBay.`);
        if (b.ebayUrl === url) out.same++;
        else { b.ebayUrl = url; out.linked++; if (b.onSite) this.putOnSite(b); }
        if (b.price && l.price && b.price !== l.price) out.notes.push(`${b.sku} ${b.title}: £${b.price.toFixed(2)} here, £${l.price.toFixed(2)} on eBay.`);
      } else {
        this.data.items.push({ sku: this.newSku(), status: 'stock', added: today(), photos: [], title: l.title, ...(l.price ? { price: l.price } : {}), ebayUrl: url, ...(l.label ? { ebayLabel: l.label } : {}) });
        out.added++;
        if (l.quantity > 1) out.notes.push(`${l.title}: eBay has ${l.quantity} copies. It’s one line here.`);
      }
    }
    return out;
  }
  importOrders(text) {
    const rows = readOrders(text) ?? oops('This doesn’t look like eBay’s orders report. It needs “Order number” and “Item title” columns.');
    const out = { added: 0, same: 0, notes: [] };
    for (const r of rows) {
      const old = this.data.orders.find((x) => x.channel === 'ebay' && x.orderNo === r.orderNo);
      if (old) { out.same++; if (r.posted && old.status === 'new') Object.assign(old, { status: 'posted', posted: r.posted, tracking: old.tracking || r.tracking }); continue; }
      const lines = r.lines.map((l) => {
        const b = this.data.items.find((x) => l.no && itemNo(x.ebayUrl) === l.no) ?? this.data.items.find((x) => l.label && (x.sku === l.label || x.ebayLabel === l.label));
        if (!b) out.notes.push(`${l.title} isn’t in your stock list, so check it by hand.`);
        else if (b.status !== 'stock') out.notes.push(`${b.sku} ${b.title} was already marked ${b.status === 'sold' ? 'sold' : 'gone'}. Check it hasn’t been sold twice.`);
        return { sku: b?.sku ?? '', title: b?.title ?? l.title, price: l.price };
      });
      this.addOrder({ channel: 'ebay', orderNo: r.orderNo, date: r.date, postBy: r.postBy, buyer: r.buyer, postage: r.postage, lines, ...(r.posted ? { status: 'posted', posted: r.posted, tracking: r.tracking } : {}) });
      out.added++;
    }
    return out;
  }

  // ── Sales ──
  addOrder(f) {
    const o = { id: `S-${Date.now().toString(36).toUpperCase()}${this.data.orders.length}`, status: 'new', postage: 0, tracking: '', ...f, date: f.date || today() };
    for (const l of o.lines) {
      const b = l.sku && this.item(l.sku);
      if (b && b.status === 'stock') { this.setStatus(b, 'sold'); b.soldVia = o.channel; l.took = true; }
    }
    this.data.orders.push(o);
    return o;
  }
  recordSale(f) {
    const b = this.item(f.sku);
    if (b.status !== 'stock') oops('That book is already marked as gone.');
    if (!['ebay', 'stripe', 'fair', 'other'].includes(f.channel)) oops('Choose where it sold.');
    const n = (v, what) => { const x = Number(v || 0); return Number.isFinite(x) && x >= 0 ? x : oops(`The ${what} needs to be a number.`); };
    const buyer = {}; for (const k of ['name', 'a1', 'a2', 'city', 'county', 'postcode', 'country']) buyer[k] = String(f[k] ?? '').trim();
    return this.addOrder({ channel: f.channel, orderNo: String(f.orderNo ?? '').trim(), date: f.date, buyer, postage: n(f.postage, 'postage'), lines: [{ sku: b.sku, title: b.title, price: n(f.price, 'price') }], ...(f.channel === 'fair' ? { status: 'posted', posted: f.date || today() } : {}) });
  }
  cancelOrder(o) {
    if (this.data.returns.some((r) => r.order === o.id)) oops('This order has a return. Finish the return instead.');
    for (const l of o.lines) if (l.took) { const b = this.item(l.sku); if (b.status === 'sold') this.setStatus(b, 'stock'); }
    o.status = 'cancelled';
  }

  // ── Returns ──
  startReturn(f) {
    const o = this.order(f.order);
    const l = o.lines[Number(f.line) || 0] ?? oops('Choose the book.');
    if (!reasons[f.reason]) oops('Choose a reason.');
    if (o.status !== 'posted') oops('Mark the order as posted first. If it hasn’t gone yet, cancel the order instead.');
    if (this.data.returns.some((r) => r.order === o.id && r.line === (Number(f.line) || 0))) oops('That book already has a return.');
    const r = { id: `R-${String(this.data.returns.length + 1).padStart(4, '0')}`, order: o.id, line: Number(f.line) || 0, sku: l.sku, title: l.title, reason: f.reason, told: f.told || today(), delivered: f.delivered || '', notes: String(f.notes ?? '').trim(), status: 'open' };
    if (r.delivered && r.delivered > r.told) oops('The delivery date is after the day they told you.');
    this.data.returns.push(r);
    return r;
  }
  updateReturn(f) {
    const r = this.data.returns.find((x) => x.id === f.id) ?? oops('That return isn’t in the list.');
    if (f.received) {
      if (r.status !== 'open') oops('That return is already back.');
      if (!['stock', 'given', 'lanka', 'recycled'].includes(f.outcome)) oops('Choose what happens to the book now.');
      Object.assign(r, { received: f.received, outcome: f.outcome, status: 'back' });
      if (r.sku) this.setStatus(this.item(r.sku), f.outcome);
    }
    if (f.refunded) {
      const n = Number(f.amount); if (!Number.isFinite(n) || n < 0) oops('The refund needs to be a number.');
      Object.assign(r, { refunded: f.refunded, amount: n, status: r.received ? 'done' : 'refunded' });
    }
    if (r.received && r.refunded) r.status = 'done';
    return r;
  }

  /** Real counts, for the impact numbers. */
  totals() {
    const n = { sold: 0, given: 0, lanka: 0, recycled: 0 };
    for (const b of this.data.items) if (b.status in n) n[b.status]++;
    for (const o of this.data.orders) if (o.status !== 'cancelled') n.sold += o.lines.filter((l, i) => !l.sku && !this.data.returns.some((r) => r.order === o.id && r.line === i && r.received)).length;
    for (const e of this.data.log) n[e.kind] += e.count;
    return { ...n, rehomed: n.sold + n.given, owed: Math.max(0, n.sold - n.lanka) };
  }
  addLog(f) {
    const count = Number(f.count);
    if (!['given', 'lanka', 'recycled'].includes(f.kind) || !Number.isInteger(count) || count < 1) oops('Enter a whole number of books.');
    this.data.log.push({ date: f.date || today(), kind: f.kind, count, note: String(f.note ?? '').trim() });
  }
}
