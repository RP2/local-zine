# Local Zine

One sheet. Eight pages. Nothing uploaded.

Local Zine is a local-first, browser-based photo zine maker. Upload photos, lay them out on an eight-page one-sheet zine, add captions, and export a print-ready 300 DPI JPG or PDF. No account, no server, no uploads.

## Status

In development. The fold proof, editor shell, sheet preview, photo import,
cover/caption text, 300 DPI JPG/PDF export, IndexedDB autosave, and `.zine`
project files are built. PWA, deploy, and the final print proof are next.

## Read first

- [MVP spec](docs/specs/mvp.md)
- [Fold and print](docs/FOLD.md)
- [Research and prior art](docs/RESEARCH.md)
- [Architecture decisions](docs/adr/)

Maintainers keep working notes locally under `docs/internal/`, outside the public repo.

## What it makes

A classic one-page zine: one sheet, one cut, eight pages. Supports US Letter and A4, landscape, single-sided.

## Non-goals for the MVP

Library, accounts, sharing, publishing, server storage, analytics, multi-photo pages, filters, A3, duplex, saddle stitch.

## License

GNU Affero General Public License v3.0 or later (AGPL-3.0-or-later). See [LICENSE](LICENSE).

If you host a modified version, you must offer its source to users. The canonical source is [github.com/RP2/local-zine](https://github.com/RP2/local-zine). The deployed app links back here in the footer.
