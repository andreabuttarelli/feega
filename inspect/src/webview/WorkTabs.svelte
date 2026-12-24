<script lang="ts">
  import type { Snippet } from 'svelte';
  import Boxes from '@lucide/svelte/icons/boxes';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import Minimize2 from '@lucide/svelte/icons/minimize-2';
  import Plus from '@lucide/svelte/icons/plus';
  import TabActions from './TabActions.svelte';
  import X from '@lucide/svelte/icons/x';
  import { SideTab } from './chat-layout';
  import { TABS } from './chat-registry.svelte';
  import { holdOpen } from './open-panels';
  import { view } from './view-actions.svelte';
  import ViewLine from './ViewLine.svelte';
  import { studio } from './studio-state.svelte';
  import { ordered, Pick, type Entry, type TabList, type Tab } from './tab-bar';

  type Props = {
    share: Snippet;
    publish: Snippet;
    tabs: Tab[];
    active: string;
    wide: boolean;
    entries: (kind: SideTab) => Entry[] | null;
    lists: (tab: Tab) => TabList | null;
    onselect: (tab: Tab) => void;
    onclose: (id: string) => void;
    onpin: (id: string) => void;
    onduplicate: (id: string) => void;
    onothers: (id: string) => void;
    onreopen: () => void;
    recent: Tab[];
    onrestore: (id: string) => void;
    onmove: (dragged: string, onto: string) => void;
    onopen: (kind: SideTab, entry: Entry | null) => void;
    onlist: (tab: Tab, key: string, how: Pick) => void;
    splitId: string | null;
    cansplit: (tab: Tab) => boolean;
    onsplit: (id: string) => void;
    onwide: () => void;
    onadd: () => void;
    onback?: () => void;
    onforward?: () => void;
    onreload?: () => void;
    canback?: boolean;
    canforward?: boolean;
  };

  let { share, publish, tabs, active, wide, entries, lists, onselect, onclose, onpin, onduplicate, onothers, onreopen, recent, onrestore, onmove, onopen, onlist, splitId, cansplit, onsplit, onwide, onadd, onback, onforward, onreload, canback = false, canforward = false }: Props = $props();

  const MIDDLE = 1;

  const kinds = $derived(Object.values(SideTab).filter((one) => one !== SideTab.Studio || studio.present));

  let menu = $state(false);
  let kind = $state<SideTab | null>(null);
  let query = $state('');
  let dragging = $state<string | null>(null);
  let slugFor = $state<string | null>(null);
  let slugQuery = $state('');
  let context = $state<{ id: string; x: number; y: number } | null>(null);

  const shown = $derived.by(() => {
    const list = kind ? (entries(kind) ?? []) : [];
    const needle = query.trim().toLowerCase();

    return needle ? list.filter((one) => `${one.label} ${one.hint ?? ''}`.toLowerCase().includes(needle)) : list;
  });
  const RECENT_SHOWN = 5;

  const found = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    if (kind !== null || !needle) {
      return [];
    }
    const named = kinds.filter((one) => TABS[one].label.includes(needle)).map((one) => ({ kind: one, entry: null as Entry | null, label: TABS[one].label, where: '' }));
    const inside = kinds.flatMap((one) => (entries(one) ?? []).filter((entry) => `${entry.label} ${entry.hint ?? ''}`.toLowerCase().includes(needle)).slice(0, 8).map((entry) => ({ kind: one, entry: entry as Entry | null, label: entry.label, where: TABS[one].label })));

    return [...named, ...inside];
  });
  const slugTab = $derived(tabs.find((tab) => tab.id === slugFor) ?? null);
  const slugList = $derived(slugTab ? lists(slugTab) : null);
  const slugShown = $derived.by(() => {
    const needle = slugQuery.trim().toLowerCase();

    return (slugList?.items ?? []).filter((one) => !needle || one.label.toLowerCase().includes(needle));
  });

  function close() {
    menu = false;
    kind = null;
    query = '';
    slugFor = null;
    slugQuery = '';
    context = null;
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

  function chooseSlug(key: string, how: Pick) {
    slugTab && onlist(slugTab, key, how);
    close();
  }

  const howOf = (event: MouseEvent): Pick => (event.metaKey || event.ctrlKey ? Pick.New : Pick.Same);

  function keys(event: KeyboardEvent) {
    const meta = event.metaKey || event.ctrlKey;
    if (meta && !event.shiftKey && event.key.toLowerCase() === 't') {
      event.preventDefault();
      close();
      menu = true;
      return;
    }
    if (meta && !event.shiftKey && event.key.toLowerCase() === 'w') {
      event.preventDefault();
      onclose(active);
      return;
    }
    if (meta && event.shiftKey && event.key.toLowerCase() === 't') {
      event.preventDefault();
      onreopen();
    }
  }

  let menuEl = $state<HTMLElement | null>(null);
  let slugEl = $state<HTMLElement | null>(null);
  let ctxEl = $state<HTMLElement | null>(null);

  $effect(() => {
    if (!menu && !slugFor && !context) {
      return;
    }

    return holdOpen({
      close,
      back: () => (kind !== null ? ((kind = null), true) : false),
      inside: () => menuEl ?? slugEl ?? ctxEl,
      ignore: () => [...document.querySelectorAll('[data-testid=tab-plus], [data-testid=slug-arrow]')]
    });
  });

  function aux(event: MouseEvent, id: string) {
    if (event.button === MIDDLE) {
      event.preventDefault();
      onclose(id);
    }
  }

  function contextOf(event: MouseEvent, id: string) {
    event.preventDefault();
    close();
    context = { id, x: event.clientX, y: event.clientY };
  }
</script>

<svelte:window onkeydown={keys} />
<ViewLine />

<div class="bar" data-testid="tab-bar">
  <div class="wt-strip" role="group" aria-label="Open views">
    {#each ordered(tabs) as tab (tab.id)}
      {@const Icon = TABS[tab.kind].icon}
      {@const slug = lists(tab)}
      <div
        class="tab"
        class:on={tab.id === active}
        class:pinned={tab.pinned}
        class:split={tab.id === splitId}
        role="tab"
        tabindex="0"
        aria-selected={tab.id === active}
        title={slug ? `${slug.name}: ${tab.title}` : tab.title}
        data-testid="tab"
        draggable="true"
        ondragstart={() => (dragging = tab.id)}
        ondragend={() => (dragging = null)}
        ondragover={(event) => event.preventDefault()}
        ondrop={() => dragging && (onmove(dragging, tab.id), (dragging = null))}
        onclick={() => onselect(tab)}
        onauxclick={(event) => aux(event, tab.id)}
        oncontextmenu={(event) => contextOf(event, tab.id)}
        onkeydown={(event) => event.key === 'Enter' && onselect(tab)}
      >
        {#if tab.pinned}
          <span class="lead"><span class="ico"><Icon size={14} /></span></span>
        {:else}
          <span class="lead">
            <span class="ico"><Icon size={14} /></span>
            <button type="button" class="x" title="close" aria-label="Close {tab.title}" data-testid="tab-close" onclick={(event) => (event.stopPropagation(), onclose(tab.id))}><X size={12} /></button>
          </span>
          <span class="name">{tab.title}</span>
          {#if view.fresh.includes(tab.id)}<span class="fresh" data-testid="tab-fresh"></span>{/if}
          {#if slug}<button type="button" class="act arrow" aria-label="Choose the value for {tab.title}" data-testid="slug-arrow" onclick={(event) => (event.stopPropagation(), (slugFor = slugFor === tab.id ? null : tab.id), (slugQuery = ''), (menu = false), (context = null))}><ChevronDown size={12} /></button>{/if}
        {/if}
      </div>
    {/each}
  </div>
  <div class="plus">
    <button type="button" class="add" aria-label="Open" aria-expanded={menu} data-testid="tab-plus" onclick={() => (menu ? close() : (close(), (menu = true)))}><Plus size={16} /></button>
    {#if menu}
      <div class="menu" data-testid="tab-menu" bind:this={menuEl}>
        {#if kind === null}
          <!-- svelte-ignore a11y_autofocus -->
          <input class="find" placeholder="Search everything" autofocus bind:value={query} data-testid="tab-search-all" />
          {#if query.trim()}
            <div class="list">
              {#each found as one (`${one.kind}|${one.entry?.key ?? ''}`)}
                {@const Icon = TABS[one.kind].icon}
                <button type="button" class="row" data-testid="tab-found" onclick={() => (onopen(one.kind, one.entry), close())}><Icon size={15} />{one.label}{#if one.where}<small>{one.where}</small>{/if}</button>
              {/each}
              {#if found.length === 0}<p class="none">Nothing found</p>{/if}
            </div>
          {:else}
            <button type="button" class="row" data-testid="tab-add" onclick={() => (onadd(), close())}><Boxes size={15} />add</button>
            {#each kinds as one (one)}
              {@const Icon = TABS[one].icon}
              <button type="button" class="row" data-testid="tab-kind" data-kind={one} onclick={() => choose(one)}><Icon size={15} />{TABS[one].label}{#if entries(one) !== null}<ChevronRight size={14} class="more" />{/if}</button>
            {/each}
            {#if recent.length > 0}
              <p class="head">recently closed</p>
              {#each recent.slice(-RECENT_SHOWN).reverse() as old (old.id)}
                {@const Icon = TABS[old.kind].icon}
                <button type="button" class="row" data-testid="tab-recent" onclick={() => (onrestore(old.id), close())}><Icon size={15} />{old.title}</button>
              {/each}
            {/if}
          {/if}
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
  <TabActions {share} {publish} />
  <button type="button" class="wide" aria-label={wide ? 'Narrow the canvas' : 'Widen the canvas'} data-testid="side-wide" onclick={onwide}>
    {#if wide}<Minimize2 size={16} />{:else}<Maximize2 size={16} />{/if}
  </button>

  {#if slugTab && slugList}
    <div class="menu slug" data-testid="slug-menu" bind:this={slugEl}>
      <!-- svelte-ignore a11y_autofocus -->
      <input class="find" placeholder={slugList.typed && slugList.items.length === 0 ? 'Type a value' : 'Search'} autofocus bind:value={slugQuery} onkeydown={(event) => event.key === 'Enter' && slugList.typed && slugQuery.trim() && slugShown.length === 0 && chooseSlug(slugQuery.trim(), Pick.Typed)} data-testid="slug-search" />
      <div class="list">
        {#each slugShown as item (item.key)}
          <button type="button" class="row" data-testid="slug-entry" onclick={(event) => chooseSlug(item.key, howOf(event))}><span class="check">{#if item.key === slugTab.arg}<Check size={13} />{/if}</span>{item.label}</button>
        {/each}
        {#if slugShown.length === 0}<p class="none">{slugList.typed && slugQuery.trim() ? 'Enter to open this value' : slugList.typed ? 'Nothing found. Type one.' : 'Nothing found'}</p>{/if}
        {#if slugList.extra}<button type="button" class="row" data-testid="slug-extra" onclick={() => chooseSlug(slugList.extra!.key, Pick.Same)}><span class="check"></span>{slugList.extra.label}</button>{/if}
      </div>
    </div>
  {/if}

  {#if dragging && tabs.find((tab) => tab.id === dragging) && cansplit(tabs.find((tab) => tab.id === dragging)!)}
    <div class="drop" role="presentation" data-testid="split-drop" ondragover={(event) => event.preventDefault()} ondrop={() => (onsplit(dragging!), (dragging = null))}>open on the right</div>
  {/if}

  {#if context}
    {@const target = tabs.find((tab) => tab.id === context!.id)}
    <div class="menu ctx" style:left="{context.x}px" style:top="{context.y}px" data-testid="tab-context" bind:this={ctxEl}>
      {#if onback}<button type="button" class="row" data-testid="ctx-back" disabled={!canback} onclick={() => (onback?.(), close())}>back</button>{/if}
      {#if onforward}<button type="button" class="row" data-testid="ctx-forward" disabled={!canforward} onclick={() => (onforward?.(), close())}>forward</button>{/if}
      {#if onreload}<button type="button" class="row" data-testid="ctx-reload" onclick={() => (onreload?.(), close())}>reload</button>{/if}
      <button type="button" class="row" data-testid="ctx-duplicate" onclick={() => (onduplicate(context!.id), close())}>duplicate tab</button>
      {#if target && cansplit(target)}<button type="button" class="row" data-testid="ctx-split" onclick={() => (onsplit(context!.id), close())}>open on the right</button>{/if}
      <button type="button" class="row" data-testid="ctx-pin" onclick={() => (onpin(context!.id), close())}>{target?.pinned ? 'unpin' : 'pin'}</button>
      <button type="button" class="row" data-testid="ctx-others" onclick={() => (onothers(context!.id), close())}>close others</button>
      <button type="button" class="row" data-testid="ctx-close" onclick={() => (onclose(context!.id), close())}>close</button>
    </div>
  {/if}
</div>

<style>
  .bar {
    position: relative;
    z-index: 30;
    display: flex;
    grid-column: 2;
    grid-row: 1;
    align-items: center;
    gap: 4px;
    min-width: 0;
    height: 52px;
    margin: 0 12px;
    padding: 0 4px;
    background: transparent;
    -webkit-app-region: drag;
  }

  .wt-strip {
    display: flex;
    flex: 0 1 auto;
    gap: 4px;
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .wt-strip::-webkit-scrollbar {
    display: none;
  }

  .tab,
  .add,
  .wide,
  .menu {
    -webkit-app-region: no-drag;
  }

  .tab {
    display: flex;
    position: relative;
    flex: 0 1 auto;
    max-width: 240px;
    align-items: center;
    gap: 7px;
    min-width: 56px;
    height: 32px;
    padding: 0 12px;
    border-radius: 16px;
    color: var(--ui-text-2);
    font-size: 14px;
    white-space: nowrap;
    cursor: pointer;
  }

  .tab.pinned {
    flex: none;
    min-width: 0;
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
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .act {
    display: grid;
    flex: none;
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

  .lead {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    width: 20px;
    height: 20px;
  }

  .lead::after {
    content: '';
    position: absolute;
    inset: -4px;
  }

  .ico,
  .x {
    grid-area: 1 / 1;
    transition: opacity 0.12s;
  }

  .ico {
    display: grid;
  }

  .x {
    z-index: 1;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: #333;
    color: var(--ui-text);
    cursor: pointer;
    opacity: 0;
    pointer-events: none;
  }

  .tab:hover .x,
  .tab:focus-visible .x {
    opacity: 1;
    pointer-events: auto;
  }

  .tab:hover .ico,
  .tab:focus-visible .ico {
    opacity: 0;
  }

  .tab.split {
    box-shadow: inset 0 0 0 1px #333;
  }

  .drop {
    position: fixed;
    z-index: 70;
    top: 64px;
    right: 12px;
    bottom: 12px;
    display: grid;
    place-items: center;
    width: 40vw;
    border-radius: 22px;
    background: rgb(255 255 255 / 0.06);
    color: var(--ui-text-2);
    font-size: 15px;
  }

  .act:hover {
    background: #333;
    color: var(--ui-text);
  }

  .add,
  .wide {
    display: grid;
    flex: none;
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

  .wide {
    margin-left: auto;
  }

  .add:hover,
  .wide:hover {
    background: #1a1a1a;
    color: var(--ui-text);
  }

  .plus {
    position: relative;
    flex: none;
  }

  .menu {
    position: absolute;
    z-index: 60;
    top: 46px;
    left: 0;
    display: flex;
    flex-direction: column;
    width: 260px;
    padding: 6px;
    border-radius: 18px;
    background: var(--ui-menu);
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.5);
  }

  .menu.slug {
    left: 16px;
  }

  .menu.ctx {
    position: fixed;
    width: 200px;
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

  .check {
    display: inline-grid;
    width: 14px;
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

  .head {
    margin: 10px 12px 4px;
    color: var(--ui-text-3);
    font-size: 12px;
  }

  .row :global(.more) {
    margin-left: auto;
    color: var(--ui-text-3);
  }

  .none {
    margin: 8px 12px;
    color: var(--ui-text-3);
    font-size: 13px;
  }
  .fresh {
    position: absolute;
    top: 9px;
    left: 9px;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #ff5a1f;
    pointer-events: none;
  }
</style>
