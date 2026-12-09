<script lang="ts">
  import type { Snippet } from 'svelte';
  import StudioBar from './StudioBar.svelte';
  import CmsSite from './CmsSite.svelte';
  import type { I18n } from '@feega/site-text/i18n-fields';
  import { Layout, type Pending, type SitePort } from './port';

  type Props = {
    port: SitePort | null;
    site?: string;
    home?: string;
    email?: string;
    layout?: Layout;
    route?: string;
    notice?: string;
    preview?: Snippet;
    onsignout?: () => void;
  };

  let { port, site = '', home, email, layout = Layout.Wide, route = '/', notice = '', preview, onsignout }: Props = $props();

  let pagesOpen = $state(true);
  let previewOpen = $state(true);
  let i18n = $state<I18n | null>(null);
  let cms = $state<CmsSite>();
  let pending = $state<Pending>({ count: 0, sending: false });
</script>

<div class="studio-root">
  <StudioBar {site} {home} {email} {pagesOpen} {previewOpen} {onsignout} pending={pending.count} sending={pending.sending} onpublish={port ? () => void cms?.publish() : undefined} locales={i18n?.locales.map((one) => one.locale) ?? []} locale={i18n?.active ?? null} onlocale={(code) => cms?.pickLocale(code)} ontogglepages={() => (pagesOpen = !pagesOpen)} ontogglepreview={preview ? () => (previewOpen = !previewOpen) : undefined} />

  <div class="body" class:preview={preview && previewOpen}>
    <section class="panel">
      {#if port}<CmsSite bind:this={cms} {port} {site} {layout} {route} {pagesOpen} oni18n={(value) => (i18n = value)} onpending={(value) => (pending = value)} />{:else if notice}<p class="notice" data-testid="studio-notice">{notice}</p>{:else}<p class="notice">Loading</p>{/if}
    </section>
    {#if preview && previewOpen}
      <section class="preview" data-testid="preview">{@render preview()}</section>
    {/if}
  </div>
</div>

<style>
  .studio-root {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    height: 100%;
  }

  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    flex: 1;
    min-height: 0;
  }

  .body.preview {
    grid-template-columns: minmax(0, 1fr) minmax(0, 46%);
  }

  .panel {
    min-height: 0;
    min-width: 0;
  }

  .preview {
    min-height: 0;
    border-left: 1px solid var(--ui-divider);
    background: #fff;
  }

  .notice {
    padding: var(--ui-space-5);
    color: var(--ui-text-3);
  }
</style>
