<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Inbox from '@lucide/svelte/icons/inbox';
  import ProposalCheck from './ProposalCheck.svelte';
  import type { Proposal } from '../host/proposals/proposal';

  type Props = { proposals: Proposal[]; onopen: (proposal: Proposal) => void; onaccept: (id: string) => void; ondiscard: (id: string) => void };

  let { proposals, onopen, onaccept, ondiscard }: Props = $props();
</script>

{#if proposals.length > 0}
  <DropdownMenu.Sub>
    <DropdownMenu.SubTrigger class="dropdown-item" aria-label={`Proposals: ${proposals.length} ready`} data-testid="proposals-pill">
      <Inbox size={14} /><span class="name">Proposals (<span data-testid="proposals-count">{proposals.length}</span>)</span><ChevronRight size={12} />
    </DropdownMenu.SubTrigger>
    <DropdownMenu.Portal>
      <DropdownMenu.SubContent class="dropdown-menu proposals-menu" sideOffset={4}>
        {#each proposals as proposal (proposal.id)}
          <div class="proposal-row" data-testid="proposal-row" data-proposal={proposal.id}>
            <div class="proposal-text">
              <span class="proposal-line" data-testid="proposal-line">{proposal.line}</span>
              <span class="proposal-meta"><span data-testid="proposal-agent">{proposal.agent}</span> · {proposal.route}</span>
            </div>
            <ProposalCheck {proposal} />
            <DropdownMenu.Item class="dropdown-item proposal-act" onSelect={() => onopen(proposal)} data-testid="proposal-open">Open</DropdownMenu.Item>
            <DropdownMenu.Item class="dropdown-item proposal-act" onSelect={() => onaccept(proposal.id)} data-testid="proposal-accept">Accept</DropdownMenu.Item>
            <DropdownMenu.Item class="dropdown-item proposal-act" onSelect={() => ondiscard(proposal.id)} data-testid="proposal-discard">Discard</DropdownMenu.Item>
          </div>
        {/each}
      </DropdownMenu.SubContent>
    </DropdownMenu.Portal>
  </DropdownMenu.Sub>
{/if}

<style>
  .name {
    flex: 1;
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
</style>
