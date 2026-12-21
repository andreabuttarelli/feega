<script lang="ts">
  import DataEmpty from './DataEmpty.svelte';
  import { EMPTY_HINT, EMPTY_LINE } from './data-mode';

  let { empty, onagent }: { empty: boolean; onagent: (prompt: string) => void } = $props();
</script>

{#if empty}
  <DataEmpty {onagent} />
{:else}
  <div class="home" data-testid="data-home">
    <p class="line">{EMPTY_LINE}</p>
    <p class="hint" data-testid="data-home-hint">{EMPTY_HINT}</p>
  </div>
{/if}

<style>
  .home {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 100%;
    padding: 24px;
    text-align: center;
  }

  p {
    margin: 0;
  }

  .line {
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .hint {
    max-width: 360px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
    line-height: 1.5;
  }
</style>
