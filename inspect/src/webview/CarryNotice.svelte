<script lang="ts">
  import File from '@lucide/svelte/icons/file';
  import X from '@lucide/svelte/icons/x';
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import { Consent, Keep } from '../../../packages/carry-on/src/choice';
  import { Kind } from '../../../packages/carry-on/src/names';
  import type { CarryView } from '../host/carry-session';
  import CloseButton from './CloseButton.svelte';
  import { Layout } from './phone';

  type Props = {
    view: CarryView;
    layout?: Layout;
    onanswer: (consent: Consent) => void;
    onbring: () => void;
    onundo: () => void;
    onkeep: (path: string, copy: string, keep: Keep) => void;
    onlink: (url: string) => void;
    ondismiss: () => void;
    onlater: () => void;
  };

  let { view, layout = Layout.Desktop, onanswer, onbring, onundo, onkeep, onlink, ondismiss, onlater }: Props = $props();

  const LEAVES_AFTER_MS = 10_000;
  const ICONS = { [Kind.Page]: File, [Kind.Board]: LayoutGrid };

  const phone = $derived(layout === Layout.Phone);
  const say = (label: string): string => (phone ? label.charAt(0).toLowerCase() + label.slice(1) : label);

  const leaving = $derived(view.brought !== null && view.brought.clashes.length === 0);

  $effect(() => {
    if (!leaving) {
      return;
    }

    const timer = setTimeout(ondismiss, LEAVES_AFTER_MS);

    return () => clearTimeout(timer);
  });
</script>

{#snippet closer()}
  {#if layout === Layout.Phone}
    <button type="button" class="x" aria-label="Close" data-testid="carry-close" onclick={ondismiss}><X size={18} /></button>
  {:else}
    <CloseButton onclose={ondismiss} />
  {/if}
{/snippet}

<div class="carry" class:phone={layout === Layout.Phone}>
{#if view.ask}
  <p data-testid="carry-ask">{view.ask}</p>
  <div class="row">
    <button type="button" class="primary" data-testid="carry-keep-copy" onclick={() => onanswer(Consent.On)}>{say('Keep a copy')}</button>
    <button type="button" data-testid="carry-not-now" onclick={ondismiss}>{say('Not now')}</button>
  </div>
{:else if view.offer}
  {@const offer = view.offer}
  <p data-testid="carry-offer">You worked in {offer.from} on {offer.when}: {offer.summary}. Bring it here?</p>
  <div class="row">
    <button type="button" class="primary" data-testid="carry-bring" onclick={onbring}>{say('Bring it here')}</button>
    <button type="button" data-testid="carry-later" onclick={onlater}>{say('Not now')}</button>
  </div>
  {#if offer.names.length > 0 || offer.others > 0}
    <details>
      <summary>{say('Look inside')}</summary>
      <ul class="names" data-testid="carry-files">
        {#each offer.names as one (one.label)}
          {@const Icon = ICONS[one.kind]}
          <li title={one.path}><Icon size={14} />{one.label}</li>
        {/each}
        {#if offer.others > 0}<li class="other">and {offer.others} other {offer.others === 1 ? 'file' : 'files'}</li>{/if}
      </ul>
    </details>
  {/if}
{:else if view.brought}
  {@const brought = view.brought}
  {#if brought.clashes.length === 0}
    <div class="head" data-testid="carry-done">
      <p>Brought from {brought.from}.</p>
      {#if brought.undoRef}<button type="button" data-testid="carry-undo" onclick={onundo}>{say('Undo')}</button>{/if}
      {@render closer()}
    </div>
  {:else}
    {#each brought.clashes as clash (clash.path)}
      <p data-testid="carry-clash-title">{phone ? 'Which one do you want?' : `${clash.name} changed in both places. Which one do you want?`}</p>
      <div class="clash" data-testid="carry-clash">
        {#each [{ side: clash.here, who: 'This computer', keep: Keep.Here, id: 'carry-keep-here' }, { side: clash.there, who: brought.from, keep: Keep.There, id: 'carry-keep-there' }] as one (one.id)}
          <div class="side">
            <b>{one.who}, {one.side.at}</b>
            <div class="said">
              {#each one.side.lines as line (line)}<span>{line}</span>{:else}<span class="quiet">No words changed</span>{/each}
            </div>
            <button type="button" class:primary={!phone} data-testid={one.id} onclick={() => onkeep(clash.path, clash.copy, one.keep)}>{say('Keep this one')}</button>
          </div>
        {/each}
      </div>
    {/each}
    <div class="row">
      <button type="button" data-testid="carry-keep-both" onclick={ondismiss}>{say('Keep both for now')}</button>
    </div>
  {/if}
{:else if view.notice}
  {@const notice = view.notice}
  <div class="head" data-testid="carry-notice">
    <p>{notice.message}</p>
    {@render closer()}
  </div>
  {#if notice.fixUrl}
    {@const url = notice.fixUrl}
    <div class="row"><button type="button" class="primary" data-testid="carry-fix" onclick={() => onlink(url)}>{say('Fix it on GitHub')}</button></div>
  {/if}
{/if}
</div>

<style>
  .carry {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
  }

  p {
    flex: 1;
    margin: 0;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  button:not(.primary):not(.x):not(:global(.close)) {
    padding: 4px 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: color-mix(in srgb, var(--ui-text) 8%, transparent);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .primary {
    padding: 4px 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    cursor: pointer;
  }

  summary {
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .names {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 140px;
    margin: 6px 0 0;
    padding: 0;
    overflow: auto;
    list-style: none;
  }

  .names li {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .other {
    color: var(--ui-text-2);
  }

  .clash {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 8px;
  }

  .side {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    padding: 8px;
    border-radius: var(--ui-radius-md);
    box-shadow: 0 0 0 1px var(--ui-divider);
  }

  .side b {
    font-weight: 600;
  }

  .said {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    max-height: 96px;
    overflow: auto;
    color: var(--ui-text-2);
  }

  .quiet {
    font-style: italic;
  }

  .phone {
    gap: 12px;
    font-size: 16px;
  }

  .phone .row {
    flex-direction: column;
    align-items: stretch;
  }

  .phone button:not(.x),
  .phone .primary {
    min-height: 52px;
    padding: 0 20px;
    border-radius: var(--ui-radius-full);
    font-size: 17px;
  }

  .phone .primary {
    background: #ff5100;
    color: #fff;
  }

  .phone button:not(.primary):not(.x) {
    background: var(--ui-input);
  }

  .phone .x {
    background: var(--ui-input);
  }

  .phone .head button:not(.x) {
    border-radius: var(--ui-radius-full);
    min-height: 44px;
    padding: 0 18px;
    font-size: 16px;
  }

  .phone .clash {
    grid-template-columns: 1fr;
  }

  .phone .names {
    max-height: none;
    overflow: visible;
  }

  .phone .names li {
    min-height: 36px;
  }

  .phone summary {
    display: flex;
    align-items: center;
    min-height: 44px;
  }

  .x {
    display: grid;
    flex: none;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
  }
</style>
