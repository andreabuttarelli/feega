<script lang="ts">
  import { Popover } from 'bits-ui';
  import Lock from '@lucide/svelte/icons/lock';
  import LockOpen from '@lucide/svelte/icons/lock-open';
  import Check from '@lucide/svelte/icons/check';
  import type { Browser, SignInView } from '../messages';
  import BrowserIcon from './BrowserIcon.svelte';
  import { BROWSER_LABEL, FORGET_LABEL, LOCK_TITLE, needsAccess, problemText, Product, syncLabel } from './sign-in-view';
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

{#if sign.installed.length}
  <Popover.Root>
    <Popover.Trigger class="sign-in-icon" title={LOCK_TITLE} aria-label={LOCK_TITLE} data-testid="sign-in-lock" data-synced={sign.synced !== null}>
      {#if sign.synced}<LockOpen size={14} />{:else}<Lock size={14} />{/if}
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content class="dropdown-menu sign-in-pop" align="end" sideOffset={8}>
        {#each sign.installed as browser (browser)}
          {@render row(browser)}
        {/each}
        {#if sign.synced}<button type="button" class="dropdown-item" data-testid="sign-in-forget" onclick={onforget}>{FORGET_LABEL}</button>{/if}
        {#if sign.problem}
          <p class="problem" data-testid="sign-in-problem">{problemText(sign.problem, desktopShell ? Product.Desktop : Product.Editor)}</p>
          {#if needsAccess(sign)}<button type="button" class="dropdown-item" data-testid="sign-in-access" onclick={onaccess}>Open Full Disk Access settings</button>{/if}
        {/if}
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
{/if}

<style>
  :global(.sign-in-icon) {
    position: relative;
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  :global(.sign-in-icon:hover) {
    background: var(--ui-input);
  }

  :global(.sign-in-pop) {
    z-index: 20;
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 280px;
    padding: var(--ui-space-2);
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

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
