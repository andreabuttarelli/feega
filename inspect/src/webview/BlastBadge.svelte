<script lang="ts">
  import Layers from '@lucide/svelte/icons/layers';
  import type { Blast, Source } from '../messages';
  import { blastView } from '../host/blast';

  type Props = { blast: Blast; onopen: (at: Source) => void };

  let { blast, onopen }: Props = $props();

  const view = $derived(blastView(blast));

  let listed = $state(false);
</script>

<span class="blast">
  <button type="button" class="badge" data-testid="blast-badge" aria-expanded={listed} onclick={() => (listed = !listed)}><Layers size={12} />{view.label}</button>
  {#if listed}
    <ul class="sites" data-testid="blast-sites">
      {#each view.sites as site (site.file)}
        <li><button type="button" class="site" onclick={() => onopen({ file: site.file, line: site.line, col: 1 })}>{site.file}:{site.line}</button></li>
      {/each}
    </ul>
  {/if}
</span>

<style>
  .blast {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    font-size: var(--ui-text-xs);
  }

  .badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-accent);
    font: inherit;
    cursor: pointer;
  }

  .sites {
    margin: 0;
    padding: 4px 8px;
    list-style: none;
    max-height: 120px;
    overflow: auto;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
  }

  .site {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-accent);
    font: inherit;
    cursor: pointer;
  }
</style>
