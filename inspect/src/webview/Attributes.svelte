<script lang="ts">
  import { ToHost, type Palette, type Pick } from '../messages';
  import { attributeLabel, editableAttributes } from './attribute-fields';
  import ColourSwatch from './ColourSwatch.svelte';
  import { toHost } from './host';
  import { ImageSource, imageSource, readAsBase64 } from './image-file.svelte';
  import { sourceText } from './page-bridge';
  import SectionHead from './SectionHead.svelte';
  import { builtInKey, isOpen } from './section-folds';

  let { pick, palette, closed, ontoggle }: { pick: Pick; palette: Palette; closed: string[]; ontoggle: (key: string) => void } = $props();

  const key = builtInKey('Attributes');
  const IMAGE_SOURCE = 'src';

  let fileInput: HTMLInputElement | undefined = $state();

  const at = $derived(sourceText(pick.source));
  const fields = $derived(editableAttributes(pick.attributes));
  const variables = $derived(pick.variables ?? []);

  const write = (name: string, value: string) => toHost({ kind: ToHost.Attribute, at, name, value });

  function replaceImage() {
    if (imageSource === ImageSource.Host) {
      toHost({ kind: ToHost.ImageReplace, at });
      return;
    }
    fileInput?.click();
  }

  async function uploaded(e: Event & { currentTarget: HTMLInputElement }) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    file && toHost({ kind: ToHost.ImageReplace, at, name: file.name, data: await readAsBase64(file) });
  }
</script>

{#if fields.length || variables.length}
  <section data-section="Attributes" data-testid="attributes">
    <SectionHead title="Attributes" open={isOpen(closed, key)} ontoggle={() => ontoggle(key)} />
    {#if isOpen(closed, key)}
    {#each fields as field (field.name)}
      <div class="row" data-row={field.name}>
        <span class="label" title={field.name}>{attributeLabel(field.name)}</span>
        <div class="control">
          {#if field.options.length}
            <select class="text" value={field.value} aria-label={field.name} data-field={field.name} onchange={(e) => write(field.name, e.currentTarget.value)}>
              {#each field.options as option (option)}
                <option value={option}>{option}</option>
              {/each}
            </select>
          {:else}
            <input type="text" class="text" value={field.value} aria-label={field.name} data-field={field.name} onchange={(e) => write(field.name, e.currentTarget.value)} />
          {/if}
          {#if field.name === IMAGE_SOURCE}
            <button type="button" class="replace" data-field="replace-image" onclick={replaceImage}>Replace</button>
            <input bind:this={fileInput} type="file" accept="image/*" hidden onchange={uploaded} />
          {/if}
        </div>
      </div>
    {/each}
    {#each variables as variable (variable.name)}
      <div class="row" data-row={variable.name}>
        <span class="label" title={variable.name}>{attributeLabel(variable.name)}</span>
        <div class="control">
          <ColourSwatch value={variable.value} {palette} label={variable.name} onchange={(chosen) => write(variable.name, chosen.css)} />
        </div>
      </div>
    {/each}
    {/if}
  </section>
{/if}

<style>
  section {
    --label-w: 88px;
    padding: 4px 0 10px;
    border-bottom: 1px solid var(--ui-divider);
    font-size: var(--ui-text-sm);
  }

  section:has(:global(> .head [aria-expanded='false'])) {
    padding: 2px 0;
  }

  .row {
    display: grid;
    grid-template-columns: var(--label-w) minmax(0, 1fr);
    align-items: center;
    gap: 8px;
    min-height: 31px;
    padding: 3px 12px;
  }

  .label {
    overflow: hidden;
    color: var(--ui-text-2);
    font-size: 11.5px;
    font-weight: 450;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .control {
    display: flex;
    gap: 5px;
    min-width: 0;
  }

  .text {
    flex: 1;
    box-sizing: border-box;
    min-width: 0;
    height: 29px;
    padding: 0 9px;
    border: 1px solid var(--ui-field-border);
    border-radius: 7px;
    background: var(--ui-input);
    box-shadow: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 12px;
    transition: border-color 120ms ease, background-color 120ms ease, box-shadow 120ms ease;
  }

  .replace {
    flex: none;
    box-sizing: border-box;
    height: 29px;
    padding: 0 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: 7px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    transition: border-color 120ms ease, background-color 120ms ease;
  }

  .replace:hover {
    border-color: var(--ui-field-border-hover);
    background: color-mix(in srgb, var(--ui-text) 5%, var(--ui-input));
  }

  .text:hover {
    border-color: var(--ui-field-border-hover);
    box-shadow: none;
  }

  .text:focus {
    border-color: var(--ui-accent);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--ui-accent) 22%, transparent);
    outline: none;
  }
</style>
