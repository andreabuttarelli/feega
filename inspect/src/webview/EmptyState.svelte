<script lang="ts">
  import type { Snippet } from 'svelte';
  import PixelFeego from './PixelFeego.svelte';

  const FEEGO_PX = 120;

  let { line, testid, action, onaction, face, children }: { face?: Snippet; line: string; testid?: string; action?: string; onaction?: () => void; children?: Snippet } = $props();
</script>

<div class="empty" data-testid={testid}>
  {#if face}{@render face()}{:else}<PixelFeego width={FEEGO_PX} />{/if}
  <p>{line}</p>
  {#if action}<button type="button" data-testid="empty-action" onclick={onaction}>{action}</button>{/if}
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
    font-size: var(--sh-t18);
    text-align: center;
  }

  p {
    max-width: 340px;
    margin: 0;
  }

  button {
    height: var(--sh-h40);
    margin-top: var(--sh-gap);
    padding: 0 18px;
    border: 0;
    border-radius: 20px;
    background: var(--sh-warm);
    color: #fff;
    font: inherit;
    font-size: var(--sh-t15);
    cursor: pointer;
  }
</style>
