<script lang="ts">
  import { slugOf } from '../agents/agent-def';
  import type { FoundView } from '../agents/agent-import/found';
  import AgentAvatar from './AgentAvatar.svelte';
  import AgentMenuHead from './AgentMenuHead.svelte';
  import { Badge } from './agent-badge';
  import { markdown } from './ai-markdown';

  type Props = { item: FoundView; onback: () => void; onimport: () => void; onignore: () => void };

  const AVATAR_PX = 28;
  const NOT_SET = 'Not set';

  let { item, onback, onimport, onignore }: Props = $props();

  const html = $derived(markdown(item.prompt));
</script>

<AgentMenuHead title="Review" {onback} />
<div class="body">
  <div class="who">
    <AgentAvatar seed={slugOf(item.name)} provider="claude" label={item.name} size={AVATAR_PX} badge={Badge.Hidden} />
    <div class="text">
      <p class="name" data-testid="agent-review-name">{item.name}</p>
      <p class="desc">{item.description || 'No description'}</p>
    </div>
  </div>
  <dl class="facts" data-testid="agent-import-detail">
    <dt>Model</dt>
    <dd>{item.model ?? NOT_SET}</dd>
    <dt>Tools</dt>
    <dd>{item.tools?.join(', ') ?? NOT_SET}</dd>
  </dl>
  <p class="label">Instructions</p>
  <div class="prose" data-testid="agent-import-prompt" data-raw={item.prompt}>{@html html}</div>
</div>
<footer class="foot">
  <button type="button" class="solid" data-testid="agent-import-add" onclick={onimport}>Import</button>
  <button type="button" class="quiet" data-testid="agent-import-ignore" onclick={onignore}>Ignore</button>
</footer>

<style>
  .body {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
    padding: 4px 8px 8px;
  }

  .who {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .text {
    min-width: 0;
  }

  p {
    margin: 0;
  }

  .name {
    font-size: var(--ui-text-md);
    font-weight: 500;
  }

  .desc {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    line-height: 1.4;
  }

  .facts {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 2px 12px;
    margin: 0;
    font-size: var(--ui-text-xs);
  }

  .facts dt {
    color: var(--ui-text-3);
  }

  .facts dd {
    margin: 0;
    overflow: hidden;
    color: var(--ui-text-2);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .label {
    margin-top: 2px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .prose {
    flex: 0 1 auto;
    min-height: 72px;
    overflow-y: auto;
    padding: 8px 10px 20px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    mask-image: linear-gradient(to bottom, #000 calc(100% - 24px), transparent);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .prose :global(:first-child) {
    margin-top: 0;
  }

  .prose :global(:last-child) {
    margin-bottom: 0;
  }

  .prose :global(h1),
  .prose :global(h2),
  .prose :global(h3),
  .prose :global(h4) {
    margin: 12px 0 4px;
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  .prose :global(p),
  .prose :global(ul),
  .prose :global(ol) {
    margin: 0 0 6px;
  }

  .prose :global(ul),
  .prose :global(ol) {
    padding-left: 18px;
  }

  .prose :global(code) {
    padding: 0 3px;
    border-radius: var(--ui-radius-xs);
    background: color-mix(in srgb, var(--ui-text) 10%, transparent);
    font-family: var(--ui-mono);
    font-size: 11px;
  }

  .prose :global(pre) {
    margin: 0 0 6px;
    padding: 6px 8px;
    overflow-x: auto;
    border-radius: var(--ui-radius-sm);
    background: color-mix(in srgb, var(--ui-text) 8%, transparent);
  }

  .prose :global(pre code) {
    padding: 0;
    background: none;
  }

  .foot {
    display: flex;
    flex: none;
    align-items: center;
    gap: 6px;
    margin-top: 4px;
    padding: 8px 4px 4px;
    border-top: 1px solid var(--ui-divider);
  }

  .solid,
  .quiet {
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .solid {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .quiet {
    background: none;
    color: var(--ui-text-2);
  }

  .quiet:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .solid:focus-visible,
  .quiet:focus-visible {
    outline: 1px solid var(--ui-accent);
    outline-offset: 1px;
  }
</style>
