<script lang="ts">
  import { onMount } from 'svelte';
  import { panelAtPointMm, sheetSizeMm } from '../core/geometry';
  import { renderSheet } from '../core/render';
  import type { PageId, ZineManifest } from '../core/schema';

  interface Props {
    manifest: ZineManifest;
    selected: PageId;
    onselect: (page: PageId) => void;
  }

  let { manifest, selected, onselect }: Props = $props();

  let frame: HTMLDivElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();
  let viewport = $state({ width: 0, height: 0, dpr: 1 });
  let narrow = $state(false);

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

    const media = window.matchMedia('(max-width: 900px)');
    const updateNarrow = () => {
      narrow = media.matches;
    };
    updateNarrow();
    media.addEventListener('change', updateNarrow);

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
      media.removeEventListener('change', updateNarrow);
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
    });
  });

  function handleClick(event: MouseEvent) {
    const element = canvas;
    if (!element) return;

    const rect = element.getBoundingClientRect();
    const paper = sheetSizeMm(manifest.paper);

    const xMm = narrow
      ? ((event.clientY - rect.top) / rect.height) * paper.widthMm
      : ((event.clientX - rect.left) / rect.width) * paper.widthMm;
    const yMm = narrow
      ? ((rect.right - event.clientX) / rect.width) * paper.heightMm
      : ((event.clientY - rect.top) / rect.height) * paper.heightMm;

    const panel = panelAtPointMm(manifest.paper, xMm, yMm);
    if (panel) onselect(panel.page);
  }
</script>

<div class="sheet-frame" bind:this={frame}>
  <canvas bind:this={canvas} onclick={handleClick} aria-hidden="true"></canvas>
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
  }
</style>
