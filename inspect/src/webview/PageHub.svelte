<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import FileText from '@lucide/svelte/icons/file-text';
  import GitCompare from '@lucide/svelte/icons/git-compare';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import Route from '@lucide/svelte/icons/route';
  import Users from '@lucide/svelte/icons/users';
  import type { Component } from 'svelte';
  import { HubSection, Tone, type HubRow } from './page-hub';

  type Props = { route: string; title: string; file: string | null; rows: HubRow[]; hint: string; onopen: (section: HubSection) => void };

  let { route, title, file, rows, hint, onopen }: Props = $props();

  const ICON: Record<HubSection, Component<{ size?: number; strokeWidth?: number }>> = {
    [HubSection.Flow]: Route,
    [HubSection.Personas]: Users,
    [HubSection.Checks]: ListChecks,
    [HubSection.Content]: FileText,
    [HubSection.Changes]: GitCompare
  };
</script>

<section class="hub" data-testid="page-hub" aria-label="Page">
  <header class="head">
    <h3 data-testid="page-hub-title">{title}</h3>
    <span class="route">{route}{file ? ` · ${file.split('/').pop()}` : ''}</span>
  </header>
  <ul>
    {#each rows as row (row.section)}
      {@const Icon = ICON[row.section]}
      <li>
        <button type="button" class="row" class:empty={row.empty} data-testid="page-hub-row" data-section={row.section} data-tone={row.tone} onclick={() => onopen(row.section)}>
          <span class="icon"><Icon size={14} strokeWidth={1.5} /></span>
          <span class="label">{row.label}</span>
          <span class="summary" data-testid="page-hub-summary">{#if row.tone !== Tone.Quiet}<i class="tone"></i>{/if}{row.summary}</span>
          <span class="go"><ChevronRight size={12} strokeWidth={1.5} /></span>
        </button>
      </li>
    {/each}
  </ul>
  <p class="hint">{hint}</p>
</section>

<style>
  .hub {
    padding: var(--ui-space-2) 0 var(--ui-space-3);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .head {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: var(--ui-space-2) var(--ui-space-4) var(--ui-space-3);
  }

  h3 {
    margin: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  .route {
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: 32px;
    padding: 0 var(--ui-space-3) 0 var(--ui-space-4);
    border: 0;
    border-radius: 0;
    background: none;
    box-shadow: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .row:hover {
    background: var(--ui-input);
  }

  .row:focus-visible {
    outline: none;
    box-shadow: inset 0 0 0 1px var(--ui-accent);
  }

  .icon {
    display: grid;
    flex: none;
    place-items: center;
    color: var(--ui-text-3);
  }

  .label {
    flex: none;
    width: 64px;
    font-weight: 500;
  }

  .summary {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    overflow: hidden;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row.empty .summary {
    color: var(--ui-text-3);
  }

  .tone {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange);
  }

  .row[data-tone='alert'] .tone {
    background: var(--ui-danger, #e5484d);
  }

  .hint {
    margin: var(--ui-space-3) 0 0;
    padding: 0 var(--ui-space-4);
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .go {
    display: grid;
    flex: none;
    place-items: center;
    color: var(--ui-text-3);
  }
</style>
