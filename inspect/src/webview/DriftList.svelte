<script lang="ts">
  import { paintValue } from './css-value';
  import X from '@lucide/svelte/icons/x';
  import type { DriftOccurrence, DriftPlace, DriftStyle, Source } from '../messages';
  import { placeLabel, sourceOf, styleBadge } from './design-drift';

  type Props = { style: DriftStyle; paint: string; onlink: (at?: DriftPlace) => void; onexcept: (at: DriftPlace) => void; onrestore: (at: DriftPlace) => void; onopen: (at: Source) => void; onclose: () => void };

  let { style, paint, onlink, onexcept, onrestore, onopen, onclose }: Props = $props();

  let showExcepted = $state(false);

  const placeOf = ({ file, line, col }: DriftOccurrence): DriftPlace => ({ file, line, col });
</script>

<div class="drift" data-testid="drift-list" data-token={style.token}>
  <header>
    {#if paint}<span class="swatch" style:background={paintValue(paint)}></span>{/if}
    <span class="name">{style.token}</span>
    <span class="count">{styleBadge(style)}</span>
    {#if style.occurrences.length}<button type="button" class="primary" data-testid="drift-link-all" onclick={() => onlink()}>Link all</button>{/if}
    <button type="button" class="icon" title="Close" aria-label="Close list" data-testid="drift-close" onclick={onclose}><X size={14} strokeWidth={1.5} /></button>
  </header>
  <ul>
    {#each style.occurrences as o (`${o.file}:${o.line}:${o.col}`)}
      <li data-testid="drift-occurrence">
        <button type="button" class="place" title={`${o.file}:${o.line}:${o.col}`} onclick={() => onopen(sourceOf(o))}>{placeLabel(o)}</button>
        <code class="literal" title={o.literal}>{o.literal}</code>
        <span class="arrow">to</span>
        <code class="replacement" title={o.replacement}>{o.replacement}</code>
        <button type="button" class="action" data-testid="drift-link" onclick={() => onlink(placeOf(o))}>Link</button>
        <button type="button" class="action" data-testid="drift-except" onclick={() => onexcept(placeOf(o))}>Exception</button>
      </li>
    {/each}
  </ul>
  {#if style.excepted.length}
    <button type="button" class="toggle" data-testid="drift-exceptions-toggle" aria-expanded={showExcepted} onclick={() => (showExcepted = !showExcepted)}>{showExcepted ? 'Hide' : 'Show'} exceptions ({style.excepted.length})</button>
    {#if showExcepted}
      <ul data-testid="drift-exceptions">
        {#each style.excepted as o (`${o.file}:${o.line}:${o.col}`)}
          <li data-testid="drift-exception">
            <button type="button" class="place" title={`${o.file}:${o.line}:${o.col}`} onclick={() => onopen(sourceOf(o))}>{placeLabel(o)}</button>
            <code class="literal" title={o.literal}>{o.literal}</code>
            <button type="button" class="action" data-testid="drift-restore" onclick={() => onrestore(placeOf(o))}>Restore</button>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</div>

<style>
  .drift {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    margin-top: 12px;
    padding: 12px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    font-size: var(--ui-text-xs);
  }

  header {
    display: flex;
    align-items: center;
    gap: var(--ui-space-3);
  }

  .swatch {
    flex: none;
    width: 16px;
    height: 16px;
    border-radius: var(--ui-radius-xs);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ui-text) 16%, transparent);
  }

  .name {
    font-family: var(--ui-mono);
    font-weight: 600;
  }

  .count {
    flex: 1;
    color: var(--ui-text-3);
  }

  ul {
    display: flex;
    flex-direction: column;
    max-height: 280px;
    margin: 0;
    padding: 0;
    overflow: auto;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: var(--ui-space-3);
    min-height: 32px;
  }

  .place {
    flex: none;
    max-width: 220px;
    overflow: hidden;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-family: var(--ui-mono);
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .place:hover {
    color: var(--ui-text);
    text-decoration: underline;
  }

  code {
    min-width: 0;
    overflow: hidden;
    font-family: var(--ui-mono);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .literal {
    flex: 1;
    color: var(--ui-text-2);
  }

  .arrow {
    flex: none;
    color: var(--ui-text-3);
  }

  .replacement {
    flex: 1;
  }

  button {
    font: inherit;
  }

  .action,
  .primary {
    flex: none;
    height: 24px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    color: var(--ui-text);
    cursor: pointer;
  }

  .toggle {
    align-self: flex-start;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .toggle:hover {
    color: var(--ui-text-2);
  }

  .action:hover {
    background: var(--ui-input-hover);
  }

  .primary {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 24px;
    height: 24px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .icon:hover {
    background: var(--ui-input-hover);
  }
</style>
