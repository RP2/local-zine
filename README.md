# Local Zine

One sheet. Eight pages. Nothing uploaded.

Local Zine is a local-first, browser-based photo zine maker. Upload photos, lay them out on an eight-page one-sheet zine, add captions, and export a print-ready 300 DPI JPG or PDF. No account, no server, no uploads.

## Status

In development. The fold proof, editor shell, sheet preview, photo import,
cover/caption text, interior spread images, zoom/rotate, caption controls,
300 DPI JPG/PDF export, IndexedDB autosave, `.zine` project files, PWA
precache, CSP headers, and deploy prep are built. The final printed proof is
next.

## Read first

- [MVP spec](docs/specs/mvp.md)
- [v1.1 polish spec](docs/specs/v1.1.md)
- [v3 creative editor spec](docs/specs/v3-creative-editor.md) (planned post-MVP roadmap)
- [Fold and print](docs/FOLD.md)
- [Research and prior art](docs/RESEARCH.md)
- [Architecture decisions](docs/adr/)

Maintainers keep working notes locally under `docs/internal/`, outside the public repo.

## What it makes

A classic one-page zine: one sheet, one cut, eight pages. Supports US Letter and A4, landscape, single-sided.

## Non-goals

Accounts, library, server sharing or publishing links, server storage, analytics, A3, Tabloid, 16-page or multi-sheet folds, duplex, saddle stitch, CMYK, and trim bleed with cut-apart crop marks.

Post-MVP planning has promoted multi-photo layouts, free element placement, non-destructive filters, custom fonts, full artwork color, and local-only QR blocks into the planned v3 creative editor scope (see `docs/specs/v3-creative-editor.md`). Those features are planned, not yet built.

## Deploy

Cloudflare Pages, static assets only for the app:

- Build command: `npm run build`
- Build output directory: `dist`
- Node 24, pinned in `.nvmrc`.
- No adapter and no app backend. `functions/_middleware.js` is the single Cloudflare middleware and touches no app data. On `*.pages.dev` it 301-redirects pages to the canonical origin (with `Cache-Control: no-store`), serves `/sw.js` directly as a non-redirected redirect-only worker, and serves `/registerSW.js` as a no-op.
- PWA service workers register only on `zine.rileyperalta.com` and loopback hosts (`public/registerSW.js`). Serving `/sw.js` on `*.pages.dev` without a 301 is deliberate: browsers refuse redirected service worker scripts, and an old cached worker on `pages.dev` would otherwise block updates forever and keep showing cached pages off the canonical domain. Covered by `tests/middleware.test.ts` and `tests/e2e/host-redirect.spec.ts`.
- Production origin: `https://zine.rileyperalta.com`, set in `astro.config.mjs`.
  Set `PUBLIC_SITE_URL` only to override it for a preview or a domain move.

Make this repository public before deploying. The app footer links to
`SOURCE_URL` in `src/site.ts`, which keeps the AGPL section 13 source offer
valid for the hosted copy. Do not change that URL unless the repository moves.

## Print proof

Run this after a production build or deploy:

1. Open the app, add photos, and fill the title and one caption.
2. Export the PDF.
3. Print at 100 percent or actual size on US Letter or A4, landscape,
   single-sided. Do not use fit to page.
4. Cut and fold the sheet with [docs/FOLD.md](docs/FOLD.md).
5. Check that the front cover is on top, pages 1 through 6 read upright in
   order, and the back cover is last.
6. Photograph the folded zine and keep the photo with the release notes.

## License

GNU Affero General Public License v3.0 or later (AGPL-3.0-or-later). See [LICENSE](LICENSE).

If you host a modified version, you must offer its source to users. The canonical source is [github.com/RP2/local-zine](https://github.com/RP2/local-zine). The deployed app links back here in the footer.
