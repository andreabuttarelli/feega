<script lang="ts">
  import type { Item } from '../../../packages/boards/src/model';
  import { markdown } from './ai-markdown';
  import { diagramDeps } from './diagram-deps';
  import { lazyDiagrams } from './diagrams-lazy';
  import { focusEnd } from './board-focus';
  import { withoutPlaceholder } from './board-name';

  type Props = { item: Item; editing: boolean; onwrite: (content: string) => void; onleave: () => void };

  let { item, editing, onwrite, onleave }: Props = $props();

  function leave() {
    const clean = withoutPlaceholder(item.content);
    clean !== item.content && onwrite(clean);
    onleave();
  }
</script>

<div class="doc" data-testid="board-doc">
  {#if editing}
    <textarea class="source" aria-label="Markdown" data-testid="board-doc-edit" spellcheck="false" use:focusEnd value={item.content} oninput={(e) => onwrite(e.currentTarget.value)} onblur={leave} onkeydown={(e) => e.key === 'Escape' && e.currentTarget.blur()}></textarea>
  {:else}
    <div class="md" use:lazyDiagrams={diagramDeps()}>{@html markdown(item.content)}</div>
  {/if}
</div>

<style>
  .doc {
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    overflow: auto;
    padding: 28px 32px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ui-text) 8%, transparent),
      0 4px 18px color-mix(in srgb, #000 12%, transparent);
    color: var(--ui-text);
    font-size: 18px;
    line-height: 1.5;
    scrollbar-width: none;
  }

  .md :global(h1),
  .md :global(h2),
  .md :global(h3) {
    margin: 0 0 8px;
    letter-spacing: -0.02em;
  }

  .md :global(h1) {
    font-size: 30px;
  }

  .md :global(h2) {
    font-size: 24px;
  }

  .md :global(h3) {
    font-size: 20px;
  }

  .md :global(p),
  .md :global(ul),
  .md :global(ol) {
    margin: 6px 0;
  }

  .md :global(code) {
    padding: 0 4px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-input);
    font-family: var(--ui-mono);
    font-size: 0.9em;
  }

  .md :global(.code > .copy) {
    display: none;
  }

  .source {
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    resize: none;
    border: 0;
    outline: 0;
    background: none;
    color: inherit;
    font-family: var(--ui-mono);
    font-size: 16px;
    line-height: 1.5;
  }
</style>
