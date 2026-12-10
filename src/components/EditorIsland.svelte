<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { downloadBlob, exportJpeg, exportPdf } from '../browser/export';
  import { importPhoto } from '../browser/media';
  import type { ImportedMedia } from '../browser/media';
  import { clearZine, loadZine, saveZine } from '../browser/storage';
  import { exportZine, hydrateZine, importZine } from '../browser/zine';
  import { clampZoom } from '../core/image';
  import {
    PAPER_SIZES,
    SPREAD_PAGES,
    createDefaultManifest,
    spreadForPage,
  } from '../core/schema';
  import type {
    CaptionAlign,
    CaptionSize,
    FitMode,
    ImageRotation,
    ImageState,
    PageId,
    PaperSize,
    ZineManifest,
  } from '../core/schema';
  import Inspector from './Inspector.svelte';
  import PanelStrip from './PanelStrip.svelte';
  import SheetCanvas from './SheetCanvas.svelte';

  let manifest = $state(createDefaultManifest('letter'));
  let selected = $state<PageId>('front-cover');
  let leftOpen = $state(false);
  let rightOpen = $state(false);

  let media = $state<Record<string, ImportedMedia>>({});
  let importing = $state(false);
  let importError = $state('');
  let exporting = $state(false);
  let exportError = $state('');
  let exportOpen = $state(false);
  let exportGuides = $state(true);
  let ready = $state(false);
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let zineInput: HTMLInputElement | undefined = $state();

  onMount(async () => {
    try {
      const stored = await loadZine();
      if (stored) {
        const loaded = await hydrateZine(stored.manifest, stored.media);
        manifest = loaded.manifest;
        media = loaded.media;
      }
    } catch {
      // Corrupt storage: keep the default zine.
    } finally {
      ready = true;
    }
  });

  onDestroy(() => {
    if (saveTimer) clearTimeout(saveTimer);
  });

  $effect(() => {
    if (!ready) return;

    const snapshot = JSON.parse(JSON.stringify(manifest)) as ZineManifest;
    const blobs: Record<string, Blob> = {};

    for (const [id, item] of Object.entries(media)) {
      blobs[id] = item.blob;
    }

    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveZine(snapshot, blobs).catch(() => {});
    }, 400);
  });

  async function saveZineFile() {
    exportError = '';
    exporting = true;

    try {
      const result = await exportZine(manifest, media);
      downloadBlob(result.blob, result.filename);
      exportOpen = false;
    } catch (error) {
      exportError =
        error instanceof Error ? error.message : 'Could not save the .zine.';
    } finally {
      exporting = false;
    }
  }

  async function openZineFile(file: File) {
    if (exporting) return;

    exportError = '';
    exporting = true;

    try {
      const loaded = await importZine(file);
      for (const item of Object.values(media)) item.bitmap.close();
      manifest = loaded.manifest;
      media = loaded.media;
      selected = 'front-cover';
      exportOpen = false;
    } catch (error) {
      exportError =
        error instanceof Error ? error.message : 'Could not open that .zine.';
    } finally {
      exporting = false;
    }
  }

  function handleZineFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void openZineFile(file);
  }

  function resetZine() {
    const paper = manifest.paper;
    for (const item of Object.values(media)) item.bitmap.close();
    media = {};
    manifest = createDefaultManifest(paper);
    selected = 'front-cover';
    importError = '';
    exportError = '';
    clearZine().catch(() => {});
  }

  function blurActive() {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  function select(page: PageId) {
    const wasOpen = leftOpen;
    selected = page;
    leftOpen = false;
    importError = '';
    if (wasOpen) blurActive();
  }

  function activeSpreadId(page: PageId) {
    const id = spreadForPage(page);
    return id && manifest.spreads[id] ? id : null;
  }

  function imageStateFor(page: PageId): ImageState {
    const id = activeSpreadId(page);
    return id ? manifest.spreads[id]! : manifest.pages[page];
  }

  function mediaInUse(id: string, except: ImageState): boolean {
    const states: ImageState[] = [
      ...Object.values(manifest.pages),
      ...Object.values(manifest.spreads).filter(
        (spread): spread is ImageState => spread !== null,
      ),
    ];
    return states.some((state) => state !== except && state.mediaId === id);
  }

  function setPaper(paper: PaperSize) {
    manifest.paper = paper;
  }

  function setCover(field: 'title' | 'subtitle' | 'author', value: string) {
    manifest.cover[field] = value;
  }

  function setCoverBackground(value: boolean) {
    manifest.cover.background = value;
  }

  function setCaption(value: string) {
    manifest.pages[selected].caption = value;
  }

  function setCaptionAlign(value: CaptionAlign) {
    manifest.pages[selected].captionAlign = value;
  }

  function setCaptionSize(value: CaptionSize) {
    manifest.pages[selected].captionSize = value;
  }

  function setCaptionBackground(value: boolean) {
    manifest.pages[selected].captionBackground = value;
  }

  function toggleSpread() {
    const id = spreadForPage(selected);
    if (!id) return;

    const current = manifest.spreads[id];
    if (current) {
      manifest.spreads[id] = null;

      const mediaId = current.mediaId;
      if (mediaId && !mediaInUse(mediaId, current)) {
        media[mediaId]?.bitmap.close();
        media = Object.fromEntries(
          Object.entries(media).filter(([key]) => key !== mediaId),
        ) as Record<string, ImportedMedia>;
        delete manifest.media[mediaId];
      }
      return;
    }

    const [first, second] = SPREAD_PAGES[id];
    const other = selected === first ? second : first;
    const source = manifest.pages[selected].mediaId
      ? manifest.pages[selected]
      : manifest.pages[other];

    manifest.spreads[id] = {
      mediaId: source.mediaId,
      fit: source.fit,
      panX: source.panX,
      panY: source.panY,
      zoom: source.zoom,
      rotation: source.rotation,
    };
  }

  async function addPhoto(page: PageId, file: File) {
    if (importing) return;

    importError = '';
    importing = true;

    try {
      const imported = await importPhoto(file);
      const target = imageStateFor(page);
      const previousId = target.mediaId;

      target.mediaId = imported.id;
      target.fit = 'cover';
      target.panX = 0;
      target.panY = 0;
      target.zoom = 1;
      target.rotation = 0;

      const nextMedia = { ...media };
      if (previousId && !mediaInUse(previousId, target)) {
        media[previousId]?.bitmap.close();
        delete nextMedia[previousId];
        delete manifest.media[previousId];
      }
      nextMedia[imported.id] = imported;
      media = nextMedia;

      manifest.media[imported.id] = {
        width: imported.width,
        height: imported.height,
      };
      selected = page;
    } catch (error) {
      importError =
        error instanceof Error ? error.message : 'Could not add that photo.';
    } finally {
      importing = false;
    }
  }

  function removePhoto() {
    const target = imageStateFor(selected);
    const id = target.mediaId;
    if (!id) return;

    target.mediaId = null;
    target.fit = 'cover';
    target.panX = 0;
    target.panY = 0;
    target.zoom = 1;
    target.rotation = 0;

    if (!mediaInUse(id, target)) {
      media[id]?.bitmap.close();
      media = Object.fromEntries(
        Object.entries(media).filter(([key]) => key !== id),
      ) as Record<string, ImportedMedia>;
      manifest.media = Object.fromEntries(
        Object.entries(manifest.media).filter(([key]) => key !== id),
      );
    }
    importError = '';
  }

  function setFit(fit: FitMode) {
    imageStateFor(selected).fit = fit;
  }

  function setZoom(value: number) {
    imageStateFor(selected).zoom = clampZoom(value);
  }

  function rotateImage() {
    const image = imageStateFor(selected);
    image.rotation = ((image.rotation + 90) % 360) as ImageRotation;
  }

  function setPan(page: PageId, panX: number, panY: number) {
    const image = imageStateFor(page);
    image.panX = panX;
    image.panY = panY;
  }

  function resetPan() {
    const image = imageStateFor(selected);
    image.fit = 'cover';
    image.panX = 0;
    image.panY = 0;
    image.zoom = 1;
    image.rotation = 0;
  }

  async function downloadExport(format: 'jpg' | 'pdf') {
    exportError = '';
    exporting = true;

    try {
      const result =
        format === 'jpg'
          ? await exportJpeg(manifest, media, { guides: exportGuides })
          : await exportPdf(manifest, media, { guides: exportGuides });
      downloadBlob(result.blob, result.filename);
      exportOpen = false;
    } catch (error) {
      exportError =
        error instanceof Error ? error.message : 'Could not export.';
    } finally {
      exporting = false;
    }
  }

  function toggle(side: 'left' | 'right') {
    if (side === 'left') {
      if (leftOpen) {
        leftOpen = false;
        blurActive();
      } else {
        leftOpen = true;
        rightOpen = false;
      }
    } else if (rightOpen) {
      rightOpen = false;
      blurActive();
    } else {
      rightOpen = true;
      leftOpen = false;
    }
  }

  function closeDrawers() {
    leftOpen = false;
    rightOpen = false;
    blurActive();
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') closeDrawers();
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="editor">
  <header class="editor-bar">
    <div class="identity">
      <h1>Local Zine</h1>
      <span class="meta">landscape</span>
    </div>

    <div class="paper-toggle" role="group" aria-label="Paper size">
      {#each PAPER_SIZES as paper}
        <button
          type="button"
          class:active={manifest.paper === paper}
          aria-pressed={manifest.paper === paper}
          aria-describedby={`paper-size-${paper}`}
          data-size={paper === 'letter'
            ? '8.5 × 11 in'
            : '8.27 × 11.69 in'}
          onclick={() => setPaper(paper)}
        >
          {paper === 'letter' ? 'US Letter' : 'A4'}
        </button>
        <span id={`paper-size-${paper}`} class="sr-only">
          {paper === 'letter'
            ? '8.5 by 11 inches, landscape'
            : '8.27 by 11.69 inches, landscape'}
        </span>
      {/each}
    </div>

    <details class="export" bind:open={exportOpen}>
      <summary>Export</summary>
      <div class="export-menu">
        <label class="export-guides">
          <input type="checkbox" bind:checked={exportGuides} />
          <span>Print guides</span>
        </label>

        <button
          type="button"
          onclick={() => downloadExport('jpg')}
          disabled={exporting}
        >
          JPG · 300 DPI
        </button>
        <button
          type="button"
          onclick={() => downloadExport('pdf')}
          disabled={exporting}
        >
          PDF · 300 DPI
        </button>
        <button type="button" onclick={saveZineFile} disabled={exporting}>
          Save .zine
        </button>
        <button
          type="button"
          onclick={() => zineInput?.click()}
          disabled={exporting}
        >
          Open .zine…
        </button>

        {#if exporting}
          <p>Working…</p>
        {:else if exportError}
          <p role="alert">{exportError}</p>
        {/if}
      </div>
    </details>

    <input
      bind:this={zineInput}
      type="file"
      accept=".zine,application/zip,application/octet-stream"
      hidden
      onchange={handleZineFile}
    />

    <nav aria-label="Project">
      <a href="/guide/">Guide</a>
      <a href="/proof/">Fold proof</a>
    </nav>
  </header>

  <div class="editor-grid">
    <div id="pages-pane" class="pane pane-left" class:open={leftOpen}>
      <PanelStrip {selected} onselect={select} />
    </div>

    <section class="stage" aria-label="Sheet preview">
      <SheetCanvas
        {manifest}
        {selected}
        {media}
        onselect={select}
        onpan={setPan}
        onimport={addPhoto}
      />
    </section>

    <div id="page-pane" class="pane pane-right" class:open={rightOpen}>
      <Inspector
        {manifest}
        {selected}
        {media}
        {importing}
        error={importError}
        onaddphoto={(file) => addPhoto(selected, file)}
        onremovephoto={removePhoto}
        onsetfit={setFit}
        onzoom={setZoom}
        onrotate={rotateImage}
        onresetpan={resetPan}
        onspreadtoggle={toggleSpread}
        oncoverchange={setCover}
        oncoverbackground={setCoverBackground}
        oncaptionchange={setCaption}
        oncaptionalign={setCaptionAlign}
        oncaptionsize={setCaptionSize}
        oncaptionbackground={setCaptionBackground}
        onreset={resetZine}
      />
    </div>

    <button
      class="drawer-tab tab-left"
      type="button"
      aria-label={leftOpen ? 'Close pages panel' : 'Open pages panel'}
      aria-expanded={leftOpen}
      aria-controls="pages-pane"
      onclick={() => toggle('left')}
    >
      Pages
    </button>

    <button
      class="drawer-tab tab-right"
      type="button"
      aria-label={rightOpen
        ? 'Close page settings panel'
        : 'Open page settings panel'}
      aria-expanded={rightOpen}
      aria-controls="page-pane"
      onclick={() => toggle('right')}
    >
      Info
    </button>

    {#if leftOpen || rightOpen}
      <button
        class="backdrop"
        type="button"
        aria-label="Close panels"
        onclick={closeDrawers}
      ></button>
    {/if}
  </div>
</div>

<style>
  .editor {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .editor-bar {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    align-items: baseline;
    justify-content: space-between;
    padding: 0.65rem clamp(0.75rem, 2vw, 1.25rem);
    border-bottom: 1px solid var(--line);
  }

  .identity {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.75rem;
    align-items: baseline;
  }

  .identity h1 {
    margin: 0;
    font-size: 1rem;
    line-height: 1.3;
    letter-spacing: -0.01em;
  }

  .meta {
    color: var(--muted);
    font-size: 0.8125rem;
  }

  .editor-bar nav {
    font-size: 0.875rem;
  }

  .paper-toggle {
    display: inline-flex;
    border: 1px solid var(--line);
  }

  .paper-toggle button {
    position: relative;
    min-height: 2.75rem;
    padding: 0 0.7rem;
    border: 0;
    border-right: 1px solid var(--line);
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 600;
    cursor: pointer;
  }

  .paper-toggle button::after {
    content: attr(data-size);
    position: absolute;
    top: calc(100% + 0.35rem);
    left: 50%;
    z-index: 3;
    padding: 0.2rem 0.4rem;
    border: 1px solid var(--line);
    background: var(--paper);
    color: var(--ink);
    font-family: var(--mono);
    font-size: 0.6875rem;
    font-weight: 400;
    white-space: nowrap;
    transform: translateX(-50%);
    pointer-events: none;
    display: none;
  }

  .paper-toggle button:first-of-type::after {
    left: 0;
    transform: none;
  }

  .paper-toggle button:last-of-type::after {
    right: 0;
    left: auto;
    transform: none;
  }

  .paper-toggle button:hover::after,
  .paper-toggle button:focus-visible::after {
    display: block;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .paper-toggle button:last-child {
    border-right: 0;
  }

  .paper-toggle button:hover,
  .paper-toggle button.active {
    background: var(--ink);
    color: var(--paper);
  }

  .paper-toggle button:focus-visible {
    position: relative;
    z-index: 1;
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .export {
    position: relative;
  }

  .export summary {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    padding: 0 0.7rem;
    border: 1px solid var(--line);
    font-size: 0.8125rem;
    font-weight: 600;
    list-style: none;
    cursor: pointer;
  }

  .export summary::-webkit-details-marker,
  .export summary::marker {
    display: none;
    content: '';
  }

  .export[open] summary {
    background: var(--ink);
    color: var(--paper);
  }

  .export summary:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .export-menu {
    position: absolute;
    top: calc(100% + 0.35rem);
    right: 0;
    z-index: 40;
    display: grid;
    min-width: 11rem;
    border: 1px solid var(--line);
    background: var(--paper);
  }

  .export-guides {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.75rem;
    padding: 0 0.75rem;
    border-bottom: 1px solid var(--line-soft);
    font-size: 0.8125rem;
    font-weight: 600;
    cursor: pointer;
  }

  .export-guides input {
    width: 1.1rem;
    height: 1.1rem;
    margin: 0;
    accent-color: var(--ink);
  }

  .export-menu button {
    min-height: 2.75rem;
    padding: 0 0.75rem;
    border: 0;
    border-bottom: 1px solid var(--line-soft);
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }

  .export-menu button:last-of-type {
    border-bottom: 0;
  }

  .export-menu button:hover:not(:disabled) {
    background: var(--ink);
    color: var(--paper);
  }

  .export-menu button:disabled {
    opacity: 0.55;
    cursor: wait;
  }

  .export-menu p {
    margin: 0;
    padding: 0.5rem 0.75rem;
    border-top: 1px solid var(--line);
    font-size: 0.75rem;
    font-weight: 600;
  }

  .editor-grid {
    position: relative;
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 16rem minmax(0, 1fr) 16rem;
  }

  .pane {
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .pane-left {
    border-right: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
  }

  .pane-right {
    border-left: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
  }

  .stage {
    position: relative;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  .drawer-tab {
    display: none;
  }

  .backdrop {
    display: none;
  }

  @media (max-width: 900px) {
    .editor-grid {
      grid-template-columns: minmax(0, 1fr);
      overflow: clip;
    }

    .pane {
      position: absolute;
      top: 0;
      bottom: 0;
      z-index: 20;
      width: min(85vw, 18rem);
      background: var(--paper);
      visibility: hidden;
      transition:
        transform 140ms ease,
        visibility 140ms;
    }

    .pane-left {
      left: 0;
      transform: translateX(-100%);
    }

    .pane-right {
      right: 0;
      transform: translateX(100%);
    }

    .pane.open {
      visibility: visible;
      transform: translateX(0);
    }

    .drawer-tab {
      display: flex;
      position: absolute;
      bottom: 0.75rem;
      z-index: 30;
      min-width: 4.25rem;
      height: 2.75rem;
      padding: 0 0.75rem;
      align-items: center;
      justify-content: center;
      border: 1px solid var(--line);
      background: var(--paper);
      color: var(--ink);
      font: inherit;
      font-size: 0.8125rem;
      font-weight: 700;
      line-height: 1;
      cursor: pointer;
    }

    .tab-left {
      left: 0;
      border-left: 0;
    }

    .tab-right {
      right: 0;
      border-right: 0;
    }

    .backdrop {
      display: block;
      position: absolute;
      inset: 0;
      z-index: 15;
      border: 0;
      background: rgba(0, 0, 0, 0.3);
      cursor: pointer;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .pane {
      transition: none;
    }
  }
</style>
