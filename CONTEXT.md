# Context

Glossary for Local Zine. Terms only. No implementation detail.

## Zine

An eight-page folded booklet made from one sheet of paper with one cut. The product Local Zine creates.

## Sheet

The physical paper the zine is printed on. US Letter or A4, landscape. The sheet is divided into eight panels.

## Page

A logical page of the zine in reading order: front cover, pages 1 through 6, back cover. A page is what the reader sees.

## Panel

One physical cell on the sheet. The sheet has four columns and two rows, so eight panels. Each panel holds exactly one page.

## Imposition

The mapping from pages to panels, including each panel's rotation on the sheet. The top row is rotated 180 degrees so it reads upright after folding.

## Spread

Two pages that face each other in the folded zine: front cover alone, pages 1 and 2, pages 3 and 4, pages 5 and 6, back cover alone.

## Cover

The front cover and back cover. The front cover carries the title, subtitle, and author. The back cover is mostly blank in the MVP.

## Caption

Text attached to a page, drawn over or under the photo.

## Spread image

One photo shared by the two facing pages of an interior spread, crossing the
fold. The front and back covers are single pages.

## Gutter

The fold between two facing pages. Keep faces and text clear of it when an
image crosses a spread.

## Text background

The bar behind cover text or a caption. It can be off, in which case the text
gets an outline instead.

## Fit

How a photo fills its panel. Cover fills the panel and crops overflow. Contain shows the whole photo and leaves paper visible.

## Pan

Moving a photo inside its panel after fit, to choose the visible part.

## Export

A 300 DPI JPG or PDF of the imposed sheet, ready to print at 100 percent and fold.

## Manifest

The serializable description of a zine: paper size, pages, text, and photo references. The editor's state is a manifest.

## Safe margin

The 5 mm band at the panel edge that printers may clip. Keep text inside it.

## Local-first

The app works on the user's device. Photos are read, rendered, and exported in the browser. Nothing is uploaded.

## 300 DPI

Print resolution. Sheet pixels equal paper inches multiplied by 300.
