<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import Search from '@lucide/svelte/icons/search';
  import { AppsStep, type AppFilter, type AppToolkit, type AppsView } from '../host/apps-view';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import { CHIPS, connectedLabel, sectionsOf } from './connectors-copy';
  import { connectors } from './connectors.svelte';

  type Props = { view: AppsView | null; onsignin: () => void; onlist: (filter: AppFilter) => void; onconnect: (toolkit: string) => void; ondisconnect: (toolkit: string, filter: AppFilter) => void; onclose: () => void };

  let { view, onsignin, onlist, onconnect, ondisconnect, onclose }: Props = $props();

  const POLL_MS = 3000;
  const SEARCH_DELAY_MS = 250;
  const STACK_ICONS = 4;
  const ANSWER_MS = 8000;

  let waiting = $state(false);
  let late = $state(false);
  let typed: ReturnType<typeof setTimeout> | undefined;

  const filter = $derived<AppFilter>({ search: connectors.search, category: connectors.category });
  const apps = $derived(view?.toolkits ?? []);
  const sections = $derived(sectionsOf(apps, filter));
  const connectedApps = $derived(apps.filter((app) => app.connected));

  $effect(() => {
    onlist({ search: '', category: connectors.category });
  });

  $effect(() => {
    if (view !== null || late) {
      return;
    }
    const timer = setTimeout(() => (late = true), ANSWER_MS);
    return () => clearTimeout(timer);
  });

  function retry() {
    late = false;
    onlist(filter);
  }

  $effect(() => {
    if (!waiting) {
      return;
    }
    const timer = setInterval(() => onlist(filter), POLL_MS);
    return () => clearInterval(timer);
  });

  function signin() {
    waiting = true;
    onsignin();
  }

  function search(text: string) {
    connectors.search = text;
    clearTimeout(typed);
    typed = setTimeout(() => onlist({ search: text, category: connectors.category }), SEARCH_DELAY_MS);
  }

  function choose(category: AppFilter['category']) {
    connectors.category = category;
    onlist({ search: connectors.search, category });
  }

  function toggle(app: AppToolkit) {
    if (app.connected) {
      ondisconnect(app.slug, filter);
      return;
    }
    waiting = true;
    onconnect(app.slug);
  }

  const initial = (app: AppToolkit) => app.name.slice(0, 1).toUpperCase();
</script>

