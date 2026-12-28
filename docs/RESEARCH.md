# Research and prior art

## What already exists

| Project | License | Stack | Notes |
|---|---|---|---|
| [dirtylittlezine.com](https://dirtylittlezine.com/) | Closed | Vanilla JS | Client-side, IndexedDB, 300 DPI JPG and PDF, no project save, no repo |
| [krthr/fanzines.app](https://github.com/krthr/fanzines.app) | MIT | Nuxt, Vue, Konva | Eight-panel A4 imposition, source of the fold mapping used here |
| [virgilvox/zine-maker](https://github.com/virgilvox/zine-maker) | MIT | Vue, Konva | Privacy-first, general zine editor, live at zeenster.com |
| [Infinite-Unknown/foldline](https://github.com/Infinite-Unknown/foldline) | MIT | TypeScript | 3D fold simulator, one-sheet and saddle stitch, proof checks |
| [lukaszlasek/imposition-imp](https://github.com/lukaszlasek/imposition-imp) | MIT | React, pdf-lib | PDF imposition for bookbinders |
| [zine-impositioner](https://gitlab.com/art-apps/zine-impositioner) | GPL-3.0-or-later (verified 2026-12-27) | Offline PWA | Saddle stitch, 3D proof, offline |
| [snipzine.com](https://snipzine.com/) | Domain parked (2026-12-27) | Dead | Redirects to a domain-parking lander as of 2026-12-27; earlier feature claims unverifiable |
| [Foldio](https://foldio.pro/) | Commercial | Web | PDF to folded book, one-page zine |
| [Zinewright](https://zinewright.com/) | Commercial | Typst | Manuscript to zine, paid |
| [Foldsmith](https://foldsmith.app/) | Commercial | Mac app | Signature imposition |
| [Octavo](https://octavo.pro/) | Commercial | Mac app | PDF and mini-zine imposition |

## What this tells us

- Local-first is practical. Dirty Little Zine, fanzines.app, foldline, and snipzine all process in the browser.
- A project file is a real gap. Dirty Little Zine keeps work in IndexedDB but does not let you save or reopen a zine file.
- Fold correctness is the hard part. Even established tools ship a test print workflow because printer scaling and fold direction vary.
- The space is crowded with general zine editors. The narrow wedge is a photo-first, one-sheet, local-first tool with a clean export and a project file.

## Fold mapping source

`krthr/fanzines.app` publishes the imposition in `app/utils/zineLayout.ts` under MIT:

```ts
p6:           { col: 0, row: 0, rotation: 180 }
p5:           { col: 1, row: 0, rotation: 180 }
p4:           { col: 2, row: 0, rotation: 180 }
p3:           { col: 3, row: 0, rotation: 180 }
back-cover:   { col: 0, row: 1, rotation: 0 }
front-cover:  { col: 1, row: 1, rotation: 0 }
p1:           { col: 2, row: 1, rotation: 0 }
p2:           { col: 3, row: 1, rotation: 0 }
```

Reading spreads: front cover alone, p1 and p2, p3 and p4, p5 and p6, back cover alone.

The mapping is functional and not copyrightable, but credit the source in the code and docs. Reimplement it; do not copy the Vue code.

## Dirty Little Zine notes

The closed-source site was inspected for behavior, not copied.

- Static site, vanilla ES modules, no framework.
- No `fetch`, `XMLHttpRequest`, `sendBeacon`, or WebSocket in the app code.
- CSP `connect-src 'self'` and `img-src 'self' data: blob:` block outbound data.
- Photos live in IndexedDB and localStorage; PDF and QR libraries load from cdnjs on demand.
- Cloudflare Pages Analytics beacon is present in the HTML but blocked by the site's own CSP.
- No public repository, no license, no project save or export.

Lesson: the architecture is sound for privacy. The trust gap is closed source, not the client-side design.

## Name check

Checked on 2026-12-03.

| Name | GitHub repo | GitHub user/org | npm |
|---|---|---|---|
| `local-zine` | Exact name free; close hits `local-zines`, `zine-local`, `zineLocal` | 404 | 404 |
| `localzine` | 0 results | 404 | 404 |
| `zine-maker` | 42 results, including `virgilvox/zine-maker` | 404 | 404 |
| `zine-maker-local` | 0 results | 404 | 404 |

Decision: `local-zine`. The exact handle is free, it says what the product is, and it is readable. `zine-maker` is a direct collision with an existing privacy-first zine app and must not be used.

Discoverability comes from the description and topics, not the name alone:

- Description: "Local-first, privacy-first photo zine maker. One sheet, eight pages, 300 DPI PDF or JPG. No uploads."
- Topics: `zine`, `zine-maker`, `photo-zine`, `local-first`, `privacy`, `print`, `imposition`, `astro`, `svelte`.

## Open research questions

- HEIC support: Safari 17+ decodes HEIC natively; Chrome/Firefox do not. Decided for v3 (2026-12-27): rely on native decode with clear local-conversion guidance; do not ship WASM HEIC decoders (LGPL-3.0 WASM replaceability and HEVC patent surface plus CSP `wasm-unsafe-eval`). See `docs/specs/v3-creative-editor.md`.
- Canvas size limits: community-measured iOS Safari canvas area cap is about 16.7 Mpx² (4096×4096). A4 at 300 DPI (~8.7 Mpx²) fits; A3 at 300 DPI (~17.4 Mpx²) exceeds it and would need per-panel compositing into PDF. A3 stays deferred.
- Fonts: resolved for v3 (ADR-0008). System stacks stay the zero-download default; bundle static per-weight faces for ten verified OFL/Apache-2.0 families with license files and lazy-load via `FontFace`; allow local device font import cached in IndexedDB with opt-in `.zine` embedding. Subsetting fonts with Reserved Font Names requires renaming, so prefer unmodified static files.
- CMYK: browsers are sRGB only. Document sRGB and leave CMYK to a print shop.

## Post-MVP competitive update (checked 2026-12-27)

Primary sources (official pages and client bundles or open-source docs) were re-checked on 2026-12-27. Full internal notes and source paths are in gitignored `docs/internal/research/post-mvp-competitors.md` and `post-mvp-tech.md`.

- Local Zine already clears all shared table stakes: 8-page imposition with 180° top row, Letter + A4 at 100% scale, exact-size PDF, local no-account editing, photo plus text, and browser persistence, plus `.zine` project files and offline PWA.
- `fanzines.app` (A4 only) ships photos, text, shapes, 9 templates, per-page background color and `paper-grain`, element rotation/opacity/fill/stroke, print PDF, upright digital PDF, carousel PNG ZIP, and `.fanzine` files. It loads Google Analytics at runtime. Its GitHub repository failed to fetch on 2026-12-27, so open-source status is unverified (imposition credit above remains for the MIT mapping consulted at planning time).
- `zeenster.com` is the live deployment of `virgilvox/zine-maker` (MIT): free move/resize/rotate handles, marquee multi-select, grouping, layers panel, shapes, freehand draw, per-element typography, half-fold 4-page and 16-page booklet formats. Docs show no per-photo crop controls and no 3D fold preview.
- `dirtylittlezine.com` v2.0 (vanilla JS, Canvas 2D) already has multi-photo pages (up to 14 via an aspect-aware import planner), free placement with snapping, a continuous Fit/Fill blend, `wrapCovers` and `fuseSpread`, swap/reorder, ~9 fonts loaded from Google Fonts, and a 3D page-turn preview. Despite claiming nothing leaves the device, it loads jsPDF, its QR library, and Google Fonts from CDNs at runtime.
- `foldline` (MIT) uses self-hosted OFL fonts and a simulator-backed 3D fold proof ("the fold you watch is the check"). `zine-impositioner` (GPL-3.0-or-later, verified) is a saddle-stitch imposer with a three.js proof and vendored dependencies.
- Canva `/create/zines/` returned 404 and Adobe Express zine page returned 403 on check date, so no zine-specific feature claims are made from them. `snipzine.com` is a parked domain.

Implication adopted in v3 spec: win on unified element composition (multi-photo, free sizing/crop, spread and cover-wrap scopes, rich typography, duotone/halftone, presets, local fonts, local QR blocks) plus shared-display-list exports and physical fold proofs, while strictly keeping zero runtime third-party requests.
