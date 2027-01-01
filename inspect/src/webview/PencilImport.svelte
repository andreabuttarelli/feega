<script lang="ts">
  import { onMount } from 'svelte';

  type Props = { files: string[]; error: string | null; onlist: () => void; onfile: (file: string) => void; onupload: (name: string, base64: string) => void };

  let { files, error, onlist, onfile, onupload }: Props = $props();

  const CHUNK = 0x8000;

  let chosen = $state('');
  let sent = $state(false);
  let input = $state<HTMLInputElement>();

  const picked = $derived(chosen || files[0] || '');
  const busy = $derived(sent && !error);

  onMount(onlist);

  const base64Of = (bytes: Uint8Array) => btoa(Array.from({ length: Math.ceil(bytes.length / CHUNK) }, (_, at) => String.fromCharCode(...bytes.subarray(at * CHUNK, (at + 1) * CHUNK))).join(''));

  async function upload(file: File | undefined) {
    if (!file) {
      return;
    }
    sent = true;
    onupload(file.name, base64Of(new Uint8Array(await file.arrayBuffer())));
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    void upload(event.dataTransfer?.files[0]);
  }

  function chosenFile(event: Event) {
    const target = event.currentTarget as HTMLInputElement;
    void upload(target.files?.[0]);
    target.value = '';
  }
</script>

<div class="stage" role="region" aria-label="Pencil file" ondragover={(event) => event.preventDefault()} ondrop={drop}>
  <section class="card" data-testid="pencil-card">
    {#if files.length}
      <p class="lead">Which .pen file?</p>
      <select aria-label=".pen file" data-testid="pencil-file" value={picked} onchange={(event) => (chosen = event.currentTarget.value)}>
        {#each files as file (file)}<option value={file}>{file}</option>{/each}
      </select>
      <button type="button" class="primary" data-testid="pencil-feego" disabled={busy} onclick={() => ((sent = true), onfile(picked))}>{busy ? 'Reading' : 'Hand to your agent'}</button>
    {:else}
      <p class="lead">Pick a .pen file.</p>
      <p class="muted">No .pen file in this project yet. Choose one, or drop it here.</p>
    {/if}
    <button type="button" class="other" data-testid="pencil-other" disabled={busy} onclick={() => input?.click()}>Choose another file</button>
    <input type="file" accept=".pen" hidden bind:this={input} onchange={chosenFile} data-testid="pencil-input" />
    <p class="muted">Your agent shows what it would do with each thing and waits for your ok.</p>
  </section>
  {#if error}<p class="error" data-testid="pencil-error">{error}</p>{/if}
</div>

<style>
  .stage {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--ui-space-4);
    width: 100%;
    margin: auto 0;
    padding: var(--ui-space-6) 0;
  }

  .card {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--ui-space-3);
    box-sizing: border-box;
    width: min(460px, 100%);
    padding: 24px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--sh-r-row, 14px);
    background: var(--sh-card, color-mix(in srgb, var(--ui-text) 3%, var(--ui-panel)));
    text-align: center;
  }

  p {
    margin: 0;
  }

  .lead {
    font-size: 16px;
    font-weight: 600;
  }

  .muted {
    color: var(--ui-text-2);
  }

  select {
    height: 40px;
    padding: 0 28px 0 12px;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--sh-panel, var(--ui-input));
    color: var(--ui-text);
    font: inherit;
  }

  button {
    height: 40px;
    padding: 0 24px;
    border: 0;
    border-radius: var(--ui-radius-full);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  button:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .primary {
    background: var(--ui-accent);
    color: var(--ui-on-accent, #fff);
  }

  .other {
    background: var(--sh-raised, var(--ui-input));
    color: var(--ui-text);
  }

  .error {
    color: var(--ui-danger, #f87171);
    text-align: center;
  }
</style>
