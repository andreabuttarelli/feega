<script lang="ts">
  import { ToHost } from '../messages';
  import { git } from './git-state.svelte';
  import { SyncKind, syncOf } from './git-view';
  import { toHost } from './host';

  const SYNC = {
    [SyncKind.Update]: { label: 'Update', message: ToHost.GitUpdate, testid: 'git-update' },
    [SyncKind.Push]: { label: 'Push', message: ToHost.GitPush, testid: 'git-push' }
  } as const;

  const sync = $derived(git.view ? syncOf(git.view) : null);

  function run(kind: SyncKind) {
    git.pending = true;
    git.result = null;
    toHost({ kind: SYNC[kind].message });
  }
</script>

{#if sync}
  {@const action = SYNC[sync.kind]}
  <div class="sync" role="status" data-testid="sync-notice" data-kind={sync.kind}>
    <span class="text" data-testid="sync-text">{sync.text}</span>
    <button type="button" data-testid={action.testid} disabled={git.pending} onclick={() => run(sync.kind)}>{action.label}</button>
  </div>
{/if}

<style>
  .sync {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--ui-space-2);
    margin: 0 var(--ui-space-3) var(--ui-space-2);
    padding: var(--ui-space-2) var(--ui-space-3);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    box-shadow: inset 0 0 0 1px var(--ui-accent);
    font-size: var(--ui-text-sm);
  }

  .text {
    flex: 1;
    min-width: 0;
    color: var(--ui-text);
    font-weight: 600;
  }

  button {
    flex: none;
    height: var(--ui-hit);
    padding: 0 var(--ui-space-3);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  button:disabled {
    opacity: 0.45;
    cursor: default;
  }
</style>
