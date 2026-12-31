<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { hintOf, plainName } from '../../../src/lib/cloud-env/keys';
  import { parseEnv, type EnvVar } from '../host/data/env-text';
  import Dialog from './Dialog.svelte';

  type Props = {
    names: string[];
    saving: boolean;
    problem: string;
    onsave: (vars: EnvVar[]) => void;
    onask: () => void;
    onclose: () => void;
  };

  let { names, saving, problem, onsave, onask, onclose }: Props = $props();

  let values = $state<Record<string, string>>({});
  let fileNote = $state('');
  let dragging = $state(false);
  let picker = $state<HTMLInputElement>();

  const title = $derived(names.length === 1 ? 'this site needs a key' : 'this site needs its keys');
  const filled = $derived(names.length > 0 && names.every((name) => Boolean(values[name]?.trim())));
  const canSubmit = $derived(filled && !saving);

  function clearValues(): void {
    values = {};
    fileNote = '';
  }

  function close(): void {
    clearValues();
    onclose();
  }

  function applyText(text: string): void {
    const parsed = parseEnv(text);
    const next = { ...values };
    for (const name of names) {
      const found = parsed[name];
      if (found !== undefined && found !== '') {
        next[name] = found;
      }
    }
    values = next;

    const missing = names.filter((name) => !next[name]?.trim());
    fileNote = missing.length > 0 ? `Still missing: ${missing.join(', ')}` : '';
  }

  async function takeFile(file: File | null | undefined): Promise<void> {
    if (!file) {
      return;
    }

    applyText(await file.text());
  }

  async function onPicked(): Promise<void> {
    const file = picker?.files?.[0];
    if (picker) {
      picker.value = '';
    }
    await takeFile(file);
  }

  function onOver(event: DragEvent): void {
    event.preventDefault();
    dragging = true;
  }

  function onLeave(): void {
    dragging = false;
  }

  async function onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    dragging = false;
    await takeFile(event.dataTransfer?.files?.[0]);
  }

  function onSubmit(event: SubmitEvent): void {
    event.preventDefault();
    if (!canSubmit) {
      return;
    }

    const vars = names.map((key) => ({ key, value: values[key].trim() }));
    onsave(vars);
  }
</script>

<div class="keys-shell">
  <Dialog label={title} testid="keys-ask" onescape={close} onclose={close}>
    <form class="card" class:dragging onsubmit={onSubmit} ondragover={onOver} ondragleave={onLeave} ondrop={onDrop}>
      <header>
        <h1>{title}</h1>
        <p class="lead">{names.length === 1 ? 'Paste it here and the site starts. It stays with this project and never goes in the chat.' : 'Paste them here and the site starts. They stay with this project and never go in the chat.'}</p>
      </header>

      <div class="keys">
        {#each names as name (name)}
          {@const hint = hintOf(name)}
          <label class="key">
            <b>{plainName(name)}</b>
            <small>{name}</small>
            {#if hint}<span class="hint">{hint}</span>{/if}
            <input
              type="password"
              autocomplete="off"
              spellcheck="false"
              placeholder="paste it here"
              bind:value={values[name]}
              data-testid="keys-ask-field-{name}"
            />
          </label>
        {/each}
      </div>

      <div class="file-row">
        <button type="button" class="link" onclick={() => picker?.click()} data-testid="keys-ask-choose">
          or choose your .env file
        </button>
        <input bind:this={picker} type="file" hidden onchange={onPicked} data-testid="keys-ask-file" />
        {#if fileNote}<p class="missing" role="status" data-testid="keys-ask-missing">{fileNote}</p>{/if}
      </div>

      {#if problem}
        <p class="problem" role="alert" data-testid="keys-ask-problem">{problem}</p>
      {/if}

      <footer>
        <button type="submit" class="btn" class:off={!canSubmit} disabled={!canSubmit} data-testid="keys-ask-save">
          {saving ? 'saving' : 'start the site'}
        </button>
        <button type="button" class="quiet" onclick={onask} data-testid="keys-ask-help">
          {names.length === 1 ? 'ask your agent what this is' : 'ask your agent what these are'}
        </button>
      </footer>

      <button type="button" class="close" aria-label="Close" onclick={close} data-testid="keys-ask-close">
        <X size={16} />
      </button>
    </form>
  </Dialog>
</div>

<style>
  .keys-shell :global(.box) {
    width: min(520px, 100%);
    padding: 0;
    gap: 0;
    border-radius: 24px;
    overflow: hidden;
  }

  .card {
    position: relative;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 40px;
    background: var(--ui-panel, #191919);
    color: var(--ui-text, #f1efe9);
  }

  .card.dragging {
    outline: 2px solid var(--ui-accent, #ff5100);
    outline-offset: -4px;
  }

  .close {
    position: absolute;
    top: 22px;
    right: 22px;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--ui-surface, rgb(255 255 255 / 0.08));
    color: var(--ui-muted, #a8a49c);
    cursor: pointer;
  }

  header {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  h1 {
    margin: 0;
    padding-right: 48px;
    font-size: 38px;
    font-weight: 500;
    line-height: 1.02;
    letter-spacing: -0.045em;
  }

  .lead {
    margin: 0;
    max-width: 400px;
    color: var(--ui-muted, #a8a49c);
    font-size: 15px;
    line-height: 1.45;
  }

  .keys {
    display: flex;
    flex-direction: column;
    gap: 16px;
    max-height: 45vh;
    overflow-y: auto;
  }

  .key {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .key b {
    font-size: 16px;
    font-weight: 500;
    letter-spacing: -0.02em;
  }

  .key small {
    color: var(--ui-muted, #8b877f);
    font-family: var(--ui-mono, ui-monospace, monospace);
    font-size: 12px;
  }

  .hint {
    color: var(--ui-muted, #9a968e);
    font-size: 13px;
    line-height: 1.35;
  }

  .key input {
    box-sizing: border-box;
    width: 100%;
    height: 48px;
    margin-top: 6px;
    padding: 0 16px;
    border: 1px solid var(--ui-border, #3a3a3a);
    border-radius: 14px;
    background: var(--ui-bg, #111);
    color: var(--ui-text, #f1efe9);
    font: inherit;
    font-size: 15px;
  }

  .file-row {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
  }

  .link,
  .quiet {
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--ui-muted, #a8a49c);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
  }

  .missing {
    margin: 0;
    color: var(--ui-muted, #a8a49c);
    font-size: 13px;
  }

  .problem {
    margin: 0;
    color: #ff453a;
    font-size: 14px;
    line-height: 1.4;
  }

  footer {
    display: flex;
    flex-direction: column;
    gap: 12px;
    align-items: center;
  }

  .btn {
    width: 100%;
    height: 52px;
    padding: 0 26px;
    border: 0;
    border-radius: 26px;
    background: var(--ui-accent, #ff5100);
    color: #fff;
    font: inherit;
    font-size: 17px;
    font-weight: 500;
    letter-spacing: -0.02em;
    cursor: pointer;
  }

  .btn.off {
    background: var(--ui-surface, #2a2a2a);
    color: var(--ui-muted, #77736b);
    cursor: default;
  }
</style>
