<script lang="ts">
  import { Change, Standing, type Edit, type ManageRow } from '$lib/cloud-env/manage-model';
  import { plainName } from '$lib/cloud-env/keys';

  type Props = { rows: ManageRow[]; edits: Edit[] };

  let { rows, edits = $bindable() }: Props = $props();

  const NAME = /^[A-Z_][A-Z0-9_]*$/;

  let open = $state<string | null>(null);
  let draft = $state('');
  let adding = $state(false);
  let newName = $state('');
  let newValue = $state('');
  let secretsOpen = $state(false);

  const plain = $derived(rows.filter((row) => !row.secret));
  const secrets = $derived(rows.filter((row) => row.secret));
  const secretNames = $derived(
    secrets
      .map((row) => plainName(row.name))
      .join(', ')
      .replace(/, ([^,]*)$/, ' and $1')
  );
  const validNew = $derived(NAME.test(newName.trim().toUpperCase()) && newValue.trim() !== '');

  const pendingOf = (name: string): Change | null => edits.findLast((edit) => edit.name === name)?.kind ?? null;

  function expand(name: string) {
    open = open === name ? null : name;
    draft = '';
  }

  function replace(name: string) {
    if (draft.trim() === '') {
      return;
    }

    edits = [...edits, { kind: Change.Replace, name, value: draft }];
    open = null;
    draft = '';
  }

  function remove(name: string) {
    edits = [...edits, { kind: Change.Remove, name }];
    open = null;
  }

  function undo(name: string) {
    edits = edits.filter((edit) => edit.name !== name);
  }

  function add(event: SubmitEvent) {
    event.preventDefault();
    if (!validNew) {
      return;
    }

    edits = [...edits, { kind: Change.Add, name: newName.trim().toUpperCase(), value: newValue }];
    newName = '';
    newValue = '';
    adding = false;
  }

  const added = $derived(edits.filter((edit) => edit.kind === Change.Add).map((edit) => edit.name));
</script>

