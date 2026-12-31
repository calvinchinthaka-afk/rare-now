// The parts of the stock desk that don't touch files or the network, so they can be tested on their own.

// ── CSV ──
export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 12).join('\n');
  const count = (c) => first.split(c).length;
  const sep = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0];
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim().replace(/^="?(.*?)"?$/, '$1')));
}

// Spreadsheet programs run cells that start with = + - @ as formulas. Buyers type some of these, so stop that.
const safe = (v) => { const s = String(v ?? ''); return /^[=+@\t\r]/.test(s) || /^-(?!\d+(\.\d+)?$)/.test(s) ? `'${s}` : s; };
export const toCsv = (rows) => rows.map((r) => r.map((v) => { const s = safe(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n') + '\r\n';

const key = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
/** Finds the heading row, wherever it is, and gives back one object per row. */
export function table(text, mustHave) {
  const rows = parseCsv(text);
  const at = rows.findIndex((r) => { const k = r.map(key); return mustHave.every((names) => names.some((n) => k.includes(key(n)))); });
  if (at < 0) return null;
  const heads = rows[at].map(key);
  return rows.slice(at + 1).filter((r) => r.some(Boolean)).map((r) => (...names) => {
    for (const n of names) { const i = heads.indexOf(key(n)); if (i >= 0 && r[i]) return r[i]; }
    return '';
  });
}

export const money = (s) => { const n = Number(String(s ?? '').replace(/[^0-9.-]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; };

// ── Dates, always YYYY-MM-DD ──
const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (y, m, d) => { y = +y < 100 ? 2000 + +y : +y; const t = new Date(Date.UTC(y, m - 1, +d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === +d ? t.toISOString().slice(0, 10) : ''; };
export function readDate(s) {
  s = String(s ?? '').trim();
  let m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return iso(m[1], +m[2], m[3]);
  if ((m = s.match(/^(\d{1,2})[- ]([A-Za-z]{3})[a-z]*[-, ]+(\d{2,4})/))) return iso(m[3], months.indexOf(m[2].toLowerCase()) + 1, m[1]);
  if ((m = s.match(/^([A-Za-z]{3})[a-z]*[- ](\d{1,2})[-, ]+(\d{2,4})/))) return iso(m[3], months.indexOf(m[1].toLowerCase()) + 1, m[2]);
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/))) return iso(m[3], +m[2], m[1]); // UK order
  return '';
}
export const addDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

// ── eBay ──
export const itemNo = (url) => String(url ?? '').match(/\/itm\/(?:[^/?]+\/)?(\d{9,14})/)?.[1] ?? '';
export const ebayUrl = (no) => `https://www.ebay.co.uk/itm/${no}`;

/** Seller Hub → Reports → active listings. */
export function readListings(text) {
  const rows = table(text, [['Item number', 'Item ID', 'ItemID'], ['Title', 'Item title']]);
  if (!rows) return null;
  return rows.map((g) => ({
    no: g('Item number', 'Item ID', 'ItemID').replace(/\D/g, ''),
    title: g('Title', 'Item title'),
    label: g('Custom label (SKU)', 'Custom label', 'SKU'),
    price: money(g('Current price', 'Start price', 'Price')),
    quantity: Number(g('Available quantity', 'Quantity available', 'Quantity') || 1),
  })).filter((l) => /^\d{9,14}$/.test(l.no) && l.title);
}

/** Seller Hub → Orders → Download report. An order with several books has one row for the order, then one for each book. */
export function readOrders(text) {
  const rows = table(text, [['Order number'], ['Item number'], ['Item title']]);
  if (!rows) return null;
  const orders = new Map();
  for (const g of rows) {
    const no = g('Order number');
    if (!/^[\d-]{6,}$/.test(no)) continue; // the footer lines
    const o = orders.get(no) ?? { orderNo: no, buyer: {}, lines: [] };
    const b = {
      name: g('Post to name', 'Ship to name', 'Buyer name'),
      a1: g('Post to address 1', 'Ship to address 1', 'Buyer address 1'), a2: g('Post to address 2', 'Ship to address 2', 'Buyer address 2'),
      city: g('Post to city', 'Ship to city', 'Buyer city'), county: g('Post to county', 'Ship to state', 'Buyer county'),
      postcode: g('Post to postcode', 'Ship to zip', 'Buyer postcode'), country: g('Post to country', 'Ship to country', 'Buyer country'),
    };
    for (const k in b) o.buyer[k] ||= b[k];
    o.date ||= readDate(g('Paid on date', 'Sale date'));
    o.postBy ||= readDate(g('Post by date', 'Ship by date'));
    o.posted ||= readDate(g('Dispatched on date', 'Posted on date', 'Shipped on date'));
    o.tracking ||= g('Tracking number');
    o.postage ||= money(g('Postage and packaging', 'Shipping and handling'));
    if (g('Item title') || g('Item number')) o.lines.push({ no: g('Item number').replace(/\D/g, ''), title: g('Item title'), label: g('Custom label', 'Custom label (SKU)'), quantity: Number(g('Quantity') || 1), price: money(g('Sold for')) });
    orders.set(no, o);
  }
  return [...orders.values()].filter((o) => o.lines.length);
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** eBay's "Create drafts" file. Drafts are private until they are finished and listed on eBay. */
export function ebayDrafts(items, { bookCategory, magazineCategory, photoUrls = () => [] }) {
  const pad = (a) => [...a, ...Array(11 - a.length).fill('')];
  return toCsv([
    pad(['#INFO', 'Version=0.0.2', 'Template= eBay-draft-listings-template_GB']),
    pad(['#INFO Action and Category ID are required fields.']),
    pad(["#INFO After you've uploaded your drafts, finish them here: https://www.ebay.co.uk/sh/lst/drafts"]),
    pad(['#INFO']),
    ['Action(SiteID=UK|Country=GB|Currency=GBP|Version=1193|CC=UTF-8)', 'Custom label (SKU)', 'Category ID', 'Title', 'UPC', 'Price', 'Quantity', 'Item photo URL', 'Condition ID', 'Description', 'Format'],
    ...items.map((b) => ['Draft', b.sku, ['Magazines', 'Zines'].includes(b.category) ? magazineCategory : bookCategory, ebayTitle(b), '', b.price ? b.price.toFixed(2) : '', 1, photoUrls(b).join('|'), 'USED', ebayText(b), 'FixedPrice']),
  ]);
}
/** At most 80 characters, dropping whole details rather than cutting a word. */
export function ebayTitle(b) {
  let t = b.title.trim();
  if (t.length > 80) return t.slice(0, 81).replace(/\s+\S*$/, '').slice(0, 80);
  for (const part of [b.author, b.edition, b.year, ...(b.tags ?? []).filter((x) => ['Signed', 'First Edition'].includes(x)), b.publisher]) {
    if (part && !t.toLowerCase().includes(String(part).toLowerCase()) && t.length + 1 + String(part).length <= 80) t += ` ${part}`;
  }
  return t;
}
const ebayText = (b) => [
  [b.title, b.author && `by ${b.author}`].filter(Boolean).join(' '),
  [b.edition, b.publisher, b.year, b.isbn && `ISBN ${b.isbn}`].filter(Boolean).join(', '),
  [b.condition && `Condition: ${b.condition}.`, b.conditionNote].filter(Boolean).join(' '),
  b.description,
].filter(Boolean).map((p) => `<p>${esc(p).replace(/\r?\n/g, '<br>')}</p>`).join('');

/** For Royal Mail Click & Drop → Orders → Import. Match the columns once and it remembers them. */
export const clickAndDrop = (orders, weightOf) => toCsv([
  ['Order reference', 'Full name', 'Address line 1', 'Address line 2', 'City', 'County', 'Postcode', 'Country', 'Weight (kg)', 'Sub-total', 'Shipping cost', 'Product name'],
  ...orders.map((o) => [o.orderNo || o.id, o.buyer.name, o.buyer.a1, o.buyer.a2, o.buyer.city, o.buyer.county, o.buyer.postcode, o.buyer.country || 'United Kingdom', weightOf(o) || '', sum(o).toFixed(2), (o.postage || 0).toFixed(2), o.lines.map((l) => l.title).join('; ').slice(0, 100)]),
]);
export const sum = (o) => o.lines.reduce((n, l) => n + (l.price || 0), 0);

// ── Returns. The day counts match the website's returns page. ──
export const reasons = { changed: 'Changed their mind', faulty: 'Faulty', described: 'Not as described', damaged: 'Damaged in the post' };
export function returnDates(r) {
  const window = r.reason === 'changed' ? 14 : 30;
  return {
    toldInTime: r.delivered ? r.told <= addDays(r.delivered, window) : null,
    window,
    sendBackBy: r.reason === 'changed' ? addDays(r.told, 14) : '',
    refundBy: r.received ? addDays(r.received, 14) : '',
    weAreToPay: r.reason !== 'changed',
  };
}

// ── Barcode for shelf labels (Code 39, which phone apps and cheap scanners read) ──
const C39 = Object.fromEntries('0:000110100 1:100100001 2:001100001 3:101100000 4:000110001 5:100110000 6:001110000 7:000100101 8:100100100 9:001100100 A:100001001 B:001001001 C:101001000 D:000011001 E:100011000 F:001011000 G:000001101 H:100001100 I:001001100 J:000011100 K:100000011 L:001000011 M:101000010 N:000010011 O:100010010 P:001010010 Q:000000111 R:100000110 S:001000110 T:000010110 U:110000001 V:011000001 W:111000000 X:010010001 Y:110010000 Z:011010000 -:010000101 *:010010100'.split(' ').map((p) => [p[0], p.slice(2)]));
export function barcode(text) {
  let x = 10, bars = '';
  for (const c of `*${text.toUpperCase()}*`) {
    if (!C39[c]) throw new Error(`Can't put "${c}" in a barcode`);
    [...C39[c]].forEach((w, i) => { const n = w === '1' ? 3 : 1; if (i % 2 === 0) bars += `<rect x="${x}" width="${n}" height="30"/>`; x += n; });
    x += 1;
  }
  return `<svg class="bar" viewBox="0 0 ${x + 9} 30" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="Barcode ${esc(text)}">${bars}</svg>`;
}

export function isbnOk(s) {
  s = String(s).replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{13}$/.test(s)) return [...s].reduce((n, d, i) => n + d * (i % 2 ? 3 : 1), 0) % 10 === 0;
  if (/^\d{9}[\dX]$/.test(s)) return [...s].reduce((n, d, i) => n + (d === 'X' ? 10 : +d) * (10 - i), 0) % 11 === 0;
  return false;
}
export const slug = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '') || 'book';
