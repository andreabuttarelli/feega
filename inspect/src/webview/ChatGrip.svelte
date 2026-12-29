<script lang="ts">
  import { ChatSide } from '../view-places';

  type Props = { onside: (side: ChatSide) => void };

  const SIDE_KEYS: Record<string, ChatSide> = { ArrowLeft: ChatSide.Left, ArrowRight: ChatSide.Right };
  const LABEL = 'Move the chat: drag it, or press the left and right arrows';

  let { onside }: Props = $props();

  function key(event: KeyboardEvent) {
    const side = SIDE_KEYS[event.key];
    if (!side) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onside(side);
  }
</script>

<button type="button" title={LABEL} aria-label={LABEL} data-chat-grip data-testid="chat-grip" onkeydown={key}></button>

<style>
  button {
    position: absolute;
    top: 4px;
    left: 50%;
    transform: translateX(-50%);
    width: 36px;
    height: 4px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: var(--ui-text-3);
    opacity: 0;
    cursor: grab;
    touch-action: none;
    -webkit-app-region: no-drag;
    transition: opacity 0.15s ease;
  }

  button:focus-visible {
    opacity: 1;
    outline: 2px solid var(--ui-accent, #1f5eff);
    outline-offset: 2px;
  }

  button:active {
    cursor: grabbing;
  }

  @media (hover: none) {
    button {
      opacity: 0.4;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    button {
      transition: none;
    }
  }
</style>