{#snippet icon(app: AppToolkit)}
  <span class="icon" aria-hidden="true">{#if app.logo}<img src={app.logo} alt="" loading="lazy" />{:else}{initial(app)}{/if}</span>
{/snippet}

<Dialog label="Connect apps" testid="connectors" size={DialogSize.Compact} onescape={onclose} onclose={onclose}>
  <div class="panel">
    <header>
      <h2>Connect apps</h2>
      {#if view?.step === AppsStep.Ready}
        <span class="count" data-testid="connectors-count">
          <span class="stack">{#each connectedApps.slice(0, STACK_ICONS) as app (app.slug)}{@render icon(app)}{/each}</span>
          {connectedLabel(apps)}
        </span>
      {/if}
      <button type="button" class="close" aria-label="Close" data-testid="connectors-close" onclick={onclose}><X size={16} /></button>
    </header>

    {#if view === null && late}
      <div class="body">
        <p class="lead">Feega did not answer.</p>
        <button type="button" class="primary" data-testid="connectors-retry" onclick={retry}>Try again</button>
        <button type="button" class="primary" data-testid="connectors-signin" onclick={signin}>Sign in</button>
      </div>
    {:else if view === null}
      <p class="muted body">Checking your Feega account</p>
    {:else if view.step === AppsStep.SignedOut}
      <div class="body">
        <p class="lead">Sign in to Feega to connect apps.</p>
        <p class="muted">The rest of the app works without an account.</p>
        <button type="button" class="primary" data-testid="connectors-signin" onclick={signin}>Sign in</button>
      </div>
    {:else}
      <div class="tools">
        <label class="search"><Search size={14} /><input type="search" placeholder="Search apps" aria-label="Search apps" data-testid="connectors-search" spellcheck="false" value={connectors.search} oninput={(e) => search(e.currentTarget.value)} /></label>
        <div class="chips" role="radiogroup" aria-label="Category">
          {#each CHIPS as chip (chip.id)}
            <button type="button" role="radio" class="chip" class:on={connectors.category === chip.id} aria-checked={connectors.category === chip.id} data-testid="connectors-chip" data-category={chip.id} onclick={() => choose(chip.id)}>{chip.label}</button>
          {/each}
        </div>
      </div>

      <div class="body">
        {#if view.error}<p class="error" role="alert" data-testid="connectors-error">{view.error}</p>{/if}
        {#each sections as section (section.title ?? 'list')}
          <section>
            {#if section.title}<h3>{section.title}</h3>{/if}
            <ul>
              {#each section.apps as app (app.slug)}
                <li class="row" data-testid="connectors-row" data-slug={app.slug} data-connected={app.connected ? '' : undefined}>
                  {@render icon(app)}
                  <span class="text"><b>{app.name}</b><span class="desc" title={app.description}>{app.description}</span></span>
                  <button type="button" class="action" class:on={app.connected} disabled={!view.canManage} title={view.canManage ? undefined : 'Ask an owner, admin or developer to manage apps'} data-testid="connectors-toggle" onclick={() => toggle(app)}>{app.connected ? 'Connected' : 'Connect'}</button>
                </li>
              {/each}
            </ul>
          </section>
        {:else}
          {#if !view.error}<p class="muted">No apps found.</p>{/if}
        {/each}
      </div>
    {/if}
  </div>
</Dialog>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    max-height: min(760px, calc(100vh - 64px));
    min-height: 0;
  }

  header {
    display: flex;
    align-items: center;
    gap: var(--ui-space-4);
    padding: var(--ui-space-4) var(--ui-space-6);
  }

  h2 {
    margin: 0 auto 0 0;
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  .count {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .stack {
    display: flex;
  }

  .stack .icon {
    width: 20px;
    height: 20px;
    margin-left: -6px;
    border: 2px solid var(--ui-panel);
  }

  .close {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .close:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .tools {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
    padding: 0 var(--ui-space-6) var(--ui-space-3);
  }

  .search {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    height: 32px;
    padding: 0 var(--ui-space-3);
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .search input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--ui-space-2);
  }

  .chip {
    height: 26px;
    padding: 0 var(--ui-space-3);
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .chip.on {
    border-color: transparent;
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-4);
    min-height: 0;
    padding: var(--ui-space-2) var(--ui-space-6) var(--ui-space-6);
    overflow-y: auto;
  }

  h3 {
    margin: 0 0 var(--ui-space-2);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 500;
  }

  ul {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--ui-space-2) var(--ui-space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    gap: var(--ui-space-3);
    height: 52px;
    box-sizing: border-box;
    padding: 0 var(--ui-space-2);
    border-radius: var(--ui-radius-md, 8px);
  }

  .row:hover {
    background: var(--ui-input);
  }

  .icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 32px;
    height: 32px;
    overflow: hidden;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .icon img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .text b {
    overflow: hidden;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .desc {
    overflow: hidden;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .action {
    flex: none;
    height: 28px;
    padding: 0 var(--ui-space-3);
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .action.on {
    color: var(--ui-text-2);
  }

  .action:disabled {
    cursor: default;
    opacity: 0.5;
  }

  p {
    margin: 0;
    line-height: 1.45;
  }

  .lead {
    font-size: var(--ui-text-md, 14px);
    font-weight: 500;
  }

  .muted {
    color: var(--ui-text-2);
  }

  .error {
    padding: 8px 10px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .primary {
    align-self: flex-start;
    height: 30px;
    padding: 0 var(--ui-space-4);
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    cursor: pointer;
  }

  @media (max-width: 600px) {
    ul {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
