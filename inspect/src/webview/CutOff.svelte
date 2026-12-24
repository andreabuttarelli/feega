<script lang="ts">
  import { cutOff } from './cut-off.svelte';
  import { Cut } from './session-watch';

  type Words = { title: string; text: string; button?: string };

  let dialog = $state<HTMLDialogElement>();
  let online = $state(navigator.onLine);

  const WAITING: Words = { title: 'You are not connected', text: 'Trying again. You can edit as soon as it is back.' };
  const OFFLINE: Words = { title: 'No internet connection', text: 'You can edit as soon as it is back.' };
  const WORDS: Partial<Record<Cut, Words>> = {
    [Cut.Away]: { title: 'Your project is not answering', text: 'Still trying. You can also open it again.', button: 'Open again' },
    [Cut.Asleep]: { title: 'Your project went to sleep', text: 'Open it again to keep editing.', button: 'Open again' },
    [Cut.Opening]: { title: 'Opening your project again', text: 'You come back to the same page.' }
  };

  const words = $derived(cutOff.cut === Cut.Waiting ? (online ? WAITING : OFFLINE) : (WORDS[cutOff.cut] ?? null));

  $effect(() => {
    if (words && dialog && !dialog.open) {
      dialog.showModal();
    }
  });
</script>

<svelte:window ononline={() => (online = true)} onoffline={() => (online = false)} />

{#if words}
  <dialog bind:this={dialog} aria-labelledby="cut-off-title" data-testid="cut-off" data-cut={cutOff.cut} oncancel={(event) => event.preventDefault()}>
    <div class="card" role="status">
      {#if !words.button}<span class="spin" aria-hidden="true"></span>{/if}
      <h2 id="cut-off-title">{words.title}</h2>
      <p>{words.text}</p>
      {#if words.button}<button type="button" data-testid="cut-off-open" onclick={cutOff.open}>{words.button}</button>{/if}
    </div>
  </dialog>
{/if}

<style>
  dialog {
    outline: none;
    width: min(340px, calc(100vw - 32px));
    padding: 0;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    color: var(--ui-text);
  }

  dialog::backdrop {
    background: rgb(0 0 0 / 0.55);
  }

  .card {
    text-wrap: balance;
    display: grid;
    justify-items: center;
    gap: 8px;
    padding: 24px 20px;
    text-align: center;
  }

  h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
  }

  p {
    margin: 0;
    color: var(--ui-text-2);
    font-size: 14px;
  }

  button {
    min-height: 44px;
    margin-top: 8px;
    padding: 8px 20px;
    border: 0;
    border-radius: 999px;
    background: var(--ui-orange);
    color: #fff;
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  .spin {
    width: 20px;
    height: 20px;
    margin-bottom: 4px;
    border: 2px solid var(--ui-divider);
    border-top-color: var(--ui-orange);
    border-radius: 50%;
    animation: turn 0.9s linear infinite;
  }

  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }
</style>
