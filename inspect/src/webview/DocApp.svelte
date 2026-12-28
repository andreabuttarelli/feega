<script lang="ts">
  import { tellApp } from './diagram-page';
  import { ToView } from '../messages';
  import DocumentTab from './DocumentTab.svelte';
  import { artifactHeard, fileRefsHeard } from './file-refs.svelte';
  import { fromHost } from './host';

  type Props = { path: string; block: number | null };

  let { path, block }: Props = $props();

  fromHost((message) => {
    message.kind === ToView.FileRefs && fileRefsHeard(message.resolved);
    message.kind === ToView.ArtifactData && artifactHeard(message.file, message.artifact);
  });
</script>

<main class="page" data-testid="doc-page">
  <DocumentTab {path} {block} onnode={tellApp} />
</main>

<style>
  .page {
    height: 100vh;
    height: 100dvh;
    background: var(--ui-bg);
  }
</style>
