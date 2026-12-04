# Research and prior art

## What already exists

| Project | License | Stack | Notes |
|---|---|---|---|
| [dirtylittlezine.com](https://dirtylittlezine.com/) | Closed | Vanilla JS | Client-side, IndexedDB, 300 DPI JPG and PDF, no project save, no repo |
| [krthr/fanzines.app](https://github.com/krthr/fanzines.app) | MIT | Nuxt, Vue, Konva | Eight-panel A4 imposition, source of the fold mapping used here |
| [virgilvox/zine-maker](https://github.com/virgilvox/zine-maker) | MIT | Vue, Konva | Privacy-first, general zine editor, live at zeenster.com |
| [Infinite-Unknown/foldline](https://github.com/Infinite-Unknown/foldline) | MIT | TypeScript | 3D fold simulator, one-sheet and saddle stitch, proof checks |
| [lukaszlasek/imposition-imp](https://github.com/lukaszlasek/imposition-imp) | MIT | React, pdf-lib | PDF imposition for bookbinders |
| [zine-impositioner](https://gitlab.com/art-apps/zine-impositioner) | Not checked | No-build PWA | Saddle stitch, 3D proof, offline |
| [snipzine.com](https://snipzine.com/) | Not stated | Web | Eight-page one-sheet, A4/Letter/A3/A2, local processing |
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

- HEIC support: browsers cannot decode iPhone HEIC. Reject with a clear message in the MVP; consider a WASM decoder later.
- Canvas size limits on mobile Safari for A3 and larger. Letter and A4 are safe.
- Fonts: system stacks only for the MVP. No downloads, no licensing surface. Revisit self-hosted OFL fonts only if cross-device exactness matters.
- CMYK: browsers are RGB only. Document sRGB and leave CMYK to a print shop.