{#snippet line(row: ManageRow)}
  {@const pending = pendingOf(row.name)}
  <div class="row" data-testid="manage-row-{row.name}">
    <button type="button" class="head" onclick={() => expand(row.name)} aria-expanded={open === row.name} data-testid="manage-open-{row.name}">
      <p><b>{plainName(row.name)}</b><small>{row.name}</small></p>
      {#if pending === Change.Remove}
        <span class="tag">will be removed</span>
      {:else if pending === Change.Replace}
        <span class="tag">will be replaced</span>
      {:else if row.standing === Standing.Missing}
        <span class="tag" data-testid="manage-missing-{row.name}">missing</span>
      {:else}
        <span class="ok" aria-label="set">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.4 6 10.2 11 4.4" /></svg>
        </span>
      {/if}
    </button>
    {#if pending === Change.Remove || pending === Change.Replace}
      <button type="button" class="link" onclick={() => undo(row.name)} data-testid="manage-undo-{row.name}">undo</button>
    {/if}
    {#if open === row.name}
      <div class="panel">
        <input type="password" autocomplete="off" spellcheck="false" placeholder={row.standing === Standing.Missing ? 'paste it here' : 'paste the new value'} bind:value={draft} data-testid="manage-value-{row.name}" />
        <div class="acts">
          <button type="button" class="link strong" onclick={() => replace(row.name)} data-testid="manage-replace-{row.name}">{row.standing === Standing.Missing ? 'add' : 'replace'}</button>
          {#if row.standing === Standing.Set}
            <button type="button" class="link" onclick={() => remove(row.name)} data-testid="manage-remove-{row.name}">remove</button>
          {/if}
        </div>
      </div>
    {/if}
  </div>
{/snippet}

<div class="rows" data-testid="manage-rows">
  {#each plain as row (row.name)}{@render line(row)}{/each}
  {#each added as name (name)}
    <div class="row" data-testid="manage-row-{name}">
      <div class="head static">
        <p><b>{plainName(name)}</b><small>{name}</small></p>
        <span class="tag">will be added</span>
      </div>
      <button type="button" class="link" onclick={() => undo(name)} data-testid="manage-undo-{name}">undo</button>
    </div>
  {/each}
</div>

{#if secrets.length > 0}
  <button type="button" class="fold" aria-expanded={secretsOpen} onclick={() => (secretsOpen = !secretsOpen)} data-testid="manage-secrets">
    <p><b>{secrets.length} secret {secrets.length === 1 ? 'key' : 'keys'}</b><span>{secretNames}.</span></p>
    <svg class="chev" class:up={secretsOpen} width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
  </button>
  {#if secretsOpen}
    <div class="rows inner" data-testid="manage-secret-rows">
      {#each secrets as row (row.name)}{@render line(row)}{/each}
    </div>
  {/if}
{/if}

{#if adding}
  <form class="panel add" onsubmit={add} data-testid="manage-add-form">
    <input type="text" autocomplete="off" spellcheck="false" placeholder="NAME_OF_THE_KEY" bind:value={newName} data-testid="manage-new-name" />
    <input type="password" autocomplete="off" spellcheck="false" placeholder="paste the value" bind:value={newValue} data-testid="manage-new-value" />
    <div class="acts">
      <button type="submit" class="link strong" disabled={!validNew} data-testid="manage-add-confirm">add</button>
      <button type="button" class="link" onclick={() => (adding = false)}>cancel</button>
    </div>
  </form>
{:else}
  <button type="button" class="plus" onclick={() => (adding = true)} data-testid="manage-add">
    <span>add a key</span>
    <span aria-hidden="true">+</span>
  </button>
{/if}

<style>
  .rows {
    display: flex;
    flex-direction: column;
  }

  .row {
    border-top: 1px solid var(--kd-line);
  }

  .row:first-child {
    border-top: 0;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 14px 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .head.static {
    cursor: default;
  }

  p {
    margin: 0;
  }

  b {
    display: block;
    font-size: 18px;
    font-weight: 500;
    letter-spacing: -0.02em;
  }

  small {
    display: block;
    margin-top: 2px;
    color: var(--kd-code);
    font-family: var(--mono, monospace);
    font-size: 13px;
  }

  .tag {
    color: var(--kd-soft);
    font-size: 15px;
  }

  .ok {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--kd-accent);
    color: #fff;
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 0 0 14px;
    padding: 18px;
    border-radius: 16px;
    background: var(--kd-fold);
  }

  .panel input {
    box-sizing: border-box;
    width: 100%;
    padding: 14px 16px;
    border: 1px solid var(--kd-line);
    border-radius: 12px;
    background: var(--kd-well);
    color: var(--kd-ink);
    font: inherit;
  }

  .panel input:focus-visible {
    outline: 2px solid var(--kd-accent);
    outline-offset: 2px;
  }

  .acts {
    display: flex;
    gap: 20px;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--kd-soft);
    font: inherit;
    font-size: 16px;
    cursor: pointer;
  }

  .link.strong {
    color: var(--kd-ink);
    text-decoration: underline;
  }

  .link:disabled {
    color: var(--kd-faint);
    text-decoration: none;
    cursor: default;
  }

  .fold {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    margin: 14px 0 8px;
    padding: 18px 20px;
    border: 0;
    border-radius: 16px;
    background: var(--kd-fold);
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .fold b {
    font-size: 17px;
  }

  .fold span {
    color: var(--kd-soft);
    font-size: 15px;
  }

  .chev {
    flex: none;
    color: var(--kd-soft);
  }

  .chev.up {
    transform: rotate(180deg);
  }

  .inner {
    padding: 0 20px;
  }

  .plus {
    display: flex;
    justify-content: space-between;
    width: 100%;
    padding: 18px 0;
    border: 0;
    border-top: 1px solid var(--kd-line);
    background: none;
    color: var(--kd-ink);
    font: inherit;
    font-size: 18px;
    cursor: pointer;
  }
</style>
