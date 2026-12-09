<script lang="ts">
  import { PieceKind, joinPieces, piecesOf } from '@feega/site-text/i18n-template';

  type Props = { value: string; label?: string; oncommit: (value: string) => void };

  let { value, label = 'Translation', oncommit }: Props = $props();

  const pieces = $derived(piecesOf(value));
  let parts = $state<string[]>([]);

  $effect(() => {
    parts = piecesOf(value).map((piece) => piece.text);
  });

  const commit = () => {
    const next = joinPieces(pieces.map((piece, index) => ({ kind: piece.kind, text: parts[index] ?? piece.text })));
    if (next !== value) {
      oncommit(next);
    }
  };
</script>

<div class="template" role="group" aria-label={label} data-testid="template-input">
  {#each pieces as piece, index (index)}
    {#if piece.kind === PieceKind.Token}
      <span class="chip" title="Placeholder, filled in by the page" data-testid="template-token">{piece.text}</span>
    {:else if piece.text !== '' || index === 0 || index === pieces.length - 1}
      <input class="text" size={Math.max(2, (parts[index] ?? piece.text).length)} bind:value={parts[index]} spellcheck="false" data-testid="template-text" onblur={commit} onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())} />
    {/if}
  {/each}
</div>

<style>
  .template {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    padding: 6px;
    border: 1px solid var(--ui-field-border, #444);
    border-radius: var(--ui-radius-sm, 4px);
    background: var(--ui-input, transparent);
  }

  .chip {
    padding: 1px 6px;
    border-radius: var(--ui-radius-full, 9999px);
    background: color-mix(in srgb, var(--ui-accent, #0a84ff) 22%, transparent);
    color: var(--ui-text, inherit);
    font: 11px ui-monospace, monospace;
    user-select: none;
  }

  .text {
    min-width: 2ch;
    border: 0;
    border-bottom: 1px dashed var(--ui-field-border, #666);
    background: transparent;
    color: inherit;
    font: inherit;
    outline: none;
  }

  .text:focus {
    border-bottom-color: var(--ui-accent, #0a84ff);
  }
</style>
