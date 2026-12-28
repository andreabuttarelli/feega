<script lang="ts">
  import DriftList from './DriftList.svelte';
  import type { DriftPlace, DriftView, Source } from '../messages';
  import { driftFor, styleBadge } from './design-drift';

  type Props = { drift: DriftView | null; onopen: (at: Source) => void; onlink: (token: string, at?: DriftPlace) => void; onexcept: (token: string, at: DriftPlace) => void; onrestore: (token: string, at: DriftPlace) => void };

  let { drift, onopen, onlink, onexcept, onrestore }: Props = $props();

  let open = $state<string | null>(null);

  const listed = $derived(driftFor(drift, open ?? undefined));
</script>

{#if drift?.styles.length}
  <section data-testid="scale-drift">
    <h4>Off the scale</h4>
    <div class="steps">
      {#each drift.styles as style (style.token)}
        <button type="button" data-testid="scale-badge" data-token={style.token} aria-expanded={open === style.token} onclick={() => (open = open === style.token ? null : style.token)}>
          <span class="token">{style.token}</span>
          <span class="count">{styleBadge(style)}</span>
        </button>
      {/each}
    </div>
    {#if listed}
      <DriftList style={listed} paint="" onlink={(at) => onlink(listed.token, at)} onexcept={(at) => onexcept(listed.token, at)} onrestore={(at) => onrestore(listed.token, at)} {onopen} onclose={() => (open = null)} />
    {/if}
  </section>
{/if}

<style>
  h4 {
    margin: 0 0 12px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .steps {
    display: flex;
    flex-wrap: wrap;
    gap: var(--ui-space-2);
  }

  button {
    display: flex;
    gap: var(--ui-space-3);
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
    align-items: center;
  }

  button[aria-expanded='true'] {
    background: var(--ui-input-hover);
  }

  .token {
    font-family: var(--ui-mono);
  }

  .count {
    color: var(--ui-text-3);
  }
</style>
