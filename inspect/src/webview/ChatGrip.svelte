<script lang="ts">
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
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

<button type="button" title={LABEL} aria-label={LABEL} data-chat-grip data-testid="chat-grip" onkeydown={key}><GripVertical size={14} /></button>

<style>
  button {
    display: grid;
    flex: none;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ui-text-2, rgba(255, 255, 255, 0.65));
    cursor: grab;
    touch-action: none;
    -webkit-app-region: no-drag;
  }

  button:hover {
    background: var(--ui-hover, rgba(255, 255, 255, 0.08));
    color: #fff;
  }

  button:active {
    cursor: grabbing;
  }
</style>
