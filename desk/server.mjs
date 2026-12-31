// Stock desk: runs only on this computer. Open it with "Stock desk.command", or `npm run desk`.
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import sharp from 'sharp';
import { Store, today } from './store.mjs';
import { ebayDrafts, clickAndDrop, toCsv, sum, isbnOk, returnDates, reasons } from './lib.mjs';
import { addressLabels, packingSlips, shelfLabels, returnSlip } from './print.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(process.env.DESK_REPO || join(here, '..'));
const dir = resolve(process.env.DESK_DATA || join(repo, '../rare-now-private'));
const port = Number(process.env.DESK_PORT || 4777);
const origin = `http://localhost:${port}`;
const run = promisify(execFile);
const git = async (...a) => (await run('git', a, { cwd: repo, maxBuffer: 1e7 })).stdout.trim();
const oops = (m) => { throw Object.assign(new Error(m), { friendly: true }); };
const paths = ['src/content/books', 'src/assets/images/books'];
const only = [...paths, ':(exclude)src/content/books/_*'];

const store = new Store(repo, dir);
const site = readFileSync(join(repo, 'public/CNAME'), 'utf8').trim();

async function changes() {
  const out = (await run('git', ['status', '--porcelain', '-z', '--untracked-files=all', '--', ...only], { cwd: repo })).stdout.split('\0').filter(Boolean);
  const kind = { '?': 'New', A: 'New', M: 'Changed', D: 'Taken off' };
  return out.filter((l) => /^[ MADRCU?]{2} /.test(l) && l.endsWith('.md')).map((l) => {
    const id = l.slice(3).split('/').pop().replace('.md', '');
    return { kind: kind[l[0] === ' ' ? l[1] : l[0]] ?? 'Changed', id, title: store.data.items.find((b) => b.siteId === id)?.title ?? id };
  });
}
async function state() {
  store.sync();
  const { settings, items, orders, returns, log } = store.data;
  return {
    today: today(), site, settings, items: items.map((b) => ({ ...b, missing: store.missing(b) })), orders,
    returns: returns.map((r) => ({ ...r, dates: returnDates(r) })), log, totals: store.totals(),
    categories: store.site.categories, tags: store.site.tags, reasons, changes: await changes().catch(() => []), folder: dir,
  };
}

/** Builds the site first. If that works, commits only the book files and pushes, which puts them live. */
let publishing = false;
async function publish() {
  if (publishing) oops('Already publishing. Give it a moment.');
  publishing = true;
  try {
    if ((await git('rev-parse', '--abbrev-ref', 'HEAD')) !== 'main') oops('The website folder isn’t on its main branch, so nothing was published.');
    await git('fetch', 'origin', 'main').catch(() => oops('Couldn’t reach GitHub. Check your internet connection. Nothing was published.'));
    if (Number(await git('rev-list', '--count', 'HEAD..origin/main'))) oops('GitHub has newer website changes than this computer. Ask Claude to bring them in first. Nothing was published.');
    const waiting = (await git('diff', '--name-only', 'origin/main', 'HEAD')).split('\n').filter(Boolean);
    if (waiting.some((f) => !paths.some((p) => f.startsWith(`${p}/`)))) oops('There are other website changes saved but not published yet. Ask Claude to check them first. Nothing was published.');
    const list = await changes();
    if (!list.length && !waiting.length) oops('There’s nothing new to publish.');
    const out = join(tmpdir(), `rare-now-check-${process.pid}`);
    await run(process.execPath, [join(repo, 'node_modules/astro/bin/astro.mjs'), 'build', '--outDir', out], { cwd: repo, maxBuffer: 1e7 })
      .catch((e) => oops(`The website didn’t build, so nothing was published. ${String(e.stderr || e.stdout).replace(/\x1b\[\d+m/g, '').trim().split('\n').slice(-6).join(' ')}`));
    if (list.length) {
      await git('add', '-A', '--', ...only);
      const names = list.map((c) => `${c.kind.toLowerCase()}: ${c.title}`);
      await git('commit', '-m', `Update books (${list.length})`, '-m', names.join('\n'), '--', ...only);
    }
    await git('push', 'origin', 'HEAD:main').catch(() => oops('Saved, but GitHub didn’t accept it. Try Publish again in a minute.'));
    return `Published. ${site} updates in about two minutes.`;
  } finally { publishing = false; }
}

