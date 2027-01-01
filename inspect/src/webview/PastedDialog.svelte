<script lang="ts">
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import { PASTE_NAME } from '../pasted-text';
  import DownloadButton from './DownloadButton.svelte';
  import { textFile } from './chat-save';

  type Props = { text: string; editable: boolean; onsave: (text: string) => void; onput: () => void; onclose: () => void };

  let { text, editable, onsave, onput, onclose }: Props = $props();

  let draft = $state(text);

  const done = () => {
    editable && onsave(draft);
    onclose();
  };

  const put = () => {
    onsave(draft);
    onput();
    onclose();
  };
</script>

<Dialog label={PASTE_NAME} testid="pasted-dialog" size={DialogSize.Medium} onescape={done} onclose={done}>
  <h2>{PASTE_NAME}</h2>
  {#if editable}
    <textarea rows="14" aria-label="Pasted text" data-testid="pasted-text" bind:value={draft}></textarea>
  {:else}
    <pre data-testid="pasted-read">{text}</pre>
  {/if}
  <div class="actions">
    <DownloadButton file={textFile('Pasted text.txt', text)} text always />
    {#if editable}<button type="button" class="action" data-testid="pasted-put" onclick={put}>Put in message</button>{/if}
    <button type="button" class="primary" data-testid="pasted-done" onclick={done}>{editable ? 'Done' : 'Close'}</button>
  </div>
</Dialog>

<style>
  h2 {
    margin: 0;
    font-size: var(--ui-text-md, 15px);
    font-weight: 600;
  }

  textarea,
  pre {
    box-sizing: border-box;
    width: 100%;
    max-height: 50vh;
    margin: 0;
    padding: 8px;
    border: 1px solid var(--ui-border, rgb(255 255 255 / 0.12));
    border-radius: var(--ui-radius-md, 8px);
    background: transparent;
    color: var(--ui-text);
    font-family: var(--ui-mono, ui-monospace, monospace);
    font-size: 12px;
    line-height: 1.5;
  }

  textarea {
    resize: vertical;
  }

  pre {
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }

  .action,
  .primary {
    padding: 6px 12px;
    border: 1px solid var(--ui-border, rgb(255 255 255 / 0.12));
    border-radius: var(--ui-radius-md, 8px);
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .primary {
    border-color: transparent;
    background: var(--ui-accent);
    color: #fff;
  }
</style>
