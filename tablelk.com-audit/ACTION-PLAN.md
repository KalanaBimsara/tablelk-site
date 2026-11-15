# Action plan: Table LK SEO

Health score today: **55 / 100** (measured on `tablelk-site.pages.dev`, 16 November 2026).

## Status on 16 November 2026

Done in code, tested on a local Cloudflare Pages server, not yet committed or deployed:

- **3** Pages are written as `shop.html`, `product/<id>.html`; no more trailing-slash redirects.
- **4** Real `404.html` (status 404) and `noindex` pages for sign-in, checkout, orders, payment and admin.
- **5** Favicon and touch icon made from the table mark in the logo.
- **6** Chat loads on the visitor's first scroll or tap; the Lovable script is loaded only while editing.
- **9** `X-Robots-Tag: noindex` on the `pages.dev` addresses.
- **13** Return policy, delivery details and review rating in the static product markup; price range and FAQ markup on the home page. Map coordinates are still missing (they are not in the code).
- **14** Width and height on photos, alt text on gallery thumbnails, main photo preloaded.
- **19** `llms.txt` is written at build time.
- **20** `/design` description is 160 characters.

- **7** Every build now makes small WebP copies of the photos (39 photos, 12.2 MB down to about 2 MB at the size phones load) and the pages serve those. Photos uploaded after a build use their original file until the next build.

Phone speed test after these changes (local server): home 73 (was 38), product page 76 (was 35), page weight about 0.6 MB (was 2.6 MB), main image at 5.2 s (was 7.1 s). The remaining wait is the app's own JavaScript, which item 12 addresses.

The domain went live on Cloudflare on 16 November (items **1** and **2**); it serves the old build until these changes are deployed.

Still open in code: **10**, **11**, **12**.

## Critical: fix now

| # | Action | Who | Effort |
|---|---|---|---|
| 1 | In Hostinger, set the domain's nameservers to `paityn.ns.cloudflare.com` and `kaiser.ns.cloudflare.com`. The domain currently shows a parked page. | Owner | 10 minutes, then up to a few hours to spread |
| 2 | In Cloudflare Pages, add `www.tablelk.com` and `tablelk.com` as custom domains of the `tablelk-site` project, and redirect the bare domain to `www`. | Owner | 10 minutes |

## High: this week

| # | Action | Who | Effort |
|---|---|---|---|
| 3 | Write page files as `shop.html`, `product/<id>.html` and so on, so URLs stop redirecting to a trailing slash. | Code (`scripts/seo-build.mjs`) | Small |
| 4 | Add a real `404.html` and build static `noindex` shells for `/login`, `/register`, `/checkout`, `/my-orders`, `/admin`, `/payment/*`, password pages. | Code | Small |
| 5 | Add a favicon and touch icon. | Code + logo file | Small |
| 6 | Load the Botpress chat only after the page is idle or the visitor taps the chat button. Remove the Lovable editor script from the live build. | Code | Small |
| 7 | Serve product photos at the size shown, in WebP, from your own storage instead of cubeupload. Prioritise the main product photo and the first hero photo. | Code + re-upload photos | Medium |
| 8 | Write a unique description for each product: who it suits, exact size, load, finish options, delivery time. Aim for 150 or more words each. | Owner (admin dashboard) | 1 to 2 hours |
| 9 | Send `X-Robots-Tag: noindex` on the `pages.dev` address so Google indexes only `www.tablelk.com`. | Code (`public/_headers`) | Small |

## Medium: this month

| # | Action | Who | Effort |
|---|---|---|---|
| 10 | Create a page per category: office tables, computer tables, dining tables, L-shaped tables, each with its own title, intro text and products. These are the pages that can rank for "office tables in Sri Lanka". | Code + copy | Medium |
| 11 | Use readable product addresses (`/product/5ft-x-2ft-smart-table`) and redirect the old ID addresses. | Code + database column | Medium |
| 12 | Pre-render the main pages at build time so the text is in the HTML without JavaScript. | Code | Medium to large |
| 13 | Add return policy, shipping details and the review rating to the static product markup; add map coordinates to the store markup. | Code | Small |
| 14 | Add width and height to images and alt text to gallery thumbnails. | Code | Small |
| 15 | Create and verify a Google Business Profile for the Bandaragama workshop, using the same name, address and phone as the site. | Owner | 1 hour plus verification |
| 16 | Add the site to Google Search Console and Bing Webmaster Tools and submit `sitemap.xml`. | Owner | 30 minutes |

## Low: backlog

| # | Action | Who |
|---|---|---|
| 17 | Publish buying guides (table sizes for offices, melamine care, price guide). | Owner + copy |
| 18 | Collect more customer reviews with photos and add them in the admin dashboard. | Owner |
| 19 | Add an `llms.txt` summary of the business and key pages. | Code |
| 20 | Shorten the `/design` description to 160 characters. | Code |
| 21 | Get listed in Sri Lankan business directories and ask suppliers or customers for links. | Owner |

## Ongoing

- Re-run the audit after the domain is live to get real-user speed data.
- Check Search Console weekly for indexing errors during the first month after the move to Cloudflare.

## Expectation

Ranking on the first page for "office tables in Sri Lanka" depends mostly on items 1, 8, 10, 15 and 21: a working domain, unique content per category, a verified business profile and links from other sites. The technical items remove obstacles; they do not create rankings on their own. No audit can guarantee a position.
