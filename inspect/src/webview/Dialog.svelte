<script lang="ts">
  import { clickThrough } from './click-through';
  import type { Snippet } from 'svelte';
  import { DialogSize } from './dialog';

  type Props = { label: string; testid: string; size?: DialogSize; onescape: () => void; onclose: () => void; children: Snippet };

  let { label, testid, size = DialogSize.Medium, onescape, onclose, children }: Props = $props();

  const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select, textarea, [href], [tabindex]:not([tabindex="-1"])';

  let box = $state<HTMLDivElement>();

  $effect(() => {
    box?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
  });

  function step(e: KeyboardEvent) {
    const all = [...(box?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((one) => one.getClientRects().length > 0);
    if (!all.length) {
      return;
    }

    e.preventDefault();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const next = e.shiftKey ? Math.max(at, 0) - 1 : at + 1;
    all.at(next % all.length)?.focus();
  }

  const goOn = clickThrough();

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Tab') {
      step(e);
      return;
    }
    if (e.key !== 'Escape') {
      return;
    }

    e.stopPropagation();
    onescape();
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="scrim" role="presentation" onclick={(e) => e.target === e.currentTarget && (onclose(), void goOn(e))}>
  <div class="box {size}" role="dialog" aria-modal="true" aria-label={label} data-testid={testid} bind:this={box}>
    {@render children()}
  </div>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 70;
    display: grid;
    place-items: center;
    padding: 32px 24px;
    background: rgb(0 0 0 / 0.45);
  }

  .box {
    box-sizing: border-box;
    width: min(880px, 100%);
    max-height: 100%;
    border: 1px solid var(--ui-border, rgb(255 255 255 / 0.08));
    border-radius: var(--ui-radius-lg, 12px);
    box-shadow: 0 24px 64px rgb(0 0 0 / 0.4);
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-6);
    padding: var(--ui-space-6);
    overflow-y: auto;
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .box.compact {
    width: min(720px, 100%);
    padding: 0;
    gap: 0;
    overflow: hidden;
  }

  .box.wide {
    padding: 0;
    gap: 0;
    overflow: hidden;
  }

  .box.inbox {
    width: min(960px, 100%);
    padding: 0;
    gap: 0;
    overflow: hidden;
  }

  .box.small {
    width: min(440px, 100%);
  }

  .box.large {
    width: min(1240px, 100% - 96px);
    height: min(880px, 100% - 64px);
    padding: var(--ui-space-6) var(--ui-space-8) var(--ui-space-8);
    overflow: hidden;
  }

  @media (max-width: 600px) {
    .scrim {
      place-items: end stretch;
      padding: 8px 8px max(8px, env(safe-area-inset-bottom));
    }

    .box :global(input),
    .box :global(textarea),
    .box :global(select) {
      font-size: 16px;
    }

    .box :global(button) {
      min-height: 44px;
    }

    .box.large {
      width: 100%;
      height: 100%;
      padding: var(--ui-space-4);
    }
  }
</style>
