<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import Workflow from '@lucide/svelte/icons/workflow';
  import { FlowMark, MARK_LABELS } from './flow-status';
  import './tree-rows.css';

  type FlowRow = { slug: string; name: string; mark: FlowMark };

  type Props = { rows: FlowRow[]; onopen: (slug: string) => void; onrecord: () => void; onfind: () => void; onagents: () => void; missing?: number; onfill?: () => void; picked?: string | null };

  const NOT_RUN = 'Not run';

  let { rows, onopen, onrecord, onfind, onagents, missing = 0, onfill = () => undefined, picked = null }: Props = $props();

  let menu = $state(false);

  const labelOf = (mark: FlowMark): string => (mark === FlowMark.None ? NOT_RUN : MARK_LABELS[mark]);
  const act = (run: () => void) => {
    menu = false;
    run();
  };
</script>

<svelte:window onclick={() => (menu = false)} />

<div class="bar" data-testid="flows-bar">
<div class="head">
  <h3 class="title">Flows</h3>
  <button type="button" class="plus" data-testid="flow-add" aria-label="Add a flow" aria-haspopup="menu" aria-expanded={menu} title="Add a flow" onclick={(e) => (e.stopPropagation(), (menu = !menu))}><Plus size={15} /></button>
</div>
{#if menu}
  <div class="menu" role="menu" data-testid="flow-add-menu">
    <button type="button" role="menuitem" data-testid="flow-add-record" onclick={() => act(onrecord)}>Record a flow</button>
    <button type="button" role="menuitem" data-testid="flow-add-find" onclick={() => act(onfind)}>Find my flows</button>
    <button type="button" role="menuitem" data-testid="flow-add-agents" onclick={() => act(onagents)}>Flows for AI agents</button>
    {#if missing > 0}<button type="button" role="menuitem" data-testid="flow-add-pictures" title="Open each flow's pages and take the pictures it lacks. Nothing is written in your project." onclick={() => act(onfill)}>Take missing pictures ({missing})</button>{/if}
  </div>
{/if}
<div role="tree" aria-label="Flows" data-testid="flows-list">
  {#each rows as row (row.slug)}
    <button type="button" class="tree-row row" class:picked={row.slug === picked} data-testid="flow-row" data-flow={row.slug} data-mark={row.mark} onclick={() => onopen(row.slug)}>
      <Workflow size={14} class="tree-icon" /><span class="tree-name">{row.name}</span><span class="state">{labelOf(row.mark)}</span>
    </button>
  {/each}
</div>
</div>

<style>
  .bar {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 12px 8px 4px 12px;
  }

  .title {
    margin: 0 auto 0 0;
    color: var(--ui-text);
    font-size: var(--ui-text-md);
    font-weight: 500;
  }

  .plus {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .plus:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .menu {
    display: flex;
    flex-direction: column;
    margin: 0 8px 6px;
    padding: 4px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-menu);
    box-shadow: 0 0 0 1px var(--ui-divider);
  }

  .menu button {
    padding: 6px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    text-align: left;
    cursor: pointer;
  }

  .menu button:hover {
    background: var(--ui-input);
  }

  .row {
    width: 100%;
    padding-left: 12px;
    border: 0;
    background: none;
    font: inherit;
    font-size: var(--ui-text-sm);
    text-align: left;
  }

  .row:hover {
    background: var(--ui-input);
  }

  .state {
    margin-left: auto;
    padding-right: 8px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .row[data-mark='broken'] .state {
    color: var(--ui-orange);
  }

  .row[data-mark='passed'] .state {
    color: var(--ui-text-2);
  }
</style>
