<script lang="ts">
  import { ToHost, type Pick } from '../messages';
  import { toHost } from './host';
  import { sourceText } from './page-bridge';
  import { pageName } from './phone-element';
  import { wiringState } from './wiring-state.svelte';

  type Props = { pick: Pick };

  let { pick }: Props = $props();

  const at = $derived(sourceText(pick.source));
  const wiring = $derived(wiringState.at === at && wiringState.instance === pick.instanceIndex ? wiringState.wiring : null);
  const link = $derived(wiring?.link ?? null);
  const pages = $derived(wiring?.routes ?? []);
  const write = (href: string) => toHost({ kind: ToHost.Link, at, edit: { href }, instance: pick.instanceIndex });

  $effect(() => {
    toHost({ kind: ToHost.Wiring, at, instance: pick.instanceIndex });
  });
</script>

<div class="link" data-testid="phone-link">
  {#if pages.length}
    <ul class="pages" data-testid="phone-link-pages">
      {#each pages as route (route)}
        <li>
          <button type="button" class:on={route === link?.value} aria-pressed={route === link?.value} onclick={() => write(route)}>
            <span class="name">{pageName(route)}</span>
            <small>{route}</small>
          </button>
        </li>
      {/each}
    </ul>
  {/if}

  <label class="address">
    <span>address</span>
    <input type="text" inputmode="url" autocapitalize="off" autocorrect="off" enterkeyhint="done" value={link?.value ?? ''} disabled={link ? !link.editable : true} placeholder="https://" data-testid="phone-link-address" onchange={(e) => write(e.currentTarget.value)} />
  </label>
  {#if link && !link.editable}<p class="note">{link.reason}</p>{/if}
</div>

<style>
  .link {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .address {
    display: flex;
    flex-direction: column;
    gap: 6px;
    color: var(--ui-text-2);
  }

  .address input {
    height: 48px;
    padding: 0 16px;
    border: 1px solid var(--ui-field-border);
    border-radius: 16px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 16px;
  }

  .note {
    margin: 0;
    color: var(--ui-text-2);
  }

  .pages {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .pages button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: 48px;
    padding: 0 16px;
    border: 0;
    border-radius: 16px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 16px;
    text-align: left;
  }

  .pages small {
    color: var(--ui-text-2);
    font-size: 13px;
  }

  .pages button.on small {
    color: #fff;
  }

  .pages button.on {
    background: var(--phone-pick);
    color: #fff;
  }
</style>
