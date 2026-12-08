<script lang="ts">
  import type { ImportedMedia } from '../browser/media';
  import { panelForPage, panelRectMm } from '../core/geometry';
  import {
    CAPTION_ALIGNS,
    CAPTION_SIZES,
    SPREAD_PAGES,
    spreadForPage,
  } from '../core/schema';
  import type {
    CaptionAlign,
    CaptionSize,
    FitMode,
    PageId,
    ZineManifest,
  } from '../core/schema';

  interface Props {
    manifest: ZineManifest;
    selected: PageId;
    media: Record<string, ImportedMedia>;
    importing: boolean;
    error: string;
    onaddphoto: (file: File) => void;
    onremovephoto: () => void;
    onsetfit: (fit: FitMode) => void;
    onzoom: (zoom: number) => void;
    onrotate: () => void;
    onresetpan: () => void;
    onspreadtoggle: () => void;
    oncoverchange: (
      field: 'title' | 'subtitle' | 'author',
      value: string,
    ) => void;
    oncoverbackground: (value: boolean) => void;
    oncaptionchange: (value: string) => void;
    oncaptionalign: (value: CaptionAlign) => void;
    oncaptionsize: (value: CaptionSize) => void;
    oncaptionbackground: (value: boolean) => void;
    onreset: () => void;
  }

  let {
    manifest,
    selected,
    media,
    importing,
    error,
    onaddphoto,
    onremovephoto,
    onsetfit,
    onzoom,
    onrotate,
    onresetpan,
    onspreadtoggle,
    oncoverchange,
    oncoverbackground,
    oncaptionchange,
    oncaptionalign,
    oncaptionsize,
    oncaptionbackground,
    onreset,
  }: Props = $props();

  const labels: Record<PageId, string> = {
    'front-cover': 'Front cover',
    p1: 'Page 1',
    p2: 'Page 2',
    p3: 'Page 3',
    p4: 'Page 4',
    p5: 'Page 5',
    p6: 'Page 6',
    'back-cover': 'Back cover',
  };

  let fileInput: HTMLInputElement | undefined = $state();
  let confirmingReset = $state(false);

  const panel = $derived(panelForPage(selected));
  const rect = $derived(panelRectMm(manifest.paper, panel.col, panel.row));
  const page = $derived(manifest.pages[selected]);
  const spreadId = $derived(spreadForPage(selected));
  const spread = $derived(spreadId ? manifest.spreads[spreadId] : null);
  const image = $derived(spread ?? page);
  const pair = $derived(spreadId ? SPREAD_PAGES[spreadId] : undefined);
  const mediaRef = $derived(
    image.mediaId ? manifest.media[image.mediaId] : undefined,
  );

  function handleFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) onaddphoto(file);
  }

  function coverChange(field: 'title' | 'subtitle' | 'author', event: Event) {
    oncoverchange(field, (event.currentTarget as HTMLInputElement).value);
  }

  function captionChange(event: Event) {
    oncaptionchange((event.currentTarget as HTMLTextAreaElement).value);
  }
</script>

