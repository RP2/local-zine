# 0002 — Local-first, no backend for the MVP

- Status: Accepted
- Date: 2026-12-03

## Context

Photos are sensitive. Users want no uploads, no account, and no subscription. The app must work offline. A backend adds hosting cost, authentication, abuse handling, and a trust boundary for user photos.

## Decision

All processing happens in the browser. Persistence uses IndexedDB. Hosting is static. There are no Functions, D1, R2, KV, or server rendering in the MVP. Exported files are generated locally.

## Consequences

- No accounts, library, sharing, or publishing in the MVP.
- No server-side trust boundary for photos.
- The `.zine` file is the portability mechanism between devices.
- A future sharing feature is a separate decision and must not weaken the local-first guarantee for editing.

## Alternatives considered

- Cloud storage and accounts: more reach, more cost and privacy surface.
- Server-side PDF generation: unnecessary; the browser can do it.
- Server-side image processing: adds a Worker and a CPU budget for no user benefit.
