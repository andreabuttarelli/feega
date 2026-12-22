<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { Snippet } from 'svelte';
  import { placeCard, type CardSpot } from './float-card';

  const CARD_WIDTH_PX = 320;

  type Props = { title: string; testid: string; anchor: string; onclose: () => void; children: Snippet };

  let { title, testid, anchor, onclose, children }: Props = $props();

  let spot = $state<CardSpot | null>(null);

  function inWindow(node: HTMLElement) {
    const parent = node.parentElement;
    const place = () => {
      if (!parent) {
        return;
      }
      const { x, y, width, height } = parent.getBoundingClientRect();
      const origin = parent.querySelector(anchor)?.getBoundingClientRect() ?? { x, y, width: 0, height: 0 };
      spot = placeCard({ anchor: { x: origin.x, y: origin.y, width: origin.width, height: origin.height }, card: { width: CARD_WIDTH_PX, height: node.scrollHeight }, view: { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight } });
    };
    const observer = new ResizeObserver(place);
    if (parent) {
      observer.observe(parent);
    }
    document.body.appendChild(node);
    window.addEventListener('resize', place);
    place();

    return {
      destroy() {
        observer.disconnect();
        window.removeEventListener('resize', place);
        node.remove();
      }
    };
  }
</script>

<aside class="card" data-testid={testid} aria-label={title} use:inWindow style:left={spot ? `${spot.left}px` : null} style:top={spot ? `${spot.top}px` : null} style:max-width={spot ? `${spot.maxWidth}px` : null} style:max-height={spot ? `${spot.maxHeight}px` : null}>
  <header>
    <h2>{title}</h2>
    <button type="button" aria-label="Close" title="Close (Esc)" data-testid="side-card-close" onclick={onclose}><X size={14} /></button>
  </header>
  <div class="body">{@render children()}</div>
</aside>

<style>
  .card {
    position: fixed;
    z-index: var(--ui-z-popover, 1100);
    top: 48px;
    left: 8px;
    box-sizing: border-box;
    width: 320px;
    max-width: calc(100vw - 16px);
    max-height: calc(100vh - 16px);
    transform-origin: top left;
    animation: pop 120ms ease-out both;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg, 12px);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px rgb(0 0 0 / 0.3), 0 16px 40px rgb(0 0 0 / 0.55);
    color: var(--ui-text);
  }

  header {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 36px;
    padding: 0 6px 0 12px;
    border-bottom: 1px solid var(--ui-divider);
  }

  h2 {
    margin: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  button {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  button:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .body {
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    padding: 8px 12px 12px;
  }

  @keyframes pop {
    from {
      opacity: 0;
      transform: scale(0.98);
    }
  }
</style>
