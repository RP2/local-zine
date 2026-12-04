# AGENTS.md — Local Zine

Project instructions for coding agents. Global rules still apply.

Maintainer-only notes live in `docs/internal/` and are gitignored. They are present in the local working copy, not in a fresh clone.

## Read first

1. `docs/internal/START-HERE.md`
2. `CONTEXT.md`
3. `docs/specs/mvp.md`
4. `docs/FOLD.md`
5. `docs/internal/plan.md`

## Product

A local-first, privacy-first photo zine maker. One sheet, eight pages. All processing stays in the browser. Static site on Cloudflare Pages.

## Hard rules

- No backend for the MVP. No Functions, D1, R2, KV, or server rendering.
- No photo uploads. No network requests at runtime. No CDN fonts, analytics, or third-party scripts.
- Print correctness is the top acceptance criterion. A wrong fold mapping is a product bug.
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

## Structure

- `src/core/` is pure TypeScript. No DOM imports. Testable in Node.
- `src/components/` holds Svelte UI.
- `src/pages/` holds Astro routes.
- `public/fonts/` holds self-hosted OFL fonts.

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

Accounts, library, sharing, publishing, server storage, analytics, multi-photo pages, filters, zoom, rotate, A3, duplex, saddle stitch, QR codes, custom fonts, CMYK.