async function addPhoto({ sku, name, data }) {
  const b = store.item(sku);
  if ((b.photos?.length ?? 0) >= 12) oops('Twelve photos is the most a book can have.');
  let buf = Buffer.from(data, 'base64');
  if (/\.hei[cf]$/i.test(name)) { // iPhone photos: macOS converts them
    const t = join(tmpdir(), `desk-${process.pid}-${Date.now()}`);
    writeFileSync(`${t}.heic`, buf);
    try { await run('/usr/bin/sips', ['-s', 'format', 'jpeg', `${t}.heic`, '--out', `${t}.jpg`]); buf = readFileSync(`${t}.jpg`); }
    finally { for (const f of [`${t}.heic`, `${t}.jpg`]) if (existsSync(f)) unlinkSync(f); }
  }
  // Re-saved without the camera's hidden details, which can include where the photo was taken.
  const jpg = await sharp(buf).rotate().resize(2000, 2000, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 86 }).toBuffer().catch(() => oops(`${name} isn’t a photo I can read. Use a JPG, PNG, WebP or iPhone photo.`));
  // The first new photo replaces the ones already on the website, so bring those over first.
  if (b.onSite && !b.photos?.length) b.photos = (b.sitePhotos ?? []).map((f, i) => { const n = `${b.sku}-${Date.now() - 100 + i}.${f.split('.').pop()}`; writeFileSync(join(dir, 'photos', n), readFileSync(join(store.images, f))); return n; });
  const file = `${b.sku}-${Date.now()}.jpg`;
  writeFileSync(join(dir, 'photos', file), jpg, { mode: 0o600 });
  (b.photos ??= []).push(file);
  if (b.onSite) store.putOnSite(b);
}

