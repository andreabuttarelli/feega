<script lang="ts">
  import { toHost } from './host';
  import { ToHost } from '../messages';
  import type { Proposal } from '../host/proposals/proposal';

  type Props = { proposal: Proposal };

  let { proposal }: Props = $props();

  const check = $derived(proposal.check);
</script>

{#if check}
  <div class="check" data-testid="proposal-check">
    <strong>Outside the design system</strong>
    <ul>
      {#each check.findings as found (`${found.file}:${found.line}:${found.col}:${found.kind}`)}
        <li data-testid="proposal-finding" title={`${found.file}:${found.line}`}>{found.message}</li>
      {/each}
    </ul>
    {#if check.why}<p data-testid="proposal-why">{proposal.agent}: {check.why}</p>{/if}
    {#if check.findings.some((found) => found.replacement !== null)}
      <button type="button" data-testid="proposal-fix" onclick={() => toHost({ kind: ToHost.ProposalFix, id: proposal.id })}>Use design values</button>
    {/if}
  </div>
{/if}

<style>
  .check {
    display: grid;
    flex: 1 0 100%;
    justify-items: start;
    gap: 4px;
    min-width: 0;
    padding: 6px 8px;
    font-size: var(--ui-text-xs, 12px);
  }

  strong {
    font-weight: 600;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    overflow-wrap: anywhere;
  }

  p {
    margin: 0;
    opacity: 0.7;
    overflow-wrap: anywhere;
  }

  button {
    height: 24px;
    padding: 0 10px;
    border: 0;
    border-radius: 999px;
    background: color-mix(in srgb, currentColor 14%, transparent);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
</style>
