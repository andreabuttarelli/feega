<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Inbox from '@lucide/svelte/icons/inbox';
  import type { Proposal } from '../host/proposals/proposal';

  type Props = { proposals: Proposal[]; refused?: string | null; onopen: (proposal: Proposal) => void; onaccept: (id: string) => void; ondiscard: (id: string) => void };

  let { proposals, refused = null, onopen, onaccept, ondiscard }: Props = $props();
</script>

{#if proposals.length > 0}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger class="proposals-pill" title="Proposals ready to accept" aria-label={`Proposals: ${proposals.length} ready`} data-testid="proposals-pill">
      <Inbox size={14} /><span data-testid="proposals-count">{proposals.length}</span>
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content class="dropdown-menu proposals-menu" sideOffset={4} align="end">
        {#each proposals as proposal (proposal.id)}
          <div class="proposal-row" data-testid="proposal-row" data-proposal={proposal.id}>
            <div class="proposal-text">
              <span class="proposal-line" data-testid="proposal-line">{proposal.line}</span>
              <span class="proposal-meta"><span data-testid="proposal-agent">{proposal.agent}</span> · {proposal.route}</span>
            </div>
            <DropdownMenu.Item class="dropdown-item proposal-act" onSelect={() => onopen(proposal)} data-testid="proposal-open">Open</DropdownMenu.Item>
            <DropdownMenu.Item class="dropdown-item proposal-act" onSelect={() => onaccept(proposal.id)} data-testid="proposal-accept">Accept</DropdownMenu.Item>
            <DropdownMenu.Item class="dropdown-item proposal-act" onSelect={() => ondiscard(proposal.id)} data-testid="proposal-discard">Discard</DropdownMenu.Item>
          </div>
        {/each}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
{/if}
{#if refused}<span class="proposal-refused" role="alert" data-testid="proposal-refused">{refused}</span>{/if}

<style>
  :global(.proposals-pill) {
    display: inline-flex;
    align-items: center;
    flex: none;
    gap: 4px;
    height: 22px;
    padding: 0 6px;
    border: 1px solid var(--ui-orange, var(--ui-accent));
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-orange, var(--ui-accent));
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  :global(.proposals-menu) {
    z-index: 20;
    width: 380px;
    padding: 4px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  :global(.proposals-menu .proposal-row) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
    padding-bottom: 4px;
  }

  .proposal-text {
    display: flex;
    flex: 1 0 100%;
    flex-direction: column;
    min-width: 0;
    padding: 6px 8px;
  }

  .proposal-line {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .proposal-meta {
    color: var(--ui-text-3, var(--ui-text-2));
    font-size: var(--ui-text-xs);
  }

  :global(.proposals-menu .proposal-act) {
    flex: none;
    padding: 4px 8px;
    border-radius: var(--ui-radius-sm);
    font-size: var(--ui-text-xs);
    cursor: pointer;
    outline: none;
  }

  :global(.proposals-menu .proposal-act[data-highlighted]) {
    background: var(--ui-input);
  }

  .proposal-refused {
    flex: none;
    max-width: 320px;
    overflow: hidden;
    color: var(--ui-danger, #d33);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
