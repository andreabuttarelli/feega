<script lang="ts">
  import { DiffAction, type DiffRow } from '@feega/live-edit/import-kinds';
  import { FigmaStep, keyOf, type FigmaView } from '../host/figma-view';
  import { appliedLabel, applyLabel, changing, connectLabel, connectedLabel, keysOf } from './figma-import-copy';

  type Props = { view: FigmaView | null; onsignin: () => void; onconnect: () => void; ondiff: (file: string) => void; onapply: (keys: string[]) => void; onrecheck: () => void; onback: () => void };

  let { view, onsignin, onconnect, ondiff, onapply, onrecheck, onback }: Props = $props();

  const ACTION_LABEL: Record<DiffAction, string> = { [DiffAction.Add]: 'Add', [DiffAction.Update]: 'Update', [DiffAction.Skip]: 'Skip' };

  let file = $state('');
  let chosen = $state<string[]>([]);
  let waiting = $state(false);
  let loading = $state(false);

  const rows = $derived(view?.rows ?? []);
  const selectable = $derived(changing(rows));

  $effect(() => {
    chosen = keysOf(rows);
    loading = false;
  });

  $effect(() => {
    if (view?.step === FigmaStep.Connected) {
      waiting = false;
    }
    if (!waiting) {
      return;
    }
    const timer = setInterval(onrecheck, 3000);
    return () => clearInterval(timer);
  });

  const allChosen = $derived(selectable.length > 0 && chosen.length === selectable.length);

  function toggleAll() {
    chosen = allChosen ? [] : keysOf(rows);
  }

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

  const shown = (row: DiffRow) => (row.mode ? `${row.name} (${row.mode})` : row.name);
</script>

<section class="figma" data-testid="figma-import" data-step={view?.step ?? 'loading'}>
  <header>
    <h3>Import from Figma</h3>
    <button type="button" class="link" data-testid="figma-back" onclick={onback}>Close</button>
  </header>

  {#if view === null}
    <p class="muted">Checking your Feega account</p>
  {:else if view.step === FigmaStep.SignedOut}
    <p class="muted">Sign in to Feega to import tokens. The rest of the app works without it.</p>
    <button type="button" class="primary" data-testid="figma-signin" onclick={onsignin}>Sign in</button>
  {:else if view.step === FigmaStep.Disconnected}
    {#if view.canManage}
      <p class="muted">One Figma connection serves the whole team. Nobody pastes a token.</p>
      <button type="button" class="primary" data-testid="figma-connect" onclick={connect}>{waiting ? 'Waiting for Figma' : connectLabel(view.team)}</button>
    {:else}
      <p class="muted">Figma is not connected{view.team ? ` for ${view.team}` : ''}. Ask an admin or developer to connect it.</p>
    {/if}
  {:else if view.step === FigmaStep.Connected}
    <p class="status" data-testid="figma-connected">{connectedLabel(view.connectedBy)}{view.team ? ` for ${view.team}` : ''}</p>
    <form onsubmit={(e) => { e.preventDefault(); read(); }}>
      <input type="text" placeholder="Paste a Figma file link" aria-label="Figma file link" data-testid="figma-file" bind:value={file} />
      <button type="submit" class="primary" data-testid="figma-read" disabled={!file.trim() || loading}>{loading ? 'Reading' : 'Read tokens'}</button>
    </form>
  {:else if view.step === FigmaStep.Diff}
    {#if view.note}<p class="note" data-testid="figma-note">{view.note}</p>{/if}
    {#if !rows.length}
      <p class="muted">No tokens found in that file.</p>
    {:else}
      <table data-testid="figma-diff">
        <thead>
          <tr>
            <th><input type="checkbox" aria-label="Select all" data-testid="figma-all" checked={allChosen} disabled={!selectable.length} onchange={toggleAll} /></th>
            <th>Token</th>
            <th>Figma</th>
            <th>Code</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {#each rows as row (keyOf(row))}
            <tr data-action={row.action} data-testid="figma-row">
              <td><input type="checkbox" aria-label={`Select ${shown(row)}`} checked={chosen.includes(keyOf(row))} disabled={row.action === DiffAction.Skip} onchange={() => toggle(row)} /></td>
              <td class="name" title={shown(row)}>{row.name}{#if row.mode}<span class="mode">{row.mode}</span>{/if}</td>
              <td class="value"><span class="swatch" style:background={row.kind === 'color' ? row.figma : 'transparent'} class:hidden={row.kind !== 'color'}></span>{row.figma}</td>
              <td class="value">{#if row.code !== null}<span class="swatch" style:background={row.kind === 'color' ? row.code : 'transparent'} class:hidden={row.kind !== 'color'}></span>{row.code}{:else}<span class="muted">none</span>{/if}</td>
              <td class="act {row.action}">{ACTION_LABEL[row.action]}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      <button type="button" class="primary" data-testid="figma-apply" disabled={!chosen.length} onclick={() => onapply(chosen)}>{applyLabel(chosen.length)}</button>
    {/if}
  {:else if view.step === FigmaStep.Applied && view.applied}
    <p class="status" data-testid="figma-applied">{appliedLabel(view.applied.count)}</p>
    {#each view.applied.skipped as miss (miss.name + (miss.mode ?? ''))}<p class="note">{miss.name}: {miss.reason}</p>{/each}
  {/if}

  {#if view?.error}<p class="error" data-testid="figma-error">{view.error}</p>{/if}
</section>

<style>
  .figma {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px 12px;
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    border-bottom: 1px solid var(--ui-border, rgba(127, 127, 127, 0.25));
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  h3 {
    margin: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  p {
    margin: 0;
  }

  .muted {
    color: var(--ui-text-2);
  }

  .status {
    font-weight: 600;
  }

  .note {
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .error {
    color: #e5484d;
  }

  form {
    display: flex;
    gap: 6px;
  }

  input[type='text'] {
    flex: 1;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .primary {
    align-self: flex-start;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent, #2f6fed);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .primary:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .link {
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    cursor: pointer;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }

  th {
    text-align: left;
    font-size: 11px;
    font-weight: 500;
    color: var(--ui-text-2);
  }

  th,
  td {
    padding: 4px 4px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  th:first-child,
  td:first-child {
    width: 20px;
  }

  th:nth-child(3),
  th:nth-child(4) {
    width: 21%;
  }

  th:last-child,
  td:last-child {
    width: 44px;
  }

  td.name {
    white-space: normal;
    overflow-wrap: break-word;
  }

  .mode {
    display: block;
    color: var(--ui-text-2);
    font-size: 10px;
  }

  tr[data-action='skip'] {
    opacity: 0.5;
  }

  .value {
    font-family: var(--ui-mono, monospace);
    font-size: 11px;
  }

  .swatch {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 4px;
    border-radius: 50%;
    border: 1px solid rgba(127, 127, 127, 0.4);
    vertical-align: -1px;
  }

  .swatch.hidden {
    display: none;
  }

  .act.add {
    color: #30a46c;
  }

  .act.update {
    color: #b7791f;
  }
</style>
