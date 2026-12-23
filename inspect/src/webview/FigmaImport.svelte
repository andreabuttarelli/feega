<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { DiffAction, Kind, type DiffRow } from '@feega/live-edit/import-kinds';
  import { untrack } from 'svelte';
  import { Proposal } from '@feega/figma-components/match';
  import { FigmaStep, keyOf, type FigmaView, type PickEdit } from '../host/figma-view';
  import FigmaComponents from './FigmaComponents.svelte';
  import { applyComponentsLabel, appliedComponentsLabel, componentsTitle } from './figma-components-copy';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import { ACTION_LABEL, FLOW_STEPS, appliedLabel, applyLabel, changing, connectLabel, connectedLabel, flowStepOf, groupsOf, keysOf, unchangedLabel, unchangedOf } from './figma-import-copy';

  type Props = { view: FigmaView | null; onsignin: () => void; onconnect: () => void; ondiff: (file: string) => void; onapply: (keys: string[]) => void; onpick: (id: string, edit: PickEdit) => void; onrecheck: () => void; onclose: () => void };

  let { view, onsignin, onconnect, ondiff, onapply, onpick, onrecheck, onclose }: Props = $props();

  const POLL_MS = 3000;

  let file = $state('');
  let chosen = $state<string[]>([]);
  let waiting = $state(false);
  let loading = $state(false);
  let showSame = $state(false);

  const rows = $derived(view?.rows ?? []);
  const groups = $derived(groupsOf(rows));
  const same = $derived(unchangedOf(rows));
  const selectable = $derived(changing(rows));
  const flowStep = $derived(view ? flowStepOf(view.step) : 1);
  const allChosen = $derived(selectable.length > 0 && chosen.length === selectable.length);

  const parts = $derived(view?.components);
  const shownParts = $derived(parts && !parts.unsupported && !parts.error ? parts.rows : []);
  const kept = $derived(shownParts.filter((row) => row.action !== Proposal.Skip).length);
  const confirmed = $derived(shownParts.every((row) => row.action !== Proposal.Link || row.confirmed));
  const empty = $derived(!rows.length && !shownParts.length);
  const readKey = $derived(view?.stamp ?? rows);

  $effect(() => {
    readKey;
    chosen = keysOf(untrack(() => rows));
    loading = false;
    showSame = false;
  });

  $effect(() => {
    if (view?.step === FigmaStep.Connected) {
      waiting = false;
    }
    if (!waiting) {
      return;
    }
    const timer = setInterval(onrecheck, POLL_MS);
    return () => clearInterval(timer);
  });

  const toggleAll = () => (chosen = allChosen ? [] : keysOf(rows));

  function toggle(row: DiffRow) {
    const key = keyOf(row);
    chosen = chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key];
  }

  function connect() {
    waiting = true;
    onconnect();
  }

  function read() {
    loading = true;
    ondiff(file);
  }

  const isColour = (row: DiffRow) => row.kind === Kind.Color;
</script>

