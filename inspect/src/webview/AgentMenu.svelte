<script lang="ts">
  import { tick } from 'svelte';
  import { fly } from 'svelte/transition';
  import { flip } from 'svelte/animate';
  import { Popover } from 'bits-ui';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import type { AgentDef } from '../agents/agent-def';
  import { AgentState, Reach, allows, stateOf } from '../agents/agent-state';
  import type { FoundView } from '../agents/agent-import/found';
  import type { ChatRow } from '../messages';
  import AgentImportList from './AgentImportList.svelte';
  import AgentImportReview from './AgentImportReview.svelte';
  import AgentMenuRow from './AgentMenuRow.svelte';
  import AgentMenuSearch from './AgentMenuSearch.svelte';
  import RailTip from './RailTip.svelte';
  import { appsLine, countTitle } from './agent-import-view';
  import { offAsk } from './agent-switch';
  import { GROUP_LABEL, MENU, SEARCH_FROM, Toggle, View, after, importTitle, matches, ordered, stepped } from './agent-menu';

  type Props = { defs: AgentDef[]; chats: ChatRow[]; found: FoundView[]; ignored: FoundView[]; needsReply: string | null; onopen: (def: AgentDef) => void; onstate: (slug: string, state: AgentState) => void; onimport: (refs: string[]) => void; onskipimport: (refs: string[]) => void; onrestore: (refs: string[]) => void };

  type Hold = { slug: string; order: string[]; states: Record<string, AgentState> };

  const SLIDE_PX = 14;
  const SLIDE_MS = 160;
  const EDGE_GAP_PX = 8;
  const MIN_ROOM_PX = 280;

  let { defs, chats, found, ignored, needsReply, onopen, onstate, onimport, onskipimport, onrestore }: Props = $props();

  let open = $state(false);
  let content = $state<HTMLElement | null>(null);
  let trigger = $state<HTMLElement | null>(null);
  let room = $state(0);
  let view = $state(View.List);
  let slide = $state(1);
  let query = $state('');
  let reviewing = $state<string | null>(null);
  let confirming = $state<string | null>(null);
  let hold = $state<Hold | null>(null);

  const searching = $derived(defs.length > SEARCH_FROM);
  const item = $derived(found.find((each) => each.ref === reviewing));
  const hiddenAsks = $derived(defs.some((def) => def.slug === needsReply && !allows(def, Reach.InRail)));
  const tip = $derived(found.length > 0 ? countTitle(found.length) : MENU.title);
  const canImport = $derived(found.length + ignored.length > 0);

  const groupOf = (def: AgentDef): AgentState => hold?.states[def.slug] ?? stateOf(def);

  const rows = $derived.by(() => {
    const shown = ordered(defs).filter((def) => matches(query, def.name, def.role));
    const place = (def: AgentDef) => {
      const at = hold?.order.indexOf(def.slug) ?? -1;

      return at < 0 ? Number.MAX_SAFE_INTEGER : at;
    };

    return hold ? shown.toSorted((a, b) => place(a) - place(b)) : shown;
  });

  const labelAt = (at: number): string | null => {
    const group = groupOf(rows[at]);

    return at > 0 && groupOf(rows[at - 1]) === group ? null : GROUP_LABEL[group];
  };

  $effect(() => {
    if (open && trigger) {
      room = Math.max(MIN_ROOM_PX, Math.floor(trigger.getBoundingClientRect().bottom - EDGE_GAP_PX));
    }
  });

  $effect(() => {
    if (open) {
      return;
    }
    view = View.List;
    query = '';
    confirming = null;
    hold = null;
  });

  $effect(() => {
    if (view === View.Review && !item) {
      go(View.Import, -1);
    }
    if (view === View.Import && !canImport) {
      go(View.List, -1);
    }
  });

  async function go(next: View, direction: number, focus = '[data-nav]') {
    slide = direction;
    view = next;
    query = '';
    await tick();
    content?.querySelector<HTMLElement>(focus)?.focus();
  }

  function pick(def: AgentDef, toggle: Toggle) {
    const next = after(stateOf(def), toggle);
    const ask = next === AgentState.Off ? offAsk(def.slug, chats) : null;
    if (ask) {
      confirming = def.slug;

      return;
    }
    change(def, next);
  }

  function change(def: AgentDef, next: AgentState) {
    confirming = null;
    hold = { slug: def.slug, order: rows.map((row) => row.slug), states: Object.fromEntries(defs.map((each) => [each.slug, stateOf(each)])) };
    onstate(def.slug, next);
  }

  const settle = (slug: string) => {
    if (hold && hold.slug !== slug) {
      hold = null;
    }
  };

  const leave = (event: Event) => {
    const next = (event as FocusEvent | PointerEvent).relatedTarget as Node | null;
    const gone = event.type === 'pointerleave' || (next && !(event.currentTarget as HTMLElement).contains(next));
    if (gone) {
      hold = null;
    }
  };

  function ignore(refs: string[]) {
    onskipimport(refs);
    go(View.Import, -1);
  }

  function add(refs: string[]) {
    onimport(refs);
    go(View.Import, -1);
  }

  function back() {
    if (view === View.Review) {
      go(View.Import, -1);

      return;
    }
    go(View.List, -1, '[data-testid="agent-import-open"]');
  }

  function escape(event: KeyboardEvent) {
    if (confirming) {
      event.preventDefault();
      confirming = null;

      return;
    }
    if (view !== View.List) {
      event.preventDefault();
      back();
    }
  }

  function arrows(event: KeyboardEvent) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || !content) {
      return;
    }

    const items = [...content.querySelectorAll<HTMLElement>('[data-nav]')];
    const active = document.activeElement as HTMLElement | null;
    const own = active?.closest('li, .row');
    const at = items.findIndex((each) => each === active || (own && own.contains(each)));
    const to = stepped(items.length, at, event.key);
    if (to < 0) {
      return;
    }
    event.preventDefault();
    items[to].focus();
  }
