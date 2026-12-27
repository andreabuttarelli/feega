<script lang="ts">
  import Cloud from '@lucide/svelte/icons/cloud';
  import { onMount, untrack } from 'svelte';
  import { TEMPLATE_LABELS, Template } from '../../../../cli/lib/scaffold/templates';
  import { FRAMEWORK_LABEL } from '../../../../packages/home-ui/src/new-project/defaults';
  import { Framework } from '../../../../packages/home-ui/src/new-project/model';
  import Dialog from '../Dialog.svelte';
  import { DialogSize } from '../dialog';
  import { desktopShell } from '../host';
  import { BringKind, type AskedBring, type BringAsk } from './bring';
  import { closeBring } from './bring.svelte';
  import type { HomeView } from './home-bridge';
  import { hostPorts } from './product/new-project-ports';

  const HOME_PATH = /^\/Users\/[^/]+/;
  const TITLE: Record<AskedBring, string> = { [BringKind.Clone]: 'clone a repository', [BringKind.Template]: 'start from a template' };
  const VERB: Record<AskedBring, string> = { [BringKind.Clone]: 'clone', [BringKind.Template]: 'create' };

  let { kind, url }: { kind: AskedBring; url: string } = $props();

  const bridge = desktopShell!.home!;
  const product = bridge.product!;
  let view = $state<HomeView | null>(null);
  let address = $state(untrack(() => url));
  let name = $state('');
  let parent = $state('');
  let template = $state(Template.Landing);
  let framework = $state(Framework.ReactVite);
  let line = $state('');
  let problem = $state('');
  let running = $state<AbortController | null>(null);

  const cloud = $derived((view?.cloud ?? []).filter((one) => one.cloneUrl));
  const folder = $derived((parent || view?.documents || '').replace(HOME_PATH, '~'));
  const ready = $derived(kind === BringKind.Template || address.trim().length > 0);

  const asked = (): BringAsk => (kind === BringKind.Clone ? { kind, url: address, parent } : { kind, template, framework, name, parent });

  async function start() {
    if (running || !ready) {
      return;
    }
    const control = new AbortController();
    running = control;
    problem = '';
    line = '';
    const made = await hostPorts(product).bringer.bring(asked(), (next) => (line = next), control.signal);
    running = null;
    if (made.ok || control.signal.aborted) {
      closeBring();
      return;
    }
    problem = made.reason;
  }

  function cancel() {
    if (!running) {
      closeBring();
      return;
    }
    running.abort();
    line = 'cancelling…';
  }

  async function pickParent() {
    parent = (await product.pickParent()) ?? parent;
  }

  onMount(() => {
    void bridge.state().then((state) => (view = state));
    url && void start();
  });
</script>

<Dialog label={TITLE[kind]} testid="bring-dialog" size={DialogSize.Small} onescape={cancel} onclose={cancel}>
  <h2>{TITLE[kind]}</h2>
  <form onsubmit={(event) => (event.preventDefault(), void start())}>
    <fieldset disabled={running !== null}>
      {#if kind === BringKind.Clone}
        <input aria-label="repository address" placeholder="https://github.com/you/project" data-testid="bring-address" bind:value={address} />
        {#if cloud.length}
          <span class="label">your cloud projects</span>
          <div class="chips">{#each cloud as one (one.id)}<button type="button" class:on={address === one.cloneUrl} onclick={() => (address = one.cloneUrl!)}><Cloud size={14} />{one.name}</button>{/each}</div>
        {/if}
      {:else}
        <span class="label">template</span>
        <div class="chips">{#each Object.values(Template) as one (one)}<button type="button" class:on={template === one} aria-pressed={template === one} onclick={() => (template = one)}>{TEMPLATE_LABELS[one].toLowerCase()}</button>{/each}</div>
        <span class="label">built with</span>
        <div class="chips">{#each Object.values(Framework) as one (one)}<button type="button" class:on={framework === one} aria-pressed={framework === one} onclick={() => (framework = one)}>{FRAMEWORK_LABEL[one]}</button>{/each}</div>
        <span class="label">name</span>
        <input aria-label="name of the project" placeholder="my-project" data-testid="bring-name" bind:value={name} />
      {/if}
      <span class="label">folder</span>
      <div class="chips"><button type="button" class="folder" data-testid="bring-folder" onclick={pickParent}>{folder}</button></div>
    </fieldset>
    {#if running}<p class="line" role="status" data-testid="bring-line">{line || 'starting…'}</p>{/if}
    {#if problem}<p class="problem" role="alert" data-testid="bring-problem">{problem}</p>{/if}
    <footer>
      <button type="button" data-testid="bring-cancel" onclick={cancel}>cancel</button>
      {#if !running}<button type="submit" class="confirm" data-testid="bring-go" disabled={!ready}>{VERB[kind]}</button>{/if}
    </footer>
  </form>
</Dialog>

<style>
  h2 {
    margin: 0;
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  form,
  fieldset {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  fieldset:disabled {
    opacity: 0.5;
  }

  .label {
    color: var(--ui-text-3);
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--ui-space-2);
  }

  input,
  button {
    height: 30px;
    box-sizing: border-box;
    padding: 0 var(--ui-space-4);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  button {
    display: flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
  }

  button:disabled {
    cursor: default;
    opacity: 0.5;
  }

  button.on {
    background: var(--ui-input-hover);
    box-shadow: inset 0 0 0 1px var(--ui-text-3);
  }

  .folder {
    display: block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .line {
    margin: 0;
    color: var(--ui-text-3);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .problem {
    margin: 0;
    color: var(--ui-danger, #ff6b5f);
    overflow-wrap: anywhere;
  }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: var(--ui-space-3);
  }

  .confirm {
    background: var(--ui-text);
    color: var(--ui-panel);
    font-weight: 500;
  }
</style>
