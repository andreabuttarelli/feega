<script lang="ts">
  import type { Snippet } from 'svelte';
  import PixelFeego from './PixelFeego.svelte';

  const FEEGO_PX = 120;

  let { line, testid, action, onaction, children }: { line: string; testid?: string; action?: string; onaction?: () => void; children?: Snippet } = $props();
</script>

<div class="empty" data-testid={testid}>
  <PixelFeego width={FEEGO_PX} />
  <p>{line}</p>
  {#if action}<button type="button" onclick={onaction}>{action}</button>{/if}
  {@render children?.()}
</div>

<style>
  .empty {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--sh-gap);
    height: 100%;
    color: var(--ui-text-2);
    font-size: 18px;
    text-align: center;
  }

  p {
    max-width: 340px;
    margin: 0;
  }

  button {
    height: 40px;
    margin-top: var(--sh-gap);
    padding: 0 18px;
    border: 0;
    border-radius: 20px;
    background: var(--sh-warm);
    color: #fff;
    font: inherit;
    font-size: 15px;
    cursor: pointer;
  }
</style>
