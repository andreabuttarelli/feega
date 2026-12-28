<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { KEY } from '../../messages';
  import BeforeAfterStage from './BeforeAfterStage.svelte';
  import { TITLE_ID, closeBeforeAfter, type BeforeAfter, type BeforeAfterAction } from './before-after.svelte';

  let { shown }: { shown: BeforeAfter } = $props();

  function heard({ data }: MessageEvent) {
    if (data?.type === KEY && data.key === 'Escape') {
      closeBeforeAfter();
    }
  }

  function open(dialog: HTMLDialogElement) {
    const opener = document.activeElement as HTMLElement | null;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('h2')?.focus();
    dialog.querySelector<HTMLElement>('[role=slider]')?.focus();

    return { destroy: () => queueMicrotask(() => opener?.focus()) };
  }

  function act(action: BeforeAfterAction) {
    closeBeforeAfter();
    action.run();
  }
</script>

<svelte:window onmessage={heard} />

<dialog use:open aria-labelledby={TITLE_ID} data-testid="before-after" onclose={closeBeforeAfter}>
  <header>
    <h2 id={TITLE_ID} tabindex="-1">{shown.title}</h2>
    {#each shown.actions ?? [] as action (action.label)}
      <button type="button" class="act {action.tone}" data-testid="before-after-act" onclick={() => act(action)}>{action.label}</button>
    {/each}
    <button type="button" class="close" aria-label="Close before and after" data-testid="before-after-close" onclick={closeBeforeAfter}><X size={16} /></button>
  </header>
  <BeforeAfterStage from={shown.from} to={shown.to} route={shown.route} title={shown.title} width={shown.width} scroll={shown.scroll} />
</dialog>

<style>
  dialog {
    width: calc(100vw - 48px);
    max-width: none;
    height: calc(100vh - 48px);
    max-height: none;
    box-sizing: border-box;
    padding: var(--sh-pad-l);
    border: 1px solid var(--ui-divider);
    border-radius: var(--sh-r-card);
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--sh-text);
  }

  dialog[open] {
    display: flex;
    flex-direction: column;
    gap: var(--sh-pad);
  }

  dialog::backdrop {
    background: rgb(0 0 0 / 0.5);
  }

  header {
    display: flex;
    flex: none;
    gap: var(--sh-gap);
    align-items: center;
  }

  h2 {
    outline: none;
    flex: 1;
    overflow: hidden;
    min-width: 0;
    margin: 0;
    font-size: var(--sh-t18);
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button {
    height: var(--sh-h36);
    border: 0;
    border-radius: 999px;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .act {
    flex: none;
    padding: 0 var(--sh-row-pad);
  }

  .primary {
    background: var(--sh-warm);
    color: #fff;
  }

  .quiet,
  .close {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .close {
    display: grid;
    flex: none;
    width: var(--sh-h36);
    padding: 0;
    place-items: center;
  }

  button:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }
</style>
