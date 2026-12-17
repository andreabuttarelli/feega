<script lang="ts">
  import { NoticeKind } from './card-alert';

  type Props = {
    kind: NoticeKind;
    box: { x: number; y: number; width: number; height: number };
    text: string;
    onupdate?: () => void;
    onremove?: () => void;
    onsignin?: () => void;
  };

  let { kind, box, text, onupdate, onremove, onsignin }: Props = $props();
</script>

<div class="notice" class:broken={kind === NoticeKind.Broken} style={`left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px`} data-testid="card-notice" data-kind={kind}>
  <div class="body">
    <span class="text" data-testid="card-notice-text">{text}</span>
    <span class="why">{kind === NoticeKind.Broken ? 'The page changed, so this flow has to be updated.' : 'This page needs a signed in session.'}</span>
    <span class="actions">
      {#if kind === NoticeKind.Broken}
        <button type="button" class="primary" data-testid="card-notice-update" onclick={onupdate}>Update flow</button>
        <button type="button" data-testid="card-notice-remove" onclick={onremove}>Remove</button>
      {:else}
        <button type="button" class="primary" data-testid="card-notice-signin" onclick={onsignin}>Sign in to see this</button>
      {/if}
    </span>
  </div>
</div>

<style>
  .notice {
    position: absolute;
    z-index: 4;
    display: grid;
    place-items: center;
    padding: 8%;
    background: color-mix(in srgb, var(--ui-panel) 82%, transparent);
    box-shadow: inset 0 0 0 calc(2px / var(--zoom, 1)) color-mix(in srgb, var(--ui-text) 14%, transparent);
    color: var(--ui-text);
  }

  .notice.broken {
    box-shadow: inset 0 0 0 calc(3px / var(--zoom, 1)) var(--ui-danger, #e5484d);
  }

  .body {
    display: grid;
    justify-items: center;
    gap: calc(10px / var(--zoom, 1));
    max-width: 100%;
    font-size: calc(14px / var(--zoom, 1));
    text-align: center;
  }

  .text {
    font-size: 1.15em;
    font-weight: 600;
  }

  .why {
    color: var(--ui-text-2);
  }

  .actions {
    display: inline-flex;
    gap: calc(8px / var(--zoom, 1));
  }

  button {
    padding: 0.45em 1em;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  button:hover {
    background: var(--ui-input-hover);
  }

  button.primary {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }
</style>
