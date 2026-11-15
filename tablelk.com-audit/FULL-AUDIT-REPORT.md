# SEO audit: Table LK

- **Audited:** 16 November 2026
- **What was audited:** the Cloudflare Pages deployment at `https://tablelk-site.pages.dev` (15 sitemap URLs plus 11 private and missing URLs). The real domain, `www.tablelk.com`, could not be audited because it shows a parked page (see finding 1).
- **Business type:** e-commerce with a local workshop (maker of office, computer and dining tables, Bandaragama, Sri Lanka).

## SEO health score: 55 / 100

| Category | Weight | Score | Main reason |
|---|---|---|---|
| Technical SEO | 22% | 58 | Every page URL redirects once; missing pages answer "200 OK" |
| Content quality | 23% | 45 | Short, near-identical product text; no category or guide pages |
| On-page SEO | 20% | 72 | Titles, descriptions and headings are unique and well sized |
| Structured data | 10% | 75 | Valid store, product, breadcrumb and list markup; some fields missing |
| Performance | 10% | 40 | Mobile Lighthouse 38 (home) and 35 (product) |
| AI search readiness | 10% | 40 | Crawlers allowed, but pages are almost empty without JavaScript |
| Images | 5% | 45 | Oversized JPEGs on a third-party host, no dimensions |

The score describes the build on Cloudflare Pages. While the domain is parked, none of it reaches Google.

## Top issues

1. **The domain shows a parked page (Critical).** `tablelk.com` is registered with nameservers `ns1.dns-parking.com` and `ns2.dns-parking.com` (changed 15 Nov 2026, 19:01 UTC). The Cloudflare zone already answers correctly when asked directly, but the registrar does not point to it. Set the nameservers at Hostinger to `paityn.ns.cloudflare.com` and `kaiser.ns.cloudflare.com`.
2. **Every page URL redirects before it loads (High).** `/shop`, `/about`, every `/product/...` and so on answer `308` and move to the same address with a trailing slash. The sitemap, the canonical tags and all internal links use the address without the slash, so Google is told to index 14 URLs that all redirect. Cause: the build writes `shop/index.html`; Cloudflare Pages serves that at `/shop/`.
3. **Missing pages answer "200 OK" with the home page (High).** `/nope-404-test` and `/product/does-not-exist` return the home page HTML with status 200, the home canonical and "index, follow". The same happens for `/login`, `/checkout`, `/admin` and `/favicon.ico`. Google treats these as soft 404s and duplicates of the home page.
4. **Mobile speed is poor (High).** Lab results on a simulated phone: home page first paint 3.9 s, main image 7.1 s, 1.5 s of blocked main thread, interactive at 13 s. Product page main image 7.2 s. Desktop is fine (main image 2.0 s, score 78).
5. **Product pages are thin and nearly identical (High).** The six product pages show about 200 words each, and the long description is the same text on all of them. The short description in the product markup is 43 to 47 characters.

## Quick wins

1. Point the nameservers to Cloudflare (finding 1).
2. Write page files as `shop.html` instead of `shop/index.html` so URLs stop redirecting.
3. Add a real 404 page and static shells for the private routes.
4. Add a favicon (there is none; `/favicon.ico` returns the home page).
5. Stop the chat widget and the Lovable script from loading before the page is usable.

## Technical SEO (58)

What works:

- HTTPS, fast server response (30 to 40 ms), `robots.txt` is valid and blocks the private areas.
- `sitemap.xml` lists 15 URLs, all with a last-modified date, no duplicates.
- Every indexable page has its own static HTML with title, description, canonical and structured data.
- One language, `lang="en"`, no conflicting hreflang.

Findings:

| Severity | Finding | Evidence | Fix |
|---|---|---|---|
| Critical | Domain parked | RDAP nameservers `NS1/NS2.DNS-PARKING.COM`; HTTP serves "Parked Domain name on Hostinger DNS system"; HTTPS fails | Set Cloudflare nameservers at the registrar |
| High | Canonical URLs redirect | 14 of 15 sitemap URLs answer `308` to a trailing-slash URL | Emit `<route>.html` files in `scripts/seo-build.mjs` |
| High | Soft 404s | Unknown URLs return 200 + home HTML + home canonical | Add `404.html`; pre-build shells for app routes |
| Medium | Private pages indexable in raw HTML | `/login`, `/checkout`, `/admin` serve the home page with "index, follow" until JavaScript runs | Static shells carrying `noindex` |
| Medium | Duplicate host | `tablelk-site.pages.dev` is public and indexable | Send `X-Robots-Tag: noindex` on the pages.dev host via `_headers` |
| Medium | Content needs JavaScript | Raw HTML has 11 words outside `<noscript>` | Pre-render the main pages at build time |
| Low | Security headers | No HSTS or frame protection on this deployment | Deploy `public/_headers` (already written, uncommitted); enable HSTS in Cloudflare |

