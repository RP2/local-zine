# AGENTS.md — Local Zine

Project instructions for coding agents. Global rules still apply.

Maintainer-only notes live in `docs/internal/` and are gitignored. They are present in the local working copy, not in a fresh clone.

## Read first

1. `docs/internal/START-HERE.md`
2. `CONTEXT.md`
3. `docs/specs/mvp.md` (historical MVP scope, built)
4. `docs/specs/v3-creative-editor.md` (post-MVP creative roadmap scope — planned, not yet implemented)
5. `docs/FOLD.md`
6. `docs/internal/plan.md` (historical MVP build plan; do not restart Phase 0)
7. `docs/internal/plan-post-mvp.md` (active post-MVP build plan, gated on physical print proofs)

## Product

A local-first, privacy-first photo zine maker. One sheet, eight pages. All processing stays in the browser. Static site on Cloudflare Pages.

## Hard rules

- No app backend: no Functions handling app data, no D1, R2, KV, or server rendering. (`functions/_middleware.js` is deployment-only and touches no app data: on `*.pages.dev` it 301s pages to canonical, serves a non-redirected redirect-only worker at `/sw.js` and a no-op at `/registerSW.js` so stale caching workers heal — browsers refuse redirected service worker scripts — covered by `tests/middleware.test.ts` and `tests/e2e/host-redirect.spec.ts`. Do not "simplify" `/sw.js` back to a 301.)
- PWA service workers register only on the canonical host and loopback hosts via `public/registerSW.js`. Never register or precache a service worker on `*.pages.dev`, where a cached shell would hide middleware redirects.
- No photo uploads. No network requests to other origins at runtime. No CDN fonts, analytics, or third-party scripts.
- Print correctness is the top acceptance criterion. A wrong fold mapping is a product bug. Never change `IMPOSITION` or page geometry without a printed fold proof.
- Code is AGPL-3.0-or-later. Keep the source link in the app footer. Keep it readable and dependency-light.
- Do not add a dependency without a stated reason.

## Stack

- Astro 7, `output: 'static'`, no adapter.
- Svelte 5 island for the editor, `client:only="svelte"`.
- TypeScript strict.
- Canvas 2D for preview and export. No Konva.
- `pdf-lib`, lazy-imported on first PDF export.
- `idb` for IndexedDB persistence.
- `zod` for manifest validation.
- `fflate` for `.zine` files.
- `vite-plugin-pwa` for offline install.
- Vitest for unit tests, Playwright for browser tests.
- Self-hosted static font files in `public/fonts/` (planned in v3 Phase 0): lazy-loaded per face via `FontFace` from same-origin bytes, never from a CDN. OFL and Apache-2.0 fonts ship with license files beside them and a credits page.
- Planned v3 additions (approved with stated reasons, pinned in Phase 0; not installed yet):
  - `@pdf-lib/fontkit` (MIT, pinned `1.1.1`): required by `pdf-lib` to embed custom fonts as vector PDF text; lazy-loaded only with PDF export.
  - `uqr` (MIT, zero dependencies, pinned `0.1.3`): local ISO/IEC 18004 QR matrix encoding with pure `boolean[][]` output and no DOM coupling; lazy-loaded only when a QR block exists, verified against committed independent QR golden matrices.

## Structure

- `src/core/` is pure TypeScript. No DOM imports and no top-level Svelte, `idb`, `pdf-lib`, fontkit, or `uqr` imports. Testable in Node through injected `measure` and QR lookup callbacks.
- `src/components/` holds Svelte UI.
- `src/pages/` holds Astro routes.
- `public/fonts/` holds self-hosted font files and their license texts.

## Commands

```sh
npm run dev
npm run build
npm test
npm run test:e2e
```

## Workflow

- Load the `workflow` skill before coding. This is BUILD work.
- Read the spec and plan. Do not expand scope.
- Use TDD for geometry, imposition, and export dimensions.
- Verify acceptance with tests and a printed proof.
- Commit coherent units with the commit skill.
- Do not push.

## Non-goals

Current non-goals (post-MVP v3 scope promotes multi-photo pages, filters, zoom, rotation, free placement, shapes, pen strokes, custom fonts, color, presets, and local-only QR blocks — see `docs/specs/v3-creative-editor.md`):

Accounts, library, server sharing or publishing links, server storage, analytics, A3, Tabloid, 16-page or multi-sheet folds, duplex, saddle stitch, perfect binding, trim bleed and crop marks, CMYK, Micro QR, QR logos, persistent nested element groups, inline mixed-font rich text runs, WASM HEIC decoders, CDN fonts or scripts.
