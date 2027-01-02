<script lang="ts">
  import { bridge } from './desk-state.svelte';
  import { DeskAct, type SeatBox } from './project-menu';
  import { besideChats, opensOver } from './shell-hole';

  let { covered }: { covered: boolean } = $props();

  const LOOK_MS = 100;
  const FLOATING_CHAT = '[data-testid="chat-panel"][data-mode="overlay"]';
  let hole = $state<HTMLElement | null>(null);
  let box = $state.raw<SeatBox | null>(null);
  let over = $state(false);

  const roundedBox = (element: Element): SeatBox => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    const x = Math.round(left);
    const y = Math.round(top);

    return { x, y, w: Math.round(right) - x, h: Math.round(bottom) - y };
  };

  const measure = () => {
    const area = document.querySelector('.view-area');
    const next = area && besideChats(roundedBox(area), [...document.querySelectorAll(FLOATING_CHAT)].map(roundedBox));
    if (next && next.w > 0 && next.h > 0 && JSON.stringify(next) !== JSON.stringify(box)) {
      box = next;
    }
  };

  const look = () => {
    measure();
    over = covered && box !== null && hole !== null && opensOver(box, hole);
  };

  $effect(() => {
    const watcher = new ResizeObserver(measure);
    document.querySelectorAll('.view-area, [data-testid="chat-column"]').forEach((one) => watcher.observe(one));
    measure();

    return () => watcher.disconnect();
  });

  $effect(() => {
    if (!covered) {
      over = false;
      return;
    }
    const soon = () => requestAnimationFrame(look);
    const timer = setInterval(look, LOOK_MS);
    window.addEventListener('click', soon);
    window.addEventListener('keydown', soon);

    return () => {
      clearInterval(timer);
      window.removeEventListener('click', soon);
      window.removeEventListener('keydown', soon);
    };
  });

  $effect(() => {
    box && bridge?.act(DeskAct.SetRoom, JSON.stringify({ page: box, size: { w: window.innerWidth, h: window.innerHeight }, over }));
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
