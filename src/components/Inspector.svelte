<script lang="ts">
  import { panelForPage, panelRectMm } from '../core/geometry';
  import type { PageId, ZineManifest } from '../core/schema';

  interface Props {
    manifest: ZineManifest;
    selected: PageId;
  }

  let { manifest, selected }: Props = $props();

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

  const panel = $derived(panelForPage(selected));
  const rect = $derived(panelRectMm(manifest.paper, panel.col, panel.row));
  const page = $derived(manifest.pages[selected]);
</script>

<aside class="inspector" aria-label="Selected page">
  <h2>{labels[selected]}</h2>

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
      <dt>Fit</dt>
      <dd>{page.fit}</dd>
    </div>
    <div>
      <dt>Photo</dt>
      <dd>{page.mediaId ? 'assigned' : 'none'}</dd>
    </div>
  </dl>

  {#if !page.mediaId}
    <p class="hint">This page has no photo yet.</p>
  {/if}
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

  .hint {
    margin: 0.9rem 0 0;
    padding-top: 0.7rem;
    border-top: 1px solid var(--line);
    color: var(--muted);
    font-size: 0.8125rem;
  }

</style>
