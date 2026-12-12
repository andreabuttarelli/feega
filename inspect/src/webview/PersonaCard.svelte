<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { untrack } from 'svelte';
  import { Device, LEVELS, type BuyerPersona, type Level } from '../personas/persona';
  import { avatarSeedOf } from '../personas/persona';
  import { randomSeed } from '../personas/persona';
  import PersonaAvatar from './PersonaAvatar.svelte';
  import Segmented from './Segmented.svelte';

  type Props = { persona: BuyerPersona; onchange: (persona: BuyerPersona) => void; onduplicate: () => void; onremove: () => void };

  let { persona, onchange, onduplicate, onremove }: Props = $props();

  let draft = $state<BuyerPersona>(untrack(() => ({ ...persona })));
  const seed = $derived(avatarSeedOf(persona));
  const LEVEL_OPTIONS = LEVELS.map((level) => ({ value: String(level), label: String(level) }));
  const DEVICE_OPTIONS = Object.values(Device).map((device) => ({ value: device, label: device }));

  $effect(() => {
    draft = { ...persona };
  });

  function commit() {
    if (JSON.stringify(draft) !== JSON.stringify(persona)) {
      onchange({ ...draft });
    }
  }

  const levelOf = (key: 'techSavvy' | 'patience' | 'priceSensitivity') => [() => String(draft[key]), (value: string) => ((draft[key] = Number(value) as Level), commit())] as const;
</script>

<article class="card" data-testid="persona-card" data-slug={persona.slug}>
  <header>
    <button type="button" class="avatar" title="New look" aria-label="Regenerate avatar" data-testid="persona-regenerate" onclick={() => onchange({ ...draft, seed: randomSeed() })}><PersonaAvatar {seed} size={28} /></button>
    <input class="name" aria-label="Name" data-testid="persona-name" bind:value={draft.name} onblur={commit} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    <button type="button" class="icon" title="Duplicate" aria-label="Duplicate persona" data-testid="persona-duplicate" onclick={onduplicate}><Copy size={14} strokeWidth={1.5} /></button>
    <button type="button" class="icon" title="Delete" aria-label="Delete persona" data-testid="persona-delete" onclick={onremove}><Trash2 size={14} strokeWidth={1.5} /></button>
  </header>
  <label>Role<input data-testid="persona-role" bind:value={draft.role} onblur={commit} /></label>
  <label>Company type<input data-testid="persona-company" bind:value={draft.companyType} onblur={commit} /></label>
  <label>Goals<textarea rows="2" data-testid="persona-goals" bind:value={draft.goals} onblur={commit}></textarea></label>
  <label>Frustrations<textarea rows="2" data-testid="persona-frustrations" bind:value={draft.frustrations} onblur={commit}></textarea></label>
  <div class="row"><span>Device</span><Segmented label="Device" options={DEVICE_OPTIONS} bind:value={draft.device} /></div>
  <div class="row"><span>Tech savvy</span><Segmented label="Tech savvy" options={LEVEL_OPTIONS} bind:value={levelOf('techSavvy')[0], levelOf('techSavvy')[1]} /></div>
  <div class="row"><span>Patience</span><Segmented label="Patience" options={LEVEL_OPTIONS} bind:value={levelOf('patience')[0], levelOf('patience')[1]} /></div>
  <div class="row"><span>Price sensitivity</span><Segmented label="Price sensitivity" options={LEVEL_OPTIONS} bind:value={levelOf('priceSensitivity')[0], levelOf('priceSensitivity')[1]} /></div>
  <label>Would pay<input data-testid="persona-pay" bind:value={draft.wouldPay} onblur={commit} /></label>
  <label>Notes<textarea rows="2" data-testid="persona-notes" bind:value={draft.notes} onblur={commit}></textarea></label>
</article>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    padding: var(--ui-space-3);
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  header {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
  }

  .avatar {
    display: block;
    flex: none;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  .avatar:hover {
    outline: 2px solid var(--ui-text-2);
    outline-offset: 1px;
    border-radius: 3px;
  }

  .name {
    flex: 1;
    min-width: 0;
    font-weight: 600;
  }

  label,
  .row {
    display: grid;
    grid-template-columns: 110px 1fr;
    align-items: start;
    gap: var(--ui-space-2);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  input,
  textarea {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    padding: 5px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    resize: vertical;
  }

  input:hover,
  textarea:hover {
    background: var(--ui-input-hover);
  }

  .icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .icon:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }
</style>
