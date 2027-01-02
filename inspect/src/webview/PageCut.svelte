<script lang="ts">
  import { bridge } from './desk-state.svelte';
  import { DeskAct, type ChatBox, type SeatCut } from './project-menu';
  import { chatAt, clearChats, cutBoxes, cutPath } from './shell-hole';

  let { cut }: { cut: SeatCut } = $props();

  const LOOK_MS = 100;
  let chats = $state.raw<ChatBox[]>([]);

  const fillsWindow = () => window.innerWidth >= cut.windowW;

  $effect(() => {
    const look = () => {
      const next = fillsWindow() ? [] : clearChats(cut.chats);
      if (JSON.stringify(next) !== JSON.stringify(chats)) {
        chats = next;
      }
    };
    look();
    const timer = setInterval(look, LOOK_MS);

    return () => clearInterval(timer);
  });

  $effect(() => {
    if (!chats.length) {
      return;
    }
    const root = document.documentElement;
    const boxes = cutBoxes(chats);
    root.dataset.cut = JSON.stringify(boxes);
    root.style.setProperty('--chat-cut', cutPath(boxes));
    const reach = (event: PointerEvent) => {
      event.buttons === 0 && chatAt(chats, event.clientX, event.clientY) && bridge?.act(DeskAct.ReachChat, '');
    };
    window.addEventListener('pointermove', reach, true);

    return () => {
      window.removeEventListener('pointermove', reach, true);
      delete root.dataset.cut;
      root.style.removeProperty('--chat-cut');
    };
  });
</script>

{#each chats as chat, at (at)}<div class="shade" style:left="{chat.x}px" style:top="{chat.y}px" style:width="{chat.w}px" style:height="{chat.h}px" style:border-radius="{chat.r}px"></div>{/each}

<style>
  .shade {
    position: fixed;
    z-index: 2147483000;
    box-shadow: 0 18px 60px rgb(0 0 0 / 0.5);
    pointer-events: none;
  }

  :global(html[data-cut]),
  :global(html[data-cut] body) {
    background: none !important;
  }

  :global(html[data-cut] body) {
    clip-path: var(--chat-cut);
  }
</style>
