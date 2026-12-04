<script lang="ts">
  import { panelAtPointMm, sheetSizeMm } from '../core/geometry';
  import { renderSheet } from '../core/render';
  import type { PageId, ZineManifest } from '../core/schema';

  interface Props {
    manifest: ZineManifest;
    selected: PageId;
    onselect: (page: PageId) => void;
  }

  let { manifest, selected, onselect }: Props = $props();

  const PREVIEW_WIDTH = 2240;

  let canvas: HTMLCanvasElement | undefined = $state();

  $effect(() => {
    const element = canvas;
    if (!element) return;

    const sheet = sheetSizeMm(manifest.paper);
    const width = PREVIEW_WIDTH;
    const height = Math.round((width * sheet.heightMm) / sheet.widthMm);

    if (element.width !== width) element.width = width;
    if (element.height !== height) element.height = height;

    const ctx = element.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    renderSheet(ctx, manifest, { widthPx: width, heightPx: height, selected });
  });

  function handleClick(event: MouseEvent) {
    const element = canvas;
    if (!element) return;

    const rect = element.getBoundingClientRect();
    const sheet = sheetSizeMm(manifest.paper);
    const xMm = ((event.clientX - rect.left) / rect.width) * sheet.widthMm;
    const yMm = ((event.clientY - rect.top) / rect.height) * sheet.heightMm;
    const panel = panelAtPointMm(manifest.paper, xMm, yMm);

    if (panel) onselect(panel.page);
  }
</script>

<div class="sheet-frame">
  <canvas
    bind:this={canvas}
    onclick={handleClick}
    aria-hidden="true"
  ></canvas>
</div>

<style>
  .sheet-frame {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }

  canvas {
    display: block;
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: 100%;
    background: #fff;
    border: 1px solid var(--line);
    cursor: pointer;
  }
</style>
