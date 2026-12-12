<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import { suggestPrompt } from '../personas/prompts';
  import { personasShared } from './personas-view.svelte';
  import PersonaCard from './PersonaCard.svelte';

  type Props = { view?: typeof personasShared; onask?: (prompt: string) => void };

  let { view = personasShared, onask }: Props = $props();

  const generate = () => (onask ? onask(suggestPrompt()) : void navigator.clipboard.writeText(suggestPrompt()));
</script>

<section class="personas" data-testid="personas-panel">
  <header>
    <h3>Personas</h3>
    <span class="hint">Your buyers. Agents play them in tests and reviews. Saved in .feega/personas.</span>
    <button type="button" class="quiet" data-testid="persona-generate" title={onask ? 'Ask your agent to draft personas from your site' : 'Copy a prompt for your agent'} onclick={generate}>{onask ? 'Generate from my site' : 'Copy prompt: generate from my site'}</button>
    <button type="button" class="quiet" data-testid="persona-add" onclick={view.add}><Plus size={14} strokeWidth={1.5} />Add persona</button>
  </header>
  {#if view.personas.length === 0}
    <p class="empty" data-testid="personas-empty">No personas yet. Add one, or let your agent draft some from your site.</p>
  {/if}
  <div class="grid">
    {#each view.personas as persona (persona.slug)}
      <PersonaCard {persona} onchange={view.save} onduplicate={() => view.duplicate(persona)} onremove={() => view.remove(persona.slug)} />
    {/each}
  </div>
</section>

<style>
  .personas {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
    padding: var(--ui-space-4);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--ui-space-2);
  }

  h3 {
    margin: 0;
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  .hint {
    flex: 1;
    min-width: 200px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .empty {
    margin: 0;
    color: var(--ui-text-2);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: var(--ui-space-3);
    align-items: start;
  }

  .quiet {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .quiet:hover {
    background: var(--ui-input-hover);
  }
</style>
