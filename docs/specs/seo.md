# Local Zine SEO and discoverability

## Problem Statement

People who want a folded photo zine cannot find Local Zine in search or AI
answers. The homepage HTML is an empty editor shell, so crawlers that do not run
JavaScript see no copy. The only content page is the fold proof, and the sitemap
excludes it. There is no guide for the obvious queries ("one-sheet zine",
"fold a zine", "print a zine at home"), no structured data, a square app icon
where a social card belongs, and no policy split between search crawlers and AI
training crawlers.

## Solution

Keep the editor first at the root, filling the viewport. Add a short About and
how-it-works section below it in plain HTML, with links to a new fold and print
guide. Add a long `/guide/` page that explains printing, folding, page order,
photo setup, and common mistakes. Improve titles, descriptions, canonical and
social metadata, add WebApplication and Breadcrumb structured data, ship a real
1200x630 social card, include the guide in the sitemap, and split robots rules so
search and user-directed AI agents stay allowed while extra training crawlers are
blocked. Publish a small `llms.txt` for AI readers. The fold proof stays a
separate printable test sheet.

## User Stories

1. As someone searching for a way to make a folded photo zine, I want a page
   that explains the fold, print settings, and paper sizes, so that I can decide
   the tool is right before opening it.
2. As someone who lands on the root URL, I want the editor immediately, so that
   returning to the tool costs no extra click.
3. As someone scanning the homepage, I want a short explanation and a link to
   the guide, so that I understand the product without reading a landing page.
4. As someone sharing the link, I want a readable social preview card, so that
   the link looks like a real tool.
5. As the site owner, I want crawlers to see the same content people see, so
   that search and AI answers can describe the tool correctly.
6. As the site owner, I want extra AI training crawlers blocked without losing
   search or user-initiated retrieval agents, so that the site stays
   discoverable.
7. As a printer of the proof sheet, I want the fold proof unchanged, so that the
   print test still verifies the imposition.

## Implementation Decisions

### Content

- Primary query target: "one-sheet photo zine maker". Secondary phrasing may
  appear naturally: folded zine, one-page zine, print zine at home.
- Homepage copy below the editor is short, roughly 250 words, and does not
  duplicate the guide. It states what the tool makes, the three steps (add
  photos, arrange pages, export at 300 DPI and fold), the local-first privacy
  line, and links to the guide and fold proof.
- The guide is one long page, roughly 1,200 to 1,800 words, in the site voice:
  short sentences, no hype. Sections: what you need, print settings, fold steps,
  page order, photo setup, troubleshooting, and a short FAQ for readers.
- Both pages link to each other and to the editor. The editor navigation links
  to the guide and the fold proof. The fold proof is relabeled as "Fold proof",
  not "Fold guide".
- Non-editor pages share a top bar and visible breadcrumb trail. The Base layout
  generates both from one ordered breadcrumb array. The homepage has no extra
  bar.
- Copy lives in static Astro markup, not in the editor island.

### Metadata

- Homepage title: `Local Zine — one-sheet photo zine maker`.
- Homepage description: `Make an eight-page photo zine from one sheet of paper.
  Add photos, fold, and export a 300 DPI JPG or PDF. Everything stays in your
  browser.`
- Guide title: `How to make a one-sheet photo zine — Local Zine`.
- Guide description names the fold, print settings, and paper sizes.
- All pages keep a self-referencing canonical URL and emit Open Graph and
  Twitter card tags.
- Social image: `/og.png`, 1200x630, PNG, with width, height, type, and alt.
- Add `og:locale` (`en_US`). No Twitter handle exists, so no `twitter:site`.

### Structured data

- Every page emits `WebSite` JSON-LD: name, URL, description.
- The homepage adds `WebApplication`: name, URL, description,
  `applicationCategory` (multimedia), `operatingSystem` (any),
  `browserRequirements` (JavaScript), `isAccessibleForFree`, and a zero-price
  `offers` entry.
- The guide and fold proof add `BreadcrumbList`: Home, Guide or Home, Fold
  proof. The Base layout generates each list from the same array that renders
  the visible breadcrumb trail.
- No `FAQPage` or `HowTo` markup. Google retired both rich results. No
  `aggregateRating` or `review` markup, because inventing reviews is dishonest.

### Crawling and indexing

- Sitemap includes the homepage and `/guide/`. It excludes `/proof/` and the 404
  page. No `lastmod`, because build time is not a page modification time.
- `robots.txt` keeps the sitemap reference and adds extra training-crawler
  blocks that the Cloudflare managed block does not cover: `FacebookBot`,
  `YouBot`, `SemrushBot-BA`, `AI2Bot`, `Timpibot`, `img2dataset`.
  `PerplexityBot` stays allowed so Perplexity search can surface the tool.
