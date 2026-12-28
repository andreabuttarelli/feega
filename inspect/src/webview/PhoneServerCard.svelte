<script lang="ts">
  import EmptyState from './EmptyState.svelte';
  import { ServerAction, ServerState } from '../messages';
  import { ACTION_LABEL, mainActionOf, serverLook } from './server-look';

  type Props = {
    server: ServerState;
    phase: string | null;
    reason: string;
    actions: ServerAction[];
    fix: { label: string; run: () => void } | null;
    onact: (action: ServerAction) => void;
    onattach: ((url: string) => void) | null;
    address: string;
  };

  let { server, phase, reason, actions, fix, onact, onattach, address = $bindable() }: Props = $props();

  const MAIN_LABEL: Partial<Record<ServerAction, string>> = {
    [ServerAction.Start]: 'start',
    [ServerAction.ShowLogs]: 'show logs'
  };

  const main = $derived.by(() => {
    if (fix) {
      return fix;
    }
    const action = mainActionOf(actions);

    return { label: MAIN_LABEL[action]!, run: () => onact(action) };
  });
  const others = $derived(actions.filter((action) => main.label !== MAIN_LABEL[action]));
</script>

<div class="server" data-testid="server-card" data-state={server}>
  <EmptyState line={serverLook(server).label} action={main.label} onaction={main.run}>
    {#if phase}<p class="detail">{phase}</p>{/if}
    {#if reason}<pre class="detail reason">{reason}</pre>{/if}
    <div class="others">
      {#each others as action (action)}
        <button type="button" data-action={action} onclick={() => onact(action)}>{ACTION_LABEL[action]}</button>
      {/each}
    </div>
    {#if onattach}
      <form onsubmit={(event) => (event.preventDefault(), address.trim() && onattach(address))}>
        <input bind:value={address} aria-label="Dev server address" data-testid="attach-url" placeholder="http://localhost:5173" spellcheck="false" autocapitalize="off" autocomplete="off" />
        <button type="submit">Attach to a running server</button>
      </form>
    {/if}
  </EmptyState>
</div>

<style>
  .server {
    position: absolute;
    inset: 0;
    z-index: 3;
    overflow-y: auto;
    background: var(--ui-panel);
  }

  .server :global(.empty) {
    box-sizing: border-box;
    height: auto;
    min-height: 100%;
    padding: var(--ui-space-4);
  }

  .server :global(.empty > button) {
    flex: none;
    min-height: 44px;
  }

  .detail {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--sh-t15);
  }

  .reason {
    box-sizing: border-box;
    flex: none;
    width: 100%;
    max-height: 120px;
    overflow: auto;
    font-size: var(--sh-t13);
    text-align: left;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .others,
  form {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    width: 100%;
  }

  .others button,
  form button,
  input {
    box-sizing: border-box;
    min-height: 44px;
    padding: 0 16px;
    border: 0;
    border-radius: 22px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t15);
  }

  input {
    width: 100%;
    font-size: var(--sh-t16);
    text-align: center;
  }
</style>
