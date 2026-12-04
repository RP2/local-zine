# 0004 — Manifest-first core with injected canvas factory

- Status: Accepted
- Date: 2026-12-03

## Context

The zine needs serializable state for autosave, file export, tests, and a future static library. Coupling state to Svelte components would make all of those harder and would put rendering logic outside the testable core.

## Decision

`ZineManifest` is the source of truth. `src/core/` is pure TypeScript with no DOM imports. Rendering is a function of the manifest plus a `CanvasFactory` supplied by the caller. View state, such as the selected panel, lives outside the manifest.

## Consequences

- Core tests run in Node without a browser.
- The same renderer can later run in a build script to generate static previews.
- Persistence and `.zine` import/export operate on one validated object.
- A small amount of indirection: the UI passes a canvas factory instead of assuming `document`.

## Alternatives considered

- Svelte stores as the source of truth: fast to start, hard to test and serialize.
- Component-level canvas: duplicates rendering between preview and export.
- DOM and CSS rendering: avoids canvas but makes exact 300 DPI export unreliable.
