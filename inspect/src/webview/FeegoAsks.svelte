<script lang="ts">
  import CtaButton from './CtaButton.svelte';
  import { CtaLook } from './cta-look';
  import type { Snippet } from 'svelte';
  import BringInRow from './BringInRow.svelte';
  import { pagesShown } from './app-state.svelte';
  import EmptyState from './EmptyState.svelte';
  import { answerAsk, asks, type Ask } from './feego-asks.svelte';

  const letgo = (_: HTMLElement, ask: Ask) => ({ destroy: () => ask.onhold?.(false) });

  let { empty, face, quiet = false }: { empty: boolean; face?: Snippet; quiet?: boolean } = $props();

  const shown = $derived(quiet ? [] : asks.list);
</script>

{#each shown as ask (ask.id)}
  <div class="ask" data-testid="feego-ask" use:letgo={ask} onpointerenter={() => ask.onhold?.(true)} onpointerleave={() => ask.onhold?.(false)} onfocusin={() => ask.onhold?.(true)} onfocusout={() => ask.onhold?.(false)}>
    <p>{ask.text}</p>
    <div class="buttons">
      {#each ask.actions as action, i (action.label)}
        <CtaButton look={i === 0 ? CtaLook.Main : CtaLook.Quiet} data-testid="feego-ask-action" onclick={() => answerAsk(ask.id, action)}>{action.label}</CtaButton>
      {/each}
      <CtaButton data-testid="feego-ask-dismiss" onclick={() => answerAsk(ask.id, ask.dismiss)}>{ask.dismiss.label}</CtaButton>
    </div>
  </div>
{/each}

{#if empty && shown.length === 0}
  <EmptyState line={pagesShown() ? 'what are we changing?' : 'what are we making?'} testid="chat-empty" {face}><BringInRow /></EmptyState>
{/if}

<style>
  .ask {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 8px 16px;
    padding: 16px 18px;
    border-radius: 24px;
    background: var(--sh-card);
    color: var(--ui-text);
    font-size: var(--sh-t16);
  }

  .ask p {
    margin: 0;
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
