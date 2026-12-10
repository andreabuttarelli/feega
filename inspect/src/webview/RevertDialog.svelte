<script lang="ts">
  import type { LaterEdit } from '../messages';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';

  type Needs = { id: number; count: number; shown: LaterEdit[]; more: number };

  let { needs, onconfirm, oncancel }: { needs: Needs; onconfirm: (id: number) => void; oncancel: () => void } = $props();

  const confirmLabel = $derived(`Revert this and the ${needs.count} later ${needs.count === 1 ? 'edit' : 'edits'}`);
</script>

<Dialog label="Later edits depend on this change" testid="revert-dialog" size={DialogSize.Small} onescape={oncancel} onclose={oncancel}>
  <h2>Later edits depend on this change</h2>
  <p>These were made after it, in the same files. Reverting this one means reverting them first.</p>
  <ul data-testid="revert-later">
    {#each needs.shown as edit, i (i)}
      <li><strong>{edit.file}</strong> <span>{edit.text}</span></li>
    {/each}
    {#if needs.more}<li class="more" data-testid="revert-more">+{needs.more} more</li>{/if}
  </ul>
  <footer>
    <button type="button" class="cancel" data-testid="revert-cancel" onclick={oncancel}>Cancel</button>
    <button type="button" class="confirm" data-testid="revert-confirm" onclick={() => onconfirm(needs.id)}>{confirmLabel}</button>
  </footer>
</Dialog>

<style>
  h2 {
    margin: 0;
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  p {
    margin: 0;
    color: var(--ui-text-2, var(--ui-text));
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    padding: 0;
    margin: 0;
    list-style: none;
  }

  li {
    padding: var(--ui-space-2) var(--ui-space-3);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  li span {
    color: var(--ui-text-3);
  }

  .more {
    background: none;
    color: var(--ui-text-3);
  }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: var(--ui-space-3);
  }

  button {
    height: 30px;
    padding: 0 var(--ui-space-4);
    border: 0;
    border-radius: var(--ui-radius-sm);
    font: inherit;
    cursor: pointer;
  }

  .cancel {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .confirm {
    background: var(--ui-text);
    color: var(--ui-panel);
    font-weight: 500;
  }

  button:hover {
    filter: brightness(1.1);
  }
</style>
