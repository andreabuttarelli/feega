<script lang="ts">
  import { By, Scope, Status } from '../memory/memory-kinds';
  import type { MemoryView } from '../memory/memory-view';
  import { ToHost, type HostMessage } from '../messages';

  type Props = { slug: string; name: string; view: MemoryView | undefined; tohost: (message: HostMessage) => void };

  let { slug, name, view, tohost }: Props = $props();

  let scope = $state<Scope>(Scope.Agent);
  let draft = $state<string | null>(null);

  const TABS: { scope: Scope; label: (name: string) => string }[] = [
    { scope: Scope.Agent, label: (agent) => agent },
    { scope: Scope.Shared, label: () => 'Project' }
  ];
  const WHO: Record<By, string> = { [By.Agent]: 'agent', [By.User]: 'you' };

  const part = $derived(view ? (scope === Scope.Agent ? view.agent : view.shared) : undefined);
  const shown = $derived(draft ?? part?.text ?? '');
  const when = (at: number): string => new Date(at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });

  $effect(() => tohost({ kind: ToHost.MemoryAsk, slug }));

  $effect(() => {
    view;
    draft = null;
  });

  function save() {
    if (!part || draft === null || draft === part.text) {
      draft = null;
      return;
    }
    tohost({ kind: ToHost.MemorySave, slug, scope, text: draft, base: part.version });
  }

  const decide = (id: string, approve: boolean) => tohost({ kind: ToHost.MemoryDecide, slug, id, approve });
</script>

<div class="memory" data-testid="agent-memory">
  <span class="caption" id="memory-label">Memory</span>
  <div class="tabs" role="radiogroup" aria-labelledby="memory-label">
    {#each TABS as tab (tab.scope)}
      <button type="button" role="radio" class:on={scope === tab.scope} aria-checked={scope === tab.scope} data-testid="memory-tab-{tab.scope}" onclick={() => ((draft = null), (scope = tab.scope))}>{tab.label(name)}</button>
    {/each}
  </div>
  {#if view?.notice}<div class="notice" data-testid="memory-notice">{view.notice}</div>{/if}
  <textarea
    aria-label="{scope === Scope.Agent ? name : 'Project'} memory"
    placeholder="One note per line, starting with a dash"
    value={shown}
    disabled={!view}
    data-testid="memory-text"
    oninput={(e) => (draft = e.currentTarget.value)}
    onblur={save}
  ></textarea>
  {#if part}<span class="file" data-testid="memory-file">{part.file}</span>{/if}

  {#if view && view.pending.length > 0}
    <div class="group" data-testid="memory-pending">
      <span class="caption">Waiting for you</span>
      {#each view.pending as row (row.id)}
        <div class="card">
          <span class="line">{row.line}</span>
          <span class="meta">{row.taint}</span>
          <span class="actions">
            <button type="button" class="allow" data-testid="memory-allow" onclick={() => decide(row.id, true)}>Allow</button>
            <button type="button" data-testid="memory-deny" onclick={() => decide(row.id, false)}>Deny</button>
          </span>
        </div>
      {/each}
    </div>
  {/if}

  {#if view && view.recent.length > 0}
    <div class="group" data-testid="memory-recent">
      <span class="caption">Recent changes</span>
      {#each view.recent as row (row.id)}
        <div class="change" data-testid="memory-change">
          <span class="line">{row.line}</span>
          <span class="meta">{WHO[row.by]}, {when(row.at)}{row.status === Status.Applied ? '' : `, ${row.status}`}</span>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .memory {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .caption,
  .file,
  .meta {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .tabs {
    display: flex;
    gap: 2px;
    height: var(--ui-hit, 28px);
    padding: 2px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .tabs button {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    padding: 0 8px;
    border: 0;
    border-radius: 3px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .tabs button.on {
    background: var(--ui-bg, var(--ui-input));
    color: var(--ui-text);
    box-shadow: 0 0 0 1px var(--ui-border, rgba(127, 127, 127, 0.3));
  }

  textarea {
    box-sizing: border-box;
    width: 100%;
    min-height: 96px;
    padding: 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    outline: none;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    resize: none;
    field-sizing: content;
  }

  textarea:focus-visible {
    box-shadow: 0 0 0 1px var(--ui-accent);
  }

  .notice {
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .group {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .card,
  .change {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    font-size: var(--ui-text-sm);
  }

  .line {
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--ui-text);
  }

  .actions {
    display: flex;
    gap: 6px;
    justify-content: flex-end;
    padding-top: 4px;
  }

  .actions button {
    height: var(--ui-hit, 28px);
    padding: 0 12px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .actions button:hover {
    background: var(--ui-input-hover);
  }

  .actions button.allow {
    border-color: transparent;
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }
</style>
