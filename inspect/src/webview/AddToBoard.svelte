<script lang="ts">
  import type { Snippet } from 'svelte';
  import { MenuSide } from './board-capture';
  import { Landing, addToBoard, boardToast, boards, viewFresh, type NewView } from './boards-state.svelte';
  import { portal } from './portal';

  type Props = { capture: () => Promise<NewView | null> | NewView | null; label?: string; testid?: string; side?: MenuSide; trigger?: Snippet<[(event: MouseEvent) => void]> };

  let { capture, label = 'Add to board', testid = 'view-add-to-board', side = MenuSide.Below, trigger }: Props = $props();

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
    const view = await capture();
    boardToast.placed = view ? await addToBoard(boardId, viewFresh(view), Landing.Stay) : null;
  }
</script>

<svelte:window onpointerdown={(event) => at && !opener?.contains(event.target as Node) && !(event.target as Element).closest('[data-testid=view-add-menu]') && (at = null)} />

{#if trigger}
  {@render trigger(toggle)}
{:else}
  <button type="button" class="add" data-testid={testid} onclick={toggle}>{label}</button>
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
    all: unset;
    padding: 4px 8px;
    border-radius: var(--ui-radius-xs);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .add:hover {
    color: var(--ui-text);
    background: var(--ui-input-hover);
  }

  .menu {
    position: fixed;
    z-index: 1000;
    display: flex;
    flex-direction: column;
    min-width: 140px;
    padding: 4px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-float);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 4px 12px rgb(0 0 0 / 0.15);
  }

  .menu button {
    all: unset;
    padding: 4px 8px;
    border-radius: var(--ui-radius-xs);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    white-space: nowrap;
    cursor: pointer;
  }

  .menu button:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }
</style>
