<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import { BarOp, type BarDo, type BarItem, type BarRow } from '../agents/top-bar';
  import { spilled } from './bar-fit';
  import MenuRows from './MenuRows.svelte';
  import { RowKind, type MenuGroup, type MenuRow } from './menu-rows';
  import { holdOpen } from './open-panels';
  import { editBar, topBar, undoBar } from './top-bar.svelte';
  import { iconOfName } from './view-icons';

  let { onrun, onnow }: { onrun: (does: BarDo) => void; onnow: (does: BarDo) => boolean | null } = $props();

  enum Open {
    Menu = 'menu',
    Rest = 'rest',
    Edit = 'edit'
  }

  const MENU_EDGE = 12;
  const MENU_GAP = 8;

  let row = $state<HTMLElement | null>(null);
  let menuEl = $state<HTMLElement | null>(null);
  let menuW = $state(0);
  let hidden = $state.raw<string[]>([]);
  let open = $state.raw<{ what: Open; id: string; x: number; y: number } | null>(null);
  let page = $state<string | null>(null);

  const items = $derived(topBar.items);
  const nameOf = (item: BarItem) => item.label ?? item.title ?? item.id;
  const iconOf = (name: string | undefined) => (name ? iconOfName(name) : undefined);

  function fit() {
    if (!row) {
      return;
    }
    const placed = [...row.querySelectorAll<HTMLElement>('[data-id]')].map((one) => ({ id: one.dataset.id!, top: one.offsetTop, left: one.offsetLeft, right: one.offsetLeft + one.offsetWidth }));
    const next = spilled(placed, row.clientWidth);
    next.join() !== hidden.join() && (hidden = next);
  }

  $effect(() => {
    void items;
    if (!row) {
      return;
    }
    const watch = new ResizeObserver(fit);
    watch.observe(row);

    return () => watch.disconnect();
  });

  const close = () => ((open = null), (page = null));

  $effect(() => {
    if (!open) {
      return;
    }

    return holdOpen({ close, back: () => (page !== null ? ((page = null), true) : false), inside: () => menuEl, ignore: () => [row?.parentElement ?? null] });
  });

  function toggle(event: MouseEvent, what: Open, id: string) {
    if (open?.what === what && open.id === id) {
      close();
      return;
    }
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    page = null;
    open = { what, id, x: box.left, y: box.bottom + MENU_GAP };
  }

  const press = (event: MouseEvent, item: BarItem) => (item.menu ? toggle(event, Open.Menu, item.id) : (close(), onrun(item)));

  function edit(event: MouseEvent, id: string) {
    event.preventDefault();
    page = null;
    open = { what: Open.Edit, id, x: event.clientX, y: event.clientY };
  }

  function menuRow(one: Exclude<BarRow, { separator: true }>, at: number): MenuRow {
    const base = { id: `bar-${at}`, label: one.label, icon: iconOf(one.icon) };
    const run = () => (close(), onrun(one));

    return one.checked === undefined ? { ...base, kind: RowKind.Action, run } : { ...base, kind: RowKind.Pick, on: onnow(one) ?? one.checked, run };
  }

  const groupsOf = (rows: BarRow[]): MenuGroup[] =>
    rows
      .reduce<MenuGroup[]>((groups, one, at) => ('separator' in one ? [...groups, []] : [...groups.slice(0, -1), [...groups[groups.length - 1], menuRow(one, at)]]), [[]])
      .filter((group) => group.length > 0);

  function restRow(item: BarItem): MenuRow {
    const base = { id: item.id, label: nameOf(item), icon: iconOf(item.icon) };

    return item.menu ? { ...base, kind: RowKind.Page, groups: groupsOf(item.menu) } : { ...base, kind: RowKind.Action, run: () => onrun(item) };
  }

  const action = (id: string, label: string, run: () => void): MenuRow => ({ id, label, kind: RowKind.Action, run });

  function editRows(id: string): MenuGroup[] {
    const at = items.findIndex((item) => item.id === id);
    const move = (before: string | undefined) => () => editBar({ op: BarOp.Move, id, before });
    const moves = [...(at > 0 ? [action('bar-left', 'move left', move(items[at - 1].id))] : []), ...(at < items.length - 1 ? [action('bar-right', 'move right', move(items[at + 2]?.id))] : [])];
    const last = [action('bar-remove', 'remove from the bar', () => editBar({ op: BarOp.Remove, id })), ...(topBar.before ? [action('bar-undo', 'undo what Feego changed', undoBar)] : [])];

    return [moves, last].filter((group) => group.length > 0);
  }

  const GROUPS: Record<Open, (id: string) => MenuGroup[]> = {
    [Open.Menu]: (id) => groupsOf(items.find((item) => item.id === id)?.menu ?? []),
    [Open.Rest]: () => [items.filter((item) => hidden.includes(item.id)).map(restRow)],
    [Open.Edit]: editRows
  };
</script>

<div class="added" data-testid="bar-items">
  <div class="row" bind:this={row}>
    {#each items as item (item.id)}
      {@const Icon = iconOf(item.icon)}
      <button type="button" class="item" class:round={!item.label && !item.menu} class:on={open?.id === item.id} data-id={item.id} data-testid="bar-item" title={item.title ?? item.label} aria-label={nameOf(item)} aria-haspopup={item.menu ? 'menu' : undefined} aria-expanded={item.menu ? open?.id === item.id : undefined} inert={hidden.includes(item.id)} onclick={(event) => press(event, item)} oncontextmenu={(event) => edit(event, item.id)}>
        {#if Icon}<Icon size={14} />{/if}{#if item.label}<span class="label">{item.label}</span>{/if}{#if item.menu}<ChevronDown size={12} />{/if}
      </button>
    {/each}
  </div>
  {#if hidden.length > 0}
    <button type="button" class="item round" aria-label="More buttons" title="More buttons" aria-haspopup="menu" aria-expanded={open?.what === Open.Rest} data-testid="bar-more" onclick={(event) => toggle(event, Open.Rest, '')}><Ellipsis size={16} /></button>
  {/if}
</div>
{#if open}
  <div class="fmenu floating" data-testid="bar-menu" bind:this={menuEl} bind:clientWidth={menuW} style="left:{Math.max(MENU_EDGE, Math.min(open.x, window.innerWidth - menuW - MENU_EDGE))}px;top:{open.y}px"><MenuRows groups={GROUPS[open.what](open.id)} onclose={close} bind:page /></div>
{/if}

<style>
  .added {
    display: flex;
    flex: 1 1 0;
    gap: 4px;
    min-width: 0;
    height: var(--sh-h32);
    -webkit-app-region: no-drag;
  }

  .row {
    position: relative;
    display: flex;
    flex: 1 1 0;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 4px;
    min-width: 0;
    overflow: hidden;
  }

  .item {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: var(--sh-h32);
    padding: 0 12px;
    border: 0;
    border-radius: 16px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t14);
    white-space: nowrap;
    cursor: pointer;
  }

  .item.round {
    width: var(--sh-h32);
    padding: 0;
  }

  .item:hover,
  .item.on {
    background: var(--sh-card);
    color: var(--ui-text);
  }

  .item[inert] {
    visibility: hidden;
  }

  .label {
    max-width: 160px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .fmenu.floating {
    position: fixed;
    z-index: 60;
    margin: 0;
    -webkit-app-region: no-drag;
  }
</style>