</script>

<Popover.Root bind:open>
  <RailTip label={MENU.title} detail={found.length > 0 ? appsLine(found) : ''}>
    <Popover.Trigger bind:ref={trigger} class="more-trigger" aria-label={tip} data-testid="rail-agent-more">
      <Ellipsis size={16} />
      {#if found.length > 0}<span class="count" data-testid="agent-import-badge">{found.length}</span>{:else if hiddenAsks}<span class="ask-dot" data-testid="agent-more-dot"></span>{/if}
    </Popover.Trigger>
  </RailTip>
  <Popover.Portal>
    <Popover.Content bind:ref={content} class="agents-pop" side="right" align="end" sideOffset={8} collisionPadding={8} updatePositionStrategy="always" onEscapeKeydown={escape} onkeydown={arrows} style="max-height: min(60vh, {room}px)" data-testid="agent-menu-popover">
      {#key view}
        <div class="view" in:fly={{ x: slide * SLIDE_PX, duration: SLIDE_MS }}>
          {#if view === View.Import}
            <AgentImportList {found} {ignored} onback={back} onreview={(ref) => ((reviewing = ref), go(View.Review, 1))} onimport={add} onskip={ignore} {onrestore} />
          {:else if view === View.Review && item}
            <AgentImportReview {item} onback={back} onimport={() => add([item.ref])} onignore={() => ignore([item.ref])} />
          {:else}
            {#if searching}
              <AgentMenuSearch bind:value={query} />
            {/if}
            <div class="scroll">
              <ul class="list" data-testid="agent-menu-yours" onpointerleave={leave} onfocusout={leave} role="presentation">
                {#each rows as def, at (def.slug)}
                  {@const label = labelAt(at)}
                  <li animate:flip={{ duration: 220 }} onpointermove={() => settle(def.slug)}>
                    {#if label}<p class="group" data-testid="agent-menu-group">{label}</p>{/if}
                    <AgentMenuRow {def} asking={confirming === def.slug ? offAsk(def.slug, chats) : null} waiting={def.slug === needsReply} onopen={() => onopen(def)} ontoggle={(toggle) => pick(def, toggle)} onconfirm={() => change(def, AgentState.Off)} oncancel={() => (confirming = null)} />
                  </li>
                {/each}
              </ul>
            </div>
            {#if canImport}
              <button type="button" class="import-row" data-nav data-testid="agent-import-open" onclick={() => go(View.Import, 1)}>
                <span class="grow">{found.length > 0 ? importTitle(found) : MENU.ignored}</span>
                <span class="count-text" data-testid="agent-import-count">{found.length > 0 ? found.length : ignored.length}</span>
                <ChevronRight size={14} />
              </button>
            {/if}
          {/if}
        </div>
      {/key}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<style>
  :global(.more-trigger) {
    position: relative;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  :global(.more-trigger:hover),
  :global(.more-trigger[data-state='open']) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .count {
    position: absolute;
    top: -3px;
    right: -3px;
    min-width: 14px;
    height: 14px;
    padding: 0 3px;
    box-sizing: border-box;
    border-radius: 7px;
    background: var(--ui-accent);
    color: var(--ui-accent-text, #fff);
    font-size: 9px;
    line-height: 14px;
    text-align: center;
  }

  .ask-dot {
    position: absolute;
    top: 3px;
    right: 3px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ui-orange, #ff7a1a);
  }

  :global(.agents-pop) {
    z-index: 40;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    width: 380px;
    max-width: calc(100vw - 16px);
    padding: 4px;
    overflow: hidden;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px var(--ui-divider),
      0 12px 32px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    outline: none;
  }

  .view {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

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

  .group {
    margin: 0;
    padding: 8px 8px 2px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .import-row {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    height: 36px;
    margin-top: 4px;
    padding: 0 8px;
    border: 0;
    border-top: 1px solid var(--ui-divider);
    border-radius: 0 0 var(--ui-radius-sm) var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    text-align: left;
    cursor: pointer;
  }

  .import-row:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .import-row:focus-visible {
    outline: 1px solid var(--ui-accent);
  }

  .grow {
    flex: 1;
  }

  .count-text {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }
</style>
