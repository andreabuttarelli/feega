<script lang="ts">
  import Target from '@lucide/svelte/icons/target';
  import Layers from '@lucide/svelte/icons/layers';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import type { Impact, Source } from '../messages';
  import { blastOf, placesOf } from '../host/blast';
  import { ImpactIcon, impactView } from './impact-view';

  type Props = { impact: Impact | null; instances: number; detachable: boolean; detachReason?: string; ondetach: () => void; onopen: (at: Source) => void };

  let { impact, instances, detachable, detachReason, ondetach, onopen }: Props = $props();

  const ICONS = { [ImpactIcon.Target]: Target, [ImpactIcon.Layers]: Layers, [ImpactIcon.Alert]: TriangleAlert };

  const view = $derived(impactView(impact, instances));
  const Icon = $derived(ICONS[view.icon]);
  const blast = $derived(impact ? blastOf(impact) : null);

  let listed = $state(false);
</script>

<div class="impact" data-testid="impact" data-tone={view.tone} role="status">
  <span class="line">
    {#if view.files.length}
      <button type="button" class="chip" data-action="impact-files" aria-expanded={listed} onclick={() => (listed = !listed)}><Icon size={12} />{view.label}</button>
    {:else}
      <span class="chip" title={view.hint}><Icon size={12} />{view.label}</span>
    {/if}
    {#if detachable && (blast || view.files.length)}
      <button type="button" class="detach" data-testid="scope-element" disabled={Boolean(detachReason)} title={detachReason} onclick={ondetach}>Detach this element</button>
    {:else if blast}
      <span class="warning" data-testid="blast-warning">Changes all {placesOf(blast.places)}</span>
    {/if}
  </span>
  {#if listed && view.files.length}
    <ul class="files" data-testid="impact-files">
      {#each view.files as site (site.file)}
        <li><button type="button" class="link" onclick={() => onopen({ file: site.file, line: site.line, col: 1 })}>{site.file}:{site.line}</button></li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .impact {
    margin: 0;
    font-size: var(--ui-text-xs);
  }

  .line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 4px 8px;
    min-width: 0;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: none;
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    color: var(--ui-text-2);
  }

  button.chip {
    cursor: pointer;
  }

  [data-tone='shared'] .chip {
    color: var(--ui-accent);
  }

  [data-tone='unknown'] .chip {
    color: var(--ui-warning, var(--ui-text));
  }

  [data-tone='pending'] .chip {
    color: var(--ui-text-3);
  }

  .link {
    border: 0;
    background: none;
    padding: 0;
    color: var(--ui-accent);
    font: inherit;
    cursor: pointer;
  }

  .link:disabled {
    color: var(--ui-text-3);
    cursor: not-allowed;
  }

  .detach {
    padding: 3px 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: 6px;
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: 11px;
    font-weight: 500;
    line-height: 16px;
    cursor: pointer;
    transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
  }

  .detach:hover:not(:disabled) {
    border-color: var(--ui-field-border-hover);
    background: var(--sh-hover);
    color: var(--ui-text);
  }

  .detach:disabled {
    color: var(--ui-text-3);
    cursor: not-allowed;
  }

  .warning {
    color: var(--ui-warning, var(--ui-text-2));
  }

  .files {
    margin: 6px 0 0;
    padding: 6px 8px;
    list-style: none;
    max-height: 120px;
    overflow: auto;
    border: 1px solid var(--ui-field-border);
    border-radius: 7px;
    background: var(--ui-input);
  }
</style>
