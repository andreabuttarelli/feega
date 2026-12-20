<script lang="ts">
  import type { Snippet } from 'svelte';
  import { scopedTheme } from './scope-theme';

  let { children, pad = 0 }: { children: Snippet; pad?: number } = $props();

  const theme = scopedTheme();
</script>

<svelte:head>
  {@html `<style data-real-ui>${theme}</style>`}
</svelte:head>

<div class="rui" inert style:padding="{pad}px">{@render children()}</div>

<style>
  .rui {
    width: 100%;
    height: 100%;
    --topbar-control-h: 28px;
    box-sizing: border-box;
    overflow: hidden;
    border-radius: 10px;
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider);
  }
</style>
