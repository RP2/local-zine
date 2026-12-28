# 0009 — Local QR blocks with uqr and a segno oracle

- Status: Accepted
- Date: 2026-12-27

## Context

AGENTS.md and the MVP spec originally listed QR codes as a non-goal, and v1.1 left them out. Re-planning post-MVP creativity, the maintainer chose an optional local QR block (for an artist site, portfolio, or social URL on a back cover) and explicitly lifted the QR non-goal for a local-only implementation. Competitors offer QR codes or share links; dirtylittlezine loads its QR library from cdnjs at runtime, which Local Zine forbids.

Constraints: QR blocks must be generated 100% locally in the browser with no network requests, fit DOM-free `src/core/` geometry so preview and PDF render vector modules, and scan reliably when printed on small A7 pages.

`uqr` 0.1.3 (MIT, zero runtime dependencies, pure ESM, `sideEffects: false`, derived from Project Nayuki's QR algorithm) exposes a synchronous `encode(text, options)` returning `{ data: boolean[][], version, size }` with no DOM use. Python `segno` 1.6.6 (BSD-3-Clause, pure Python, implements ISO/IEC 18004:2015 with over 1,500 upstream tests) cannot run in the browser without an impractical Python runtime.

## Decision

1. Add `qr` as an element kind: text payload (URL or short text), error correction level (default `Q`), dark color, and light background color. The quiet zone is fixed at 4 modules on every side, and the element frame is square.
2. Depend on `uqr` at runtime, lazy-imported only when a manifest contains a visible QR block. Encode `Array.from(new TextEncoder().encode(value))` (plain number array — `uqr` checks `Array.isArray` and rejects TypedArrays) with `{ ecc, border: 0, boostEcc: false }` for single-segment byte mode. Pass a synchronous matrix lookup callback into the display-list builder so core rendering stays pure and synchronous; cache matrices by payload and error correction level.
3. Never render QR via SVG strings or canvas helpers from the library. Draw a light background square and emit dark module squares merged into one vector path for PDF and one path fill for Canvas.
4. Generate golden matrix fixtures offline with Python `segno` (`micro=False, mode='byte', encoding='utf-8', boost_error=False`) via a maintainer script that is not part of build or test execution. Commit the JSON fixtures and assert in Vitest that `uqr` produces identical matrices when version and mask are pinned on both encoders (`version` / `minVersion`+`maxVersion`, `mask` / `maskPattern`) across payload lengths, UTF-8 byte content, and ECC levels L, M, Q, H. Test production auto-version/auto-mask separately for structure and decodability because libraries can tie-break mask choices differently. Keep the script and fixtures so upgrades to `uqr` are checked against ISO/IEC 18004 reference output.
5. Treat scanability as print correctness: QR blocks get non-blocking pre-export warnings when module size falls below 0.5 mm, dark-to-light contrast is below 4.5:1, or any visible element drawn after that QR in global stacking order (later in its own list or in a higher-precedence page/spread list) overlaps its bounds in any scope. Never allow a QR block to render under another element silently without a warning.

## Consequences

- Lifts "QR codes" from AGENTS.md non-goals for standard locally generated QR only. Micro QR, QR logos, artistic dots, styled eyes, and hosted share-link generation remain out of scope.
- Adds one small MIT dependency (`uqr`) with zero transitive dependencies and no initial-bundle cost. Stated reason recorded in AGENTS.md per the dependency rule.
- Cross-validation against segno fixtures avoids maintaining a hand-written Reed–Solomon and mask encoder while proving standard conformance.
- Physical release proof includes scanning printed QR codes with multiple phone cameras after cutting and folding.

## Alternatives considered

- Vendor or hand-write a pure TypeScript QR encoder: removes one npm dependency but puts Reed–Solomon ECC and mask selection maintenance on this project. Available fallback if `uqr` proves unsuitable; segno fixtures make the swap safe.
- Use Python `segno` at runtime or build time for zine exports: impossible at runtime in a static browser app; build-time generation cannot encode user-entered URLs in the browser.
- Inline SVG string rendered through DOM or data URL images: adds DOM dependency or rasterization steps and hurts vector PDF output. Matrix path rendering is cleaner and sharper.
