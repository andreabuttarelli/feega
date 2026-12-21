<script lang="ts">
  import { slugOf } from '../agents/agent-def';
  import type { FoundView } from '../agents/agent-import/found';
  import AgentAvatar from './AgentAvatar.svelte';
  import AgentMenuHead from './AgentMenuHead.svelte';
  import AgentMenuSearch from './AgentMenuSearch.svelte';
  import { Badge } from './agent-badge';
  import { MENU, SEARCH_FROM, importTitle, matches } from './agent-menu';

  type Props = { found: FoundView[]; ignored: FoundView[]; onback: () => void; onreview: (ref: string) => void; onimport: (refs: string[]) => void; onskip: (refs: string[]) => void; onrestore: (refs: string[]) => void };

  const AVATAR_PX = 22;
  const AVATAR_PROVIDER = 'claude';

  let { found, ignored, onback, onreview, onimport, onskip, onrestore }: Props = $props();

  let query = $state('');
  let showIgnored = $state(false);

  const shown = $derived(found.filter((each) => matches(query, each.name, each.description)));
  const refs = $derived(shown.map((each) => each.ref));
</script>

<AgentMenuHead title={importTitle(found)} {onback}>
  {#if shown.length > 1}
    <button type="button" class="solid" data-testid="agent-import-add-all" onclick={() => onimport(refs)}>Import all</button>
  {/if}
</AgentMenuHead>
{#if found.length > SEARCH_FROM}
  <AgentMenuSearch bind:value={query} />
{/if}
<div class="scroll">
  <ul class="list" data-testid="agent-menu-import">
    {#each shown as each (each.ref)}
      <li class="row" data-testid="agent-import-row" data-ref={each.ref}>
        <button type="button" class="open" data-nav data-testid="agent-import-review" onclick={() => onreview(each.ref)}>
          <AgentAvatar seed={slugOf(each.name)} provider={AVATAR_PROVIDER} label={each.name} size={AVATAR_PX} badge={Badge.Hidden} />
          <span class="name">{each.name}</span>
          <span class="role">{each.description}</span>
        </button>
        <button type="button" class="quiet hover-only" aria-label="Import {each.name}" data-testid="agent-import-add" onclick={() => onimport([each.ref])}>Import</button>
      </li>
    {/each}
  </ul>
</div>
{#if ignored.length > 0 || found.length > 1}
  <footer class="foot">
    {#if ignored.length > 0}
      <button type="button" class="quiet" aria-expanded={showIgnored} data-testid="agent-ignored-toggle" onclick={() => (showIgnored = !showIgnored)}>{MENU.ignored} ({ignored.length})</button>
    {/if}
    {#if found.length > 1}
      <button type="button" class="quiet push" data-testid="agent-import-ignore-all" onclick={() => onskip(found.map((each) => each.ref))}>Ignore all</button>
    {/if}
  </footer>
  {#if showIgnored}
    <ul class="list ignored" data-testid="agent-menu-ignored">
      {#each ignored as each (each.ref)}
        <li class="row dim">
          <span class="open"><span class="name">{each.name}</span><span class="role">{each.appLabel}</span></span>
          <button type="button" class="quiet" aria-label="Find {each.name} again" data-testid="agent-import-restore" onclick={() => onrestore([each.ref])}>Find again</button>
        </li>
      {/each}
    </ul>
  {/if}
{/if}

<style>
  .scroll {
    flex: 1;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
  }

  .list {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 36px;
    padding: 0 4px 0 8px;
    border-radius: var(--ui-radius-sm);
  }

  .row:hover,
  .row:has(:focus-visible) {
    background: var(--ui-input);
  }

  .row.dim {
    color: var(--ui-text-2);
  }

  .open {
    display: flex;
    flex: 1;
    align-items: center;
    align-self: stretch;
    gap: 10px;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  span.open {
    color: inherit;
    cursor: default;
  }

  .open:focus-visible {
    outline: none;
  }

  .row:has(.open:focus-visible) {
    box-shadow: inset 0 0 0 1px var(--ui-accent);
  }

  .name {
    flex: none;
    max-width: 55%;
    overflow: hidden;
    font-size: var(--ui-text-sm);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .role {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: color-mix(in srgb, var(--ui-text) 50%, transparent);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .solid,
  .quiet {
    flex: none;
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .solid {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .quiet {
    background: none;
    color: var(--ui-text-2);
  }

  .quiet:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .quiet:focus-visible,
  .solid:focus-visible {
    outline: 1px solid var(--ui-accent);
  }

  .hover-only {
    opacity: 0;
  }

  .row:hover .hover-only,
  .row:has(:focus-visible) .hover-only {
    opacity: 1;
  }

  .foot {
    display: flex;
    flex: none;
    align-items: center;
    gap: 16px;
    margin-top: 4px;
    padding-top: 4px;
    border-top: 1px solid var(--ui-divider);
  }

  .push {
    margin-left: auto;
  }

  .ignored {
    flex: none;
    margin-top: 4px;
    max-height: 120px;
    overflow-y: auto;
  }
</style>
