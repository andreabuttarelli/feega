<script lang="ts">
  import { onDestroy } from 'svelte';
  import Download from '@lucide/svelte/icons/download';
  import { saveChatFile, type ChatFile } from './chat-save';

  type Props = { file: ChatFile; testid?: string; label?: string; text?: boolean; small?: boolean; always?: boolean };

  const ERROR_MS = 6000;

  let { file, testid = 'chat-download', label = 'Download', text = false, small = false, always = false }: Props = $props();

  let failed = $state<string | null>(null);
  let saving = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function run(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (saving) {
      return;
    }
    saving = true;
    failed = null;
    clearTimeout(timer);
    const outcome = await saveChatFile(file);
    saving = false;
    if (!outcome.ok && !outcome.cancelled) {
      failed = outcome.reason ?? `Could not save ${file.name}.`;
      timer = setTimeout(() => (failed = null), ERROR_MS);
    }
  }

  onDestroy(() => clearTimeout(timer));
</script>

<button type="button" class="download" class:small class:always class:text data-testid={testid} aria-label={label} title={label} disabled={saving} onclick={run} onkeydown={(event) => event.stopPropagation()}>
  <Download size={small ? 12 : 13} />
  {#if text}<span>Download</span>{/if}
</button>
{#if failed}
  <span class="failed" role="alert" data-testid="chat-save-error">{failed}</span>
{/if}

<style>
  .download {
    all: unset;
    box-sizing: border-box;
    display: inline-grid;
    grid-auto-flow: column;
    place-items: center;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .download:hover:not(:disabled) {
    background: var(--ui-input-hover);
  }

  .download:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .download:focus-visible {
    outline: 1px solid var(--ui-accent);
  }

  .small {
    width: 20px;
    height: 20px;
    padding: 3px;
    border-radius: var(--ui-radius-xs);
    background: transparent;
    color: var(--ui-text-2);
  }

  .small:hover:not(:disabled) {
    background: var(--ui-bg-hover);
    color: var(--ui-text-1);
  }

  .download:not(.always) {
    opacity: 0;
  }

  :global(.has-download:hover) .download,
  :global(.has-download:focus-within) .download,
  .download:focus-visible {
    opacity: 1;
  }

  @media (hover: none) {
    .download {
      opacity: 1;
    }
  }

  .failed {
    position: fixed;
    left: 50%;
    bottom: 24px;
    z-index: 100;
    max-width: min(360px, calc(100vw - 32px));
    padding: 6px 10px;
    transform: translateX(-50%);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    color: var(--ui-orange);
    font-size: var(--ui-text-xs);
    box-shadow: var(--ui-shadow-float);
    pointer-events: none;
  }
</style>
