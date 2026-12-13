<script lang="ts">
  import type { Component, Snippet } from 'svelte';
  import ActivityIcon from '@lucide/svelte/icons/activity';
  import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
  import ChartColumnIcon from '@lucide/svelte/icons/chart-column';
  import UsersIcon from '@lucide/svelte/icons/users';
  import CreditCardIcon from '@lucide/svelte/icons/credit-card';
  import BugIcon from '@lucide/svelte/icons/bug';
  import FolderGitIcon from '@lucide/svelte/icons/folder-git-2';
  import FunnelIcon from '@lucide/svelte/icons/funnel';
  import GlobeIcon from '@lucide/svelte/icons/globe';
  import LaptopIcon from '@lucide/svelte/icons/laptop';
  import LayoutDashboardIcon from '@lucide/svelte/icons/layout-dashboard';
  import RepeatIcon from '@lucide/svelte/icons/repeat';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';
  import ContactIcon from '@lucide/svelte/icons/contact';
  import InboxIcon from '@lucide/svelte/icons/inbox';
  import MailIcon from '@lucide/svelte/icons/mail';
  import MegaphoneIcon from '@lucide/svelte/icons/megaphone';
  import UploadIcon from '@lucide/svelte/icons/upload';
  import CompassIcon from '@lucide/svelte/icons/compass';
  import BoxIcon from '@lucide/svelte/icons/box';
  import RadioTowerIcon from '@lucide/svelte/icons/radio-tower';
  import TrendingUpIcon from '@lucide/svelte/icons/trending-up';
  import FeegaMark from '$lib/components/FeegaMark.svelte';
  import Wordmark from '$lib/components/app/Wordmark.svelte';
  import '$lib/app/desktop-look.css';
  import '../../../../packages/desktop-ui/tokens.css';
  import './admin.css';
  import { ADMIN_HOME, AdminSection, ADMIN_PAGES, AdminPage, CRM_HOME, CRM_PAGES, CrmPage, activeAdminPage, activeCrmPage, adminHref } from '$lib/admin/pages';
  import { DASHBOARD_PATH } from '$lib/settings/paths';

  type Props = { pathname: string; search: string; section?: AdminSection; children: Snippet };

  let { pathname, search, section = AdminSection.Stats, children }: Props = $props();

  type Icon = Component<{ size?: number }>;

  const CRM_ICONS: Record<CrmPage, Icon> = {
    [CrmPage.Today]: InboxIcon,
    [CrmPage.Contacts]: UsersIcon,
    [CrmPage.Pipeline]: FunnelIcon,
    [CrmPage.Influencers]: MegaphoneIcon,
    [CrmPage.Templates]: MailIcon,
    [CrmPage.Import]: UploadIcon
  };

  const ICONS: Record<AdminPage, Icon> = {
    [AdminPage.Overview]: LayoutDashboardIcon,
    [AdminPage.Growth]: TrendingUpIcon,
    [AdminPage.Adoption]: SparklesIcon,
    [AdminPage.Collaboration]: UsersIcon,
    [AdminPage.Geography]: GlobeIcon,
    [AdminPage.Realtime]: ActivityIcon,
    [AdminPage.Retention]: RepeatIcon,
    [AdminPage.Usage]: ChartColumnIcon,
    [AdminPage.Projects]: FolderGitIcon,
    [AdminPage.Billing]: CreditCardIcon,
    [AdminPage.Sandboxes]: BoxIcon,
    [AdminPage.Traffic]: RadioTowerIcon,
    [AdminPage.Funnel]: FunnelIcon,
    [AdminPage.Errors]: BugIcon,
    [AdminPage.Sources]: CompassIcon,
    [AdminPage.Devices]: LaptopIcon
  };

  const active = $derived(activeAdminPage(pathname));
  const activeCrm = $derived(activeCrmPage(pathname));
  const crm = $derived(section === AdminSection.Crm);
</script>