async function lookup(isbn) {
  isbn = String(isbn).replace(/[\s-]/g, '').toUpperCase();
  if (!isbnOk(isbn)) oops('That ISBN doesn’t add up. Check the digits.');
  const r = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`, { headers: { 'User-Agent': 'stock-desk/1.0' }, signal: AbortSignal.timeout(12000) }).then((x) => x.json()).catch(() => oops('Couldn’t reach Open Library. Type the details in instead.'));
  const d = r[`ISBN:${isbn}`] ?? oops('Open Library doesn’t know that ISBN. Type the details in instead.');
  return { isbn, title: [d.title, d.subtitle].filter(Boolean).join(': '), author: (d.authors ?? []).map((a) => a.name).join(', '), publisher: d.publishers?.[0]?.name ?? '', year: d.publish_date?.match(/\d{4}/)?.[0] ?? '' };
}

const actions = {
  saveBook: (f) => ({ sku: store.saveBook(f).sku, message: 'Saved.' }),
  photo: addPhoto,
  movePhoto({ sku, file, to }) { const b = store.item(sku); const i = b.photos.indexOf(file); if (i < 0) oops('That photo has gone.'); b.photos.splice(i, 1); if (to === 'first') b.photos.unshift(file); if (b.onSite) store.putOnSite(b); },
  putOnSite({ sku }) { const b = store.item(sku); if (b.status !== 'stock') oops('Only books in stock can go on the website.'); store.putOnSite(b); return { message: 'Ready for the website. Press Publish to put it live.' }; },
  takeOffSite({ sku }) { store.takeOffSite(store.item(sku)); return { message: 'Taken off. Press Publish to update the live site.' }; },
  setStatus({ sku, status }) { store.setStatus(store.item(sku), status); return { message: 'Saved.' }; },
  linkClosed({ sku }) { store.item(sku).linksClosed = true; },
  recordSale(f) { store.recordSale(f); return { message: 'Sale saved.' }; },
  importListings({ text }) { return { result: store.importListings(text) }; },
  importOrders({ text }) { return { result: store.importOrders(text) }; },
  updateOrder({ id, status, tracking }) {
    const o = store.order(id);
    if (tracking != null) o.tracking = String(tracking).trim();
    if (status === 'cancelled') store.cancelOrder(o);
    else if (['new', 'packed', 'posted'].includes(status)) { o.status = status; if (status === 'posted') o.posted ||= today(); else delete o.posted; }
  },
  forgetBuyer({ id }) { const o = store.order(id); if (o.status === 'new' || o.status === 'packed') oops('Post or cancel this order first.'); if (store.data.returns.some((r) => r.order === id && r.status !== 'done')) oops('Finish the return first.'); o.buyer = {}; o.forgotten = true; return { message: 'Buyer’s details removed from this order.' }; },
  startReturn(f) { const r = store.startReturn(f); return { message: `Return ${r.id} started.` }; },
  updateReturn(f) { store.updateReturn(f); return { message: 'Return updated.' }; },
  addLog(f) { store.addLog(f); return { message: 'Added.' }; },
  settings(f) { for (const k of ['name', 'returnAddress', 'bookCategory', 'magazineCategory', 'labelSize']) if (k in f) { if (/Category$/.test(k) && f[k] && !/^\d{1,10}$/.test(f[k].trim())) oops('An eBay category is a number.'); store.data.settings[k] = f[k].trim(); } return { message: 'Settings saved.' }; },
  async lookup({ isbn }) { return { found: await lookup(isbn) }; },
  async publish() { return { message: await publish() }; },
};

const pick = (list, ids, key) => { const want = (ids || '').split(',').filter(Boolean); return want.map((id) => list.find((x) => x[key] === id)).filter(Boolean); };
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; base-uri 'none'; form-action 'none'" };

async function handle(req, res) {
  const send = (code, type, body, extra = {}) => { res.writeHead(code, { ...headers, 'Content-Type': type, ...extra }); res.end(body); };
  const csv = (name, text) => send(200, 'text/csv; charset=utf-8', text, { 'Content-Disposition': `attachment; filename="${name}-${today()}.csv"` });
  // Only this page, on this computer, may talk to the desk.
  if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(req.headers.host)) return send(403, 'text/plain', 'No');
  const u = new URL(req.url, origin), q = u.searchParams, d = store.data;
  if (req.method === 'POST') {
    if (![origin, `http://127.0.0.1:${port}`].includes(req.headers.origin) || !/^application\/json/.test(req.headers['content-type'] ?? '')) return send(403, 'text/plain', 'No');
    let size = 0; const parts = [];
    for await (const c of req) { size += c.length; if (size > 45e6) return send(413, 'application/json', JSON.stringify({ error: 'That file is too big. The limit is 30 MB.' })); parts.push(c); }
    const { act, ...f } = JSON.parse(Buffer.concat(parts));
    if (!Object.hasOwn(actions, act)) return send(404, 'text/plain', 'No');
    const before = structuredClone(store.data);
    try {
      const out = await actions[act](f);
      if (JSON.stringify(before) !== JSON.stringify(store.data)) store.save();
      return send(200, 'application/json', JSON.stringify({ ...out, state: await state() }));
    } catch (e) {
      store.data = before; // all or nothing
      if (!e.friendly) console.error(e);
      return send(400, 'application/json', JSON.stringify({ error: e.friendly ? e.message : `Something went wrong: ${e.message}` }));
    }
  }
  if (req.method !== 'GET') return send(405, 'text/plain', 'No');
  if (u.pathname === '/') return send(200, 'text/html; charset=utf-8', readFileSync(join(here, 'index.html')));
  if (u.pathname === '/font.woff2') return send(200, 'font/woff2', readFileSync(join(repo, 'node_modules/@fontsource-variable/archivo/files/archivo-latin-wght-normal.woff2')));
  if (u.pathname === '/api/state') return send(200, 'application/json', JSON.stringify(await state()));
  const photo = u.pathname.match(/^\/(photo|site-photo)\/([\w][\w.-]*\.(?:jpe?g|png|webp|avif))$/i);
  if (photo) {
    const f = join(photo[1] === 'photo' ? join(dir, 'photos') : store.images, photo[2]);
    if (!existsSync(f)) return send(404, 'text/plain', 'Not found');
    return send(200, 'image/jpeg', await sharp(f).resize(360, 360, { fit: 'inside', withoutEnlargement: true }).jpeg().toBuffer());
  }
  const html = (s) => send(200, 'text/html; charset=utf-8', s);
  const orders = () => pick(d.orders, q.get('ids'), 'id');
  if (u.pathname === '/print/address') return html(addressLabels(orders().filter((o) => o.buyer.a1), d.settings));
  if (u.pathname === '/print/slip') return html(packingSlips(orders(), d.settings, site));
  if (u.pathname === '/print/shelf') return html(shelfLabels(pick(d.items, q.get('ids'), 'sku'), { size: q.get('size'), skip: Math.min(23, Math.max(0, parseInt(q.get('skip'), 10) || 0)) }));
  if (u.pathname === '/print/return') { const r = d.returns.find((x) => x.id === q.get('ids')); if (r) return html(returnSlip(r, store.order(r.order), d.settings, site)); }
  if (u.pathname === '/export/ebay') {
    const live = new Set((await git('ls-tree', '-r', '--name-only', 'origin/main', '--', paths[1]).catch(() => '')).split('\n').map((f) => f.split('/').pop()));
    const slug = (await git('remote', 'get-url', 'origin').catch(() => '')).match(/github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?$/)?.[1];
    const photoUrls = (b) => (slug && b.onSite ? b.sitePhotos.filter((f) => live.has(f)).map((f) => `https://raw.githubusercontent.com/${slug}/main/${paths[1]}/${f}`) : []);
    return csv('ebay-drafts', ebayDrafts(pick(d.items, q.get('ids'), 'sku'), { ...d.settings, photoUrls }));
  }
  if (u.pathname === '/export/royal-mail') return csv('royal-mail', clickAndDrop(orders().filter((o) => o.buyer.a1), (o) => { const w = o.lines.map((l) => d.items.find((b) => b.sku === l.sku)?.weightKg); return w.every(Boolean) ? w.reduce((a, b) => a + b, 0).toFixed(3) : ''; }));
  if (u.pathname === '/export/sales') return csv('sales', toCsv([['Date', 'Sold through', 'Order', 'Stock number', 'Book', 'Price', 'Order postage', 'Cost of book', 'Status', 'Refunded'], ...d.orders.flatMap((o) => o.lines.map((l, i) => { const r = d.returns.find((x) => x.order === o.id && x.line === i); return [o.date, o.channel, o.orderNo || o.id, l.sku, l.title, l.price.toFixed(2), i ? '' : (o.postage || 0).toFixed(2), d.items.find((b) => b.sku === l.sku)?.cost ?? '', o.status, r?.amount?.toFixed(2) ?? '']; }))]));
  if (u.pathname === '/export/stock') return csv('stock', toCsv([['Stock number', 'Title', 'Author', 'Year', 'ISBN', 'Category', 'Condition', 'Price', 'Cost', 'Came from', 'Kept at', 'Status', 'On website', 'eBay', 'Stripe', 'Added'], ...d.items.map((b) => [b.sku, b.title, b.author, b.year, b.isbn, b.category, b.condition, b.price, b.cost, b.source, b.location, b.status, b.onSite ? 'yes' : 'no', b.ebayUrl, b.stripeUrl, b.added])]));
  return send(404, 'text/plain', 'Not found');
}

store.sync();
createServer((req, res) => handle(req, res).catch((e) => { console.error(e); if (!res.headersSent) res.writeHead(500); res.end('Something went wrong'); }))
  .on('error', (e) => { if (e.code === 'EADDRINUSE') { console.log(`The stock desk is already open: ${origin}`); process.exit(0); } throw e; })
  .listen(port, '127.0.0.1', () => console.log(`Stock desk: ${origin}\nYour records are in: ${dir}\nKeep this window open while you use it.`));
