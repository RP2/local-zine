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

  const fit = $derived.by(() => {
    const maxWidth = viewport.width;
    const maxHeight = viewport.height;
    if (maxWidth <= 0 || maxHeight <= 0) return { width: 0, height: 0 };

    const scale = narrow
      ? Math.min(maxWidth / sheet.heightMm, maxHeight / sheet.widthMm)
      : Math.min(maxWidth / sheet.widthMm, maxHeight / sheet.heightMm);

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
    element.style.transform = narrow
      ? 'translate(-50%, -50%) rotate(90deg)'
      : 'translate(-50%, -50%)';

    const ctx = element.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    renderSheet(ctx, manifest, { widthPx: width, heightPx: height, selected });
  });

  function handleClick(event: MouseEvent) {
    const element = canvas;
    if (!element) return;

    const rect = element.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    let u = event.clientX - centerX;
    let v = event.clientY - centerY;

    if (narrow) {
      // Undo rotate(90deg): the screen offset came from (u, v) = (dy, -dx).
      const dx = u;
      const dy = v;
      u = dy;
      v = -dx;
    }

    const paper = sheetSizeMm(manifest.paper);
    const xMm = ((u + fit.width / 2) / fit.width) * paper.widthMm;
    const yMm = ((v + fit.height / 2) / fit.height) * paper.heightMm;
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
  }

  canvas {
    position: absolute;
    top: 50%;
    left: 50%;
    display: block;
    transform-origin: center center;
    background: #fff;
    border: 1px solid var(--line);
    cursor: pointer;
  }
</style>
