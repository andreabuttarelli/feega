<script lang="ts">
  import type { OrgRole } from '$lib/org-roles';
  import { page } from '$app/stores';
  import { _ } from 'svelte-i18n';
  import AppHead from '$lib/components/app/AppHead.svelte';
  import PageHead from '$lib/components/PageHead.svelte';
  import { Notice } from '$lib/components/ui/notice';
  import { TEAM_PATH } from '$lib/settings/paths';
  import { MACHINES_PATH } from '$lib/app/nav';
  import { sectionEditable, SETTINGS_NAV, SETTINGS_SECTIONS } from '$lib/components/settings/platforms';
  import '$lib/styles/settings-shell.css';

  let { data, children } = $props();

  const path = $derived($page.url.pathname.replace(/\/$/, ''));
  const editable = $derived(sectionEditable(path, data.org.role as OrgRole));
  const activeSection = $derived(SETTINGS_SECTIONS.find((s) => path.endsWith(`/settings/${s.path}`))?.path ?? '');
  const titleKey = $derived(SETTINGS_SECTIONS.find((s) => s.path === activeSection)?.labelKey);
  const subtitleKey = $derived(SETTINGS_SECTIONS.find((s) => s.path === activeSection)?.subtitleKey);
  const title = $derived($_(titleKey ?? 'app.nav.settings'));
</script>

<div class="settings-frame">
  <div class="content settings-shell">
    <PageHead {title} subtitle={null} />
    <AppHead {title} lead={subtitleKey ? $_(subtitleKey) : null} />
    <nav class="tabs" aria-label={$_('app.nav.settings')}>
      {#each SETTINGS_NAV as entry (entry.section)}
        <a href={entry.href} aria-current={entry.section === activeSection ? 'page' : undefined}>{$_(entry.labelKey)}</a>
      {/each}
      <a href={TEAM_PATH}>{$_('app.account.team')}</a>
      <a href={MACHINES_PATH}>{$_('app.account.advanced')}</a>
    </nav>
    {#if !editable}<Notice>View only: ask an admin of this organisation for edit access.</Notice>{/if}
    <div class="settings" inert={!editable}>
      {@render children()}
    </div>
  </div>
</div>

<style>
  .tabs {
    display: flex;
    gap: var(--ui-space-2);
    margin: 0 0 var(--ui-space-6);
    overflow-x: auto;
  }

  .tabs a {
    padding: 8px 14px;
    border-radius: 999px;
    color: var(--ui-text-secondary);
    text-transform: lowercase;
    text-decoration: none;
    white-space: nowrap;
  }

  .tabs a:hover {
    background: var(--sx-hover);
  }

  .tabs a[aria-current='page'] {
    background: var(--sx-pill);
    color: var(--ui-text);
  }

</style>
