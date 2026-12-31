<script lang="ts">
  import { untrack } from 'svelte';
  import { EnvConsent, KeySource, PenpotStep, type PenpotView } from '../host/penpot/penpot-view';
  import { DesignTool } from '../host/design-tool';
  import TokenImport from './TokenImport.svelte';

  type Props = { view: PenpotView | null; onkey: (instance: string, key: string) => void; onread: (file: string, consent?: EnvConsent) => void; ontokens: () => void; onboard: (board: string) => void; onapply: (keys: string[]) => void; onopen: (url: string) => void; onclose: () => void; onfeego?: (file: string) => void };

  let { view, onkey, onread, ontokens, onboard, onapply, onopen, onclose, onfeego }: Props = $props();

  const DEFAULT_INSTANCE = 'https://design.penpot.app';
  const STEPS = ['Access token', 'File link', 'Choose', 'Review'];
  const NUMBER_OF_STEP: Record<PenpotStep, number> = { [PenpotStep.Key]: 1, [PenpotStep.File]: 2, [PenpotStep.Choose]: 3, [PenpotStep.Diff]: 4, [PenpotStep.Applied]: 4, [PenpotStep.Inserted]: 4 };
  const SOURCE_TEXT: Record<KeySource, string> = {
    [KeySource.Typed]: 'Using the token you typed.',
    [KeySource.Env]: 'Using PENPOT_TOKEN from .env or the Cloud variables of the project.',
    [KeySource.Local]: 'Using the token saved on this computer.'
  };

  let instance = $state(DEFAULT_INSTANCE);
  let file = $state('');
  let key = $state('');
  let loading = $state(false);
  let changingKey = $state(false);
  let boardId = $state('');

  const step = $derived(changingKey ? PenpotStep.Key : (view?.step ?? PenpotStep.Key));

  $effect(() => {
    if (!view) {
      return;
    }

    const shown = view;
    untrack(() => {
      loading = false;
      changingKey = false;
      instance = shown.instance ?? instance;
      file = shown.url ?? file;
      boardId = shown.board ?? shown.boards?.[0]?.id ?? boardId;
    });
  });

  function saveKey(e: SubmitEvent) {
    e.preventDefault();
    loading = true;
    onkey(instance, key);
  }

  function choose(pick: () => void) {
    loading = true;
    pick();
  }

  function read(e?: SubmitEvent, consent?: EnvConsent) {
    e?.preventDefault();
    loading = true;
    onread(file, consent);
  }
</script>

