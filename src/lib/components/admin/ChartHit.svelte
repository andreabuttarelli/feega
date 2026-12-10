<script lang="ts">
  import type { Snippet } from 'svelte';
  import { nearestIndex, placeTooltip, stepIndex } from './chart-hover';
  import type { Tip } from './chart-format';
  import ChartTooltip from './ChartTooltip.svelte';

  type Props = { xs: number[]; viewWidth: number; tip: (index: number) => Tip; label: string; measured?: number; children: Snippet<[number | null]> };

  let { xs, viewWidth, tip, label, measured = $bindable(0), children }: Props = $props();

  const TIP_TOP = 8;
  const MOUSE = 'mouse';
  const ESCAPE = 'Escape';

  let box: HTMLDivElement | undefined = $state();
  let active = $state<number | null>(null);
  let tipWidth = $state(0);

  const scale = $derived(measured && viewWidth ? measured / viewWidth : 1);
  const shown = $derived(active !== null && active < xs.length ? active : null);
  const spot = $derived(placeTooltip((xs[shown ?? 0] ?? 0) * scale, tipWidth, measured));

  function pick(event: PointerEvent) {
    if (!box) {
      return;
    }

    active = nearestIndex(xs, (event.clientX - box.getBoundingClientRect().left) / scale);
  }

  function leave(event: PointerEvent) {
    if (event.pointerType === MOUSE) {
      active = null;
    }
  }

  function press(event: KeyboardEvent) {
    if (event.key === ESCAPE) {
      active = null;

      return;
    }

    const next = stepIndex(active, event.key, xs.length);

    if (next !== active) {
      active = next;
      event.preventDefault();
    }
  }

  function outside(event: PointerEvent) {
    if (!box?.contains(event.target as Node)) {
      active = null;
    }
  }
</script>

<svelte:window onpointerdown={outside} />

<div
  class="plot"
  role="slider"
  tabindex="0"
  aria-valuemin={0}
  aria-valuemax={Math.max(0, xs.length - 1)}
  aria-valuenow={shown ?? 0}
  aria-label="{label}. Use the left and right arrow keys to read each point."
  bind:this={box}
  bind:clientWidth={measured}
  onpointermove={pick}
  onpointerdown={pick}
  onpointerleave={leave}
  onkeydown={press}
  onblur={() => (active = null)}
>
  {@render children(shown)}
  {#if xs.length}
    <ChartTooltip tip={tip(shown ?? 0)} left={spot.left} top={TIP_TOP} visible={shown !== null} bind:width={tipWidth} />
  {/if}
</div>
