<script lang="ts">
  import AppWindow from '@lucide/svelte/icons/app-window';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Folder from '@lucide/svelte/icons/folder';
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
  import Paperclip from '@lucide/svelte/icons/paperclip';
  import X from '@lucide/svelte/icons/x';
  import type { AcpId } from '../../host/ai/acp-agents';
  import { AiState, ToHost, type HostMessage } from '../../messages';
  import AiPanel from '../AiPanel.svelte';
  import type { HomeChat } from './home-chat';
  import type { HomeView } from './home-bridge';
  import { Making, Where, begin, dropRepository, findFolder, leaveStart, pickPlace, pickRepository, start, typed, useAddress } from './new-project.svelte';

  const PLACEHOLDER = 'what do you want to make?';
  const NAME_PLACEHOLDER = 'name your project';
  const HOME_PATH = /^\/(Users|home)\/[^/]+/;
  const NAME_WAIT_MS = 200;

  type Props = { view: HomeView | null; landed: () => boolean; tohost: (message: HostMessage) => void; onprovider: (id: string) => void };

  let { view, landed, tohost, onprovider }: Props = $props();

  let box = $state<HTMLElement>();
  const design = $derived(start.making === Making.Design);
  const busy = $derived(start.running !== null);
  const shown = $derived((start.folder || view?.documents || '').replace(HOME_PATH, '~'));
  const cut = $derived(Math.max(shown.lastIndexOf('/'), shown.lastIndexOf('\\')) + 1);
  const kept = $derived(start.held.images.length + start.held.files.length);
  const field = () => box?.querySelector<HTMLTextAreaElement>('[data-testid=ai-input]');

  const heard = (message: HostMessage) => {
    if (message.kind === ToHost.AiSend) {
      void begin({ agent: typed.agent as AcpId, text: message.text, images: message.images, files: message.files ?? [] }, landed);
      return;
    }
    if (message.kind !== ToHost.AiStart) {
      tohost(message);
    }
  };

  const home = $derived<HomeChat>({ send: () => false, face: null, head: nothing, quiet: false, settling: false, agent: view?.agent ?? null, onprovider });

  $effect(() => {
    typed.agent = view?.agent ?? null;
  });

  $effect(() => {
    void start.parent;
    const text = design ? start.name : typed.typed;
    const timer = setTimeout(() => void findFolder(text), NAME_WAIT_MS);

    return () => clearTimeout(timer);
  });

  $effect(() => {
    void start.turn;
    typed.state = AiState.Ready;
    typed.items = [];
    const input = field();
    if (input) {
      input.placeholder = PLACEHOLDER;
      busy || design || input.focus();
    }
  });

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented || menuOpen) {
      return;
    }
    event.preventDefault();
    if (!design && start.where === Where.Asking) {
      dropRepository();
      field()?.focus();
      return;
    }
    leaveStart();
  }

  function onname(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      void begin(null, landed);
    }
  }

  function onaddress(event: KeyboardEvent) {
    if (event.key !== 'Enter') {
      return;
    }
    event.preventDefault();
    useAddress();
    start.where === Where.Repository && field()?.focus();
  }

  let menuOpen = false;

  const markMenu = () => (menuOpen = Boolean(box?.querySelector('[data-testid=feego-menu]')));
  const focusNow = (node: HTMLElement) => node.focus();
</script>

