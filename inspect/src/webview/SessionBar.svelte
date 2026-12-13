<script lang="ts">
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import { SessionState, type SessionView } from '../host/git-session/view';

  type Props = { view: SessionView | null; onapply: () => void; ondiscard: () => void; onchanges: () => void };

  let { view, onapply, ondiscard, onchanges }: Props = $props();

  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
</script>

{#if view}
  <div class="session" data-testid="session-bar" data-state={view.state}>
    {#if view.branch}<span class="branch" data-testid="session-branch" title="Your checked-out branch. Feega never switches it."><GitBranch size={12} />{view.branch}</span>{/if}
    {#if view.state !== SessionState.Off}<span class="count" data-testid="session-count">{plural(view.changes, 'change')} · {plural(view.files, 'file')}</span>{/if}
    <span class="state" data-testid="session-state">{view.label}</span>
    {#if view.dirty.length}<span class="warn" data-testid="session-dirty" title={view.dirty.join(', ')}>{plural(view.dirty.length, 'file')} with your own changes</span>{/if}
    <button type="button" class="act" data-testid="session-changes" onclick={onchanges}>Changes</button>
    {#if view.state !== SessionState.Off}
      <button type="button" class="act" data-testid="session-apply" disabled={!view.canApply} title="Commit this session's changes onto your branch" onclick={onapply}>Apply</button>
      <button type="button" class="act" data-testid="session-discard" disabled={!view.canDiscard} title="Restore every file Feega touched to how it was" onclick={ondiscard}>Discard all</button>
    {/if}
  </div>
{/if}

<style>
  .session {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: var(--ui-space-2);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    white-space: nowrap;
  }

  .branch {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--ui-text);
    font-weight: 500;
  }

  .state {
    padding: 1px 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-hover);
    font-weight: 500;
  }

  [data-state='active'] .state {
    background: color-mix(in srgb, var(--ui-accent) 20%, transparent);
    color: var(--ui-accent);
  }

  .warn {
    color: var(--ui-orange, var(--ui-accent));
  }

  .act {
    padding: 1px 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-full);
    background: transparent;
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .act:hover:not(:disabled) {
    background: var(--ui-hover);
  }

  .act:disabled {
    opacity: 0.45;
    cursor: default;
  }
</style>
