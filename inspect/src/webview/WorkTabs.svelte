<script lang="ts">
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import Minimize2 from '@lucide/svelte/icons/minimize-2';
  import Pin from '@lucide/svelte/icons/pin';
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';
  import { SideTab } from './chat-layout';
  import { TABS } from './chat-registry.svelte';
  import { ordered, type Entry, type Tab } from './tab-bar';

  type Props = {
    tabs: Tab[];
    active: string;
    wide: boolean;
    entries: (kind: SideTab) => Entry[] | null;
    onselect: (tab: Tab) => void;
    onclose: (id: string) => void;
    onpin: (id: string) => void;
    onmove: (dragged: string, onto: string) => void;
    onopen: (kind: SideTab, entry: Entry | null) => void;
    onwide: () => void;
  };

  let { tabs, active, wide, entries, onselect, onclose, onpin, onmove, onopen, onwide }: Props = $props();

  let menu = $state(false);
  let kind = $state<SideTab | null>(null);
  let query = $state('');
  let dragging = $state<string | null>(null);

  const KINDS = Object.values(SideTab);
  const shown = $derived.by(() => {
    const list = kind ? (entries(kind) ?? []) : [];
    const needle = query.trim().toLowerCase();

    return needle ? list.filter((one) => `${one.label} ${one.hint ?? ''}`.toLowerCase().includes(needle)) : list;
  });

  function close() {
    menu = false;
    kind = null;
    query = '';
  }

  function choose(next: SideTab) {
    if (entries(next) === null) {
      onopen(next, null);
      close();
      return;
    }
    kind = next;
    query = '';
  }

  function pick(entry: Entry) {
    onopen(kind!, entry);
    close();
  }
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && menu && close()} onpointerdown={(event) => menu && !(event.target as HTMLElement).closest('[data-testid=tab-menu], [data-testid=tab-plus]') && close()} />

<div class="bar" role="tablist" aria-label="Open views" data-testid="tab-bar">
  {#each ordered(tabs) as tab (tab.id)}
    {@const Icon = TABS[tab.kind].icon}
    <div
      class="tab"
      class:on={tab.id === active}
      class:pinned={tab.pinned}
      role="tab"
      tabindex="0"
      aria-selected={tab.id === active}
      data-testid="tab"
      draggable="true"
      ondragstart={() => (dragging = tab.id)}
      ondragover={(event) => event.preventDefault()}
      ondrop={() => dragging && (onmove(dragging, tab.id), (dragging = null))}
      onclick={() => onselect(tab)}
      onkeydown={(event) => event.key === 'Enter' && onselect(tab)}
    >
      <Icon size={14} />
      {#if !tab.pinned}<span class="name">{tab.title}</span>{/if}
      <button type="button" class="act" aria-label={tab.pinned ? 'Unpin' : 'Pin'} data-testid="tab-pin" onclick={(event) => (event.stopPropagation(), onpin(tab.id))}><Pin size={11} /></button>
      {#if tabs.length > 1}<button type="button" class="act" aria-label="Close {tab.title}" data-testid="tab-close" onclick={(event) => (event.stopPropagation(), onclose(tab.id))}><X size={12} /></button>{/if}
    </div>
  {/each}
  <div class="plus">
    <button type="button" class="add" aria-label="Open" aria-expanded={menu} data-testid="tab-plus" onclick={() => (menu ? close() : (menu = true))}><Plus size={16} /></button>
    {#if menu}
      <div class="menu" data-testid="tab-menu">
        {#if kind === null}
          {#each KINDS as one (one)}
            {@const Icon = TABS[one].icon}
            <button type="button" class="row" data-testid="tab-kind" data-kind={one} onclick={() => choose(one)}><Icon size={15} />{TABS[one].label}</button>
          {/each}
        {:else}
          <button type="button" class="row back" data-testid="tab-back" onclick={() => (kind = null)}>{TABS[kind].label}</button>
          <!-- svelte-ignore a11y_autofocus -->
          <input class="find" placeholder="Search {TABS[kind].label}" autofocus bind:value={query} data-testid="tab-search" />
          <div class="list">
            {#each shown as entry (entry.key)}
              <button type="button" class="row" data-testid="tab-entry" onclick={() => pick(entry)}>{entry.label}{#if entry.hint}<small>{entry.hint}</small>{/if}</button>
            {/each}
            {#if shown.length === 0}<p class="none">Nothing found</p>{/if}
          </div>
        {/if}
      </div>
    {/if}
  </div>
  <span class="grow"></span>
  <button type="button" class="wide" aria-label={wide ? 'Narrow the canvas' : 'Widen the canvas'} data-testid="side-wide" onclick={onwide}>
    {#if wide}<Minimize2 size={16} />{:else}<Maximize2 size={16} />{/if}
  </button>
</div>

<style>
  .bar {
    position: relative;
    z-index: 30;
    display: flex;
    grid-column: 3;
    grid-row: 1;
    align-items: center;
    gap: 4px;
    min-width: 0;
    height: 40px;
    margin: 12px 12px 0;
    padding: 0 4px;
    border-radius: 20px;
    background: #0e0e0e;
  }

  .tab {
    display: flex;
    flex: 0 1 180px;
    align-items: center;
    gap: 7px;
    min-width: 0;
    height: 32px;
    padding: 0 8px 0 12px;
    border-radius: 16px;
    color: var(--ui-text-2);
    font-size: 14px;
    cursor: pointer;
  }

  .tab.pinned {
    flex: none;
    padding: 0 10px;
  }

  .tab:hover {
    background: #1a1a1a;
  }

  .tab.on {
    background: #262626;
    color: var(--ui-text);
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .act {
    display: none;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .tab:hover .act {
    display: grid;
  }

  .act:hover {
    background: #333;
    color: var(--ui-text);
  }

  .add,
  .wide {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .add:hover,
  .wide:hover {
    background: #1a1a1a;
    color: var(--ui-text);
  }

  .grow {
    flex: 1;
  }

  .plus {
    position: relative;
  }

  .menu {
    position: absolute;
    top: 38px;
    left: 0;
    display: flex;
    flex-direction: column;
    width: 260px;
    padding: 6px;
    border-radius: 18px;
    background: var(--ui-menu);
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.5);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 12px;
    border: 0;
    border-radius: 12px;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
  }

  .row:hover {
    background: #262626;
  }

  .row small {
    margin-left: auto;
    color: var(--ui-text-3);
  }

  .back {
    color: var(--ui-text-3);
  }

  .find {
    margin: 2px 6px 6px;
    padding: 8px 12px;
    border: 0;
    border-radius: 12px;
    outline: 0;
    background: #262626;
    color: var(--ui-text);
    font: inherit;
    font-size: 14px;
  }

  .list {
    display: flex;
    flex-direction: column;
    max-height: 50vh;
    overflow: auto;
  }

  .none {
    margin: 8px 12px;
    color: var(--ui-text-3);
    font-size: 13px;
  }
</style>
