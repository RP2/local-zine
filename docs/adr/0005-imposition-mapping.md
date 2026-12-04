# 0005 — Imposition mapping and rotation

- Status: Accepted
- Date: 2026-12-03

## Context

The fold is the main correctness risk. A wrong page position or rotation wastes paper and makes the product unusable. The mapping must be explicit and proven before the editor is built.

## Decision

Use a four-column by two-row grid on a landscape sheet. The top row holds pages 6, 5, 4, 3, each rotated 180 degrees. The bottom row holds the back cover, front cover, page 1, and page 2, upright. Safe margin is 5 mm. Reading order is front cover, pages 1 through 6, back cover.

The mapping is adapted from `krthr/fanzines.app` (`app/utils/zineLayout.ts`, MIT). The implementation is new; the functional mapping is credited.

## Consequences

- A printed numbered proof is mandatory before any editor work.
- Any change to the mapping requires a new proof.
- Letter and A4 are supported in the MVP. A3 is deferred because of canvas limits.
- The renderer rotates pages during imposition, not the whole canvas.

## Alternatives considered

- Other one-cut zine mappings: valid, but this one has a working open-source reference.
- Saddle-stitch duplex booklets: a different product with different printer requirements.
- Letting the user choose a mapping: confuses the MVP and multiplies the proof burden.
