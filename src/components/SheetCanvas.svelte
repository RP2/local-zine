<script lang="ts">
  import { onMount } from 'svelte';
  import type { ImportedMedia } from '../browser/media';
  import {
    panelAtPointMm,
    panelForPage,
    panelRectMm,
    sheetSizeMm,
    spreadRectMm,
  } from '../core/geometry';
  import { dragPan, layoutImage } from '../core/image';
  import { renderSheet } from '../core/render';
  import { SPREAD_PAGES, spreadForPage } from '../core/schema';
  import type { PageId, ZineManifest } from '../core/schema';

  interface Props {
    manifest: ZineManifest;
    selected: PageId;
    media: Record<string, ImportedMedia>;
    onselect: (page: PageId) => void;
    onpan: (page: PageId, panX: number, panY: number) => void;
    onimport: (page: PageId, file: File) => void;
  }

  let {
    manifest,
    selected,
    media,
    onselect,
    onpan,
    onimport,
  }: Props = $props();

  interface DragState {
    page: PageId;
    pointerId: number;
    startX: number;
    startY: number;
    panX: number;
    panY: number;
    slackX: number;
    slackY: number;
    rotation: 0 | 180;
  }

  let frame: HTMLDivElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();
  let viewport = $state({ width: 0, height: 0, dpr: 1 });
  let narrow = $state(false);
  let drag: DragState | null = null;

  const sheet = $derived(sheetSizeMm(manifest.paper));

  // The canvas is always exactly the display box. On narrow screens it is
  // portrait and the sheet is rotated inside the canvas.
  const fit = $derived.by(() => {
    const maxWidth = viewport.width;
    const maxHeight = viewport.height;
    if (maxWidth <= 0 || maxHeight <= 0) return { width: 0, height: 0 };

    if (narrow) {
      const scale = Math.min(
        maxWidth / sheet.heightMm,
        maxHeight / sheet.widthMm,
      );
      return {
        width: sheet.heightMm * scale,
        height: sheet.widthMm * scale,
      };
    }

    const scale = Math.min(
      maxWidth / sheet.widthMm,
      maxHeight / sheet.heightMm,
    );
    return {
      width: sheet.widthMm * scale,
      height: sheet.heightMm * scale,
    };
  });

  onMount(() => {
    const element = frame;
    if (!element) return;

    const mediaQuery = window.matchMedia('(max-width: 900px)');
    const updateNarrow = () => {
      narrow = mediaQuery.matches;
    };
    updateNarrow();
    mediaQuery.addEventListener('change', updateNarrow);

    const measure = () => {
      const rect = element.getBoundingClientRect();
      viewport = {
        width: rect.width,
        height: rect.height,
        dpr: Math.min(window.devicePixelRatio || 1, 2),
      };
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);

    return () => {
      mediaQuery.removeEventListener('change', updateNarrow);
      observer.disconnect();
    };
  });

  $effect(() => {
    const element = canvas;
    if (!element || fit.width <= 0 || fit.height <= 0) return;

    const width = Math.max(1, Math.round(fit.width * viewport.dpr));
    const height = Math.max(1, Math.round(fit.height * viewport.dpr));

    if (element.width !== width) element.width = width;
    if (element.height !== height) element.height = height;
    element.style.width = `${fit.width}px`;
    element.style.height = `${fit.height}px`;

    const ctx = element.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    renderSheet(ctx, manifest, {
      widthPx: width,
      heightPx: height,
      selected,
      rotated: narrow,
      media: (id) => {
        const item = media[id];
        return item
          ? { image: item.bitmap, width: item.width, height: item.height }
          : undefined;
      },
    });
  });

  function panelAtClientPoint(clientX: number, clientY: number) {
    const element = canvas;
    if (!element) return undefined;

    const rect = element.getBoundingClientRect();
    const paper = sheetSizeMm(manifest.paper);
    const xMm = narrow
      ? ((clientY - rect.top) / rect.height) * paper.widthMm
      : ((clientX - rect.left) / rect.width) * paper.widthMm;
    const yMm = narrow
      ? ((rect.right - clientX) / rect.width) * paper.heightMm
      : ((clientY - rect.top) / rect.height) * paper.heightMm;

    return panelAtPointMm(manifest.paper, xMm, yMm);
  }

  function handlePointerDown(event: PointerEvent) {
    if (event.button !== 0) return;

    const panel = panelAtClientPoint(event.clientX, event.clientY);
    if (!panel) return;

    onselect(panel.page);

    const spreadId = spreadForPage(panel.page);
    const spread = spreadId ? manifest.spreads[spreadId] : null;
    const page = manifest.pages[panel.page];
    const state = spread ?? page;
    const item = state.mediaId ? media[state.mediaId] : undefined;
    if (!item) return;

    const rect = spreadId
      ? spreadRectMm(manifest.paper, spreadId)
      : panelRectMm(manifest.paper, panel.col, panel.row);
    const rotation = spreadId
      ? panelForPage(SPREAD_PAGES[spreadId][0]).rotation
      : panel.rotation;
    const layout = layoutImage({
      panelWidth: rect.width,
      panelHeight: rect.height,
      imageWidth: item.width,
      imageHeight: item.height,
      fit: state.fit,
      panX: state.panX,
      panY: state.panY,
      zoom: state.zoom,
      rotation: state.rotation,
    });

    if (layout.slackX === 0 && layout.slackY === 0) return;

    drag = {
      page: panel.page,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panX: state.panX,
      panY: state.panY,
      slackX: layout.slackX,
      slackY: layout.slackY,
      rotation,
    };
    canvas?.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function handlePointerMove(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return;

    const element = canvas;
    if (!element) return;

    const rect = element.getBoundingClientRect();
    const paper = sheetSizeMm(manifest.paper);

    const deltaX = narrow
      ? ((event.clientY - drag.startY) / rect.height) * paper.widthMm
      : ((event.clientX - drag.startX) / rect.width) * paper.widthMm;
    const deltaY = narrow
      ? -((event.clientX - drag.startX) / rect.width) * paper.heightMm
      : ((event.clientY - drag.startY) / rect.height) * paper.heightMm;

    const next = dragPan({
      panX: drag.panX,
      panY: drag.panY,
      deltaX,
      deltaY,
      slackX: drag.slackX,
      slackY: drag.slackY,
      rotation: drag.rotation,
    });

    onpan(drag.page, next.panX, next.panY);
    event.preventDefault();
  }

  function handlePointerUp(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return;

    const element = canvas;
    if (element?.hasPointerCapture(event.pointerId)) {
      element.releasePointerCapture(event.pointerId);
    }
    drag = null;
  }

  function handleDragOver(event: DragEvent) {
    event.preventDefault();
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();

    const file = event.dataTransfer?.files?.[0];
    if (!file) return;

    const panel = panelAtClientPoint(event.clientX, event.clientY);
    if (panel) onimport(panel.page, file);
  }
</script>

<div class="sheet-frame" bind:this={frame}>
  <canvas
    bind:this={canvas}
    onpointerdown={handlePointerDown}
    onpointermove={handlePointerMove}
    onpointerup={handlePointerUp}
    onpointercancel={handlePointerUp}
    ondragover={handleDragOver}
    ondrop={handleDrop}
    aria-hidden="true"
  ></canvas>
</div>

<style>
  .sheet-frame {
    position: absolute;
    inset: 0.75rem;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  canvas {
    display: block;
    background: #fff;
    border: 1px solid var(--line);
    cursor: pointer;
    touch-action: none;
    user-select: none;
  }
</style>
