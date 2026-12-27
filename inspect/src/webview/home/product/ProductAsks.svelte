<script lang="ts">
  import { FRAMEWORK_LABEL } from '../../../../../packages/home-ui/src/new-project/defaults';
  import { AUTOMATIC, Framework, type FrameworkChoice } from '../../../../../packages/home-ui/src/new-project/model';
  import { product } from './product.svelte';

  const HOME_PATH = /^\/Users\/[^/]+/;
  const NAME = 'my-project';
  const CHOICES: [FrameworkChoice, string][] = [[AUTOMATIC, 'automatic'], ...Object.values(Framework).map((one): [FrameworkChoice, string] => [one, FRAMEWORK_LABEL[one]])];

  let { onconnect }: { onconnect: () => void } = $props();
</script>

{#if product.connect}<button type="button" class="connect" data-testid="product-connect" onclick={onconnect}>{product.connect}</button>{/if}
{#if product.options && product.state && product.flow}
  {@const { options } = product.state}
  {@const api = product.flow.options}
  <div class="card" data-testid="product-options">
    <span class="label">built with</span>
    <div class="row">{#each CHOICES as [choice, label] (choice)}<button type="button" class:on={choice === options.framework} onclick={() => api.set({ framework: choice })}>{label}</button>{/each}</div>
    <span class="label">name</span>
    <input aria-label="Name of the project" placeholder={NAME} value={options.name} onchange={(event) => api.set({ name: event.currentTarget.value.trim() || NAME })} onkeydown={(event) => event.stopPropagation()} />
    <span class="label">folder</span>
    <div class="row"><button type="button" class="folder" onclick={api.pickFolder}>{options.folder.replace(HOME_PATH, '~')}</button></div>
  </div>
{/if}

<style>
  .card {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 6px;
    padding: 12px;
    border-radius: var(--sh-r-card);
    background: var(--sh-card);
  }

  .label {
    color: var(--ui-text-3);
    font-size: var(--sh-t12);
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin-bottom: 4px;
  }

  button,
  input {
    height: var(--sh-h28);
    box-sizing: border-box;
    padding: 0 11px;
    border: 0;
    border-radius: 14px;
    background: var(--sh-hover);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t12);
  }

  button {
    cursor: pointer;
  }

  button.on,
  button:hover {
    background: var(--sh-press);
    color: var(--ui-text);
  }

  .folder {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .connect,
  .connect:hover {
    align-self: flex-start;
    background: var(--ui-orange);
    color: #fff;
  }
</style>
