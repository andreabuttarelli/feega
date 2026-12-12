<script lang="ts">
  import { Popover } from 'bits-ui';
  import type { Browser, SignInView } from '../messages';
  import BrowserIcon from './BrowserIcon.svelte';
  import { BROWSER_LABEL, choicesOf, needsAccess, othersOf, problemText, syncLabel } from './sign-in-view';

  type Props = { sign: SignInView; onsync: (browser: Browser) => void; onforget: () => void; onaccess: () => void };

  let { sign, onsync, onforget, onaccess }: Props = $props();

  const others = $derived(othersOf(sign));
</script>

{#each choicesOf(sign) as browser (browser)}
  <Popover.Root>
    <Popover.Trigger class="sign-in-icon" title={syncLabel(browser)} aria-label={syncLabel(browser)} data-testid="sign-in-icon" data-browser={browser} data-synced={sign.synced === browser}>
      <BrowserIcon {browser} />
      {#if sign.synced === browser}<span class="synced" data-testid="sign-in-synced"></span>{/if}
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content class="dropdown-menu sign-in-pop" align="end" sideOffset={8}>
        <button type="button" class="dropdown-item" data-testid="sign-in-sync" onclick={() => onsync(browser)}>{syncLabel(browser)}</button>
        {#if sign.synced}<button type="button" class="dropdown-item" data-testid="sign-in-forget" onclick={onforget}>Forget {BROWSER_LABEL[sign.synced]} sign-in</button>{/if}
        {#if others.length}
          <p class="group">Other browsers</p>
          {#each others as other (other)}
            <button type="button" class="dropdown-item" data-testid="sign-in-other" data-browser={other} onclick={() => onsync(other)}><BrowserIcon browser={other} />{BROWSER_LABEL[other]}</button>
          {/each}
        {/if}
        {#if sign.problem}
          <p class="problem" data-testid="sign-in-problem">{problemText(sign.problem)}</p>
          {#if needsAccess(sign)}<button type="button" class="dropdown-item" data-testid="sign-in-access" onclick={onaccess}>Open Full Disk Access settings</button>{/if}
        {/if}
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
{/each}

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

  .synced {
    position: absolute;
    right: 2px;
    bottom: 2px;
    width: 6px;
    height: 6px;
    border-radius: var(--ui-radius-full);
    background: #30d158;
    box-shadow: 0 0 0 1px var(--ui-panel);
  }

  :global(.sign-in-pop) {
    z-index: 20;
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 260px;
    padding: 6px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .dropdown-item {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    width: 100%;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .dropdown-item:hover {
    background: var(--ui-input);
  }

  .group,
  .problem {
    margin: 4px 8px 2px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .problem {
    color: var(--ui-text);
  }
</style>
