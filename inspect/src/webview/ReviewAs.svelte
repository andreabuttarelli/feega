<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import UserRound from '@lucide/svelte/icons/user-round';
  import { avatarSeedOf, type BuyerPersona } from '../personas/persona';
  import PersonaAvatar from './PersonaAvatar.svelte';
  import { Idle } from './avatar-motion';

  type Props = { personas: BuyerPersona[]; onpick: (persona: BuyerPersona) => void };

  let { personas, onpick }: Props = $props();
</script>

<DropdownMenu.Sub>
  <DropdownMenu.SubTrigger class="dropdown-item" aria-label="Review as" data-testid="review-as">
    <UserRound size={14} /><span class="name">Ask agents to review</span><ChevronRight size={12} />
  </DropdownMenu.SubTrigger>
  <DropdownMenu.Portal>
    <DropdownMenu.SubContent class="dropdown-menu state-menu" sideOffset={4}>
      {#each personas as persona (persona.slug)}
        <DropdownMenu.Item class="dropdown-item" onSelect={() => onpick(persona)} data-testid="review-as-item" data-slug={persona.slug}><PersonaAvatar idle={Idle.Hover} seed={avatarSeedOf(persona)} size={16} />Review as {persona.name}</DropdownMenu.Item>
      {/each}
    </DropdownMenu.SubContent>
  </DropdownMenu.Portal>
</DropdownMenu.Sub>

<style>
  .name {
    flex: 1;
  }
</style>
