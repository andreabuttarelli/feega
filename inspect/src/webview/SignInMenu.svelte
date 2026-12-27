<script lang="ts">
  import { Popover } from 'bits-ui';
  import Lock from '@lucide/svelte/icons/lock';
  import LockOpen from '@lucide/svelte/icons/lock-open';
  import type { Browser, SignInView } from '../messages';
  import SignInRows from './SignInRows.svelte';
  import { LOCK_TITLE } from './sign-in-view';

  type Props = { sign: SignInView; onsync: (browser: Browser) => void; onforget: () => void; onaccess: () => void };

  let { sign, onsync, onforget, onaccess }: Props = $props();
</script>

{#if sign.installed.length}
  <Popover.Root>
    <Popover.Trigger class="sign-in-icon" title={LOCK_TITLE} aria-label={LOCK_TITLE} data-testid="sign-in-lock" data-synced={sign.synced !== null}>
      {#if sign.synced}<LockOpen size={14} />{:else}<Lock size={14} />{/if}
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content class="dropdown-menu sign-in-pop" align="end" sideOffset={8}>
        <SignInRows {sign} {onsync} {onforget} {onaccess} />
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
</style>