<div class="shell fd admin">
  <a class="brand" href={DASHBOARD_PATH} aria-label="feega"><FeegaMark size={20} /><Wordmark /></a>

  <a class="back" href={DASHBOARD_PATH} data-testid="admin-back"><ArrowLeftIcon size={18} /><span class="back-text">back to app</span></a>

  <nav class="nav" data-testid="admin-nav" aria-label={crm ? 'CRM' : 'Stats'}>
    {#if crm}
      {#each CRM_PAGES as item (item.id)}
        {@const Icon = CRM_ICONS[item.id]}
        <a href={item.href} aria-current={item.id === activeCrm ? 'page' : undefined}>
          <Icon size={18} />
          <span class="nav-text">{item.label}</span>
        </a>
      {/each}
      <a class="section-link" href={ADMIN_HOME} data-testid="admin-switch"><ChartColumnIcon size={18} /><span class="nav-text">Stats</span></a>
    {:else}
      {#each ADMIN_PAGES as item (item.id)}
        {@const Icon = ICONS[item.id]}
        <a href={adminHref(item.href, search)} aria-current={item.id === active ? 'page' : undefined}>
          <Icon size={18} />
          <span class="nav-text">{item.label}</span>
        </a>
      {/each}
      <a class="section-link" href={CRM_HOME} data-testid="admin-switch"><ContactIcon size={18} /><span class="nav-text">CRM</span></a>
    {/if}
  </nav>

  <main class="main">
    <div class="dash">
      {@render children()}
    </div>
  </main>
</div>

<style>
  .shell {
    --side-w: 232px;
    display: grid;
    grid-template-columns: var(--side-w) minmax(0, 1fr);
    grid-template-rows: auto auto 1fr;
    grid-template-areas:
      'brand main'
      'nav main'
      'back main';
    height: 100dvh;
  }

  .brand {
    grid-area: brand;
    display: flex;
    align-items: center;
    gap: var(--sx-s2);
    height: 34px;
    margin: var(--sx-s4) var(--sx-s4) var(--sx-s4);
    padding-left: var(--sx-s2);
    color: #fff;
    text-decoration: none;
  }

  .brand :global(.wordmark) {
    font-size: 22px;
    font-weight: var(--sx-w-body);
    letter-spacing: var(--sx-track-title);
  }

  .nav {
    grid-area: nav;
    display: flex;
    flex-direction: column;
    gap: var(--sx-s1);
    padding: 0 var(--sx-s3);
  }

  .nav a,
  .back {
    display: flex;
    align-items: center;
    gap: var(--sx-s2);
    height: 34px;
    padding: 0 14px;
    border-radius: 999px;
    color: var(--sx-ink-2);
    text-decoration: none;
    text-transform: lowercase;
    transition: background 150ms var(--fd-ease), color 150ms var(--fd-ease);
  }

  .nav a:hover,
  .back:hover {
    background: var(--sx-hover);
    color: #fff;
  }

  .nav a[aria-current='page'] {
    background: var(--sx-pill);
    color: #fff;
  }

  .nav .section-link {
    margin-top: var(--sx-s3);
    border: 1px solid var(--sx-line);
  }

  .nav a:focus-visible,
  .back:focus-visible {
    outline: 2px solid var(--sx-accent);
    outline-offset: 2px;
  }

  .back {
    grid-area: back;
    align-self: end;
    margin: var(--sx-s4) var(--sx-s3);
  }

  .main {
    background: var(--fd-app);
    grid-area: main;
    min-width: 0;
    overflow-x: hidden;
    overflow-y: auto;
  }

  .dash {
    width: min(1040px, 100%);
    margin: 0 auto;
    padding: 48px 40px 80px;
  }

  @media (max-width: 767px) {
    .shell {
      grid-template-columns: auto minmax(0, 1fr);
      grid-template-rows: auto 1fr;
      grid-template-areas:
        'back nav'
        'main main';
      height: auto;
      min-height: 100dvh;
    }

    .brand {
      display: none;
    }

    .back,
    .nav {
      position: sticky;
      top: var(--sx-s3);
      z-index: 20;
      margin: var(--sx-s3) 0;
      border: 1px solid rgb(255 255 255 / 0.1);
      background: rgb(30 30 30 / 0.85);
      backdrop-filter: blur(20px) saturate(1.6);
      -webkit-backdrop-filter: blur(20px) saturate(1.6);
      box-shadow: 0 10px 30px rgb(0 0 0 / 0.35);
    }

    .back {
      align-self: center;
      width: 44px;
      height: 44px;
      margin-left: var(--sx-s4);
      padding: 0;
      justify-content: center;
      color: #fff;
    }

    .back-text {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }

    .nav {
      flex-direction: row;
      gap: 2px;
      margin: var(--sx-s3) var(--sx-s4) var(--sx-s3) var(--sx-s2);
      padding: 5px;
      border-radius: 999px;
      overflow-x: auto;
      scrollbar-width: none;
    }

    .nav a {
      flex: none;
      height: 34px;
      padding: 0 12px;
      color: #fff;
      font-size: 14px;
    }

    .nav a[aria-current='page'] {
      background: rgb(0 0 0 / 0.35);
    }

    .dash {
      padding: var(--sx-s4) var(--sx-s4) var(--sx-s6);
    }
  }
</style>
