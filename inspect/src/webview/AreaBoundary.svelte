<script lang="ts">
  import type { Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();

  const told = (error: unknown) =>
    setTimeout(() => {
      throw error;
    });
</script>

<svelte:boundary onerror={told}>
  {@render children()}
  {#snippet failed(_error, reset)}
    <div class="stopped" role="alert" data-testid="area-stopped">
      <p>This part stopped working. Your saved edits are in your files.</p>
      <button type="button" onclick={reset}>Reload this part</button>
    </div>
  {/snippet}
</svelte:boundary>

<style>
  .stopped {
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 12px;
    box-sizing: border-box;
    width: 100%;
    min-height: 120px;
    height: 100%;
    padding: 16px 12px;
    color: color-mix(in srgb, var(--ui-text) 60%, transparent);
    font-size: var(--ui-text-md);
    text-align: center;
  }

  p {
    max-width: 260px;
    margin: 0;
  }

  button {
    padding: 6px 12px;
    border: 0;
    border-radius: 6px;
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    cursor: pointer;
  }
</style>