## Content quality (45)

- **Product pages:** about 200 visible words each. The long description is shared by all six products, so the pages differ only by name, size, price and photos.
- **No category pages:** categories exist only as filters (`/shop?category=computer`), which share the `/shop` canonical. There is no page that targets "office tables", "computer tables", "dining tables" or "L-shaped tables" on its own.
- **Home page:** about 290 words. Clear offer and a FAQ, but little text about the product range.
- **Shop page:** about 95 words.
- **No guides or articles.** Nothing answers the questions buyers search for (sizes for an office, melamine versus solid wood, prices).
- **Trust signals present:** real workshop photos, address, phone, policies, one customer review.

## On-page SEO (72)

- Titles are unique, 24 to 68 characters. Home: "Office Tables in Sri Lanka, Made to Your Size | TableLK".
- Descriptions are unique, 76 to 167 characters (the `/design` one is 7 characters too long).
- One H1 per page; H2s follow the page structure.
- **Product URLs are IDs,** for example `/product/deedba60-914d-...`. A readable address such as `/product/5ft-x-2ft-smart-table` helps both ranking and click-through.
- **No favicon.** `index.html` has no icon link, so Google shows a blank globe next to results.
- Internal linking is shallow: 12 to 18 links per page, all navigation, footer or product cards.

## Structured data (75)

Present and valid: `FurnitureStore` (address, phone, hours, area served), `WebSite`, `Product` with `Offer` (LKR price, in stock), `BreadcrumbList`, `ItemList` on the shop page.

Missing or weak:

- `Product` has no `hasMerchantReturnPolicy` or `shippingDetails`, which Google uses for merchant listings.
- The one customer review is added only after JavaScript runs; the static product markup has no `aggregateRating`.
- `FurnitureStore` has no `geo` coordinates or `priceRange`, and `sameAs` lists only Facebook.
- The home page FAQ markup is added only after JavaScript runs.
- `sku` is the database ID.

## Performance (40)

Local Lighthouse lab runs (PageSpeed Insights refused the requests without an API key, and there is no field data for a new host).

| Page | Score | First paint | Main image (LCP) | Blocking time | Layout shift |
|---|---|---|---|---|---|
| Home, mobile | 38 | 3.9 s | 7.1 s | 1,520 ms | 0 |
| Product, mobile | 35 | 6.0 s | 7.2 s | 1,530 ms | 0.009 |
| Home, desktop | 78 | 1.2 s | 2.0 s | 220 ms | 0 |

Causes, largest first:

- **Images:** 2.6 MB per page, of which one photo is 1,003 KB. Lighthouse estimates 1.4 to 1.8 MB could be saved with correctly sized images.
- **Chat widget:** Botpress loads 400 KB of script on every page before the page is usable.
- **Unused script:** 394 KB of JavaScript is downloaded but not used on first load.
- **Render-blocking resources:** 580 to 730 ms.
- **Caching:** 9 to 14 resources (photos, chat) have short cache lifetimes.
- **Product page:** the main photo is not prioritised (1.3 s saving estimated).

## AI search readiness (40)

- `robots.txt` allows all AI crawlers (GPTBot, ClaudeBot, PerplexityBot and others fall under `*`).
- Most AI crawlers do not run JavaScript. They receive the title, the description, the structured data and a two-line summary, and none of the product text, FAQ or policies.
- No `llms.txt` (optional; Google ignores it).
- Business facts in the structured data are clear and consistent, which helps citation.

## Images (45)

- Alt text is present on the home and shop pages; 6 of 14 images on the product page (gallery thumbnails) have none.
- Only one image per page declares width and height.
- All product photos are JPEGs served from `u.cubeupload.com`, a free image host, at full size with no smaller versions and no WebP or AVIF.

## Not covered

- Backlinks and domain authority (no Moz or Ahrefs key).
- Real-user speed data and Search Console data (no Google API key; the host is new).
- Competitor and search-result analysis for "office tables Sri Lanka".
- Google Business Profile, citations and reviews.
- Signed-in pages.

## Files

- `ACTION-PLAN.md`: prioritised fixes.
- `audit-data.json`: the same findings in structured form.
- `screenshots/`: mobile and desktop captures.
- `raw/`: crawl results, saved HTML and Lighthouse reports.
