<script lang="ts">
  import { paintValue } from './css-value';
  import type { Snippet } from 'svelte';
  import X from '@lucide/svelte/icons/x';
  import { DiffAction, Kind, type DiffRow, type Skipped } from '@feega/live-edit/import-kinds';
  import { keyOf } from '../host/figma-view';
  import type { DesignTool } from '../host/design-tool';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import { ACTION_LABEL, appliedLabel, applyLabel, changing, groupsOf, keysOf, unchangedLabel, unchangedOf } from './figma-import-copy';

  type Review = { rows?: DiffRow[]; note?: string; error?: string; applied?: { count: number; skipped: Skipped[] } };
  type Props = { tool: DesignTool; steps: readonly string[]; current: number; phase: string; view: Review | null; onapply: (keys: string[]) => void; onclose: () => void; children: Snippet };

  let { tool, steps, current, phase, view, onapply, onclose, children }: Props = $props();

  let chosen = $state<string[]>([]);
  let showSame = $state(false);

  const testid = $derived(tool.toLowerCase());
  const title = $derived(`Import from ${tool}`);
  const rows = $derived(view?.rows ?? []);
  const groups = $derived(groupsOf(rows));
  const same = $derived(unchangedOf(rows));
  const selectable = $derived(changing(rows));
  const allChosen = $derived(selectable.length > 0 && chosen.length === selectable.length);

  $effect(() => {
    chosen = keysOf(rows);
    showSame = false;
  });

  const toggleAll = () => (chosen = allChosen ? [] : keysOf(rows));

  function toggle(row: DiffRow) {
    const key = keyOf(row);
    chosen = chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key];
  }

  const isColour = (row: DiffRow) => row.kind === Kind.Color;
</script>

