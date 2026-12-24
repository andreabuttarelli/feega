<script lang="ts">
  import { onDestroy, type ComponentProps } from 'svelte';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import { EditOp, type ViewEdit } from '../host/data/view-edit-types';
  import type { Version } from '../host/data/dashboard-store';
  import { ToHost, ToView } from '../messages';
  import DashboardView from './DashboardView.svelte';
  import { fromHost, toHost } from './host';
  import MenuRows from './MenuRows.svelte';
  import { holdOpen } from './open-panels';
  import { viewMenuGroups } from './view-menu';

  type Props = Omit<ComponentProps<typeof DashboardView>, 'header' | 'cards'> & { base: string | null; onagent: (text: string) => void };

  let { result, onrefresh, base, onagent, ...rest }: Props = $props();

  const TOAST_MS = 8000;
  const REMOVED = 'Card removed';

  let menuOpen = $state(false);
  let page = $state<string | null>(null);
  let menuEl = $state<HTMLElement | null>(null);
  let buttonEl = $state<HTMLElement | null>(null);
  let renaming = $state(false);
  let name = $state('');
  let versions = $state<Version[] | null>(null);
  let toast = $state<{ text: string; undo?: () => void } | null>(null);
  let kept = $state<Record<string, unknown>>({});
  let timer: ReturnType<typeof setTimeout> | undefined;
  let alive = true;

  const savedState = $derived({ ...(result.cardState ?? {}), ...kept });

  function say(text: string, undo?: () => void) {
    clearTimeout(timer);
    toast = { text, undo };
    timer = setTimeout(() => (toast = null), TOAST_MS);
  }

  const send = (edit: ViewEdit) => toHost({ kind: ToHost.ViewEdit, id: result.id, edit });

  function edited(m: Extract<Parameters<Parameters<typeof fromHost>[0]>[0], { kind: ToView.ViewEdited }>) {
    if (!m.ok) {
      return say(m.problem ?? 'Could not change the view');
    }
    if (m.edit.op === EditOp.Remove && m.removed) {
      const card = m.removed;
      const at = m.edit.at;

      return say(REMOVED, () => (send({ op: EditOp.Add, card, at }), (toast = null)));
    }
  }

  fromHost((m) => {
    if (!alive || !('id' in m) || m.id !== result.id) {
      return;
    }
    m.kind === ToView.ViewEdited && edited(m);
    m.kind === ToView.ViewVersionList && (versions = m.versions);
  });

  onDestroy(() => {
    alive = false;
    clearTimeout(timer);
  });

  $effect(() => {
    if (!menuOpen) {
      return;
    }

    return holdOpen({ close: closeMenu, back: () => (page === null ? false : ((page = null), true)), inside: () => menuEl, ignore: () => [buttonEl] });
  });

  function closeMenu() {
    menuOpen = false;
    page = null;
  }

  function openMenu() {
    versions = null;
    toHost({ kind: ToHost.ViewVersions, id: result.id });
    menuOpen = true;
  }

  function startRename() {
    name = result.title;
    renaming = true;
    closeMenu();
  }

  function finishRename(save: boolean) {
    renaming = false;
    save && name.trim() && name.trim() !== result.title && send({ op: EditOp.Rename, title: name });
  }

  const groups = $derived(
    viewMenuGroups({
      icon: result.icon ?? 'chart',
      versions,
      onrename: startRename,
      onicon: (icon) => send({ op: EditOp.Icon, icon }),
      onadd: () => (closeMenu(), onagent(`Add a card to the view "${result.title}" that shows: `)),
      onrevert: (version) => toHost({ kind: ToHost.ViewRevert, id: result.id, version }),
      onremove: () => (closeMenu(), toHost({ kind: ToHost.ViewRemove, id: result.id }))
    })
  );

  const cards = $derived({
    base,
    state: savedState,
    onedit: send,
    onchange: (index: number) => {
      const card = result.blocks[index];
      onagent(`About the card "${card?.title || card?.kind}" (card ${index + 1}) of the view "${result.title}": change this: `);
    },
    onstate: (key: string, value: unknown) => ((kept = { ...kept, [key]: value }), toHost({ kind: ToHost.ViewState, id: result.id, key, value })),
    onask: onagent
  });
</script>

{#snippet header()}
  <header class="tab-head" data-testid="view-head">
    {#if renaming}
      <!-- svelte-ignore a11y_autofocus -->
      <input class="rename" bind:value={name} autofocus data-testid="view-rename" onkeydown={(event) => (event.key === 'Enter' ? finishRename(true) : event.key === 'Escape' && finishRename(false))} onblur={() => finishRename(true)} />
    {:else}
      <h2 data-testid="dashboard-title" ondblclick={startRename}>{result.title}</h2>
    {/if}
    <button type="button" class="head-btn" title="Refresh" aria-label="Refresh" data-testid="dashboard-refresh" onclick={onrefresh}><RefreshCw size={14} /></button>
    <button type="button" class="head-btn" title="More" aria-label="More" aria-expanded={menuOpen} data-testid="view-more" bind:this={buttonEl} onclick={() => (menuOpen ? closeMenu() : openMenu())}><Ellipsis size={16} /></button>
    {#if menuOpen}
      <div class="fmenu menu" role="menu" data-testid="view-menu" bind:this={menuEl}>
        <MenuRows {groups} bind:page onclose={closeMenu} />
      </div>
    {/if}
  </header>
{/snippet}

<div class="host" data-testid="view-tab">
  <DashboardView {result} {onrefresh} {...rest} {header} {cards} />
  {#if toast}
    <div class="toast" role="status" data-testid="view-toast">
      <span>{toast.text}</span>
      {#if toast.undo}<button type="button" data-testid="view-undo" onclick={toast.undo}>Undo</button>{/if}
    </div>
  {/if}
</div>

<style>
  .host {
    position: relative;
    height: 100%;
    min-height: 0;
  }

  .tab-head {
    position: relative;
    display: flex;
    align-items: center;
    gap: 4px;
  }

  :global(.split-pane) .tab-head {
    padding-right: 40px;
  }

  h2 {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--sh-t18, 18px);
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .rename {
    flex: 1;
    min-width: 0;
    height: var(--sh-h32, 32px);
    padding: 0 var(--sh-row-pad, 10px);
    border: 0;
    border-radius: var(--sh-r-row, 8px);
    background: var(--sh-hover, #262626);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t18, 18px);
    font-weight: 600;
    outline: none;
  }

  .head-btn {
    display: grid;
    place-items: center;
    width: var(--sh-h28, 28px);
    height: var(--sh-h28, 28px);
    padding: 0;
    border: 0;
    border-radius: var(--sh-r-row, 8px);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .head-btn:hover {
    background: var(--sh-hover, #262626);
    color: var(--ui-text);
  }

  .menu {
    position: absolute;
    top: 100%;
    right: 0;
    z-index: 30;
  }

  .toast {
    position: absolute;
    bottom: 16px;
    left: 50%;
    z-index: 40;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 8px 8px 14px;
    transform: translateX(-50%);
    border-radius: var(--sh-r-menu, 14px);
    background: var(--sh-raised, #2a2a2a);
    color: var(--ui-text);
    font-size: var(--sh-t13, 13px);
    box-shadow: var(--sh-shadow, 0 20px 60px rgb(0 0 0 / 0.5));
  }

  .toast button {
    height: var(--sh-h28, 28px);
    padding: 0 12px;
    border: 0;
    border-radius: var(--sh-r-row, 8px);
    background: var(--sh-warm, #ff5100);
    color: #fff;
    font: inherit;
    cursor: pointer;
  }
</style>
