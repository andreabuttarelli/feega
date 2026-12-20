<script lang="ts">
  import type { ActionPreview } from './dashboard-actions';

  type Props = { preview: ActionPreview; onenable: (id: string) => void; onconfirm: (token: string, quiet: boolean) => void; oncancel: () => void };

  let { preview, onenable, onconfirm, oncancel }: Props = $props();

  let quiet = $state(false);

  const payloadText = $derived(JSON.stringify(preview.payload, null, 2));
</script>

<div class="scrim" role="presentation">
  <div class="dialog" role="dialog" aria-modal="true" aria-label={preview.label} data-testid="action-dialog">
    <h3>{preview.label}</h3>
    <p class="cap">Feega will call</p>
    <p class="target" data-testid="action-target">{preview.target}</p>
    <p class="cap">with</p>
    <pre class="payload" data-testid="action-payload">{payloadText}</pre>
    {#if !preview.enabled}
      <p class="off" data-testid="action-off">Actions are off for this view. Turn them on once to let it change things outside Feega.</p>
    {/if}
    {#if preview.muteFn && preview.enabled}
      <label class="quiet"><input type="checkbox" data-testid="action-quiet" bind:checked={quiet} /> Do not ask again for {preview.muteFn} in this view</label>
    {/if}
    <div class="buttons">
      <button type="button" class="ghost" data-testid="action-cancel" onclick={oncancel}>Cancel</button>
      {#if preview.enabled}
        <button type="button" class="go" data-testid="action-confirm" onclick={() => onconfirm(preview.token, quiet)}>Run</button>
      {:else}
        <button type="button" class="go" data-testid="action-enable" onclick={() => onenable(preview.id)}>Turn on actions</button>
      {/if}
    </div>
  </div>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, #000 45%, transparent);
  }

  .dialog {
    box-sizing: border-box;
    width: min(480px, calc(100vw - 32px));
    padding: 20px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg, 10px);
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  h3 {
    margin: 0 0 12px;
    font-size: 16px;
    letter-spacing: -0.01em;
  }

  p {
    margin: 0;
  }

  .cap {
    margin-top: 10px;
    color: var(--ui-text-3);
  }

  .target {
    font-weight: 600;
    word-break: break-all;
  }

  .payload {
    max-height: 200px;
    margin: 4px 0 0;
    padding: 10px 12px;
    overflow: auto;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-bg);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11.5px;
  }

  .off {
    margin-top: 12px;
    padding: 8px 10px;
    border-radius: var(--ui-radius-md, 8px);
    background: color-mix(in srgb, var(--ui-orange) 10%, transparent);
    color: var(--ui-text-2);
  }

  .quiet {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 12px;
    color: var(--ui-text-2);
  }

  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 16px;
  }

  button {
    height: 28px;
    padding: 0 14px;
    border-radius: var(--ui-radius-md, 8px);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  .ghost {
    border: 1px solid var(--ui-divider);
    background: none;
    color: var(--ui-text);
  }

  .go {
    border: 0;
    background: var(--ui-accent);
    color: var(--ui-on-accent, #fff);
  }
</style>