{#snippet value(row: DiffRow, text: string | null)}
  {#if text === null}<span class="none">none</span>{:else}<span class="val" title={text}>{#if isColour(row)}<i class="swatch" style:background={paintValue(text)}></i>{/if}<span>{text}</span></span>{/if}
{/snippet}

{#snippet line(row: DiffRow)}
  <label class="row" class:same={row.action === DiffAction.Skip} data-action={row.action} data-testid="{testid}-row">
    <input type="checkbox" aria-label={`Select ${row.name}`} checked={chosen.includes(keyOf(row))} disabled={row.action === DiffAction.Skip} onchange={() => toggle(row)} />
    <span class="name" title={row.mode ? `${row.name} (${row.mode})` : row.name}><span class="text">{row.name}</span>{#if row.mode}<em class="tag">{row.mode}</em>{/if}</span>
    {@render value(row, row.figma)}
    {@render value(row, row.code)}
    <span class="pill {row.action}">{ACTION_LABEL[row.action]}</span>
  </label>
{/snippet}

<Dialog label={title} testid={`${testid}-import`} size={DialogSize.Compact} onescape={onclose} onclose={onclose}>
  <div class="panel" data-step={phase}>
    <header>
      <h2>{title}</h2>
      <ol class="steps" data-testid="{testid}-steps">
        {#each steps as label, i (label)}<li class:on={current === i + 1} class:done={current > i + 1}><b>{i + 1}</b>{label}</li>{/each}
      </ol>
      <button type="button" class="close" aria-label="Close" data-testid="{testid}-close" onclick={onclose}><X size={16} /></button>
    </header>

    <div class="body">
      {#if view?.applied}
        <p class="lead" data-testid="{testid}-applied">{appliedLabel(view.applied.count)}</p>
        {#each view.applied.skipped as miss (miss.name + (miss.mode ?? ''))}<p class="note">{miss.name}: {miss.reason}</p>{/each}
      {:else if view?.rows}
        {#if view.note}<p class="note" data-testid="{testid}-note">{view.note}</p>{/if}
        {#if !rows.length}
          <p class="muted">No tokens found in that file.</p>
        {:else}
          <div class="table" data-testid="{testid}-diff">
            <div class="row head">
              <input type="checkbox" aria-label="Select all" data-testid="{testid}-all" checked={allChosen} disabled={!selectable.length} onchange={toggleAll} />
              <span>Token</span><span>{tool}</span><span>Code</span><span class="action">Action</span>
            </div>
            {#each groups as group (group.title)}
              <h4 data-testid="{testid}-group">{group.title} <span>{group.rows.length}</span></h4>
              {#each group.rows as row (keyOf(row))}{@render line(row)}{/each}
            {/each}
            {#if same.length}
              <button type="button" class="more" aria-expanded={showSame} data-testid="{testid}-same" onclick={() => (showSame = !showSame)}>{unchangedLabel(same.length)}</button>
              {#if showSame}{#each same as row (keyOf(row))}{@render line(row)}{/each}{/if}
            {/if}
          </div>
        {/if}
      {:else}
        {@render children()}
      {/if}

      {#if view?.error}<p class="error" data-testid="{testid}-error">{view.error}</p>{/if}
    </div>

    {#if view?.applied}
      <footer>
        <button type="button" class="primary" data-testid="{testid}-done" onclick={onclose}>Done</button>
      </footer>
    {:else if rows.length}
      <footer>
        <button type="button" class="ghost" data-testid="{testid}-cancel" onclick={onclose}>Cancel</button>
        <button type="button" class="primary" data-testid="{testid}-apply" disabled={!chosen.length} onclick={() => onapply(chosen)}>{applyLabel(chosen.length)}</button>
      </footer>
    {/if}
  </div>
</Dialog>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    max-height: min(760px, calc(100vh - 64px));
    min-height: 0;
  }

  header {
    display: flex;
    align-items: center;
    gap: var(--ui-space-4);
    padding: var(--ui-space-4) var(--ui-space-6);
  }

  h2 {
    margin: 0;
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  .steps {
    display: flex;
    gap: var(--ui-space-4);
    margin: 0 0 0 auto;
    padding: 0;
    list-style: none;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .steps li {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .steps b {
    display: grid;
    place-items: center;
    width: 16px;
    height: 16px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    font-weight: 600;
  }

  .steps li.on {
    color: var(--ui-text);
  }

  .steps li.on b {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .close {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .close:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
    min-height: 0;
    padding: var(--ui-space-2) var(--ui-space-6) var(--ui-space-6);
    overflow-y: auto;
  }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: var(--ui-space-2);
    padding: var(--ui-space-3) var(--ui-space-6);
    background: var(--ui-input);
  }

  .body :global(p) {
    margin: 0;
    line-height: 1.45;
  }

  .body :global(.lead) {
    font-size: var(--ui-text-md, 14px);
    font-weight: 500;
  }

  .body :global(.muted) {
    color: var(--ui-text-2);
  }

  .note {
    padding: 8px 10px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .error {
    color: #e5484d;
  }

  .body :global(.status) {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 500;
  }

  .body :global(.dot) {
    width: 8px;
    height: 8px;
    border-radius: var(--ui-radius-full);
    background: #30d158;
  }

  .body :global(form) {
    display: flex;
    gap: var(--ui-space-2);
  }

  .body :global(:is(input[type='text'], input[type='password'])) {
    flex: 1;
    min-width: 0;
    height: 32px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .panel :global(button.primary),
  button.ghost {
    align-self: flex-start;
    height: 32px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .panel :global(button.primary) {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  button.ghost {
    background: none;
    color: var(--ui-text-2);
  }

  .panel footer button.primary,
  footer button.ghost {
    align-self: auto;
  }

  .panel :global(button.primary:disabled) {
    opacity: 0.45;
    cursor: default;
  }

  .table {
    display: flex;
    flex-direction: column;
  }

  .row {
    display: grid;
    grid-template-columns: 18px minmax(0, 1fr) 124px 124px 58px;
    align-items: center;
    gap: var(--ui-space-3);
    min-height: 32px;
    padding: 0 var(--ui-space-2);
    border-radius: var(--ui-radius-sm);
    cursor: pointer;
  }

  .row:not(.head):hover {
    background: var(--ui-input);
  }

  .row.head {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--ui-panel);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    cursor: default;
  }

  .row.head .action {
    justify-self: end;
  }

  .row.same {
    opacity: 0.55;
    cursor: default;
  }

  h4 {
    margin: var(--ui-space-3) 0 2px;
    padding: 0 var(--ui-space-2);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  h4 span {
    font-weight: 400;
  }

  .name {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    font-family: var(--ui-mono, monospace);
    font-size: 12px;
  }

  .name .text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag {
    flex: none;
    padding: 0 6px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-family: inherit;
    font-size: 10px;
    font-style: normal;
  }

  .row:hover .tag {
    background: var(--ui-panel);
  }

  .val {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    font-family: var(--ui-mono, monospace);
    font-size: 11px;
  }

  .val span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .none {
    color: var(--ui-text-2);
    font-size: 11px;
  }

  .swatch {
    flex: none;
    width: 12px;
    height: 12px;
    border-radius: var(--ui-radius-xs);
    box-shadow: inset 0 0 0 1px rgb(127 127 127 / 0.45);
  }

  .pill {
    justify-self: end;
    padding: 1px 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .pill.add {
    background: rgb(48 209 88 / 0.16);
    color: #30d158;
  }

  .pill.update {
    background: rgb(255 159 10 / 0.16);
    color: #ff9f0a;
  }

  .more {
    align-self: flex-start;
    margin: var(--ui-space-3) 0 0;
    padding: 4px var(--ui-space-2);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .more:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }
</style>
