<script lang="ts">
  import type { Snippet } from 'svelte';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import { MENU } from './agent-menu';

  type Props = { title: string; onback: () => void; children?: Snippet };

  let { title, onback, children }: Props = $props();
</script>

<header class="head">
  <button type="button" class="back" aria-label={MENU.back} data-testid="agent-menu-back" onclick={onback}><ArrowLeft size={14} /></button>
  <h3>{title}</h3>
  {@render children?.()}
</header>

<style>
  .head {
    display: flex;
    flex: none;
    align-items: center;
    gap: 4px;
    height: 32px;
    padding: 0 4px 0 0;
  }

  .back {
    display: grid;
    flex: none;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .back:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .back:focus-visible {
    outline: 1px solid var(--ui-accent);
  }

  h3 {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    font-size: var(--ui-text-sm);
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
