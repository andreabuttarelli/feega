<script lang="ts">
  import { Popover } from 'bits-ui';
  import { compactTokens, contextRows, usedPercent, type ContextUsage } from './context-usage';

  type Props = { place: string; branch: string | null; enterable: boolean; model: string | null; usage: ContextUsage | null; onenter: () => void };

  let { place, branch, enterable, model, usage, onenter }: Props = $props();

  const RING_RADIUS = 6;
  const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
  const percent = $derived(usage ? usedPercent(usage) : 0);
  const rows = $derived(usage ? contextRows(usage) : []);
</script>

{#snippet where()}{place}{#if branch}<span class="branch"> · {branch}</span>{/if}{/snippet}

<div class="footer" data-testid="chat-footer">
  {#if enterable}
    <button type="button" class="place link" data-testid="chat-footer-place" title="Open this worktree" onclick={onenter}>{@render where()}</button>
  {:else}
    <span class="place" data-testid="chat-footer-place">{@render where()}</span>
  {/if}
  <span class="grow"></span>
  {#if model}<span class="model" data-testid="chat-footer-model">{model}</span>{/if}
  {#if usage}
    <Popover.Root>
      <Popover.Trigger class="ring" data-testid="chat-footer-usage" data-percent={percent} title="{usage.used.toLocaleString('en-US')} of {usage.size.toLocaleString('en-US')} tokens used ({percent}%)" aria-label="Context usage">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r={RING_RADIUS} fill="none" stroke="var(--ui-divider)" stroke-width="2" />
          <circle cx="8" cy="8" r={RING_RADIUS} fill="none" stroke="var(--ui-accent)" stroke-width="2" stroke-dasharray="{(RING_LENGTH * percent) / 100} {RING_LENGTH}" transform="rotate(-90 8 8)" />
        </svg>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content class="agent-menu sheet context" align="end" side="top" sideOffset={6} collisionPadding={8} data-testid="context-panel">
          <p class="title" data-testid="context-title">Context</p>
          <p class="total" data-testid="context-total"><span>{percent}% used</span><span class="num">{compactTokens(usage.used)} / {compactTokens(usage.size)}</span></p>
          <div class="bar">{#each rows as row (row.name)}<span style:flex-grow={row.tokens} style:background={row.color}></span>{/each}</div>
          {#each rows as row (row.name)}
            <p class="row" data-testid="context-row"><span class="swatch" style:background={row.color}></span><span class="name">{row.name}</span><span class="num">{compactTokens(row.tokens)}</span><span class="num pct">{row.percent}%</span></p>
          {/each}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  {/if}
</div>

<style>
  .footer {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 4px 12px 8px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .place {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .link:hover {
    color: var(--ui-text);
  }

  .grow {
    flex: 1;
  }

  .model {
    white-space: nowrap;
  }

  :global(.ring) {
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  :global(.context) {
    display: flex;
    flex-direction: column;
    gap: 6px;
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
  }

  :global(.context p) {
    margin: 0;
  }

  :global(.context .title) {
    font-weight: 600;
  }

  :global(.context .total) {
    display: flex;
    justify-content: space-between;
  }

  :global(.context .bar) {
    display: flex;
    gap: 1px;
    height: 8px;
    overflow: hidden;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-divider);
  }

  :global(.context .row) {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  :global(.context .swatch) {
    width: 8px;
    height: 8px;
    border-radius: 2px;
  }

  :global(.context .name) {
    flex: 1;
  }

  :global(.context .num) {
    font-variant-numeric: tabular-nums;
  }

  :global(.context .pct) {
    min-width: 32px;
    text-align: right;
    color: var(--ui-text-3);
  }
</style>
