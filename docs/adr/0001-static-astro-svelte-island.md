# 0001 — Static Astro site with a Svelte island

- Status: Accepted
- Date: 2026-12-03

## Context

The product is a single-page editor plus a static fold guide. It must deploy on Cloudflare Pages with no backend. The editor is canvas-heavy; the fold guide is static content. The user prefers Astro and does not want Vue.

## Decision

Use Astro 7 with `output: 'static'`. Render the editor as one Svelte 5 island with `client:only="svelte"`. No adapter, no SSR, no server routes.

## Consequences

- The fold page ships static HTML with zero JavaScript. The editor is one island.
- A future library can be added as static Astro routes without changing the editor.
- There is no server-side code and no Functions surface.
- The editor is a client-only application inside a static shell.

## Alternatives considered

- Vite plus Svelte SPA: leaner for one route, but no static pages or future routes.
- SvelteKit: adds routing and server concepts the project does not need.
- Nuxt with Vue: rejected by the user.
- React: heavier than needed for this UI.