{#snippet nothing()}{/snippet}

<svelte:window onkeydowncapture={markMenu} {onkeydown} />

<section class="start" aria-label="new project" data-testid="new-project" bind:this={box}>
  <header><button type="button" class="text" data-testid="new-project-back" onclick={leaveStart}>{busy ? 'cancel' : 'back'}<kbd>esc</kbd></button></header>
  <div class="middle">
    <fieldset class="making" disabled={busy} data-testid="new-project-making">
      <legend>what are you making?</legend>
      <label><input type="radio" name="making" value={Making.App} bind:group={start.making} /><AppWindow size={16} />app</label>
      <label><input type="radio" name="making" value={Making.Design} bind:group={start.making} /><LayoutDashboard size={16} />design only</label>
    </fieldset>
    {#if design}
      <div class="named" inert={busy} class:busy>
        <input aria-label="project name" placeholder={NAME_PLACEHOLDER} spellcheck="false" autocomplete="off" data-testid="new-project-name" bind:value={start.name} onkeydown={onname} use:focusNow />
        <button type="button" class="create" data-testid="new-project-create" disabled={!start.name.trim()} onclick={() => begin(null, landed)}>create</button>
      </div>
    {/if}
    <div class="ask" hidden={design} inert={busy} class:busy>
      {#key start.turn}<AiPanel phone column feegoMenu context={null} pageChip={false} store={typed} {home} capture={async () => null} tohost={heard} />{/key}
      <button type="button" class="clip" aria-label="attach" data-testid="new-project-attach" onclick={() => box?.querySelector<HTMLInputElement>('[data-testid=ai-file]')?.click()}><Paperclip size={16} /></button>
    </div>
    <div class="under" data-testid="new-project-where" data-where={start.where}>
      {#if busy}
        <span class="line" role="status">{start.line}</span>
      {:else if !design && start.where === Where.Asking}
        <input aria-label="repository address" placeholder="paste a repository address" spellcheck="false" autocomplete="off" data-testid="new-project-address" bind:value={start.address} onkeydown={onaddress} use:focusNow />
        <button type="button" class="text" data-testid="new-project-pick" onclick={pickRepository}>pick a folder</button>
        <button type="button" class="text" aria-label="close" data-testid="new-project-drop" onclick={dropRepository}><X size={16} /></button>
      {:else if !design && start.repository}
        <span class="text still" data-testid="new-project-repository"><GitBranch size={16} />{start.repository.name}</span>
        <button type="button" class="text" aria-label="do not use this repository" data-testid="new-project-drop" onclick={dropRepository}><X size={16} /></button>
        {#if !typed.typed.trim()}<button type="button" class="text end" data-testid="new-project-open" onclick={() => begin(null, landed)}>open it</button>{/if}
      {:else}
        <button type="button" class="text place" data-testid="new-project-place" onclick={pickPlace}><Folder size={16} /><span class="path">new folder: {shown.slice(0, cut)}</span><span class="name">{shown.slice(cut)}</span><ChevronDown size={14} /></button>
        {#if !design}<button type="button" class="text end" data-testid="new-project-use" onclick={() => (start.where = Where.Asking)}><GitBranch size={16} />use a repository</button>{/if}
      {/if}
    </div>
    {#if kept && !busy && !design}
      <p class="note">{kept} attached<button type="button" class="text" aria-label="remove the attached files" onclick={() => (start.held = { images: [], files: [] })}><X size={14} /></button></p>
    {/if}
    {#if start.problem}<p class="note" role="alert" data-testid="new-project-problem">{start.problem}</p>{/if}
  </div>
</section>

<style>
  .start {
    position: fixed;
    z-index: 70;
    inset: 0;
    display: flex;
    flex-direction: column;
    background: var(--ui-bg);
    color: var(--ui-text);
  }

  header {
    display: flex;
    justify-content: flex-end;
    padding: 18px 16px;
    -webkit-app-region: drag;
  }

  header button {
    -webkit-app-region: no-drag;
  }

  .middle {
    display: flex;
    flex: 1;
    overflow-y: auto;
    flex-direction: column;
    align-items: center;
    justify-content: safe center;
    min-height: 0;
    padding: 0 24px 72px;
  }

  .ask,
  .named,
  .under,
  .note {
    flex-shrink: 0;
    box-sizing: border-box;
    width: min(640px, 100%);
  }

  .ask {
    position: relative;
  }

  .making {
    display: flex;
    flex-shrink: 0;
    gap: 4px;
    margin: 0 0 24px;
    padding: 4px;
    border: 0;
    border-radius: 20px;
    background: var(--sh-stage);
  }

  .making legend {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .making label {
    position: relative;
    display: flex;
    align-items: center;
    gap: 8px;
    height: 32px;
    padding: 0 16px;
    border-radius: 16px;
    color: var(--ui-text-2);
    font-size: var(--sh-t15);
    cursor: pointer;
  }

  .making label:hover {
    color: var(--ui-text);
  }

  .making label:has(:checked) {
    background: var(--sh-raised);
    color: var(--ui-text);
  }

  .making label:has(:focus-visible) {
    outline: 2px solid var(--ui-accent);
  }

  .making input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .named {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px;
    border-radius: 26px;
    background: var(--ui-input);
  }

  .named:focus-within {
    outline: 2px solid var(--ui-accent);
  }

  .named input {
    padding: 0 12px;
    background: none;
    font-size: var(--sh-t15);
  }

  .named input:focus-visible {
    outline: none;
    box-shadow: none;
  }

  .create {
    flex: none;
    height: 36px;
    padding: 0 20px;
    border: 0;
    border-radius: 18px;
    background: var(--sh-warm);
    color: #fff;
    font: inherit;
    font-size: var(--sh-t15);
    cursor: pointer;
  }

  .create:hover {
    background: var(--sh-warm-hover);
  }

  .create:disabled {
    background: var(--sh-raised);
    color: var(--ui-text-3);
    cursor: default;
  }

  .named.busy,
  .ask.busy {
    opacity: 0.6;
  }

  .ask :global(.ai) {
    height: auto;
    background: none;
  }

  .ask :global(.thread:not(:has([data-testid='provider-choice'], [data-testid='ai-no-agent']))) {
    display: none;
  }

  .ask :global(.dock.dock.dock) {
    position: relative;
    padding: 0;
  }

  .ask :global([data-testid='menu-row-shot']) {
    display: none;
  }

  .ask :global(.phone-row.phone-row.phone-row) {
    padding: 14px 8px 8px;
    border-radius: 26px;
  }

  .ask :global(.phone-row.phone-row.phone-row textarea) {
    flex: 0 0 100%;
    order: -1;
    box-sizing: border-box;
    min-height: 88px;
    max-height: 192px;
    padding: 0 8px;
    overflow-y: auto;
  }

  .ask :global(.phone-row.phone-row.phone-row .face) {
    display: flex;
    align-items: center;
    gap: 8px;
    width: auto;
    margin-right: auto;
    padding-right: 10px;
    border-radius: 16px;
    color: var(--ui-text-2);
    font-size: var(--sh-t15);
  }

  .ask :global(.phone-row .face::after) {
    content: 'Agent';
  }

  .ask :global(.phone-row .face::before) {
    order: 1;
    width: 5px;
    height: 5px;
    margin-top: -4px;
    border: solid currentColor;
    border-width: 0 1.5px 1.5px 0;
    content: '';
    transform: rotate(45deg);
  }

  .clip {
    position: absolute;
    right: 48px;
    bottom: 8px;
    display: grid;
    place-items: center;
    width: var(--sh-knob);
    height: var(--sh-knob);
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .ask:has(:global([data-testid='ai-mic'])):has(:global([data-testid='ai-send'])) .clip {
    right: calc(56px + var(--sh-knob));
  }

  .under {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 48px;
    padding: 8px 4px 0;
    color: var(--ui-text-2);
    font-size: var(--sh-t14);
  }

  .text {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    height: 32px;
    padding: 0 8px;
    border: 0;
    border-radius: 10px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t14);
    white-space: nowrap;
    cursor: pointer;
  }

  .text :global(svg) {
    flex: none;
  }

  .text.still {
    cursor: default;
  }

  button.text:hover,
  .clip:hover {
    color: var(--ui-text);
  }

  button:focus-visible,
  input:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 0;
  }

  kbd {
    color: var(--ui-text-3);
    font: inherit;
  }

  .name {
    flex: none;
    margin-left: -8px;
  }

  .path {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .end {
    flex: none;
    margin-left: auto;
  }

  input {
    flex: 1;
    min-width: 0;
    height: 36px;
    padding: 0 14px;
    border: 0;
    border-radius: 14px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .line {
    overflow: hidden;
    padding-left: 8px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .note {
    display: flex;
    align-items: center;
    margin: 0;
    padding: 4px 12px 0;
    color: var(--ui-text-2);
    font-size: var(--sh-t14);
    overflow-wrap: anywhere;
  }
</style>
