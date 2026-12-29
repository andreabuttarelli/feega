<script lang="ts">
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';

  let { replaced, onanswer }: { replaced: string[]; onanswer: (yes: boolean) => void } = $props();
</script>

<Dialog label="The import replaces existing work" testid="import-replace-dialog" size={DialogSize.Small} onescape={() => onanswer(false)} onclose={() => onanswer(false)}>
  <h2>The import replaces existing work</h2>
  <p>Feego wants to change these. One Undo brings them back.</p>
  <ul data-testid="import-replaced">
    {#each replaced as line (line)}<li title={line}>{line}</li>{/each}
  </ul>
  <footer>
    <button type="button" class="cancel" data-testid="import-replace-no" onclick={() => onanswer(false)}>Cancel</button>
    <button type="button" class="confirm" data-testid="import-replace-yes" onclick={() => onanswer(true)}>Replace</button>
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
    max-height: 240px;
    padding: 0;
    margin: 0;
    overflow-y: auto;
    list-style: none;
  }

  li {
    padding: var(--ui-space-2) var(--ui-space-3);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    overflow-wrap: anywhere;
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
</style>
