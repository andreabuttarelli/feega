<script lang="ts">
  import type { Snippet } from 'svelte';
  import { _ } from 'svelte-i18n';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import { boardsPathOf } from '$lib/projects/paths';

  type Props = { project: string; open: string | null; onopen?: (href: string) => void; children: Snippet };

  let { project, open, onopen, children }: Props = $props();

  function go(e: MouseEvent) {
    if (!onopen || !open || e.metaKey || e.ctrlKey) {
      return;
    }
    e.preventDefault();
    onopen(open);
  }
</script>

<header>
  <a class="back" href={boardsPathOf(project)} aria-label={$_('app.boards.allBoards')} data-testid="boards-back"><ArrowLeft size={20} /></a>
  {@render children()}
  {#if open}
    <a class="open" href={open} data-sveltekit-reload data-testid="board-edit" onclick={go}>{$_('app.boards.edit')}</a>
  {/if}
</header>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: max(10px, env(safe-area-inset-top)) 14px 10px;
  }

  .back {
    display: grid;
    flex: none;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 999px;
    background: #1f1f1f;
    color: #fff;
  }

  .open {
    display: inline-flex;
    flex: none;
    align-items: center;
    min-height: 44px;
    padding: 0 22px;
    border-radius: 999px;
    background: var(--sx-accent, #ff5100);
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
  }

  @media (max-width: 767.98px) {
    .open {
      padding: 0 16px;
      font-size: 14px;
    }
  }
</style>
