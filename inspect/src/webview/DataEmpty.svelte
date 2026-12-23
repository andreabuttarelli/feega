<script lang="ts">
  import BookOpen from '@lucide/svelte/icons/book-open';
  import Copy from '@lucide/svelte/icons/copy';
  import Database from '@lucide/svelte/icons/database';
  import MessageSquare from '@lucide/svelte/icons/message-square';
  import { DataEmptyKind, dataAgentPrompt } from './data-agent-prompt';
  import { DATA_VIEWS_DOCS_URL, copyPrompt } from './data-views';
  import { CopyState } from './share-view';

  let { kind = DataEmptyKind.Fresh, title = '', onlink, onagent }: { kind?: DataEmptyKind; title?: string; onlink?: (url: string) => void; onagent: (prompt: string) => void } = $props();

  let copied = $state(CopyState.Idle);
  const copy = () => copyPrompt((text) => (navigator.clipboard?.writeText(text) ?? Promise.resolve()), (state) => (copied = state));
</script>

<div class="empty" data-testid="data-onboarding">
  <span class="mark"><Database size={20} /></span>
  <h2>{kind === DataEmptyKind.Fresh ? 'See and edit your data' : 'No rows yet'}</h2>
  <p>{kind === DataEmptyKind.Fresh ? 'Ask your agent to create a view of your data, such as signups, orders or testimonials. It will appear on the left.' : 'This view has nothing to show. Ask your agent to find out why.'}</p>
  <div class="actions">
    <button type="button" class="solid" data-testid="data-empty-agent" onclick={() => onagent(dataAgentPrompt(kind, title))}><MessageSquare size={14} />Ask your agent</button>
    <button type="button" class="ghost" data-testid="data-empty-copy" onclick={copy}><Copy size={14} />{copied === CopyState.Copied ? 'Copied' : 'Copy prompt for your agent'}</button>
    {#if onlink}<button type="button" class="ghost" data-testid="data-empty-docs" onclick={() => onlink(DATA_VIEWS_DOCS_URL)}><BookOpen size={14} />Read the docs</button>{/if}
  </div>
</div>

<style>
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    padding: 24px;
    text-align: center;
    color: var(--ui-text);
  }

  .mark {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-accent) 16%, transparent);
    color: var(--ui-accent);
  }

  h2 {
    margin: 4px 0 0;
    font-size: 18px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  p {
    max-width: 380px;
    margin: 0;
    color: var(--ui-text-2);
    line-height: 1.5;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    margin-top: 8px;
  }

  .solid,
  .ghost {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-full);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .solid {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .ghost {
    background: var(--ui-input);
    color: var(--ui-text);
  }
</style>
