<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import type { VariantsView } from '../host/page-variants';
  import type { DynamicChoice, SharedChoice } from '../host/variant-choice';
  import type { Proposal } from '../host/proposals/proposal';
  import { activeRow } from './page-variant-menu';
  import { PageStateChoice } from './page-states';
  import PageStateSwitch from './PageStateSwitch.svelte';
  import PageVariantDialogs from './PageVariantDialogs.svelte';
  import PageVariantSwitch from './PageVariantSwitch.svelte';
  import ProposalsMenu from './ProposalsMenu.svelte';
  import Lightbulb from '@lucide/svelte/icons/lightbulb';
  import MessageSquarePlus from '@lucide/svelte/icons/message-square-plus';
  import UserRound from '@lucide/svelte/icons/user-round';

  type Props = {
    pageState: PageStateChoice;
    proposals: Proposal[];
    proposalRefused?: string | null;
    variantView: VariantsView | null;
    variantRefused?: string | null;
    onstate: (state: PageStateChoice) => void;
    onreview: () => void;
    onideas: () => void;
    onchat: () => void;
    onproposalopen: (proposal: Proposal) => void;
    onproposalaccept: (id: string) => void;
    onproposaldiscard: (id: string) => void;
    onvariantuse: (id: string | null) => void;
    onvariantnew: (name: string) => void;
    onvariantapply: (id: string) => void;
    onvariantdiscard: (id: string) => void;
    onvariantshare: (id: string, shared: boolean) => void;
    onvariantsave: (id: string, route: string, shared: SharedChoice, dynamic: DynamicChoice) => void;
  };

  let { pageState, proposals, proposalRefused = null, variantView, variantRefused = null, onstate, onreview, onideas, onchat, onproposalopen, onproposalaccept, onproposaldiscard, onvariantuse, onvariantnew, onvariantapply, onvariantdiscard, onvariantshare, onvariantsave }: Props = $props();

  let saving = $state(false);
  let confirming = $state(false);

  const customised = $derived(pageState !== PageStateChoice.Default || activeRow(variantView) !== null);
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger class={customised ? 'more-pill customised' : 'more-pill'} title="More page options" aria-label="More page options" data-testid="page-more">
    <Ellipsis size={14} />
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content class="dropdown-menu state-menu more-menu" sideOffset={4} align="end">
      <PageStateSwitch active={pageState} onpick={onstate} />
      <DropdownMenu.Item class="dropdown-item" onSelect={onchat} data-testid="page-add-chat"><MessageSquarePlus size={14} />Add to chat</DropdownMenu.Item>
      <DropdownMenu.Item class="dropdown-item" onSelect={onreview} data-testid="review-page"><UserRound size={14} />Ask agents to review</DropdownMenu.Item>
      <DropdownMenu.Item class="dropdown-item" onSelect={onideas} data-testid="page-ideas"><Lightbulb size={14} />Show me ideas</DropdownMenu.Item>
      <PageVariantSwitch view={variantView} bind:saving bind:confirming onuse={onvariantuse} onnew={onvariantnew} onapply={onvariantapply} ondiscard={onvariantdiscard} onshare={onvariantshare} />
      <ProposalsMenu {proposals} onopen={onproposalopen} onaccept={onproposalaccept} ondiscard={onproposaldiscard} />
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
<PageVariantDialogs view={variantView} refused={variantRefused} bind:saving bind:confirming ondiscard={onvariantdiscard} onsave={onvariantsave} />
{#if proposalRefused}<span class="proposal-refused" role="alert" data-testid="proposal-refused">{proposalRefused}</span>{/if}

<style>
  :global(.more-pill) {
    display: inline-flex;
    align-items: center;
    flex: none;
    height: 22px;
    padding: 0 6px;
    border: 1px solid transparent;
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-text-muted, var(--ui-text));
    cursor: pointer;
  }

  :global(.more-pill.customised) {
    border-color: var(--ui-accent);
    color: var(--ui-accent);
  }

  :global(.more-menu) {
    min-width: 180px;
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
