<script lang="ts">
  import Hand from '@lucide/svelte/icons/hand';
  import PenTool from '@lucide/svelte/icons/pen-tool';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import MessageCircle from '@lucide/svelte/icons/message-circle';
  import Play from '@lucide/svelte/icons/play';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import type { Snippet } from 'svelte';
  import MenuRows from './MenuRows.svelte';
  import type { MenuGroup } from './menu-rows';
  import { Mode } from '../messages';

  const LANGUAGE_PAGE = 'language';

  type Props = { canUndo: boolean; canRedo: boolean; groups: MenuGroup[]; language: string | null; onundo: () => void; onredo: () => void; onpreview: () => void; oncomments: () => void; mode: Mode; onmode: (next: Mode) => void; open?: boolean; lead?: Snippet };

  let { canUndo, canRedo, groups, language, onundo, onredo, onpreview, oncomments, mode, onmode, open = $bindable(false), lead }: Props = $props();

  let shown = $state(false);
  let page = $state<string | null>(null);

  $effect(() => {
    open = shown;
  });

  function outside(event: PointerEvent) {
    const inside = (event.target as HTMLElement).closest('[data-testid=pill-menu], [data-testid=pill-more], [data-testid=pill-language]');
    !inside && (shown = false);
  }
</script>

<svelte:window onpointerdown={outside} onkeydown={(event) => event.key === 'Escape' && (shown = false)} />

<div class="pill" data-testid="action-pill">
  {#if lead}{@render lead()}{/if}
<<<<<<< HEAD
  {#if !lead}
    <button type="button" class="btn" class:on={mode === Mode.Navigate} aria-label="hand" aria-pressed={mode === Mode.Navigate} title="hand (H)" data-testid="pill-hand" onclick={() => onmode(Mode.Navigate)}><Hand size={16} /></button>
    <button type="button" class="btn" class:on={mode === Mode.Design} aria-label="edit" aria-pressed={mode === Mode.Design} title="edit (E)" data-testid="pill-edit" onclick={() => onmode(Mode.Design)}><PenTool size={16} /></button>
  {/if}
||||||| parent of a42216e78d (Show one undo pair, board controls, publish pages)
=======
  {#if !lead}
>>>>>>> a42216e78d (Show one undo pair, board controls, publish pages)
  <button type="button" class="btn" class:faint={!canUndo} aria-label="undo" title="undo" data-testid="pill-undo" onclick={onundo}><Undo2 size={16} /></button>
  <button type="button" class="btn" class:faint={!canRedo} aria-label="redo" title="redo" data-testid="pill-redo" onclick={onredo}><Redo2 size={16} /></button>
  <button type="button" class="btn" aria-label="preview" title="preview" data-testid="pill-preview" onclick={onpreview}><Play size={16} /></button>
  <button type="button" class="btn" aria-label="comments" title="comments" data-testid="pill-comments" onclick={oncomments}><MessageCircle size={16} /></button>
  {#if language}<button type="button" class="btn code" aria-label="language" title="language" data-testid="pill-language" onclick={() => ((page = LANGUAGE_PAGE), (shown = true))}>{language}</button>{/if}
  {/if}
  <button type="button" class="btn" aria-label="more" aria-expanded={shown} title="more" data-testid="pill-more" onclick={() => ((page = null), (shown = !shown))}><Ellipsis size={16} /></button>
  {#if shown}
    <div class="fmenu menu" role="menu" data-testid="pill-menu">
      <MenuRows {groups} bind:page onclose={() => (shown = false)} />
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
    padding: 4px;
    transform: translateX(-50%);
    border-radius: 22px;
    background: #0a0a0a;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.45);
  }

  .btn {
    display: grid;
    place-items: center;
    min-width: 34px;
    height: 34px;
    padding: 0;
    border: 0;
    border-radius: 17px;
    background: transparent;
    color: var(--ui-text);
    cursor: pointer;
  }

  .code {
    padding: 0 10px;
    font: inherit;
    font-size: 14px;
    text-transform: lowercase;
  }

  .btn:hover {
    background: var(--ui-input-hover);
  }

  .faint {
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
