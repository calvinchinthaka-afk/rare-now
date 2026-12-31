// Pages made for the printer: address labels, packing slips, shelf labels and returns slips.
import { esc, barcode, sum, reasons, returnDates } from './lib.mjs';

const gbp = (n) => `£${Number(n || 0).toFixed(2)}`;
const day = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');
const lines = (s) => String(s || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean).map(esc).join('<br>');
const address = (b) => {
  const home = /^(united kingdom|uk|gb|great britain)$/i.test(b.country || 'uk');
  return [b.name, b.a1, b.a2, b.city, b.county, (b.postcode || '').toUpperCase(), home ? '' : (b.country || '').toUpperCase()].filter(Boolean).map(esc).join('<br>');
};

const page = (title, size, css, body) => `<!doctype html><html lang="en-GB"><meta charset="utf-8"><title>${esc(title)}</title><style>
@font-face{font-family:Archivo;src:url(/font.woff2);font-weight:100 900}
@page{size:${size};margin:0}*{box-sizing:border-box;margin:0;padding:0}
body{font:11pt/1.45 Archivo,Arial,sans-serif;color:#000;background:#ddd}
.sheet{background:#fff;margin:0 auto 8mm;overflow:hidden;break-after:page;position:relative}.sheet:last-child{break-after:auto}
.logo{font-weight:900;letter-spacing:-.03em;font-size:15pt}
.go{position:sticky;top:0;z-index:2;background:#000;color:#fff;padding:12px 18px;margin-bottom:8mm;display:flex;gap:16px;align-items:center}
.go button{font:inherit;font-weight:600;padding:9px 20px;border:0;border-radius:8px;background:#e6ff00;cursor:pointer}
@media print{.go{display:none}body{background:#fff}.sheet{margin:0}}
${css}</style><div class="go"><button onclick="print()">Print</button><span>${esc(title)}. In the print window, set the scale to 100% and the margins to none.</span></div>${body}</html>`;

const a4 = '.sheet{width:210mm;min-height:296mm;padding:18mm}h1{font-size:20pt;line-height:1.15;margin:12mm 0 6mm}table{width:100%;border-collapse:collapse;margin:8mm 0}th,td{text-align:left;padding:2.5mm 3mm 2.5mm 0;border-bottom:.3mm solid #000;vertical-align:top}th:last-child,td:last-child{text-align:right;padding-right:0;white-space:nowrap}.two{display:flex;justify-content:space-between;gap:10mm}.two>div{flex:1}h2{font-size:11pt;margin-bottom:1mm}p+p{margin-top:3mm}.box{border:.3mm solid #000;padding:5mm;margin-top:8mm}';

/** The address to stick on the parcel. This is not postage. */
export function addressLabels(orders, s) {
  const one = (o) => `<p class="to">Deliver to</p><p class="addr">${address(o.buyer)}</p><div class="foot"><div><b>If undelivered, return to</b><br>${s.returnAddress ? `${esc(s.name)}<br>${lines(s.returnAddress)}` : esc(s.name)}</div><div>${esc(o.orderNo || o.id)}</div></div>`;
  const css = '.lab{display:flex;flex-direction:column;padding:8mm}.to{font-size:10pt}.addr{font-size:17pt;line-height:1.3;font-weight:600;margin-top:3mm;overflow-wrap:anywhere}.foot{margin-top:auto;border-top:.3mm solid #000;padding-top:3mm;font-size:8.5pt;display:flex;justify-content:space-between;gap:6mm;align-items:end}';
  if (s.labelSize === 'a4') {
    const sheets = []; for (let i = 0; i < orders.length; i += 4) sheets.push(orders.slice(i, i + 4));
    return page('Address labels, four to an A4 page', 'A4', `${css}.sheet{width:210mm;height:296mm;display:grid;grid-template:148mm 148mm/105mm 105mm}.lab{outline:.2mm dashed #999}`, sheets.map((g) => `<div class="sheet">${g.map((o) => `<div class="lab">${one(o)}</div>`).join('')}</div>`).join(''));
  }
  return page('Address labels, 100 × 150 mm', '100mm 150mm', `${css}.sheet{width:100mm;height:149.5mm}`, orders.map((o) => `<div class="sheet lab">${one(o)}</div>`).join(''));
}

