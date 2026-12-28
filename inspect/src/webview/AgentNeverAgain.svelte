<script lang="ts">
  import { NeverWhere, type NeverEntry } from '../never-again/never-again';
  import { ToHost, type HostMessage } from '../messages';

  type Props = { entries: NeverEntry[]; tohost: (message: HostMessage) => void };

  let { entries, tohost }: Props = $props();

  const WHERE: Record<NeverWhere, string> = {
    [NeverWhere.Chat]: 'chat',
    [NeverWhere.Card]: 'decision card',
    [NeverWhere.Phone]: 'phone'
  };

  const when = (at: number): string => new Date(at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });

  const remove = (id: string) => tohost({ kind: ToHost.NeverAgainRemove, id });

  $effect(() => tohost({ kind: ToHost.NeverAgainList }));
</script>

<div class="never" data-testid="agent-never-again">
  <span class="caption" id="never-again-label">Don't suggest again</span>
  {#if entries.length === 0}
    <p class="empty" data-testid="never-again-empty">Nothing here yet.</p>
  {:else}
    <div class="list" role="list" aria-labelledby="never-again-label">
      {#each entries as entry (entry.id)}
        <div class="card" role="listitem" data-testid="never-again-row">
          <div class="info">
            <span class="line">{entry.text}</span>
            <span class="meta">{WHERE[entry.where]}, {when(entry.at)}</span>
          </div>
          <button type="button" class="remove" data-testid="never-again-remove" aria-label="Remove {entry.text}" onclick={() => remove(entry.id)}>Remove</button>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .never {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .caption,
  .meta,
  .empty {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .empty {
    margin: 0;
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .card {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    font-size: var(--ui-text-sm);
  }

  .info {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .line {
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--ui-text);
  }

  .remove {
    flex: none;
    height: var(--ui-hit, 28px);
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .remove:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }
</style>
