<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import { inVscode } from './host';
  import { Frame, type Screen } from './screen.svelte';

  let { screen, frame, props }: { screen: Screen; frame: Frame; props: Record<string, any> } = $props();

  const SLOW_MS = 300;
  const FAILED = 'This screen did not load.';
  const VSCODE_HINT = 'If it keeps failing, close the Feega panel and open it again.';
  const RELOAD_HINT = 'If it keeps failing, Feega was updated or the connection is lost. Reload it.';

  let slow = $state(false);
  const close = () => (props.onclose ?? props.ondone)?.();

  untrack(() => void (screen.view || screen.open()));

  onMount(() => {
    const timer = setTimeout(() => (slow = true), SLOW_MS);

    return () => clearTimeout(timer);
  });
</script>

{#snippet state()}
  <div class="state" data-testid="screen-state">
    {#if screen.failed}
      <div role="alert">
        <p>{FAILED}</p>
        <p class="hint">{inVscode ? VSCODE_HINT : RELOAD_HINT}</p>
      </div>
      <div class="actions">
        <button type="button" data-testid="screen-retry" onclick={() => screen.open()}>Try again</button>
        {#if !inVscode}<button type="button" class="plain" data-testid="screen-reload" onclick={() => location.reload()}>Reload Feega</button>{/if}
        {#if frame === Frame.Dialog}<button type="button" class="plain" data-testid="screen-close" onclick={close}>Close</button>{/if}
      </div>
    {:else if slow}
      <p role="status">Loading…</p>
      {#if frame === Frame.Dialog}<button type="button" class="plain" data-testid="screen-close" onclick={close}>Close</button>{/if}
    {/if}
  </div>
{/snippet}

{#if screen.view}
  {@const View = screen.view}
  <View {...props} />
{:else if frame === Frame.Panel}
  {@render state()}
{:else if screen.failed || slow}
  <Dialog label="Loading screen" testid="screen-loading" size={DialogSize.Small} onescape={close} onclose={close}>{@render state()}</Dialog>
{/if}

<style>
  .state {
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 12px;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    min-height: 160px;
    padding: 16px 12px;
    color: var(--ui-text);
    font-size: var(--ui-text-md);
    text-align: center;
  }

  p {
    max-width: 300px;
    margin: 0;
  }

  .hint {
    margin-top: 6px;
    color: color-mix(in srgb, var(--ui-text) 60%, transparent);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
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

  .plain {
    background: color-mix(in srgb, var(--ui-text) 12%, transparent);
    color: var(--ui-text);
  }
</style>
