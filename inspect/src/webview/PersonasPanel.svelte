<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import { avatarSeedOf } from '../personas/persona';
  import { suggestPrompt } from '../personas/prompts';
  import { personasShared } from './personas-view.svelte';
  import PersonaCard from './PersonaCard.svelte';
  import PersonaEditor from './PersonaEditor.svelte';

  type Props = { view?: typeof personasShared; onask?: (prompt: string) => void };

  let { view = personasShared, onask }: Props = $props();

  const KEEPS_OPEN = '[data-testid=persona-card], [data-testid=persona-editor], [data-testid=persona-add]';

  let selectedSlug = $state<string | null>(null);

  const selected = $derived(view.personas.find((one) => one.slug === selectedSlug) ?? null);

  const generate = () => (onask ? onask(suggestPrompt()) : void navigator.clipboard.writeText(suggestPrompt()));

  function outside(event: PointerEvent) {
    if (selected && !(event.target as Element).closest(KEEPS_OPEN)) {
      selectedSlug = null;
    }
  }

  function escape(event: KeyboardEvent) {
    if (event.key === 'Escape' && selected) {
      selectedSlug = null;
    }
  }

  function remove(slug: string) {
    selectedSlug = null;
    view.remove(slug);
  }
</script>

<svelte:window onpointerdown={outside} onkeydown={escape} />

<section class="personas" data-testid="personas-panel">
  <div class="gallery">
    <header>
      <div class="heading">
        <h3>Personas</h3>
        <span class="hint">Your buyers. Agents play them in tests and reviews.</span>
      </div>
      <button type="button" class="quiet" data-testid="persona-generate" title={onask ? 'Ask your agent to draft personas from your site' : 'Copy a prompt for your agent'} onclick={generate}><Sparkles size={14} strokeWidth={1.5} />{onask ? 'Generate from my site' : 'Copy prompt: generate from my site'}</button>
      <button type="button" class="quiet" data-testid="persona-add" onclick={view.add}><Plus size={14} strokeWidth={1.5} />Add persona</button>
    </header>
    {#if view.personas.length === 0}
      <p class="empty" data-testid="personas-empty">No personas yet. Add one, or let your agent draft some from your site.</p>
    {/if}
    <div class="grid">
      {#each view.personas as persona (persona.slug)}
        <PersonaCard {persona} selected={persona.slug === selectedSlug} onselect={() => (selectedSlug = persona.slug)} />
      {/each}
    </div>
  </div>
  {#if selected}
    <PersonaEditor persona={selected} seeds={view.personas.map(avatarSeedOf)} at={view.personas.indexOf(selected)} onchange={view.save} onduplicate={() => view.duplicate(selected)} onremove={() => remove(selected.slug)} onclose={() => (selectedSlug = null)} />
  {/if}
</section>

<style>
  .personas {
    display: flex;
    height: 100%;
    min-height: 0;
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .gallery {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 32px;
    min-width: 0;
    padding: 32px 40px;
    overflow: auto;
  }

  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--ui-space-2);
  }

  .heading {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 200px;
  }

  h3 {
    margin: 0;
    font-size: 20px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .hint {
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .empty {
    margin: 0;
    color: var(--ui-text-2);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 20px;
    align-items: stretch;
  }

  .quiet {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    padding: 0 12px;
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
