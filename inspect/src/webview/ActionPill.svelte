<script lang="ts">
  import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
  import Hand from '@lucide/svelte/icons/hand';
  import ListTree from '@lucide/svelte/icons/list-tree';
  import Plus from '@lucide/svelte/icons/plus';
  import { add, showAdd, strip, toggleStrip } from './layers-strip.svelte';
  import PenTool from '@lucide/svelte/icons/pen-tool';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import MessageCircle from '@lucide/svelte/icons/message-circle';
  import Play from '@lucide/svelte/icons/play';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import type { Component, Snippet } from 'svelte';
  import MenuRows from './MenuRows.svelte';
  import type { MenuGroup } from './menu-rows';
  import { holdOpen } from './open-panels';
  import { pillPlace } from './chat-float';
  import { Piece } from './shell-plan';
  import type { Rect } from './window-geometry';
  import { Mode } from '../messages';

  const LANGUAGE_PAGE = 'language';

  type Props = { pieces: Piece[]; canUndo: boolean; canRedo: boolean; groups: MenuGroup[]; language: string | null; onundo: () => void; onredo: () => void; onpreview: () => void; oncomments: () => void; mode: Mode; onmode: (next: Mode) => void; open?: boolean; lead?: Snippet; unread?: string; chat?: Rect | null };

  let { pieces, canUndo, canRedo, groups, language, onundo, onredo, onpreview, oncomments, mode, onmode, open = $bindable(false), lead, unread = '', chat = null }: Props = $props();

  type Tool = { icon: Component<{ size?: number }>; label: string; title: string; testid: string; run: () => void; on?: () => boolean; faint?: () => boolean };

  const TOOLS: Partial<Record<Piece, Tool>> = {
    [Piece.Hand]: { icon: Hand, label: 'hand', title: 'hand (H)', testid: 'pill-hand', run: () => onmode(Mode.Navigate), on: () => mode === Mode.Navigate },
    [Piece.Edit]: { icon: PenTool, label: 'edit', title: 'edit (E)', testid: 'pill-edit', run: () => onmode(Mode.Design), on: () => mode === Mode.Design },
    [Piece.Interact]: { icon: MousePointerClick, label: 'interact', title: 'interact (I)', testid: 'pill-interact', run: () => onmode(Mode.Interact), on: () => mode === Mode.Interact },
    [Piece.Outline]: { icon: ListTree, label: 'layers', title: 'layers (⇧⌘\\)', testid: 'pill-layers', run: toggleStrip, on: () => strip.open },
    [Piece.Insert]: { icon: Plus, label: 'insert', title: 'insert', testid: 'pill-insert', run: () => showAdd(!add.open), on: () => add.open },
    [Piece.Undo]: { icon: Undo2, label: 'undo', title: 'undo', testid: 'pill-undo', run: () => onundo(), faint: () => !canUndo },
    [Piece.Redo]: { icon: Redo2, label: 'redo', title: 'redo', testid: 'pill-redo', run: () => onredo(), faint: () => !canRedo },
    [Piece.Play]: { icon: Play, label: 'play', title: 'play', testid: 'pill-preview', run: () => onpreview() },
    [Piece.Comments]: { icon: MessageCircle, label: 'comments', title: 'comments', testid: 'pill-comments', run: () => oncomments() }
  };

  const BOARD_PIECES = [Piece.Outline, Piece.More];

  const shown = $derived(lead ? pieces.filter((id) => BOARD_PIECES.includes(id)) : pieces);

  let page = $state<string | null>(null);
  let direct = $state(false);
  let menuEl = $state<HTMLElement | null>(null);
  let pillEl = $state<HTMLElement | null>(null);

  let place = $state.raw<{ x: number; w: number } | null>(null);

  $effect(() => {
    const around = pillEl?.offsetParent;
    if (!around || !pillEl || !chat) {
      place = null;
      return;
    }
    const pill = pillEl;
    const fit = () => {
      const { x, y, width, height } = around.getBoundingClientRect();
      place = pillPlace({ x, y, w: width, h: height }, chat, pill.scrollWidth);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(around);

    return () => watch.disconnect();
  });

  function openAt(next: string | null) {
    page = next;
    direct = next !== null;
    open = true;
  }

  function close() {
    open = false;
  }

  function back(): boolean {
    if (page === null || direct) {
      return false;
    }
    page = null;

    return true;
  }

  $effect(() => {
    if (!open) {
      return;
    }

    return holdOpen({ close, back, inside: () => menuEl, ignore: () => [pillEl] });
  });
</script>

<div class="pill" data-testid="action-pill" style:left={place && `${place.x}px`} style:max-width={place && `${place.w}px`} bind:this={pillEl}>
  {#if lead}{@render lead()}{/if}
  {#each shown as id (id)}
    {@const tool = TOOLS[id]}
    {#if tool}
      {@const Icon = tool.icon}
      <button type="button" class="btn" class:on={tool.on?.()} disabled={tool.faint?.()} aria-label={tool.label} aria-pressed={tool.on?.()} title={tool.title} data-testid={tool.testid} onclick={() => (close(), tool.run())}><Icon size={16} />{#if id === Piece.Comments && unread}<span class="badge" data-testid="pill-unread">{unread}</span>{/if}</button>
    {:else if id === Piece.Language && language}
      <button type="button" class="btn code" aria-label="language" title="language" data-testid="pill-language" onclick={() => (open && direct ? close() : openAt(LANGUAGE_PAGE))}>{language}</button>
    {:else if id === Piece.More}
      <button type="button" class="btn" aria-label="more" aria-expanded={open} title="more" data-testid="pill-more" onclick={() => (open ? close() : openAt(null))}><Ellipsis size={16} /></button>
    {/if}
  {/each}
  {#if open}
    <div class="fmenu menu" role="menu" data-testid="pill-menu" bind:this={menuEl}>
      <MenuRows {groups} bind:page onclose={close} onchosen={close} />
    </div>
  {/if}
</div>

<style>
  .pill {
    position: absolute;
    bottom: 18px;
    left: 50%;
    z-index: 100;
    display: flex;
    align-items: center;
    gap: 2px;
    width: max-content;
    max-width: calc(100% - 2 * var(--sh-gap, 8px));
    padding: 4px;
    transform: translateX(-50%);
    border-radius: 999px;
    background: #0a0a0a;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.45);
  }

  .btn {
    position: relative;
    display: grid;
    place-items: center;
    flex: 0 1 auto;
    width: var(--sh-h34);
    min-width: 16px;
    height: var(--sh-h34);
    padding: 0;
    border: 0;
    border-radius: 17px;
    background: transparent;
    color: var(--ui-text);
    cursor: pointer;
  }

  .badge {
    position: absolute;
    top: 0;
    right: 0;
    min-width: 14px;
    padding: 0 3px;
    border-radius: 7px;
    background: var(--sh-warm);
    color: #fff;
    font-size: 10px;
    line-height: 14px;
  }

  .code {
    flex: none;
    width: auto;
    padding: 0 10px;
    font: inherit;
    font-size: var(--sh-t14);
    text-transform: lowercase;
  }

  .btn:hover {
    background: var(--ui-input-hover);
  }

  .btn:disabled {
    cursor: default;
    opacity: 0.35;
  }

  .menu {
    position: absolute;
    right: 0;
    bottom: calc(100% + 10px);
    margin: 0;
  }

  .btn.on {
    background: var(--ui-accent);
    color: #fff;
  }
</style>
