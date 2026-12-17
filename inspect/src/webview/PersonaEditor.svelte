<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import X from '@lucide/svelte/icons/x';
  import { untrack } from 'svelte';
  import { Device, LEVELS, avatarSeedOf, type BuyerPersona, type Level } from '../personas/persona';
  import { nextSeed } from '../agents/avatar-look';
  import PersonaAvatar from './PersonaAvatar.svelte';
  import Segmented from './Segmented.svelte';

  type Props = { persona: BuyerPersona; seeds: string[]; at: number; onchange: (persona: BuyerPersona) => void; onduplicate: () => void; onremove: () => void; onclose: () => void };

  let { persona, seeds, at, onchange, onduplicate, onremove, onclose }: Props = $props();

  const AVATAR_SIZE = 96;
  const LEVEL_OPTIONS = LEVELS.map((level) => ({ value: String(level), label: String(level) }));
  const DEVICE_OPTIONS = Object.values(Device).map((device) => ({ value: device, label: device }));

  let draft = $state<BuyerPersona>(untrack(() => ({ ...persona })));
  const seed = $derived(avatarSeedOf(persona));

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

<aside class="editor" data-testid="persona-editor" data-slug={persona.slug}>
  <header>
    <span class="title">Persona</span>
    <button type="button" class="icon" title="Duplicate" aria-label="Duplicate persona" data-testid="persona-duplicate" onclick={onduplicate}><Copy size={14} strokeWidth={1.5} /></button>
    <button type="button" class="icon" title="Delete" aria-label="Delete persona" data-testid="persona-delete" onclick={onremove}><Trash2 size={14} strokeWidth={1.5} /></button>
    <button type="button" class="icon" title="Close" aria-label="Close editor" data-testid="persona-close" onclick={onclose}><X size={14} strokeWidth={1.5} /></button>
  </header>

  <div class="body">
    <div class="look">
      <PersonaAvatar {seed} size={AVATAR_SIZE} />
      <button type="button" class="quiet" title="Pick another character" data-testid="persona-regenerate" onclick={() => onchange({ ...draft, seed: nextSeed(seeds, at) })}><RefreshCw size={13} strokeWidth={1.5} />New character</button>
    </div>

    <label>Name<input data-testid="persona-name" bind:value={draft.name} onblur={commit} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
    <label>Role<input data-testid="persona-role" bind:value={draft.role} onblur={commit} /></label>
    <label>Company type<input data-testid="persona-company" bind:value={draft.companyType} onblur={commit} /></label>
    <label>Goals<textarea rows="3" data-testid="persona-goals" bind:value={draft.goals} onblur={commit}></textarea></label>
    <label>Frustrations<textarea rows="3" data-testid="persona-frustrations" bind:value={draft.frustrations} onblur={commit}></textarea></label>

    <div class="field"><span>Device</span><Segmented label="Device" options={DEVICE_OPTIONS} bind:value={draft.device} /></div>
    <div class="field"><span>Tech savvy</span><Segmented label="Tech savvy" options={LEVEL_OPTIONS} bind:value={levelOf('techSavvy')[0], levelOf('techSavvy')[1]} /></div>
    <div class="field"><span>Patience</span><Segmented label="Patience" options={LEVEL_OPTIONS} bind:value={levelOf('patience')[0], levelOf('patience')[1]} /></div>
    <div class="field"><span>Price sensitivity</span><Segmented label="Price sensitivity" options={LEVEL_OPTIONS} bind:value={levelOf('priceSensitivity')[0], levelOf('priceSensitivity')[1]} /></div>

    <label>Would pay<input data-testid="persona-pay" bind:value={draft.wouldPay} onblur={commit} /></label>
    <label>Notes<textarea rows="3" data-testid="persona-notes" bind:value={draft.notes} onblur={commit}></textarea></label>
  </div>
</aside>

<style>
  .editor {
    display: flex;
    flex: none;
    flex-direction: column;
    width: 300px;
    min-height: 0;
    border-left: 1px solid var(--ui-divider);
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  header {
    display: flex;
    align-items: center;
    gap: 2px;
    height: 40px;
    padding: 0 var(--ui-space-3);
    border-bottom: 1px solid var(--ui-divider);
  }

  .title {
    flex: 1;
    font-weight: 600;
  }

  .body {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--ui-space-3);
    min-height: 0;
    padding: var(--ui-space-3);
    overflow: auto;
  }

  .look {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--ui-space-2);
    padding: var(--ui-space-2) 0 var(--ui-space-3);
  }

  label,
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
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
