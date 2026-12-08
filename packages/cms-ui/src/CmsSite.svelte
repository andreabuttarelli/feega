<script lang="ts">
  import { onMount } from 'svelte';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Send from '@lucide/svelte/icons/send';
  import { editsOf, type Field } from '@feega/site-text/fields';
  import ChangedList from '../../../inspect/src/webview/ChangedList.svelte';
  import CollectionsBar from '../../../inspect/src/webview/CollectionsBar.svelte';
  import PageForm from '../../../inspect/src/webview/PageForm.svelte';
  import { CollectionKind, DataSection } from '../../../inspect/src/webview/cms';
  import type { FormItem } from '../../../inspect/src/webview/page-form';
  import { pageTitle } from '../../../inspect/src/webview/page-title';
  import { changesOf, dotsOf, entriesOf, groupOf, itemsOf, sectionsOf, setDraft, type Drafts } from './model';
  import { Layout, Phase, Preview, type SitePort } from './port';

  type PageState = { fields: Field[]; drafts: Drafts; preview: Preview };

  type Props = { port: SitePort; layout?: Layout; route?: string };

  let { port, layout = Layout.Wide, route = '/' }: Props = $props();

  let routes = $state<string[]>([]);
  let here = $state('/');
  let states = $state<Record<string, PageState>>({});
  let sent = $state<Set<string>>(new Set());
  let phase = $state(Phase.Idle);
  let message = $state('');
  let loading = $state(true);
  let drawer = $state(false);
  let root: HTMLElement;

  const page = $derived(states[here]);
  const fields = $derived(page?.fields ?? []);
  const drafts = $derived(page?.drafts ?? {});
  const items = $derived(itemsOf(fields, drafts));
  const everyField = $derived(Object.values(states).flatMap((state) => state.fields));
  const everyDraft = $derived(Object.assign({}, ...Object.values(states).map((state) => state.drafts)) as Drafts);
  const changes = $derived(changesOf(everyField, everyDraft));
  const drafted = $derived(new Set(Object.keys(states).filter((key) => Object.keys(states[key].drafts).length > 0)));
  const dots = $derived(dotsOf(drafted, sent));
  const selection = $derived({ kind: CollectionKind.Pages as const, route: here });

  async function load(next: string) {
    here = next;
    loading = true;
    if (!states[next]) {
      const loaded = await port.fields(next);
      states[next] = { fields: loaded.fields, drafts: {}, preview: loaded.preview };
    }
    loading = false;
  }

  function choose(next: string) {
    drawer = false;
    if (next === here) {
      return;
    }
    port.openPage(next);
    void load(next);
  }

  function edit(item: FormItem, value: string) {
    const before = drafts;
    const after = setDraft(fields, before, item.key, value);
    states[here].drafts = after;
    for (const field of fields) {
      if (after[field.id] !== before[field.id]) {
        after[field.id] === undefined ? port.reset(field.id) : port.draft(field.id, after[field.id]);
      }
    }
    phase = Phase.Idle;
  }

  function typing(item: FormItem, value: string) {
    groupOf(fields, item.key).forEach((field) => port.draft(field.id, value));
  }

  function discard() {
    for (const state of Object.values(states)) {
      Object.keys(state.drafts).forEach((id) => port.reset(id));
      state.drafts = {};
    }
    message = '';
  }

  async function submit() {
    phase = Phase.Sending;
    message = '';
    const edits = Object.values(states).flatMap((state) => editsOf(state.fields, state.drafts));
    const reply = await port.send(edits);
    if (!reply.ok) {
      phase = Phase.Idle;
      message = reply.error;
      return;
    }
    for (const [key, state] of Object.entries(states)) {
      if (Object.keys(state.drafts).length === 0) {
        continue;
      }
      sent = new Set([...sent, key]);
      state.fields = state.fields.map((field) => (state.drafts[field.id] === undefined ? field : { ...field, text: state.drafts[field.id] }));
      state.fields.forEach((field) => state.drafts[field.id] !== undefined && port.rebase(field.id, field.text));
      state.drafts = {};
    }
    phase = Phase.Sent;
    message = `Sent · ${reply.sha.slice(0, 7)}`;
  }

  function focused(event: FocusEvent) {
    const id = (event.target as HTMLElement).closest<HTMLElement>('[data-field-at]')?.dataset.fieldAt;
    id && port.focus(id);
  }

  onMount(() => {
    const stopPick = port.onPick((id) => {
      const input = root.querySelector<HTMLElement>(`[data-field-at="${id}"] input, [data-field-at="${id}"] textarea`);
      input?.focus();
      input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    const stopPage = port.onPage((next) => {
      void load(next);
    });
    void port.pages().then((list) => (routes = list));
    void load(route);

    return () => {
      stopPick();
      stopPage();
    };
  });
</script>

<div class="cms" data-layout={layout} data-testid="cms-site" bind:this={root} onfocusin={focused}>
  <aside class="pages" data-open={drawer}>
    {#if layout === Layout.Narrow}
      <button type="button" class="drawer" aria-expanded={drawer} data-testid="pages-toggle" onclick={() => (drawer = !drawer)}>{pageTitle(here)}<ChevronDown size={14} /></button>
    {/if}
    {#if layout === Layout.Wide || drawer}
      <CollectionsBar pages={entriesOf(routes, here)} views={[]} {dots} {selection} data={DataSection.Hidden} onpage={choose} onview={() => undefined} onlink={() => undefined} />
    {/if}
  </aside>

  <main>
    <div class="scroll">
      {#if page?.preview === Preview.Unavailable}
        <p class="note" data-testid="no-preview">The live page is not connected. Add the Feega script to the site or install the Feega extension to edit on the page. You can still change the texts below.</p>
      {/if}
      <PageForm title={pageTitle(here)} sections={sectionsOf(items)} base="" ready={!loading} uploads={false} onset={edit} onsrc={() => undefined} onalt={() => undefined} onupload={() => undefined} ontyping={typing} />
    </div>

    <footer data-testid="send-bar" data-phase={phase}>
      {#if changes.length > 0}
        <div class="list"><ChangedList changed={changes} /></div>
      {/if}
      <div class="row">
        <span class="count" data-testid="change-count">{changes.length} {changes.length === 1 ? 'change' : 'changes'}</span>
        {#if message}<span class="msg" data-testid="send-message">{message}</span>{/if}
        <button type="button" class="ghost" disabled={changes.length === 0 || phase === Phase.Sending} onclick={discard}>Discard</button>
        <button type="button" class="send" data-testid="send" disabled={changes.length === 0 || phase === Phase.Sending} onclick={submit}><Send size={13} />{phase === Phase.Sending ? 'Sending' : 'Send'}</button>
      </div>
    </footer>
  </main>
</div>

<style>
  .cms {
    display: grid;
    grid-template-columns: 220px minmax(0, 1fr);
    height: 100%;
    min-height: 0;
    background: var(--ui-panel);
    color: var(--ui-text);
    font-family: system-ui, sans-serif;
  }

  .cms[data-layout='narrow'] {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }

  .pages {
    min-height: 0;
    border-right: 1px solid var(--ui-divider);
  }

  [data-layout='narrow'] .pages {
    border-right: 0;
    border-bottom: 1px solid var(--ui-divider);
  }

  [data-layout='narrow'] .pages[data-open='true'] {
    max-height: 45vh;
    overflow: auto;
  }

  .drawer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 10px 14px;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  main {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  [data-layout='narrow'] .scroll :global(.form) {
    padding: 16px 14px 24px;
  }

  .note {
    margin: 12px 20px 0;
    padding: 8px 12px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  footer {
    flex: none;
    padding: 10px 14px;
    border-top: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .list {
    max-height: 120px;
    margin-bottom: 8px;
    overflow: auto;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .count {
    font-size: var(--ui-text-sm);
    color: var(--ui-text-2);
  }

  .msg {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 28px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-full);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .row .count {
    margin-right: auto;
  }

  .ghost {
    background: var(--ui-divider);
    color: var(--ui-text);
  }

  .send {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-weight: 600;
  }

  .row button:disabled {
    opacity: 0.4;
    cursor: default;
  }
</style>