<TokenImport tool={DesignTool.Penpot} steps={STEPS} current={NUMBER_OF_STEP[step]} phase={step} view={changingKey ? null : view} {onapply} {onclose}>
  {#if step === PenpotStep.Key}
    <section class="step-card">
      <p class="lead">Add a Penpot access token.</p>
      <p class="muted">Create one in Penpot under Your account, Integrations, or set PENPOT_TOKEN in .env. Feega keeps it on this computer and sends it only to {instance}.</p>
      <form onsubmit={saveKey}>
        <input type="text" placeholder={DEFAULT_INSTANCE} aria-label="Penpot address" data-testid="penpot-instance" bind:value={instance} />
        <input type="password" autocomplete="off" placeholder="Access token" aria-label="Penpot access token" data-testid="penpot-key" bind:value={key} />
        <button type="submit" class="primary" data-testid="penpot-save-key" disabled={!instance.trim() || !key.trim() || loading}>Continue</button>
      </form>
      <div class="meta">
        <button type="button" class="link" data-testid="penpot-visit" onclick={() => onopen(instance)}>Open Penpot</button>
      </div>
    </section>
  {:else if step === PenpotStep.Choose}
    <section class="step-card">
      <p class="lead">What do you want from this file?</p>
      {#if onfeego}
        <button type="button" class="primary wide" data-testid="penpot-feego" disabled={loading} onclick={() => choose(() => onfeego(file))}>Hand to your agent</button>
      {/if}
      <button type="button" class="{onfeego ? 'secondary' : 'primary wide'}" data-testid="penpot-tokens" disabled={loading} onclick={() => choose(ontokens)}>{onfeego ? 'Review it myself' : 'Import the file'}</button>
      {#if view?.boards?.length}
        <div class="divider"></div>
        <p class="muted">Or put a board in code, right after the element selected in the page.</p>
        <div class="board-row">
          <select aria-label="Penpot board" data-testid="penpot-board" bind:value={boardId}>
            {#each view.boards as board (`${board.page}/${board.id}`)}<option value={board.id}>{board.page} / {board.name}</option>{/each}
          </select>
          <button type="button" class="secondary" data-testid="penpot-insert" disabled={!boardId || loading} onclick={() => choose(() => onboard(boardId))}>Insert board</button>
        </div>
      {/if}
    </section>
  {:else if step === PenpotStep.Inserted}
    <section class="step-card">
      <p class="lead" data-testid="penpot-inserted">{view?.inserted} is in the page. Undo takes it out.</p>
      {#if view?.note}<p class="muted" data-testid="penpot-board-note">{view.note}</p>{/if}
    </section>
  {:else}
    <section class="step-card">
      <p class="lead">Paste the address of a Penpot file.</p>
      <p class="muted">Works with design.penpot.app and with your own instance. No Feega account needed.</p>
      <form onsubmit={read}>
        <input type="text" placeholder="https://design.penpot.app/…" aria-label="Penpot file link" data-testid="penpot-file" bind:value={file} />
        <button type="submit" class="primary" data-testid="penpot-read" disabled={!file.trim() || loading}>{loading ? 'Reading' : 'Read tokens'}</button>
      </form>
      {#if view?.envFor}
        <div class="callout">
          <p class="muted" data-testid="penpot-env-for">The token from .env has not been confirmed for {view.envFor}. Send it there, once, or use another token.</p>
          <button type="button" class="secondary" data-testid="penpot-send-anyway" disabled={loading} onclick={() => read(undefined, EnvConsent.Granted)}>Send it here</button>
        </div>
      {/if}
      <div class="meta">
        {#if view?.keyFrom}<p class="muted hint" data-testid="penpot-key-from">{SOURCE_TEXT[view.keyFrom]}</p>{/if}
        <button type="button" class="link" data-testid="penpot-other-key" onclick={() => (changingKey = true)}>Use another token</button>
      </div>
    </section>
  {/if}
</TokenImport>

<style>
  .step-card {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
    padding: 24px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--sh-r-row, 14px);
    background: var(--sh-card, color-mix(in srgb, var(--ui-text) 3%, var(--ui-panel)));
  }

  .step-card form {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 4px;
  }

  .step-card :is(input[type='text'], input[type='password']) {
    flex: none;
    height: 40px;
    padding: 0 12px;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--sh-panel, var(--ui-input));
    font-size: 13px;
  }

  .step-card button.primary {
    align-self: stretch;
    height: 40px;
    border-radius: var(--ui-radius-md, 8px);
    font-size: 13px;
  }

  .step-card button.primary.wide {
    margin-top: 4px;
  }

  .divider {
    height: 1px;
    margin: 4px 0;
    background: var(--ui-divider);
  }

  .board-row {
    display: flex;
    gap: var(--ui-space-2);
  }

  .board-row select {
    flex: 1;
    min-width: 0;
    height: 36px;
    padding: 0 28px 0 10px;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--sh-panel, var(--ui-input));
    color: var(--ui-text);
    font: inherit;
  }

  button.secondary {
    align-self: flex-start;
    height: 36px;
    padding: 0 14px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-md, 8px);
    background: var(--sh-raised, var(--ui-input));
    color: var(--ui-text);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  button.secondary:hover:not(:disabled) {
    background: var(--sh-hover, var(--ui-input));
  }

  button.secondary:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .callout {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-md, 8px);
    background: var(--sh-panel, var(--ui-input));
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 4px;
  }

  .hint {
    font-size: var(--ui-text-xs);
  }

  .link {
    align-self: flex-start;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  .link:hover {
    color: var(--ui-text);
  }
</style>
