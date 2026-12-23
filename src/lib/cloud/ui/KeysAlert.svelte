<script lang="ts">
  import { Alert, type KeysAlert } from '$lib/cloud/client/keys-alert';

  type Props = { alert: KeysAlert; onadd: () => void; onask: () => void; onlater: () => void; asked: boolean };

  let { alert, onadd, onask, onlater, asked }: Props = $props();

  const NAMES_SHOWN = 6;

  const shown = $derived(alert.names.slice(0, NAMES_SHOWN));
  const more = $derived(alert.names.length - shown.length);
  const blocking = $derived(alert.kind === Alert.Blocking);
</script>

<aside class="alert" class:blocking role="alert" data-testid="keys-alert" data-kind={alert.kind}>
  <h2>{alert.title}</h2>
  <p>{alert.message}</p>
  {#if shown.length}
    <ul>
      {#each shown as name (name)}<li>{name}</li>{/each}
      {#if more > 0}<li>and {more} more</li>{/if}
    </ul>
  {/if}
  <div class="actions">
    {#if alert.kind !== Alert.AskTeam}
      <button type="button" class="fd-pill primary" onclick={onadd} data-testid="keys-add">Add the keys</button>
      <button type="button" class="fd-pill" onclick={onask} data-testid="keys-ask">{asked ? 'Link copied' : 'Ask a teammate'}</button>
    {/if}
    <button type="button" class="quiet" onclick={onlater} data-testid="keys-later">{alert.kind === Alert.Blocking ? 'Open the editor anyway' : 'Not now'}</button>
  </div>
</aside>

<style>
  .alert {
    position: fixed;
    inset: 24px 16px auto;
    z-index: 50;
    box-sizing: border-box;
    display: grid;
    gap: 8px;
    max-width: 440px;
    margin: 0 auto;
    padding: 16px 20px;
    border: 1px solid rgb(255 255 255 / 0.14);
    border-radius: 16px;
    background: rgb(30 30 30 / 0.96);
    color: #fff;
    font-family: var(--sans);
  }

  .alert button {
    font: inherit;
  }

  .alert.blocking {
    border-color: #ff8a65;
  }

  h2,
  p {
    margin: 0;
  }

  h2 {
    font-size: 17px;
  }

  p {
    font-size: 14px;
    color: rgb(255 255 255 / 0.75);
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-family: ui-monospace, monospace;
    font-size: 12px;
  }

  li {
    padding: 2px 8px;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.1);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-top: 4px;
  }

  .quiet {
    border: 0;
    background: transparent;
    color: rgb(255 255 255 / 0.65);
  }
</style>
