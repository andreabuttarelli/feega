<script lang="ts">
  import type { Snippet } from 'svelte';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import Layers from '@lucide/svelte/icons/layers';

  type Props = { open: boolean; ontoggle: () => void; children: Snippet };

  let { open, ontoggle, children }: Props = $props();
</script>

{#if open}
  <aside class="strip" aria-label="layers" data-testid="layers-strip">
    <header>
      <Layers size={16} />
      <span>layers</span>
      <button type="button" aria-label="fold the layers" title="fold the layers" data-testid="layers-fold" onclick={ontoggle}><ChevronLeft size={16} /></button>
    </header>
    <div class="body">{@render children()}</div>
  </aside>
{:else}
  <button type="button" class="handle" aria-label="show the layers" title="show the layers" data-testid="layers-unfold" onclick={ontoggle}><Layers size={18} /></button>
{/if}

<style>
  .strip {
    display: flex;
    flex-direction: column;
    width: 232px;
    min-height: 0;
    overflow: hidden;
    border-radius: 22px;
    background: var(--ui-panel);
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.45);
    pointer-events: auto;
  }

  header {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    height: var(--sh-h48);
    padding: 0 8px 0 16px;
    color: var(--ui-text-2);
    font-size: var(--sh-t14);
  }

  header span {
    flex: 1;
  }

  button {
    display: grid;
    place-items: center;
    border: 0;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  header button {
    width: var(--sh-h32);
    height: var(--sh-h32);
    border-radius: 16px;
    background: none;
  }

  header button:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .body {
    flex: 1;
    min-height: 0;
    padding: 0 6px 10px;
    overflow: auto;
  }

  .handle {
    width: var(--sh-h44);
    height: var(--sh-h44);
    border-radius: 22px;
    background: var(--ui-panel);
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.4);
    pointer-events: auto;
  }

  .handle:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }
</style>
