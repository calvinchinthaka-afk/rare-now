# Rare Now — rarenow.online

Static site for Rare Now, built with [Astro](https://astro.build) + Tailwind CSS and hosted free on GitHub Pages. Every book is one Markdown file. Sales go through eBay for now.

## Run it on your computer

```bash
npm install        # first time only
npm run dev        # http://localhost:4321, live-reloads as you edit
npm run build      # builds the finished site into dist/
```

## Where things live

| What | Where |
|---|---|
| Impact numbers, eBay shop link, socials, form address, categories, tags | `src/data/site.json` |
| Books | `src/content/books/` (one file per book) |
| Sri Lanka outreach updates | `src/content/outreach/` |
| Book fairs and festivals | `src/content/events/` |
| Journal articles | `src/content/journal/` |
| Photos | `src/assets/images/…` (resized and converted to WebP automatically) |
| Accent colour, fonts | top of `src/styles/global.css` |
| Site address (GitHub address or rarenow.online) | top of `astro.config.mjs` |

The **file name becomes the web address**: `books/helmut-newton-sumo.md` → `/books/helmut-newton-sumo`. Use lowercase and dashes. Files starting with `_` are templates and are ignored. The six books in `src/content/books/` are **made-up examples** — delete them once real stock is in.

---

## Stock desk

A private tool that runs on this Mac for managing books, sales and returns. It isn't part of the public website.

**Open it:** double-click `Stock desk.command` (or run `npm run desk`). It opens http://localhost:4777. Close the black window to stop it.

- **Books:** add books and photos, put them on the website, add eBay and Stripe links, print shelf labels with barcodes.
- **Sales:** bring in eBay orders or record a sale, then print packing slips and address labels, or make a file for Royal Mail Click & Drop.
- **Returns:** dates follow `/returns`. If you change that page, change `returnDates` in `desk/lib.mjs` too.
- **Publish to website** checks the site builds, then commits and pushes only the book files. That puts them live.

Records are kept in `../rare-now-private/`, outside this folder, because this repo is public and orders hold buyers' addresses. **Never move that folder in here.** Back it up.

Check it after any change with `npm test`.

You can still add books by hand as below. The desk picks them up.

## How to add a book

1. Photograph it: **cover first**, then spine, key spreads, and any wear. Put the photos in `src/assets/images/books/`.
2. Copy `src/content/books/_template.md` to a new file, e.g. `src/content/books/sumo.md` (no underscore).
3. Fill it in:

```markdown
---
title: Sumo
author: Helmut Newton
publisher: Taschen
year: 1999
category: Photography          # Fashion | Design | Architecture | Art | Photography | Zines
tags: ["Rare", "Signed"]       # any of: Rare, Signed, First Edition, Zine, Last Copy
condition: Very good           # As new | Fine | Very good | Good | Fair
conditionNote: Light wear to the box corners. Book itself clean and tight.
whySpecial: One line from you on why it's special.
price: 450
photos:
  - src: ../../assets/images/books/sumo-cover.jpg
    alt: Front cover of Sumo
  - src: ../../assets/images/books/sumo-spine.jpg
    alt: Spine
ebayUrl: https://www.ebay.co.uk/itm/123456789
status: available
added: 2026-12-01              # newest "added" date shows first in Latest drops
featured: true                 # optional: shows in "Rare finds" on the home page
---

Optional longer description.
```

4. Commit and push. The site rebuilds itself in a couple of minutes.

## How to mark a book as sold

Change `status: available` to `status: sold`. The page **stays live** and shows "Found a new home" instead of the eBay button. That keeps it on Google and shows stock is moving. It drops out of the shop grid, but visitors can tick "Show found a new home" to see sold books.

Then add 1 to `rehomed` and 1 to `sentToSriLanka` in `site.json` (see below).

## How to update the impact numbers

In `src/data/site.json`:

```json
"impact": {
  "rehomed": 128,
  "sentToSriLanka": 128,
  "recycled": 40,
  "updated": "December 2026"
}
```

They show on the home, mission and Sri Lanka pages.

## Sri Lanka updates

Copy `src/content/outreach/_template.md` (drop the underscore), add a photo and a short story. Updates appear on `/sri-lanka`, newest first.

## Events

Add a file to `src/content/events/` with the title, date, location, summary and photos. Future dates show as "Coming up"; past ones move to "Past fairs & festivals" automatically (the site rebuilds daily).

## Journal

Same format as a book file, in `src/content/journal/`. See any of the 5 launch articles for the fields. They are **drafts** with `[CALVIN: …]` notes for your own experience, photos and figures. Fill them in and set `draft: false`. Some articles link to each other, so publish linked ones together.

`shopCategory: Fashion` on an article shows matching books from the shop underneath it. Aim for 1–2 articles a week. Each one gets a byline, date, Article schema, related posts, the RSS feed (`/rss.xml`) and the sitemap automatically.

---

## Forms (free)

Donate (individuals), donate (organisations), wholesale, zines/collaborations and contact all post to [Formspree](https://formspree.io). Create a free form and paste its endpoint into `formEndpoint` in `site.json`. Each email says which form it came from.

## Hosting (GitHub Pages)

The site is live at **https://rarenow.online**. Every push to `main` rebuilds and deploys it (about a minute), and it also rebuilds daily.

DNS records for the domain:
- four `A` records for `rarenow.online`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
- `CNAME` for `www` → `calvinchinthaka-afk.github.io`

`public/CNAME` contains `rarenow.online`, and `USE_CUSTOM_DOMAIN` is `true` in `astro.config.mjs`.

## Later: own checkout

When you want to sell directly, either add a **Stripe Payment Link** per book (paste it in place of `ebayUrl`) or use **Shopify Starter** buy buttons. Ask Claude to wire either in.

## Google Analytics and Search Console

**GA4:** create a property at [analytics.google.com](https://analytics.google.com) and add its ID (`G-XXXXXXXXXX`) as a repository **variable** named `PUBLIC_GA_ID` (Settings → Secrets and variables → Actions → Variables). Analytics only loads when it's set.

| Event | When |
| --- | --- |
| `ebay_click` | "Buy on eBay" clicked (the `book` parameter says which) |
| `donate_submitted` | Individual donate/sell form sent |
| `organisation_enquiry` | Organisation donation form sent |
| `wholesale_enquiry` | Wholesale form sent |
| `zine_submission` | Zines & collaborations form sent |
| `contact_enquiry` | Contact form sent |

Mark the form events as **key events** in GA4 (Admin → Events). To see clicks per book, add `book` as a custom dimension (Admin → Custom definitions).

**Search Console:** [search.google.com/search-console](https://search.google.com/search-console) → Add property → **Domain** → `rarenow.online` → add the TXT record at your registrar → Verify → submit `sitemap-index.xml` → check book pages and articles are indexed after launch. Link it to GA4 under Admin → Product links.

**Where to find reports**
- Most-viewed books and pages: GA4 → Reports → Engagement → Pages and screens.
- eBay clicks and form sends: GA4 → Reports → Engagement → Events.
- Google searches that find you: Search Console → Performance.
- Pages Google can't index: Search Console → Indexing → Pages.

**Privacy:** `/privacy` explains analytics, forms and eBay and lets visitors switch analytics off. No cookie banner, as the brief asks — UK rules on analytics cookies are changing, so check the ICO's current guidance before launch.

## Still to fill in

- Logo and brand colours (accent in `global.css`, wordmark in `Header.astro` / `Footer.astro`)
- eBay shop name, Instagram, email, Formspree endpoint (`site.json`)
- Real books and photos (delete the 6 examples), starting impact numbers
- Sri Lanka partner details and your own words (`src/pages/sri-lanka.astro`)
- Your story on `/about` and `/mission` (look for `[CALVIN:`)
- Recycling partner for unsellable books
- `[CALVIN: …]` notes in the 5 draft articles
- `PUBLIC_GA_ID`
