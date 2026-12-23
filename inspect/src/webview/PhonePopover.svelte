<script lang="ts">
  import { Popover } from 'bits-ui';
  import { PhoneState, type PhoneRow } from '../host/phone-port';
  import { BROWSERS_WORDS, PHONE_WORDS } from './phone-view';
  import ShareQr from './ShareQr.svelte';

  export type PhonePopoverProps = {
    phase: PhoneState;
    link: string | undefined;
    phones: PhoneRow[];
    onshow: () => void;
    onremove: (id: string) => void;
    onbrowsersoff: () => void;
    onsignin: () => void;
    anchor: HTMLElement | null;
  };

  let { phase, link, phones, onshow, onremove, onbrowsersoff, onsignin, anchor }: PhonePopoverProps = $props();

  let open = $state(false);

  export const reveal = () => {
    open = true;
    onshow();
  };
</script>

<Popover.Root bind:open>
  <Popover.Portal>
    <Popover.Content class="review-popover" side="right" align="end" sideOffset={8} customAnchor={anchor} data-testid="phone-popover">
      <h3>Your phone</h3>

      {#if phase === PhoneState.SignIn}
        <p class="note" data-testid="phone-signin-note">{PHONE_WORDS[PhoneState.SignIn]}</p>
        <button type="button" class="primary" data-testid="phone-signin" onclick={onsignin}>Sign in</button>
      {:else if phase === PhoneState.Off || phase === PhoneState.Unavailable}
        <p class="note" data-testid="phone-note">{PHONE_WORDS[phase]}</p>
        <button type="button" class="primary" data-testid="phone-on" onclick={onshow}>Turn on</button>
      {:else if link}
        <div class="code">
          <ShareQr url={link} />
          <p class="note" data-testid="phone-note">{PHONE_WORDS[PhoneState.Ready]}</p>
        </div>

        {#each phones as phone (phone.id)}
          <div class="row" data-testid="phone-row">
            <span>{phone.name}</span>
            <button type="button" class="link" data-testid="phone-remove" onclick={() => onremove(phone.id)}>Remove</button>
          </div>
        {/each}

        <div class="row" data-testid="phone-browsers">
          <span>Phone browser</span>
          <button type="button" class="link" data-testid="phone-browsers-off" onclick={onbrowsersoff}>Sign out phone browsers</button>
        </div>
        <p class="foot" data-testid="phone-browsers-note">{BROWSERS_WORDS}</p>
      {:else}
        <p class="note">{PHONE_WORDS[PhoneState.Closed]}</p>
      {/if}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<style>
  h3 {
    margin: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  p {
    margin: 0;
    line-height: 1.45;
  }

  .note,
  .foot {
    color: var(--ui-text-2);
  }

  .foot {
    font-size: 11px;
  }

  .code {
    display: flex;
    gap: 12px;
    align-items: center;
  }

  .row {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    padding: 8px;
    border-radius: var(--ui-radius-sm);
    background: rgba(255, 255, 255, 0.05);
    font-size: 12px;
  }
</style>
