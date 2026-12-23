<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { Snippet } from 'svelte';
  import { Sheet, sheetAfterDrag } from './phone';

  type Props = { title: string; label: string; testid: string; full?: boolean; onclose: () => void; children: Snippet };

  let { title, label, testid, full = false, onclose, children }: Props = $props();

  let from = $state<number | null>(null);
  let pull = $state(0);

  const grab = (e: PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    from = e.clientY;
  };

  const drag = (e: PointerEvent) => {
    if (from !== null) {
      pull = Math.max(0, e.clientY - from);
    }
  };

  const release = () => {
    if (from === null) {
      return;
    }
    const next = sheetAfterDrag(pull);
    from = null;
    pull = 0;
    if (next === Sheet.Closed) {
      onclose();
    }
  };
</script>

<button type="button" class="scrim" aria-label="Close" data-testid="sheet-scrim" onclick={onclose}></button>
<section class="sheet" class:full class:pulling={from !== null} style:transform={pull ? `translate3d(0, ${pull}px, 0)` : undefined} role="dialog" aria-modal="true" aria-label={label} data-testid={testid}>
  <div class="head" role="presentation" onpointerdown={grab} onpointermove={drag} onpointerup={release} onpointercancel={release}>
    <span class="grip"></span>
    <div class="title-row">
      <h1>{title}</h1>
      <button type="button" class="close" aria-label="Close" data-testid="sheet-close" onpointerdown={(e) => e.stopPropagation()} onclick={onclose}><X size={18} /></button>
    </div>
  </div>
  <div class="body">{@render children()}</div>
</section>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 40;
    border: 0;
    background: rgb(0 0 0 / 0.45);
    animation: fade 200ms ease-out;
  }

  .sheet {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 41;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    max-height: calc(100dvh - 52px - env(safe-area-inset-top));
    border-top: 1px solid var(--ui-divider);
    border-radius: 28px 28px 0 0;
    background: var(--ui-bg);
    box-shadow: 0 -30px 80px rgb(0 0 0 / 0.5);
    color: var(--ui-text);
    font-size: 16px;
    animation: rise 280ms cubic-bezier(0.16, 1, 0.3, 1);
    will-change: transform;
  }

  .sheet.full {
    height: calc(100dvh - 52px - env(safe-area-inset-top));
  }

  .sheet.pulling {
    animation: none;
  }

  .head {
    flex: none;
    padding: 10px 20px 0;
    touch-action: none;
  }

  .grip {
    display: block;
    width: 38px;
    height: 5px;
    margin: 0 auto 10px;
    border-radius: 3px;
    background: var(--ui-line-strong);
  }

  .title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 44px;
    margin-bottom: 10px;
  }

  h1 {
    margin: 0;
    font-size: 30px;
    font-weight: 500;
    letter-spacing: -0.045em;
    line-height: 1;
  }

  .close {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .body {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 0 20px calc(24px + env(safe-area-inset-bottom));
    overscroll-behavior: contain;
  }

  @keyframes rise {
    from {
      transform: translate3d(0, 100%, 0);
    }
  }

  @keyframes fade {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sheet,
    .scrim {
      animation: none;
    }
  }
</style>
