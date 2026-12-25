<script lang="ts">
  import type { ChangeRow } from '../messages';

  type Props = { changes: ChangeRow[]; copyable: boolean; oncopy: () => void; ondiscardall: () => void };

  let { changes, copyable, oncopy, ondiscardall }: Props = $props();

  let confirming = $state(false);

  const files = $derived(new Set(changes.flatMap((change) => change.files)).size || changes.length);

  const focusOnMount = (node: HTMLElement) => node.focus();

  function discard() {
    confirming = false;
    ondiscardall();
  }
</script>

{#if changes.length || copyable}
  <div class="session" data-testid="changes-session">
    {#if confirming}
      <div class="confirm" role="alertdialog" aria-label="Discard all changes" data-testid="discard-confirm">
        <p>Discard changes in {files} {files === 1 ? 'file' : 'files'}? This can't be undone.</p>
        <button type="button" class="fm-row danger" data-testid="discard-yes" onclick={discard}>discard</button>
        <button type="button" class="fm-row" data-testid="discard-cancel" use:focusOnMount onclick={() => (confirming = false)}>cancel</button>
      </div>
    {:else}
      <button type="button" class="fm-row" data-testid="copy-session" onclick={oncopy}>copy for agent</button>
      {#if changes.length}<button type="button" class="fm-row danger" data-testid="discard-all" onclick={() => (confirming = true)}>discard all changes</button>{/if}
    {/if}
  </div>
{/if}

<style>
  .session,
  .confirm {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sh-gap);
  }

  p {
    flex: 1 0 100%;
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--sh-small);
  }

  .fm-row {
    width: auto;
    background: var(--sh-card);
  }

  .danger {
    color: var(--ui-danger, #e5484d);
  }
</style>
