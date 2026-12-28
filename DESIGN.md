# Design

Local Zine is a tool, not a landing page. The visual language follows
`riley_html`: monochrome, square, typographic, and free of decoration that does
not carry information. An app needs more controls than a blog, so the system
adds structure, not ornament.

## Principles

- **Ink on paper (chrome).** Editor UI chrome uses ink and paper with one
  functional accent (red) for the cut line and print warnings. Zine artwork
  itself has its own user palette (see Zine artwork color).
- **Square.** No rounded cards, shadows, gradients, glass, or emoji.
- **Type does the work.** System sans for UI. Monospace for numbers, dimensions,
  and filenames.
- **Borders are structure.** 1px for edges, 2px for the active or selected
  thing. Never a border for decoration alone.
- **Invert on hover and selection.** Same move as the reference site.
- **Print is a target.** Screen chrome disappears. One sheet prints on one page.

## Tokens

Defined in `src/styles/app.css`.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--ink` | `#1a1a1a` | `#e8e8e8` | Text, borders, focus |
| `--paper` | `#fff` | `#111` | Background |
| `--muted` | `#666` | `#888` | Secondary text |
| `--line` | `--ink` | `--ink` | Structural edges |
| `--line-soft` | `#d6d2cc` | `#333` | Quiet separators |
| `--cut` | `#b3261e` | same | Cut line only |

- Radii: `0`.
- Spacing: 4px scale (`0.25rem`, `0.5rem`, `0.75rem`, `1rem`, `1.5rem`, `2rem`).
- Type: `1rem` base, `1.6` line height, `65ch` measure for prose.
- Motion: 120ms max. Honor `prefers-reduced-motion`.
- Themes: `prefers-color-scheme` and `prefers-contrast` both override tokens.

## Layout

Editor shell:

- Full viewport height. Top bar, then the three-pane body, then the footer.
  The page itself never scrolls on desktop; side panes scroll internally.
- Three columns: page rail, sheet, inspector.
- Under 900px: the sheet rotates 90 degrees to use the tall viewport. The rail
  and inspector become left and right off-canvas drawers, opened by bottom-edge
  "Pages" and "Info" tabs. A backdrop or Escape closes them, and choosing a
  page closes the left drawer.
- The canvas fits the largest box with the sheet aspect ratio at device pixel
  ratio, so cut and fold lines stay visible at every size.
- Minimum target size: 44px. Never rely on hover alone.

## Zine type

Editor UI chrome always uses system sans and mono; chrome never downloads fonts.

Default zine text uses system stacks (zero font downloads on first load):

- **Display:** `Impact → Haettenschweiler → Arial Narrow → Roboto Condensed →
  Liberation Sans Narrow → Arial Black → sans-serif`
- **Mono:** `Courier New → Courier → Liberation Mono → ui-monospace → monospace`
- **Serif:** `Georgia → Times New Roman → Liberation Serif → serif`
- **Sans:** system sans stack.

Users may also choose self-hosted static font files bundled in `public/fonts/`
(lazy-loaded from the same origin only when used, never from a CDN) or load font
files from their own device (never uploaded). Every text element is an editable
text box with its own face, size, line height, letter spacing, color, background,
outline, and position. Default starter treatment (uppercase display title and
author, mono captions, white type on ink bars) is a preset, not a restriction.

## Components

- **Button:** square, 1px border, `2.75rem` minimum height. Inverts on hover.
  No icon font; text or a small inline SVG.
- **Input:** square, 1px border, transparent background. Focus gets a 2px
  outline with offset.
- **Panel:** 1px grid border. Selected panel gets a 2px ink outline and an
  inverted corner tag.
- **Sheet:** white paper, 1px ink edge. Safe margin dashed, fold line dotted,
  cut line red dashed.
- **Selection:** invert. Text selection uses ink background.

## Zine artwork color

The monochrome rule governs editor chrome. Inside the zine itself, users choose
page, text, bar, frame, shape, and duotone colors (curated swatches plus a
custom picker). Zine artwork stays sRGB and prints in color.

## Do not

- No Tailwind, UI kit, component library, icon font, or web-font CDN.
- No UI chrome colors beyond ink, paper, muted, and the cut red (selection and focus use ink).
- No border radius above zero, box shadows, gradients, or load animations.
- No hero art, marketing copy, badges, or emoji.
- No controls smaller than 44px or hover-only affordances.

## Print

- `@page` is the exact paper size with zero margin.
- Hide all screen chrome: header, buttons, footer, captions.
- One sheet per page. Clamp body height so a rounding overflow cannot add a
  blank second page.
- The preview and the export share the same geometry and text renderer.
