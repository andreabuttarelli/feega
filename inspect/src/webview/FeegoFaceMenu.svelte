<svelte:options css="injected" />

<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Popover } from 'bits-ui';
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import Smile from '@lucide/svelte/icons/smile';
  import type { FeegoLook } from '../../../packages/faces/src';
  import FacePicker from './FacePicker.svelte';

  type Props = { look: FeegoLook; onchoose: (look: FeegoLook) => void; onroutines: () => void; children: Snippet };

  let { look, onchoose, onroutines, children }: Props = $props();

  let open = $state(false);
  let picking = $state(false);
</script>

<Popover.Root bind:open onOpenChange={() => (picking = false)}>
  <Popover.Trigger class="feego-face-trigger" aria-label="Feego" data-testid="feego-face">{@render children()}</Popover.Trigger>
  <Popover.Portal>
    <Popover.Content class="feego-face-menu" side="right" align="center" sideOffset={10} collisionPadding={8} data-testid="feego-face-menu">
      {#if picking}
        <button type="button" class="feego-face-row" data-testid="face-back" onclick={() => (picking = false)}><ChevronLeft size={14} />Avatar</button>
        <FacePicker {look} {onchoose} />
      {:else}
        <button type="button" class="feego-face-row" data-testid="face-avatar" onclick={() => (picking = true)}><Smile size={14} />Avatar</button>
        <button type="button" class="feego-face-row" data-testid="face-routines" onclick={() => ((open = false), onroutines())}><CalendarClock size={14} />Routines</button>
      {/if}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<style>
  :global(.feego-face-trigger) {
    display: inline-grid;
    place-items: center;
    flex: none;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: none;
    cursor: pointer;
  }

  :global(.feego-face-menu) {
    z-index: 60;
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 160px;
    max-height: calc(100vh - 24px);
    overflow-y: auto;
    padding: 8px;
    border: 1px solid var(--ui-border);
    border-radius: 12px;
    background: var(--ui-panel);
    color: var(--ui-text);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.45);
  }

  .feego-face-row {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 28px;
    flex: none;
    padding: 0 8px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 13px;
    text-align: left;
    cursor: pointer;
  }

  .feego-face-row:hover {
    background: var(--ui-hover);
  }
</style>