{#snippet value(row: DiffRow, text: string | null)}
  {#if text === null}<span class="none">none</span>{:else}<span class="val" title={text}>{#if isColour(row)}<i class="swatch" style:background={text}></i>{/if}<span>{text}</span></span>{/if}
{/snippet}

{#snippet line(row: DiffRow)}
  <label class="row" class:same={row.action === DiffAction.Skip} data-action={row.action} data-testid="figma-row">
    <input type="checkbox" aria-label={`Select ${row.name}`} checked={chosen.includes(keyOf(row))} disabled={row.action === DiffAction.Skip} onchange={() => toggle(row)} />
    <span class="name" title={row.mode ? `${row.name} (${row.mode})` : row.name}><span class="text">{row.name}</span>{#if row.mode}<em class="tag">{row.mode}</em>{/if}</span>
    {@render value(row, row.figma)}
    {@render value(row, row.code)}
    <span class="pill {row.action}">{ACTION_LABEL[row.action]}</span>
  </label>
{/snippet}

<Dialog label="Import from Figma" testid="figma-import" size={DialogSize.Compact} onescape={onclose} onclose={onclose}>
  <div class="panel" data-step={view?.step ?? 'loading'}>
    <header>
      <h2>Import from Figma</h2>
      <ol class="steps" data-testid="figma-steps">
        {#each FLOW_STEPS as label, i (label)}<li class:on={flowStep === i + 1} class:done={flowStep > i + 1}><b>{i + 1}</b>{label}</li>{/each}
      </ol>
      <button type="button" class="close" aria-label="Close" data-testid="figma-close" onclick={onclose}><X size={16} /></button>
    </header>

    <div class="body">
      {#if view === null}
        <p class="muted">Checking your Feega account</p>
      {:else if view.step === FigmaStep.SignedOut}
        <p class="lead">Sign in to Feega to import tokens.</p>
        <p class="muted">The rest of the app works without an account.</p>
        <button type="button" class="primary" data-testid="figma-signin" onclick={onsignin}>Sign in</button>
      {:else if view.step === FigmaStep.Disconnected}
        {#if view.canManage}
          <p class="lead">One Figma connection serves the whole team.</p>
          <p class="muted">You approve access in Figma once. Nobody pastes a token.</p>
          <button type="button" class="primary" data-testid="figma-connect" onclick={connect}>{waiting ? 'Waiting for Figma' : connectLabel(view.team)}</button>
        {:else}
          <p class="lead">Figma is not connected{view.team ? ` for ${view.team}` : ''}.</p>
          <p class="muted">Ask an owner, admin or developer to connect it.</p>
        {/if}
      {:else if view.step === FigmaStep.Connected}
        <p class="status" data-testid="figma-connected"><i class="dot"></i>{connectedLabel(view.connectedBy)}{view.team ? ` for ${view.team}` : ''}</p>
        <form onsubmit={(e) => { e.preventDefault(); read(); }}>
          <input type="text" placeholder="https://www.figma.com/design/…" aria-label="Figma file link" data-testid="figma-file" bind:value={file} />
          <button type="submit" class="primary" data-testid="figma-read" disabled={!file.trim() || loading}>{loading ? 'Reading' : 'Read tokens'}</button>
        </form>
      {:else if view.step === FigmaStep.Diff}
        {#if view.note}<p class="note" data-testid="figma-note">{view.note}</p>{/if}
        {#if empty}
          <p class="muted">{parts ? 'No tokens or components found in that file.' : 'No tokens found in that file.'}</p>
        {/if}
        {#if rows.length}
          {#if parts}<h3 data-testid="figma-part">Tokens {rows.length}</h3>{/if}
          <div class="table" data-testid="figma-diff">
            <div class="row head">
              <input type="checkbox" aria-label="Select all" data-testid="figma-all" checked={allChosen} disabled={!selectable.length} onchange={toggleAll} />
              <span>Token</span><span>Figma</span><span>Code</span><span class="action">Action</span>
            </div>
            {#each groups as group (group.title)}
              <h4 data-testid="figma-group">{group.title} <span>{group.rows.length}</span></h4>
              {#each group.rows as row (keyOf(row))}{@render line(row)}{/each}
            {/each}
            {#if same.length}
              <button type="button" class="more" aria-expanded={showSame} data-testid="figma-same" onclick={() => (showSame = !showSame)}>{unchangedLabel(same.length)}</button>
              {#if showSame}{#each same as row (keyOf(row))}{@render line(row)}{/each}{/if}
            {/if}
          </div>
        {/if}
        {#if parts}
          <h3 data-testid="figma-part">{componentsTitle(shownParts.length)}</h3>
          {#if parts.unsupported}
            <p class="note" data-testid="figma-unsupported">{parts.unsupported}</p>
          {:else if parts.error}
            <p class="error" data-testid="figma-components-error">{parts.error}</p>
          {:else if shownParts.length}
            <FigmaComponents data={parts} {onpick} />
          {:else}
            <p class="muted">No components in that file.</p>
          {/if}
        {/if}
      {:else if view.step === FigmaStep.Applied && view.applied}
        <p class="lead" data-testid="figma-applied">{view.applied.components ? appliedComponentsLabel(view.applied.components) : appliedLabel(view.applied.count)}</p>
        {#if view.applied.components && view.applied.count}<p class="muted">{appliedLabel(view.applied.count)}</p>{/if}
        {#each view.applied.skipped as miss (miss.name + (miss.mode ?? ''))}<p class="note">{miss.name}: {miss.reason}</p>{/each}
      {/if}

      {#if view?.error}<p class="error" data-testid="figma-error">{view.error}</p>{/if}
    </div>

    {#if view?.step === FigmaStep.Diff && !empty}
      <footer>
        <button type="button" class="ghost" data-testid="figma-cancel" onclick={onclose}>Cancel</button>
        <button type="button" class="primary" data-testid="figma-apply" disabled={(!chosen.length && !kept) || !confirmed} onclick={() => onapply(chosen)}>{parts ? applyComponentsLabel(chosen.length, kept) : applyLabel(chosen.length)}</button>
      </footer>
    {:else if view?.step === FigmaStep.Applied}
      <footer>
        <button type="button" class="primary" data-testid="figma-done" onclick={onclose}>Done</button>
      </footer>
    {/if}
  </div>
</Dialog>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    max-height: min(760px, calc(100vh - 64px));
    min-height: 0;
  }

  header {
    display: flex;
    align-items: center;
    gap: var(--ui-space-4);
    padding: var(--ui-space-4) var(--ui-space-6);
  }

  h2 {
    margin: 0;
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  .steps {
    display: flex;
    gap: var(--ui-space-4);
    margin: 0 0 0 auto;
    padding: 0;
    list-style: none;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .steps li {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .steps b {
    display: grid;
    place-items: center;
    width: 16px;
    height: 16px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    font-weight: 600;
  }

  .steps li.on {
    color: var(--ui-text);
  }

  .steps li.on b {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .close {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .close:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
    min-height: 0;
    padding: var(--ui-space-2) var(--ui-space-6) var(--ui-space-6);
    overflow-y: auto;
  }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: var(--ui-space-2);
    padding: var(--ui-space-3) var(--ui-space-6);
    background: var(--ui-input);
  }

  p {
    margin: 0;
    line-height: 1.45;
  }

  .lead {
    font-size: var(--ui-text-md, 14px);
    font-weight: 500;
  }

  .muted {
    color: var(--ui-text-2);
  }

  .note {
    padding: 8px 10px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .error {
    color: #e5484d;
  }

  .status {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 500;
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: var(--ui-radius-full);
    background: #30d158;
  }

  form {
    display: flex;
    gap: var(--ui-space-2);
  }

  input[type='text'] {
    flex: 1;
    min-width: 0;
    height: 32px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  button.primary,
  button.ghost {
    align-self: flex-start;
    height: 32px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  button.primary {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  button.ghost {
    background: none;
    color: var(--ui-text-2);
  }

  footer button.primary,
  footer button.ghost {
    align-self: auto;
  }

  button.primary:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .table {
    display: flex;
    flex-direction: column;
  }

  .row {
    display: grid;
    grid-template-columns: 18px minmax(0, 1fr) 124px 124px 58px;
    align-items: center;
    gap: var(--ui-space-3);
    min-height: 32px;
    padding: 0 var(--ui-space-2);
    border-radius: var(--ui-radius-sm);
    cursor: pointer;
  }

  .row:not(.head):hover {
    background: var(--ui-input);
  }

  .row.head {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--ui-panel);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    cursor: default;
  }

  .row.head .action {
    justify-self: end;
  }

  .row.same {
    opacity: 0.55;
    cursor: default;
  }

  h3 {
    margin: var(--ui-space-3) 0 0;
    padding: 0 var(--ui-space-2);
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  h4 {
    margin: var(--ui-space-3) 0 2px;
    padding: 0 var(--ui-space-2);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  h4 span {
    font-weight: 400;
  }

  .name {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    font-family: var(--ui-mono, monospace);
    font-size: 12px;
  }

  .name .text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag {
    flex: none;
    padding: 0 6px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-family: inherit;
    font-size: 10px;
    font-style: normal;
  }

  .row:hover .tag {
    background: var(--ui-panel);
  }

  .val {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    font-family: var(--ui-mono, monospace);
    font-size: 11px;
  }

  .val span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .none {
    color: var(--ui-text-2);
    font-size: 11px;
  }

  .swatch {
    flex: none;
    width: 12px;
    height: 12px;
    border-radius: var(--ui-radius-xs);
    box-shadow: inset 0 0 0 1px rgb(127 127 127 / 0.45);
  }

  .pill {
    justify-self: end;
    padding: 1px 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .pill.add {
    background: rgb(48 209 88 / 0.16);
    color: #30d158;
  }

  .pill.update {
    background: rgb(255 159 10 / 0.16);
    color: #ff9f0a;
  }

  .more {
    align-self: flex-start;
    margin: var(--ui-space-3) 0 0;
    padding: 4px var(--ui-space-2);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .more:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }
</style>