- User-directed and search agents are explicitly allowed: `ChatGPT-User`,
  `OAI-SearchBot`, `Perplexity-User`.
- No catch-all `Allow: /` group in the repo file. Default is allow, and a local
  group could override the Cloudflare managed `*` rules.
- The Cloudflare dashboard remains the source of truth for the common
  training-crawler list and Content-Signal. The repo file carries only the
  extras, the allows, and the sitemap.
- Public headers add `X-Robots-Tag: noai, noimageai` to every path, with a
  detach rule for `/llms.txt` so it stays readable.
- `llms.txt` is a small static text file: title, one-line summary, what the
  tool does, page list, source link, and a note that training is opted out while
  user-directed agents are welcome.

### Layout and presentation

- The editor keeps a full viewport height at the root. The About section starts
  after it in normal document flow. The page scrolls; the editor's internal
  panes keep their own scroll.
- Guide and About sections reuse the existing monochrome type, rules, and
  spacing. No new fonts, colors, or decoration.
- The social card is generated by a manual script that renders an HTML card and
  screenshots it at 1200x630. The PNG is committed. The script is not part of
  the production build.

### Modules and interfaces

- Site constants module owns the display name, title, description, and source
  URL, so metadata and JSON-LD cannot drift.
- Base layout accepts optional per-page JSON-LD and ordered breadcrumbs, then
  emits one script tag. It owns canonical, robots, Open Graph, Twitter, the
  site-wide WebSite entity, and BreadcrumbList JSON-LD generated from the
  breadcrumb array.
- Sitemap integration keeps its existing filter and gains no new configuration.
- Robots route owns the extra UA groups and the sitemap line.
- Public headers file owns the noai header and the llms detach.
- OG script is a standalone Node entry with an npm script.

## Testing Decisions

- Playwright fetches the built HTML without executing page scripts and asserts:
  the homepage contains the About heading and how-it-works copy, the
  WebApplication JSON-LD parses, the canonical and `/og.png` tags exist, and the
  guide returns 200 with its H1 and Breadcrumb JSON-LD. The guide and proof both
  expose the Site nav, visible breadcrumb labels, and one BreadcrumbList. The
  homepage exposes no Site nav.
- Playwright asserts the built sitemap contains `/guide/` and not `/proof/`, the
  built robots file contains the extra blocks and does not disallow
  `PerplexityBot`, and `llms.txt` returns 200 with the site name.
- Vitest extends the headers test to assert the noai header and the `/llms.txt`
  detach.
- Manual checks: validator.schema.org on both pages, social preview card at
  1200x630, mobile scroll from editor to About content, and a printed fold proof
  is unchanged.
- No test asserts search ranking. No Search Console or Bing verification is
  added.

## Out of Scope

- Search Console, Bing Webmaster, or IndexNow setup in the repo. Cloudflare
  Crawler Hints may be enabled in the dashboard.
- Blog, RSS, or ongoing content.
- Analytics or third-party scripts.
- Backlink outreach.
- Rewriting the fold proof or its print behavior.
- Per-page social images.
- Moving the app off the root URL.
- Domain move, internationalization, hreflang, or AMP.
- Fake ratings or reviews for rich results.
- Dashboard crawler configuration.

## Further Notes

- Google renders JavaScript but queues it; non-JS crawlers and many AI agents
  see only static HTML. Static copy is the durable fix.
- FAQ rich results were deprecated in 2026; HowTo was retired in 2023. The FAQ
  section exists for readers and long-tail text, not rich results.
- Meta description and title length have no official character limits; the
  snippet truncates to device width. Keep both front-loaded.
- `llms.txt` is a proposal, not a standard, and no major crawler documents
  fetching it. It is cheap and harmless.
- `X-Robots-Tag: noai, noimageai` is advisory. Google ignores unknown tokens;
  some AI crawlers honor it.
- Cloudflare managed robots output may merge with the repo file. After deploy,
  fetch the live `robots.txt` once and confirm the sitemap line and the extra
  groups survive.
- The zero-price `offers` entry makes the WebApplication valid, but without a
  rating Google will not show an app rich result. Entity understanding is the
  goal.

## Acceptance

- Raw homepage HTML contains the About heading and copy before any JavaScript
  runs.
- `/guide/` is a static page with the full guide and is in the sitemap.
- Guide and proof share the Base top bar and visible breadcrumbs, with matching
  BreadcrumbList JSON-LD. The homepage has no extra bar.
- Both pages have valid JSON-LD, canonical URLs, and a 1200x630 social image.
- `robots.txt` allows `PerplexityBot`, `ChatGPT-User`, `OAI-SearchBot`, and
  `Perplexity-User`, and disallows the extra training bots.
- `llms.txt` is served and is not blocked by the noai header.
- The editor still fills the viewport at the root, and the fold proof still
  prints correctly.
- Existing unit and e2e tests pass.
