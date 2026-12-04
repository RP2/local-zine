# Fold and print

One sheet, eight pages, one cut. This file is the source of truth for the imposition. If the printed proof disagrees with this file, fix this file and the code.

## Sheet

Landscape, single-sided. Four columns by two rows.

```
┌──────────┬──────────┬──────────┬──────────┐
│    p6    │    p5    │    p4    │    p3    │   top row, rotated 180°
│   (180)  │   (180)  │   (180)  │   (180)  │
├──────────┼──────────┼──────────┼──────────┤
│   back   │  front   │    p1    │    p2    │   bottom row, upright
│          │  cover   │          │          │
└──────────┴──────────┴──────────┴──────────┘
           cut along the horizontal center line,
           through the two middle columns only
```

## Mapping

| Page | Column | Row | Rotation |
|---|---:|---:|---:|
| p6 | 0 | 0 | 180 |
| p5 | 1 | 0 | 180 |
| p4 | 2 | 0 | 180 |
| p3 | 3 | 0 | 180 |
| back cover | 0 | 1 | 0 |
| front cover | 1 | 1 | 0 |
| p1 | 2 | 1 | 0 |
| p2 | 3 | 1 | 0 |

Reading order: front cover, p1, p2, p3, p4, p5, p6, back cover.

Spreads in the folded zine: front cover alone, p1 and p2, p3 and p4, p5 and p6, back cover alone.

## Dimensions

| Paper | Sheet | At 300 DPI | Panel | Panel at 300 DPI |
|---|---|---|---|---|
| US Letter | 279.4 × 215.9 mm | 3300 × 2550 px | 69.85 × 107.95 mm | 825 × 1275 px |
| A4 | 297 × 210 mm | 3508 × 2480 px | 74.25 × 105 mm | 877 × 1240 px |

Safe margin: 5 mm on every panel edge.

Cut length: half the sheet width, centered on the vertical center line across the two middle columns. Letter 139.7 mm; A4 148.5 mm.

## Fold

1. Print single-sided at 100 percent, landscape. Do not use fit to page.
2. Fold the sheet in half along the horizontal center line and crease it.
3. Fold in half along the vertical center line and crease it. Unfold the vertical fold.
4. Cut along the horizontal center line through the two middle columns only: half the sheet width, centered on the vertical crease. Do not cut the outer columns.
5. Unfold the horizontal fold, refold it, and push the two short ends toward each other so the slit opens into a diamond. Flatten.
6. The front cover is on top. Read front cover, pages 1 through 6, back cover.

This is the standard one-cut zine fold. Verify it with the numbered test sheet before trusting it. A mirror-image result means the row order is reversed; fix the mapping, not the print.

## Numbered test sheet

Before building the editor, generate a sheet with large numbers on all eight panels using the mapping above. Print it, cut, and fold. Check:

- The front cover is on top.
- Pages 1 through 6 read in order.
- Every page is upright.
- The cut is one straight slit through the two middle columns, not a full cut through the sheet.

Take a photo of the folded result and keep it in the repo or issue. This proof is the acceptance test for the imposition.

## Print checklist

- 100 percent or actual size. No fit to page, no shrink to margins.
- Single-sided. Do not enable duplex.
- Landscape orientation.
- Matte paper, 28 to 32 lb or 100 to 120 gsm.
- Draft on cheap paper first. Check order and rotation before using good paper.
- If a print shop asks: 300 DPI, sRGB, exact page size, single-sided.

## Pitfalls

- The top row must be upside down on the sheet. Do not rotate the whole canvas.
- Some printers add a small unprintable margin. Keep text inside the 5 mm safe margin.
- Browser canvas limits can bite on very large sheets. Letter and A4 are safe; A3 needs tiling or a cap.
- PDF viewers may default to fit to page. The print dialog setting wins.
- A cut in the wrong place turns the sheet into two half-sheets. Cut only the centered slit through the two middle columns.

## Reference

Mapping adapted from `krthr/fanzines.app`, `app/utils/zineLayout.ts`, MIT. The online fold guide at `fanzines.app` is a useful visual reference.
