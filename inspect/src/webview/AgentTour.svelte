<script lang="ts">
  import { onMount } from 'svelte';
  import { TASKS } from './onboarding-tasks';

  type Props = { ondismiss: () => void };

  type Tip = { slug: string; text: string; top: number; left: number };

  const GAP_PX = 10;
  const DISMISS_MS = 14000;

  let { ondismiss }: Props = $props();

  let tips = $state<Tip[]>([]);

  function place(): Tip[] {
    return TASKS.flatMap(({ slug, tip }) => {
      const anchor = document.querySelector<HTMLElement>(`[data-testid="rail-agent"][data-slug="${slug}"]`);
      if (!anchor) {
        return [];
      }
      const box = anchor.getBoundingClientRect();

      return [{ slug, text: tip, top: box.top + box.height / 2, left: box.right + GAP_PX }];
    });
  }

  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      ondismiss();
    }
  }

  onMount(() => {
    tips = place();
    const timer = setTimeout(ondismiss, DISMISS_MS);

    return () => clearTimeout(timer);
  });
</script>

<svelte:window onkeydown={key} onresize={() => (tips = place())} />

<div class="tour" role="presentation" data-testid="tour" onclick={ondismiss}>
  {#each tips as tip (tip.slug)}
    <div class="tip" data-testid="tour-tip" data-slug={tip.slug} style={`top: ${tip.top}px; left: ${tip.left}px`}>{tip.text}</div>
  {/each}
</div>

<style>
  .tour {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: rgb(0 0 0 / 28%);
  }

  .tip {
    position: absolute;
    width: max-content;
    max-width: 360px;
    padding: 6px 10px;
    transform: translateY(-50%);
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    border: 1px solid var(--ui-border, rgba(255, 255, 255, 0.14));
    color: var(--ui-text);
    font-size: 12px;
    line-height: 1.4;
    pointer-events: none;
  }
</style>
