<script lang="ts">
  import { onMount } from 'svelte';
  import FileUp from '@lucide/svelte/icons/file-up';
  import ClipboardPaste from '@lucide/svelte/icons/clipboard-paste';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import { ToHost, type HostMessage } from '../messages';
  import { ai } from './ai-state.svelte';
  import { markOf } from './ai-view';
  import { importBusy, importOpened, importing } from './import-state.svelte';
  import { Origin, Plan, planOf } from '../host/import-chat/plan';
  import type { SessionRow } from '../host/import-chat/list';
  import type { AcpId } from '../host/ai/acp-agents';

  type Props = { agent: string | null; tohost: (message: HostMessage) => void; onclose: () => void };

  const FILE_ACCEPT = '.json,.md,.markdown,.txt';
  const FILE_MAX_BYTES = 10 * 1024 * 1024;
  const FILE_TOO_BIG = 'That file is over 10 MB.';
  const SAME_AGENT = '';

  let { agent, tohost, onclose }: Props = $props();

  let picked = $state(SAME_AGENT);
  let pasting = $state(false);
  let pasted = $state('');
  let fileInput = $state<HTMLInputElement>();
  let refusal = $state<string | null>(null);

  const installed = $derived(ai.agents.filter((one) => one.installed));
  const installedIds = $derived(installed.map((one) => one.id));
  const chosen = $derived(picked === SAME_AGENT ? null : (picked as AcpId));
  const labelOf = (id: string): string => ai.agents.find((one) => one.id === id)?.label ?? id;
  const planFor = (row: SessionRow) => planOf({ origin: Origin.Local, resumable: row.resumable, agent: row.agent, picked: chosen, installed: installedIds });
  const dateOf = (at: number): string => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  onMount(() => {
    importOpened();
    tohost({ kind: ToHost.ImportList });
  });

  $effect(() => {
    if (importing.finished) {
      onclose();
    }
  });

  function chooseSession(row: SessionRow) {
    importBusy();
    tohost({ kind: ToHost.ImportSession, source: row.source, id: row.id, picked: chosen });
  }

  function sendText(text: string, name: string | null, origin: Origin) {
    importBusy();
    tohost({ kind: ToHost.ImportText, text, name, origin, picked: chosen ?? (agent as AcpId | null) });
  }

  async function chooseFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    refusal = file.size > FILE_MAX_BYTES ? FILE_TOO_BIG : null;
    if (refusal === null) {
      sendText(await file.text(), file.name, Origin.File);
    }
  }
</script>

{#snippet glyph(id: string, label: string)}
  {@const m = markOf(id, label)}
  {#if m.logo}
    <svg class="glyph" width="18" height="18" viewBox={m.logo.viewBox} fill="currentColor" aria-hidden="true"><path d={m.logo.path} /></svg>
  {:else}
    <span class="glyph initial" aria-hidden="true">{m.initial}</span>
  {/if}
{/snippet}

<Dialog label="Import conversation" testid="import-dialog" size={DialogSize.Small} onescape={onclose} onclose={onclose}>
  <div class="head">
    <h2>Import conversation</h2>
    <p class="hint">Recent Claude Code and Codex sessions for this project. They stay on your computer.</p>
  </div>

  <div class="list" data-testid="import-list">
    {#if importing.rows === null}
      <p class="note" data-testid="import-loading">Looking for sessions...</p>
    {:else if importing.rows.length === 0}
      <p class="note" data-testid="import-none">No Claude Code or Codex sessions for this project.</p>
    {:else}
      {#each importing.rows as row (row.source + row.id)}
        {@const plan = planFor(row)}
        <button type="button" class="row" data-testid="import-row" data-source={row.source} disabled={importing.busy || plan === null} onclick={() => chooseSession(row)}>
          {@render glyph(row.agent, labelOf(row.agent))}
          <span class="body">
            <span class="title">{row.title}</span>
            <span class="meta">{dateOf(row.at)} · {row.count} {row.count === 1 ? 'message' : 'messages'}</span>
          </span>
          <span class="tag" data-testid="import-plan">{plan?.plan === Plan.Resume ? 'Resume' : 'Summary'}</span>
        </button>
      {/each}
    {/if}
  </div>

  <label class="with">
    <span>Continue with</span>
    <select data-testid="import-agent" bind:value={picked}>
      <option value={SAME_AGENT}>Same agent as the session</option>
      {#each installed as one (one.id)}<option value={one.id}>{one.label}</option>{/each}
    </select>
  </label>

  <div class="actions">
    <button type="button" class="action" data-testid="import-paste" aria-expanded={pasting} onclick={() => (pasting = !pasting)}><ClipboardPaste size={14} />Paste conversation</button>
    <button type="button" class="action" data-testid="import-file" disabled={importing.busy} onclick={() => fileInput?.click()}><FileUp size={14} />Import file</button>
    <input type="file" accept={FILE_ACCEPT} hidden bind:this={fileInput} onchange={chooseFile} data-testid="import-file-input" />
  </div>

  {#if pasting}
    <textarea rows="6" placeholder="Paste a conversation from claude.ai or ChatGPT" aria-label="Conversation" data-testid="import-text" bind:value={pasted}></textarea>
    <button type="button" class="primary" data-testid="import-text-go" disabled={importing.busy || !pasted.trim()} onclick={() => sendText(pasted, null, Origin.Pasted)}>Import</button>
  {/if}

  {#if refusal ?? importing.error}<p class="error" data-testid="import-error">{refusal ?? importing.error}</p>{/if}
</Dialog>

<style>
  h2 {
    margin: 0;
    font-size: var(--ui-text-md, 15px);
    font-weight: 600;
  }

  .hint,
  .note,
  .meta {
    margin: 0;
    color: var(--ui-text-2);
    font-size: 12px;
  }

  .head {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-height: 280px;
    overflow-y: auto;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .row:hover:not(:disabled) {
    background: var(--ui-hover, rgb(255 255 255 / 0.06));
  }

  .row:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .glyph {
    flex: none;
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
  }

  .body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag {
    flex: none;
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--ui-hover, rgb(255 255 255 / 0.08));
    color: var(--ui-text-2);
    font-size: 11px;
  }

  .with {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    color: var(--ui-text-2);
    font-size: 12px;
  }

  select,
  textarea {
    border: 1px solid var(--ui-border, rgb(255 255 255 / 0.12));
    border-radius: var(--ui-radius-md, 8px);
    background: transparent;
    color: var(--ui-text);
    font: inherit;
    font-size: 12px;
  }

  select {
    padding: 4px 8px;
  }

  textarea {
    padding: 8px;
    resize: vertical;
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  .action,
  .primary {
    display: inline-flex;
    align-items: center;
    gap: 6px;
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
    align-self: flex-end;
    background: var(--ui-text);
    color: var(--ui-panel);
  }

  .action:disabled,
  .primary:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .error {
    margin: 0;
    color: var(--ui-danger, #f87171);
    font-size: 12px;
  }
</style>
