<svelte:options css="injected" />

<script lang="ts" module>
  export type CanvasFlash = { key: string; id: string; selector: string; rect: { x: number; y: number; w: number; h: number } };
</script>

<script lang="ts">
  import { MarkOrder, ON_ELEMENT, inPage, type DrawingPage } from './in-page';

  type Props = Pick<CanvasFlash, 'rect' | 'selector'> & { page: DrawingPage | null };

  let { rect, selector, page }: Props = $props();
</script>

<div class="agent-flash" data-testid="agent-flash" style={`left:${rect.x}px;top:${rect.y}px;width:${rect.w}px;height:${rect.h}px`} use:inPage={{ page, id: 'flash', at: { selector }, place: ON_ELEMENT, order: MarkOrder.Flash }}></div>

<style>
  .agent-flash {
    position: absolute;
    z-index: 3;
    pointer-events: none;
    border-radius: var(--ui-radius-sm);
    box-shadow:
      0 0 0 2px #ff5100,
      0 0 0 6px rgb(255 81 0 / 0.22);
    animation: agent-flash 1.6s cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  @keyframes agent-flash {
    0% {
      opacity: 0;
      transform: scale(1.04);
    }
    18% {
      opacity: 1;
      transform: none;
    }
    100% {
      opacity: 0;
    }
  }
</style>
