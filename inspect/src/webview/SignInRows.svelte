<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import type { Browser, SignInView } from '../messages';
  import BrowserIcon from './BrowserIcon.svelte';
  import { BROWSER_LABEL, FORGET_LABEL, needsAccess, problemText, Product, syncLabel } from './sign-in-view';
  import { desktopShell } from './host';

  type Props = { sign: SignInView; onsync: (browser: Browser) => void; onforget: () => void; onaccess: () => void };

  let { sign, onsync, onforget, onaccess }: Props = $props();

  const ROW_ICON = 24;
</script>

{#snippet row(browser: Browser)}
  <button type="button" class="dropdown-item" data-testid="sign-in-sync" data-browser={browser} aria-label={syncLabel(browser)} data-busy={sign.busy === browser} disabled={sign.busy !== null} onclick={() => onsync(browser)}>
    <BrowserIcon {browser} src={sign.icons[browser]} size={ROW_ICON} />
    <span class="name">{BROWSER_LABEL[browser]}</span>
    {#if sign.defaultBrowser === browser}<span class="tag" data-testid="sign-in-default">Default</span>{/if}
    {#if sign.busy === browser}<span class="on" data-testid="sign-in-busy">Reading</span>{:else if sign.synced === browser}<span class="on" data-testid="sign-in-synced-check"><Check size={14} /></span>{/if}
  </button>
{/snippet}

{#each sign.installed as browser (browser)}
  {@render row(browser)}
{/each}
{#if sign.synced}<button type="button" class="dropdown-item" data-testid="sign-in-forget" onclick={onforget}>{FORGET_LABEL}</button>{/if}
{#if sign.problem}
  <p class="problem" data-testid="sign-in-problem">{problemText(sign.problem, desktopShell ? Product.Desktop : Product.Editor)}</p>
  {#if needsAccess(sign)}<button type="button" class="dropdown-item" data-testid="sign-in-access" onclick={onaccess}>Open Full Disk Access settings</button>{/if}
{/if}

<style>
  .dropdown-item {
    display: flex;
    align-items: center;
    gap: var(--ui-space-3);
    width: 100%;
    min-height: 40px;
    padding: 0 var(--ui-space-3);
    border: 0;
    border-radius: var(--ui-radius-md);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .dropdown-item:hover {
    background: var(--ui-input);
  }

  .name {
    font-weight: 500;
  }

  .tag {
    padding: 1px 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .dropdown-item:hover .tag {
    background: var(--ui-panel);
  }

  .on {
    color: #30d158;
    font-size: var(--ui-text-xs);
  }

  .problem {
    margin: 4px 8px 2px;
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
  }
</style>
