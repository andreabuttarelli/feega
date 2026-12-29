<svelte:options css="injected" />

<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Popover } from 'bits-ui';
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import Smile from '@lucide/svelte/icons/smile';
  import type { FeegoLook } from '../../../packages/faces/src';
  import FacePicker from './FacePicker.svelte';
  import { FaceMenuPlace } from './face-menu-place';

  type Props = { look: FeegoLook; onchoose: (look: FeegoLook) => void; onroutines: () => void; children: Snippet; place?: FaceMenuPlace; label?: string };

  let { look, onchoose, onroutines, children, place = FaceMenuPlace.Side, label = 'Feego' }: Props = $props();

  let open = $state(false);
  let picking = $state(false);
  let menu = $state<HTMLElement | null>(null);

  function focusMenu(event: Event) {
    event.preventDefault();
    menu?.focus({ preventScroll: true });
  }
</script>

<Popover.Root bind:open onOpenChange={() => (picking = false)}>
  <Popover.Trigger class="feego-face-trigger" aria-label={label} data-testid="feego-face" {...place === FaceMenuPlace.Below ? { 'data-chat-agent': '' } : {}}>{@render children()}</Popover.Trigger>
  <Popover.Portal>
    <Popover.Content bind:ref={menu} tabindex={-1} onOpenAutoFocus={focusMenu} class="feego-face-menu fm-kit fmenu" side={place} align="center" sideOffset={8} collisionPadding={8} data-testid="feego-face-menu">
      {#if picking}
        <button type="button" class="fm-row" data-testid="face-back" onclick={() => (picking = false)}><ChevronLeft size={16} /><span class="fm-name">avatar</span></button>
        <FacePicker {look} {onchoose} />
      {:else}
        <button type="button" class="fm-row" data-testid="face-avatar" onclick={() => (picking = true)}><Smile size={16} /><span class="fm-name">avatar</span></button>
        <button type="button" class="fm-row" data-testid="face-routines" onclick={() => ((open = false), onroutines())}><CalendarClock size={16} /><span class="fm-name">routines</span></button>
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
    z-index: 90;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    width: var(--sh-menu-w);
    max-height: calc(100vh - 24px);
    overflow-y: auto;
    outline: none;
    padding: var(--sh-menu-pad);
    border-radius: var(--sh-r-menu);
    background: var(--sh-card);
    color: #f1efe9;
    box-shadow: var(--sh-shadow);
  }
</style>