<aside class="inspector" aria-label="Selected page">
  <h2>{labels[selected]}</h2>
  {#if pair}
    <p class="spread-line">
      {spread ? 'Spread with ' : 'Can span '}
      {labels[pair[0] === selected ? pair[1] : pair[0]]}
    </p>
  {/if}

  <dl>
    <div>
      <dt>Panel</dt>
      <dd>column {panel.col + 1}, row {panel.row + 1}</dd>
    </div>
    <div>
      <dt>Rotation</dt>
      <dd>{panel.rotation}°</dd>
    </div>
    <div>
      <dt>Size</dt>
      <dd>{rect.width.toFixed(2)} × {rect.height.toFixed(2)} mm</dd>
    </div>
    <div>
      <dt>Pan</dt>
      <dd>{image.panX.toFixed(2)}, {image.panY.toFixed(2)}</dd>
    </div>
    <div>
      <dt>Zoom</dt>
      <dd>{image.zoom.toFixed(2)}×</dd>
    </div>
    <div>
      <dt>Image</dt>
      <dd>{image.rotation}°</dd>
    </div>
  </dl>

  {#if selected === 'front-cover'}
    <section class="copy">
      <h3>Cover</h3>

      <label>
        <span>Title</span>
        <input
          type="text"
          value={manifest.cover.title}
          oninput={(event) => coverChange('title', event)}
        />
      </label>

      <label>
        <span>Subtitle</span>
        <input
          type="text"
          value={manifest.cover.subtitle}
          oninput={(event) => coverChange('subtitle', event)}
        />
      </label>

      <label>
        <span>Author</span>
        <input
          type="text"
          value={manifest.cover.author}
          oninput={(event) => coverChange('author', event)}
        />
      </label>

      <label class="check">
        <input
          type="checkbox"
          checked={manifest.cover.background}
          onchange={(event) =>
            oncoverbackground(
              (event.currentTarget as HTMLInputElement).checked,
            )}
        />
        <span>Text background</span>
      </label>
    </section>
  {:else}
    <section class="copy">
      <h3>Caption</h3>
      <textarea
        aria-label="Caption"
        rows="3"
        value={page.caption}
        oninput={captionChange}></textarea>

      <div class="option">
        <span class="option-label">Align</span>
        <div class="segmented" role="group" aria-label="Caption alignment">
          {#each CAPTION_ALIGNS as align}
            <button
              type="button"
              class:active={page.captionAlign === align}
              aria-pressed={page.captionAlign === align}
              onclick={() => oncaptionalign(align)}
            >
              {align === 'left'
                ? 'Left'
                : align === 'center'
                  ? 'Center'
                  : 'Right'}
            </button>
          {/each}
        </div>
      </div>

      <div class="option">
        <span class="option-label">Size</span>
        <div class="segmented" role="group" aria-label="Caption size">
          {#each CAPTION_SIZES as size}
            <button
              type="button"
              class:active={page.captionSize === size}
              aria-pressed={page.captionSize === size}
              onclick={() => oncaptionsize(size)}
            >
              {size === 'sm' ? 'Small' : size === 'md' ? 'Medium' : 'Large'}
            </button>
          {/each}
        </div>
      </div>

      <label class="check">
        <input
          type="checkbox"
          checked={page.captionBackground}
          onchange={(event) =>
            oncaptionbackground(
              (event.currentTarget as HTMLInputElement).checked,
            )}
        />
        <span>Text background</span>
      </label>
    </section>
  {/if}

  <section class="photo">
    <h3>Photo</h3>

    {#if pair}
      <button
        type="button"
        class="button spread-toggle"
        onclick={onspreadtoggle}
      >
        {spread ? 'Split spread' : 'Span both pages'}
      </button>
    {/if}

    {#if mediaRef}
      <p class="meta">{mediaRef.width} × {mediaRef.height} px</p>

      <div class="segmented" role="group" aria-label="Photo fit">
        <button
          type="button"
          class:active={image.fit === 'cover'}
          aria-pressed={image.fit === 'cover'}
          onclick={() => onsetfit('cover')}
        >
          Cover
        </button>
        <button
          type="button"
          class:active={image.fit === 'contain'}
          aria-pressed={image.fit === 'contain'}
          onclick={() => onsetfit('contain')}
        >
          Contain
        </button>
      </div>

      <label class="zoom">
        <span>Zoom {image.zoom.toFixed(2)}×</span>
        <input
          type="range"
          aria-label="Zoom"
          min="1"
          max="3"
          step="0.05"
          value={image.zoom}
          oninput={(event) =>
            onzoom(Number((event.currentTarget as HTMLInputElement).value))}
        />
      </label>

      <div class="actions">
        <button type="button" class="button" onclick={onrotate}>
          Rotate 90°
        </button>
        <button type="button" class="button" onclick={onresetpan}>
          Reset
        </button>
      </div>

      <div class="actions">
        <button type="button" class="button" onclick={onremovephoto}>
          Remove
        </button>
      </div>
    {:else}
      <p class="meta">No photo on this page.</p>
    {/if}

    <input
      bind:this={fileInput}
      type="file"
      accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
      hidden
      onchange={handleFile}
    />
    <button
      type="button"
      class="button"
      onclick={() => fileInput?.click()}
      disabled={importing}
    >
      {importing ? 'Adding…' : mediaRef ? 'Replace photo' : 'Add photo'}
    </button>

    {#if error}
      <p class="error" role="alert">{error}</p>
    {/if}
  </section>

  {#if mediaRef}
    <p class="hint">
      {spread
        ? 'Drag either page to pan the shared photo.'
        : 'Drag the photo on the sheet to pan. Pan stays clamped.'}
    </p>
  {/if}

  <section class="reset">
    {#if confirmingReset}
      <p>Clear every photo and text?</p>
      <div class="actions">
        <button
          type="button"
          class="button"
          onclick={() => {
            confirmingReset = false;
            onreset();
          }}
        >
          Clear
        </button>
        <button
          type="button"
          class="button"
          onclick={() => (confirmingReset = false)}
        >
          Cancel
        </button>
      </div>
    {:else}
      <button
        type="button"
        class="button"
        onclick={() => (confirmingReset = true)}
      >
        Start over
      </button>
    {/if}
  </section>
</aside>

<style>
  .inspector {
    padding: 0.85rem;
  }

  h2 {
    margin: 0 0 0.75rem;
    font-size: 1rem;
    line-height: 1.3;
  }

  .spread-line {
    margin: -0.4rem 0 0.6rem;
    color: var(--muted);
    font-size: 0.8125rem;
  }

  dl {
    display: grid;
    gap: 0.45rem;
    margin: 0;
    font-size: 0.875rem;
  }

  dl div {
    display: grid;
    grid-template-columns: 5.5rem 1fr;
    gap: 0.5rem;
  }

  dt {
    color: var(--muted);
  }

  dd {
    margin: 0;
    font-variant-numeric: tabular-nums;
  }

  .copy {
    display: grid;
    gap: 0.55rem;
    margin-top: 0.9rem;
    padding-top: 0.7rem;
    border-top: 1px solid var(--line);
  }

  .copy h3 {
    margin: 0;
  }

  .copy label {
    display: grid;
    gap: 0.2rem;
    font-size: 0.8125rem;
  }

  .copy label span {
    color: var(--muted);
  }

  .copy input,
  .copy textarea {
    width: 100%;
    min-height: 2.25rem;
    padding: 0.4rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: 0;
    background: var(--paper);
    color: var(--ink);
    font: inherit;
    font-size: 0.875rem;
  }

  .copy textarea {
    min-height: 4.5rem;
    resize: vertical;
  }

  .copy input:focus-visible,
  .copy textarea:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .check {
    display: flex !important;
    align-items: center;
    gap: 0.5rem;
  }

  .check input {
    width: 1.1rem;
    min-height: 1.1rem;
    margin: 0;
  }

  .option {
    display: grid;
    gap: 0.25rem;
  }

  .option-label {
    color: var(--muted);
    font-size: 0.8125rem;
  }

  .photo {
    margin-top: 0.9rem;
    padding-top: 0.7rem;
    border-top: 1px solid var(--line);
  }

  h3 {
    margin: 0 0 0.5rem;
    font-size: 0.8125rem;
    font-weight: 700;
  }

  .meta {
    margin: 0 0 0.5rem;
    color: var(--muted);
    font-size: 0.8125rem;
    font-variant-numeric: tabular-nums;
  }

  .spread-toggle {
    width: 100%;
    margin-bottom: 0.5rem;
  }

  .segmented {
    display: inline-flex;
    margin-bottom: 0.5rem;
    border: 1px solid var(--line);
  }

  .segmented button {
    min-height: 2.5rem;
    padding: 0 0.65rem;
    border: 0;
    border-right: 1px solid var(--line);
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 600;
    cursor: pointer;
  }

  .segmented button:last-child {
    border-right: 0;
  }

  .segmented button:hover,
  .segmented button.active {
    background: var(--ink);
    color: var(--paper);
  }

  .segmented button:focus-visible {
    position: relative;
    z-index: 1;
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .zoom {
    display: grid;
    gap: 0.3rem;
    margin-bottom: 0.5rem;
    font-size: 0.8125rem;
  }

  .zoom span {
    color: var(--muted);
  }

  .zoom input {
    width: 100%;
    accent-color: var(--ink);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }

  .actions .button {
    flex: 1 1 auto;
  }

  .photo > .button {
    width: 100%;
  }

  .error {
    margin: 0.6rem 0 0;
    padding-left: 0.5rem;
    border-left: 2px solid var(--line);
    color: var(--ink);
    font-size: 0.8125rem;
    font-weight: 600;
  }

  .hint {
    margin: 0.9rem 0 0;
    padding-top: 0.7rem;
    border-top: 1px solid var(--line);
    color: var(--muted);
    font-size: 0.8125rem;
  }

  .reset {
    display: grid;
    gap: 0.5rem;
    margin-top: 0.9rem;
    padding-top: 0.7rem;
    border-top: 1px solid var(--line);
  }

  .reset > .button {
    width: 100%;
  }

  .reset p {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 600;
  }

  .copy,
  .photo,
  .hint,
  .reset {
    margin-inline: -0.85rem;
    padding-inline: 0.85rem;
  }
</style>
