<script lang="ts">
  import { CloudAct } from '../cloud-work';
  import { askCloud, cloudWork } from './cloud-work-state.svelte';

  const bar = $derived(cloudWork.work?.bar ?? null);
  const said = $derived(cloudWork.said);
  const busy = $derived(cloudWork.pending !== null);
</script>

<section class="save" data-testid="cloud-save">
  {#if bar}
    <p class:bad={bar.kind === 'bar'} data-testid="cloud-save-line">
      {#if bar.kind === 'saved' && bar.href}<a href={bar.href} target="_blank" rel="noreferrer">{bar.text}</a>{:else}{bar.text}{/if}
    </p>
  {/if}
  {#if said}
    <p class:bad={!said.ok} role="status" data-testid="cloud-save-said">{said.text} {#if said.url}<a href={said.url} target="_blank" rel="noreferrer">Open it</a>{/if}</p>
  {/if}
  <div class="buttons">
    <button type="button" class="primary" data-testid="cloud-save-button" disabled={busy} aria-busy={cloudWork.pending === CloudAct.Save} onclick={() => askCloud(CloudAct.Save)}>{cloudWork.pending === CloudAct.Save ? 'Saving…' : 'Save to GitHub'}</button>
    <button type="button" data-testid="cloud-pull-button" disabled={busy} aria-busy={cloudWork.pending === CloudAct.Pull} onclick={() => askCloud(CloudAct.Pull)}>{cloudWork.pending === CloudAct.Pull ? 'Opening…' : 'Open pull request'}</button>
  </div>
</section>

<style>
  .save {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    border-top: 1px solid var(--ui-divider);
    font-size: var(--ui-text-sm);
  }

  p {
    margin: 0;
    color: var(--ui-text-2);
  }

  p.bad {
    color: var(--ui-red);
  }

  a {
    color: inherit;
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  button {
    min-height: 32px;
    padding: 0 14px;
    border: 0;
    border-radius: 999px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  button:not(.primary) {
    box-shadow: inset 0 0 0 1px var(--ui-divider);
  }

  button.primary {
    background: var(--ui-orange);
    color: #fff;
    font-weight: 500;
  }

  button:disabled {
    opacity: 0.6;
    cursor: default;
  }

  @media (max-width: 600px) {
    .save {
      border-top: 0;
    }

    button {
      min-height: 44px;
      padding: 0 18px;
    }
  }
</style>
