<script lang="ts" module>
  import { Landing, addToBoard, boardToast, viewFresh, type Fresh, type NewView } from './boards-state.svelte';

  export async function putView(capture: () => Promise<NewView | null> | NewView | null, boardId: string | null) {
    const view = await capture();
    boardToast.placed = view ? await addToBoard(boardId, viewFresh(view), Landing.Stay) : null;
  }

  export async function putFresh(make: () => Fresh, boardId: string | null) {
    boardToast.placed = await addToBoard(boardId, make(), Landing.Stay);
  }
</script>

<script lang="ts">
  import ClipboardPlus from '@lucide/svelte/icons/clipboard-plus';
  import type { Snippet } from 'svelte';
  import { MenuSide } from './board-capture';
  import { boards } from './boards-state.svelte';
  import { portal } from './portal';

  type Made = { capture: () => Promise<NewView | null> | NewView | null; make?: never } | { make: () => Fresh; capture?: never };

  type Props = Made & { label?: string; testid?: string; side?: MenuSide; trigger?: Snippet<[(event: MouseEvent) => void]> };

  let { capture, make, label = 'Add to board', testid = 'view-add-to-board', side = MenuSide.Below, trigger }: Props = $props();

  const MENU_GAP_PX = 4;

  let at = $state<{ right: number; top: number; bottom: number } | null>(null);

  let opener: HTMLElement | null = null;

  function toggle(event: MouseEvent) {
    opener = event.currentTarget as HTMLElement;
    const box = opener.getBoundingClientRect();
    at = at ? null : { right: window.innerWidth - box.right, top: box.bottom + MENU_GAP_PX, bottom: window.innerHeight - box.top + MENU_GAP_PX };
  }

  async function put(boardId: string | null) {
    at = null;
    await (make ? putFresh(make, boardId) : putView(capture, boardId));
  }
</script>

<svelte:window onpointerdown={(event) => at && !opener?.contains(event.target as Node) && !(event.target as Element).closest('[data-testid=view-add-menu]') && (at = null)} />

{#if trigger}
  {@render trigger(toggle)}
{:else}
  <button type="button" class="add" title={label} aria-label={label} aria-haspopup="menu" aria-expanded={at !== null} data-testid={testid} onclick={toggle}><ClipboardPlus size={14} /></button>
{/if}
{#if at}
  <span class="menu" use:portal role="menu" data-testid="view-add-menu" style={`right:${at.right}px;${side === MenuSide.Above ? `bottom:${at.bottom}px` : `top:${at.top}px`}`}>
    {#each boards.list as one (one.id)}
      <button type="button" role="menuitem" onclick={() => void put(one.id)}>{one.title}</button>
    {/each}
    <button type="button" role="menuitem" data-testid="view-add-new" onclick={() => void put(null)}>New board</button>
  </span>
{/if}

<style>
  .add {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--topbar-control-h, 28px);
    height: var(--topbar-control-h, 28px);
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    cursor: pointer;
  }

  .add:hover {
    background: var(--ui-input-hover);
  }

  .menu {
    position: fixed;
    z-index: 1000;
    display: flex;
    flex-direction: column;
    min-width: 160px;
    padding: 4px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-float);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 4px 12px rgb(0 0 0 / 0.15);
  }

  .menu button {
    all: unset;
    padding: 6px 10px;
    border-radius: var(--ui-radius-sm);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    white-space: nowrap;
    cursor: pointer;
  }

  .menu button:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }
</style>