export function packingSlips(orders, s, site) {
  return page('Packing slips, A4', 'A4', a4, orders.map((o) => `<div class="sheet"><div class="two"><div><p class="logo">RARE NOW</p><p>${esc(site)}</p></div><div>${s.returnAddress ? lines(s.returnAddress) : ''}</div></div>
<h1>Thanks for giving ${o.lines.length > 1 ? 'these books' : 'this book'} a new home.</h1>
<div class="two"><div><h2>Sent to</h2><p>${address(o.buyer) || 'Collected in person'}</p></div><div><h2>Order</h2><p>${esc(o.orderNo || o.id)}<br>${day(o.date)}</p></div></div>
<table><tr><th>Book</th><th>Stock number</th><th>Price</th></tr>${o.lines.map((l) => `<tr><td>${esc(l.title)}</td><td>${esc(l.sku)}</td><td>${gbp(l.price)}</td></tr>`).join('')}<tr><td colspan="2">Postage</td><td>${gbp(o.postage)}</td></tr><tr><td colspan="2"><b>Total</b></td><td><b>${gbp(sum(o) + (o.postage || 0))}</b></td></tr></table>
<p><b>Buy one, give one.</b> This purchase sends a book to Sri Lanka.</p>
<div class="box"><h2>Changed your mind?</h2><p>Tell us within 14 days of your book arriving. You then have another 14 days to post it back. ${o.channel === 'ebay' ? 'Start the return from your eBay purchases.' : `Contact us at ${esc(site)}/contact.`}</p><p>If something’s wrong with it, tell us within 30 days for a full refund, and we’ll pay the return postage. See ${esc(site)}/returns.</p></div></div>`).join(''));
}

/** Small labels for the books or boxes. A4 sheets of 24 (63.5 × 33.9 mm), or a 62 × 29 mm label printer. */
export function shelfLabels(items, { size = 'a4', skip = 0 }) {
  const one = (b) => `<div class="s"><b>${esc(b.title)}</b><span>${esc([b.author, b.condition, b.price ? gbp(b.price) : ''].filter(Boolean).join(', '))}</span>${barcode(b.sku)}<span class="k"><b>${esc(b.sku)}</b> ${esc(b.location)}</span></div>`;
  const css = '.s{display:flex;flex-direction:column;overflow:hidden;font-size:7.5pt;line-height:1.25}.s>b,.s>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:none}.s>b{font-size:9pt}.bar{width:100%;flex:1;min-height:0;margin:1mm 0}.k b{font-size:9pt}';
  if (size === 'roll') return page('Shelf labels, 62 × 29 mm', '62mm 29mm', `${css}.sheet{width:62mm;height:28.8mm}.s{height:100%;padding:2mm 3mm}`, items.map((b) => `<div class="sheet">${one(b)}</div>`).join(''));
  const cells = [...Array(skip).fill('<div></div>'), ...items.map(one)], sheets = [];
  for (let i = 0; i < cells.length; i += 24) sheets.push(cells.slice(i, i + 24));
  return page('Shelf labels, A4 sheet of 24 (63.5 × 33.9 mm)', 'A4', `${css}.sheet{width:210mm;height:296.9mm;padding:12.9mm 7.2mm 0;display:grid;grid-template-columns:repeat(3,63.5mm);grid-auto-rows:33.9mm;column-gap:2.5mm;align-content:start}.s{padding:3mm 4mm}`, sheets.map((g) => `<div class="sheet">${g.join('')}</div>`).join(''));
}

export function returnSlip(r, o, s, site) {
  const d = returnDates(r);
  return page('Returns slip, A4', 'A4', a4, `<div class="sheet"><p class="logo">RARE NOW</p><p>${esc(site)}</p><h1>Returns slip ${esc(r.id)}</h1>
<div class="two"><div><h2>Send the book to</h2><p>${s.returnAddress ? `${esc(s.name)}<br>${lines(s.returnAddress)}` : 'Add your returns address in Settings first.'}</p></div><div><h2>From</h2><p>${address(o.buyer)}</p></div></div>
<table><tr><th>Book</th><th>Order</th><th>Paid</th></tr><tr><td>${esc(r.title)}</td><td>${esc(o.orderNo || o.id)}</td><td>${gbp(o.lines[r.line]?.price)}</td></tr></table>
<p><b>Reason:</b> ${esc(reasons[r.reason])}</p>${d.sendBackBy ? `<p><b>Please post it by:</b> ${day(d.sendBackBy)}</p>` : ''}
<p>${d.weAreToPay ? 'We pay the return postage.' : 'You pay the return postage.'} Please pack the book well, put this slip inside and keep your proof of postage.</p></div>`);
}
