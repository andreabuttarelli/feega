<svelte:options css="injected" />

<script lang="ts" module>
  export type CanvasFlash = { key: string; id: string; selector: string; rect: { x: number; y: number; w: number; h: number }; show?: boolean };
</script>

<script lang="ts">
  import { MarkOrder, ON_ELEMENT, inPage, type DrawingPage } from './in-page';

  type Props = Pick<CanvasFlash, 'rect' | 'selector' | 'show'> & { page: DrawingPage | null };

  let { rect, selector, page, show = false }: Props = $props();
</script>

<div class="agent-flash" class:show data-testid="agent-flash" style={`left:${rect.x}px;top:${rect.y}px;width:${rect.w}px;height:${rect.h}px`} use:inPage={{ page, id: 'flash', at: { selector }, place: ON_ELEMENT, order: MarkOrder.Flash }}></div>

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

  .agent-flash.show {
    box-shadow:
      0 0 0 2px #1f5cff,
      0 0 0 6px rgb(31 92 255 / 0.28);
    animation: agent-show 4s cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  @keyframes agent-show {
    0% {
      opacity: 0;
      transform: scale(1.04);
    }
    8% {
      opacity: 1;
      transform: none;
    }
    80% {
      opacity: 1;
    }
    100% {
      opacity: 0;
    }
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
