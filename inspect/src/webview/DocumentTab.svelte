<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { ToHost, ToView } from '../messages';
  import { markdown } from './ai-markdown';
  import { diagramDeps } from './diagram-deps';
  import { shownText } from './diagram-doc';
  import { lazyDiagrams } from './diagrams-lazy';
  import type { DiagramDeps } from './diagrams';
  import { nameOf, textOf } from './artifact-view';
  import EmptyState from './EmptyState.svelte';
  import { artifactBytes, fileLookup } from './file-refs.svelte';
  import { fromHost, toHost } from './host';

  type Props = { path: string; block?: number | null; onnode?: DiagramDeps['open'] };

  let { path, block = null, onnode }: Props = $props();

  let alive = true;

  const file = $derived(fileLookup(path));
  const bytes = $derived(file ? artifactBytes(file) : undefined);
  const missing = $derived(file === null || bytes === null);

  $effect(() => toHost({ kind: ToHost.FileRefs, paths: [path] }));

  $effect(() => {
    file && toHost({ kind: ToHost.ArtifactGet, file });
  });

  fromHost((message) => {
    if (alive && message.kind === ToView.FilesChanged && message.files.some((changed) => nameOf(changed) === nameOf(path))) {
      untrack(() => toHost(file ? { kind: ToHost.ArtifactGet, file } : { kind: ToHost.FileRefs, paths: [path] }));
    }
  });

  onDestroy(() => (alive = false));
</script>

{#if missing}
  <EmptyState line="this document is not in the project" testid="document-missing" />
{:else if bytes}
  <article class="document" data-testid="document" aria-label={nameOf(path)}>
    <div class="sheet" use:lazyDiagrams={diagramDeps(onnode)}>{@html markdown(shownText(textOf(bytes), block))}</div>
  </article>
{/if}

<style>
  .document {
    height: 100%;
    overflow: auto;
    user-select: text;
  }

  .sheet {
    box-sizing: border-box;
    max-width: 760px;
    margin: 0 auto;
    padding: 56px 32px 96px;
    color: var(--ui-text);
    font-size: 15px;
    line-height: 1.65;
  }

  .sheet :global(:is(h1, h2, h3)) {
    margin: 1.6em 0 0.5em;
    font-weight: 600;
    line-height: 1.25;
    letter-spacing: -0.02em;
  }

  .sheet :global(h1) {
    margin-top: 0;
    font-size: 28px;
  }

  .sheet :global(h2) {
    font-size: 20px;
  }

  .sheet :global(h3) {
    font-size: 16px;
  }

  .sheet :global(blockquote) {
    margin: 16px 0;
    padding: 2px 16px;
    border-left: 3px solid var(--ui-orange);
    color: var(--ui-text-2);
  }

  .sheet :global(pre) {
    overflow: auto;
    padding: 12px 14px;
    border-radius: 8px;
    background: var(--ui-input);
  }

  .sheet :global(table) {
    width: 100%;
    margin: 16px 0;
    border-collapse: collapse;
    font-size: 14px;
  }

  .sheet :global(:is(th, td)) {
    padding: 8px 12px;
    border: 1px solid var(--ui-divider);
    text-align: left;
  }

  .sheet :global(th) {
    background: var(--ui-input);
    font-weight: 500;
  }

  .sheet :global(img) {
    max-width: 100%;
  }

  @media (max-width: 600px) {
    .sheet {
      padding: 24px 16px 64px;
    }
  }
</style>
