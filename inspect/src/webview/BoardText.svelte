<script lang="ts">
  import type { Item } from '../../../packages/boards/src/model';
  import { NEW_TEXT, focusAll, focusEnd } from './board-focus';

  const seed = (node: HTMLElement, text: string) => {
    node.textContent = text;
    text === NEW_TEXT ? focusAll(node) : focusEnd(node);
  };

  type Props = { item: Item; editing: boolean; onwrite: (content: string) => void; onleave: () => void };

  let { item, editing, onwrite, onleave }: Props = $props();
</script>

{#if editing}
  <div class="text editing" contenteditable="plaintext-only" role="textbox" tabindex="0" aria-label="Text" data-testid="board-text-edit" use:seed={item.content} oninput={(e) => onwrite((e.currentTarget as HTMLElement).innerText)} onblur={onleave} onkeydown={(e) => e.key === 'Escape' && (e.currentTarget as HTMLElement).blur()}></div>
{:else}
  <div class="text" data-testid="board-text">{item.content}</div>
{/if}

<style>
  .text {
    width: 100%;
    min-height: 100%;
    color: var(--ui-text);
    font-size: 28px;
    font-weight: 500;
    letter-spacing: -0.02em;
    line-height: 1.25;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .editing {
    outline: calc(2px / var(--zoom)) solid var(--ui-accent);
    outline-offset: calc(4px / var(--zoom));
    cursor: text;
  }
</style>
