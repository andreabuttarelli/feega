<script lang="ts">
  import { untrack } from 'svelte';
  import { bridge } from './desk-state.svelte';
  import { DeskAct, type ChatBox, type SeatBox } from './project-menu';
  import { chatAt, opensOver } from './shell-hole';

  let { covered, reached }: { covered: boolean; reached: boolean } = $props();

  const LOOK_MS = 100;
  const FLOATING_CHAT = '[data-testid="chat-panel"][data-mode="overlay"], .chat-shell.floating > .chat-column, [data-shrunk] > .float-actions';
  let hole = $state<HTMLElement | null>(null);
  let box = $state.raw<SeatBox | null>(null);
  let chats = $state.raw<ChatBox[]>([]);
  let over = $state(false);
  let chatsUp = $state(false);

  const roundedBox = (element: Element): SeatBox => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    const x = Math.round(left);
    const y = Math.round(top);

    return { x, y, w: Math.round(right) - x, h: Math.round(bottom) - y };
  };

  const chatBox = (element: Element): ChatBox => {
    const at = roundedBox(element);

    return { ...at, r: Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, at.w / 2, at.h / 2) };
  };

  const measure = () => {
    const area = document.querySelector('.view-area');
    const next = area && roundedBox(area);
    if (next && next.w > 0 && next.h > 0 && JSON.stringify(next) !== JSON.stringify(box)) {
      box = next;
    }
    const floating = [...document.querySelectorAll(FLOATING_CHAT)].map(chatBox);
    if (JSON.stringify(floating) !== JSON.stringify(chats)) {
      chats = floating;
    }
  };

  const look = () => {
    measure();
    over = covered && box !== null && hole !== null && opensOver(box, hole, chats);
  };

  $effect(() => {
    const watcher = new ResizeObserver(measure);
    document.querySelectorAll('.view-area, [data-testid="chat-column"]').forEach((one) => watcher.observe(one));
    untrack(measure);
    window.addEventListener('pointerdown', measure, true);
    window.addEventListener('keydown', measure, true);

    return () => {
      watcher.disconnect();
      window.removeEventListener('pointerdown', measure, true);
      window.removeEventListener('keydown', measure, true);
    };
  });

  $effect(() => {
    if (!covered) {
      over = false;
      chatsUp = false;
      return;
    }
    untrack(measure);
    chatsUp = untrack(() => chats.length > 0);
    const follow = (event: PointerEvent) => {
      if (event.buttons > 0) {
        requestAnimationFrame(measure);
        return;
      }
      const onPage = box !== null && chatAt([box], event.clientX, event.clientY) && !chatAt(chats, event.clientX, event.clientY);
      chatsUp = chats.length > 0 && !onPage;
    };
    const soon = () => requestAnimationFrame(look);
    const timer = setInterval(look, LOOK_MS);
    window.addEventListener('pointermove', follow, true);
    window.addEventListener('click', soon);
    window.addEventListener('keydown', soon);

    return () => {
      clearInterval(timer);
      window.removeEventListener('pointermove', follow, true);
      window.removeEventListener('click', soon);
      window.removeEventListener('keydown', soon);
    };
  });

  $effect(() => {
    if (reached) {
      chatsUp = true;
    }
  });

  $effect(() => {
    box && bridge?.act(DeskAct.SetRoom, JSON.stringify({ page: box, size: { w: window.innerWidth, h: window.innerHeight }, over: over || chatsUp, chats }));
  });
</script>

{#if covered && box}<div class="hole" data-testid="shell-hole" bind:this={hole} style:left="{box.x}px" style:top="{box.y}px" style:width="{box.w}px" style:height="{box.h}px"></div>{/if}

<style>
  .hole {
    position: fixed;
    z-index: -1;
    box-shadow: 0 0 0 200vmax var(--ui-bg);
  }
</style>
