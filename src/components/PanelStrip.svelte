<script lang="ts">
  import { panelForPage } from '../core/geometry';
  import { PAGE_IDS } from '../core/schema';
  import type { PageId } from '../core/schema';

  interface Props {
    selected: PageId;
    onselect: (page: PageId) => void;
  }

  let { selected, onselect }: Props = $props();

  const labels: Record<PageId, string> = {
    'front-cover': 'Front',
    p1: 'Page 1',
    p2: 'Page 2',
    p3: 'Page 3',
    p4: 'Page 4',
    p5: 'Page 5',
    p6: 'Page 6',
    'back-cover': 'Back',
  };

  const pages = PAGE_IDS.map((page) => ({
    page,
    label: labels[page],
    slot: panelForPage(page),
  }));
</script>

<nav class="panel-strip" aria-label="Pages">
  <p class="rail-title">Pages</p>

  {#each pages as item (item.page)}
    <button
      type="button"
      class:active={selected === item.page}
      aria-pressed={selected === item.page}
      onclick={() => onselect(item.page)}
    >
      <span class="label">{item.label}</span>
      <span class="meta">
        col {item.slot.col + 1} · row {item.slot.row + 1}
      </span>
    </button>
  {/each}
</nav>

<style>
  .panel-strip {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .rail-title {
    position: sticky;
    top: 0;
    z-index: 1;
    margin: 0;
    padding: 0.6rem 0.7rem;
    border-bottom: 1px solid var(--line);
    background: var(--paper);
    font-size: 0.8125rem;
    font-weight: 700;
    line-height: 1.3;
  }

  button {
    display: grid;
    gap: 0.1rem;
    min-height: 2.75rem;
    padding: 0.45rem 0.7rem;
    border: 0;
    border-bottom: 1px solid var(--line-soft);
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  button:last-child {
    border-bottom: 0;
  }

  button:hover,
  button.active {
    background: var(--ink);
    color: var(--paper);
  }

  button.active .meta {
    color: inherit;
    opacity: 0.72;
  }

  button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .label {
    font-weight: 700;
    line-height: 1.2;
  }

  .meta {
    font-family: var(--mono);
    font-size: 0.68rem;
    color: var(--muted);
  }
</style>
