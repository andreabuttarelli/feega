<script lang="ts">
  import '$lib/styles/tailwind.css';
  import { page } from '$app/stores';
  import AppShell from '$lib/components/app/AppShell.svelte';
  import { _ } from 'svelte-i18n';
  import { Notice } from '$lib/components/ui/notice';
  import { isEditorPath } from '$lib/projects/paths';
  import { isAdminPath } from '$lib/admin/pages';

  let { data, children } = $props();

  const bare = $derived(isEditorPath($page.url.pathname, $page.url.search));
</script>

{#if isAdminPath($page.url.pathname)}
  {@render children()}
{:else if bare}
  <div class="fd bare">
    <div class="stack">{@render children()}</div>
  </div>
{:else}
  <AppShell profile={data.profile} org={data.org} workspaces={data.workspaces} pathname={$page.url.pathname}>
    {#if data.emailUnproven}
      <Notice>{$_('app.confirmEmailNotice')}</Notice>
    {/if}
    {@render children()}
  </AppShell>
{/if}

<style>
  .bare {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 100dvh;
    padding: 40px;
    background: var(--fd-app);
  }

  .stack {
    width: min(640px, 100%);
  }
</style>
