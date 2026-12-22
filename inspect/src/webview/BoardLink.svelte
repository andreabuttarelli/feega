<script lang="ts">
  import { parseLink } from '../../../packages/boards/src/kinds';
  import type { Item } from '../../../packages/boards/src/model';
  import { focusEnd } from './board-focus';

  type Props = { item: Item; editing: boolean; onwrite: (content: string) => void; onleave: () => void };

  let { item, editing, onwrite, onleave }: Props = $props();

  const link = $derived(parseLink(item.content));
  const normal = (text: string): string => (/^https?:\/\//i.test(text) ? text : `https://${text}`);

  function commit(e: Event) {
    const value = (e.currentTarget as HTMLInputElement).value.trim();
    value && value !== link?.url && onwrite(normal(value));
    onleave();
  }
</script>

<div class="link" data-testid="board-link">
  {#if link?.image}<img class="picture" src={link.image} alt="" draggable="false" />{/if}
  {#if editing}
    <input class="url" type="url" value={link?.url ?? ''} aria-label="Link address" use:focusEnd onblur={commit} onkeydown={(e) => (e.key === 'Enter' || e.key === 'Escape') && (e.currentTarget as HTMLElement).blur()} />
  {:else if link}
    <span class="title">{link.title || link.domain}</span>
    <span class="domain">{link.domain}</span>
  {:else}
    <span class="domain">Broken link</span>
  {/if}
</div>

<style>
  .link {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 100%;
  }

  .picture {
    width: 100%;
    max-height: 70%;
    border-radius: var(--ui-radius-md);
    object-fit: cover;
    pointer-events: none;
  }

  .title {
    color: var(--ui-text);
    font-size: 22px;
    font-weight: 600;
    letter-spacing: -0.02em;
    line-height: 1.2;
  }

  .domain {
    color: var(--ui-accent-text);
    font-size: 16px;
  }

  .url {
    width: 100%;
    padding: 6px 8px;
    border: 1px solid var(--ui-accent);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 18px;
  }
</style>
