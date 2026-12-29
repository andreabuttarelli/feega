<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import Hand from '@lucide/svelte/icons/hand';
  import PenTool from '@lucide/svelte/icons/pen-tool';
  import type { Snippet } from 'svelte';
  import { Mode } from '../messages';
  import { headerLineOf, type SaveLine } from './phone';

  type Props = { name: string; line: SaveLine; mode: Mode; share: Snippet; onleave: () => void; onname: () => void; onmode: (mode: Mode) => void };

  let { name, line, mode, share, onleave, onname, onmode }: Props = $props();

  const editing = $derived(mode === Mode.Design);
  const failure = $derived(headerLineOf(line));
</script>

<header class="top" data-testid="phone-top">
  <button type="button" class="round" aria-label="Back to your projects" data-testid="phone-leave" onclick={onleave}><ChevronLeft size={24} /></button>
  <button type="button" class="name" aria-label="Your project" data-testid="phone-name" onclick={onname}>
    <b>{name}<ChevronDown size={14} /></b>
    {#if failure}<small class="failed" data-testid="phone-saved">{failure}</small>{/if}
  </button>
  <button type="button" class="round" class:on={editing} role="switch" aria-checked={editing} aria-label={editing ? 'Editing. Tap to use the page' : 'Using. Tap to edit the page'} data-testid="phone-mode" onclick={() => onmode(editing ? Mode.Navigate : Mode.Design)}>
    {#if editing}<PenTool size={20} />{:else}<Hand size={20} />{/if}
  </button>
  {@render share()}
</header>

<style>
  .top {
    position: fixed;
    --notch: max(0px, env(safe-area-inset-top) - var(--cloud-bar, 0px));
    top: var(--cloud-bar, 0px);
    right: 0;
    left: 0;
    z-index: 30;
    display: flex;
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    height: calc(52px + var(--notch));
    padding: var(--notch) calc(10px + env(safe-area-inset-right)) 0 calc(10px + env(safe-area-inset-left));
    background: var(--ui-panel);
    color: var(--ui-text);
  }

  .round {
    display: grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text);
  }

  .round.on {
    background: var(--phone-pick);
    color: #fff;
  }

  .name {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    min-width: 0;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    line-height: 1.15;
  }

  b {
    display: flex;
    align-items: center;
    gap: 5px;
    max-width: 100%;
    font-size: 17px;
    font-weight: 500;
    letter-spacing: -0.02em;
  }

  b :global(svg) {
    flex: none;
    color: var(--ui-text-2);
  }

  small {
    margin-top: 2px;
    color: var(--ui-text-2);
    font-size: 12.5px;
  }

  small.failed {
    color: var(--phone-pick);
  }
</style>
