<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import UserRound from '@lucide/svelte/icons/user-round';
  import { avatarSeedOf, type BuyerPersona } from '../personas/persona';
  import PersonaAvatar from './PersonaAvatar.svelte';

  type Props = { personas: BuyerPersona[]; onpick: (persona: BuyerPersona) => void; onmanage: () => void };

  let { personas, onpick, onmanage }: Props = $props();
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger class="state-pill" title="Review this page as a persona" aria-label="Review as" data-testid="review-as">
    <UserRound size={14} />
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content class="dropdown-menu state-menu" sideOffset={4} align="end">
      {#each personas as persona (persona.slug)}
        <DropdownMenu.Item class="dropdown-item" onSelect={() => onpick(persona)} data-testid="review-as-item" data-slug={persona.slug}><PersonaAvatar seed={avatarSeedOf(persona)} size={16} />Review as {persona.name}</DropdownMenu.Item>
      {/each}
      <DropdownMenu.Item class="dropdown-item" onSelect={onmanage} data-testid="review-as-manage">{personas.length === 0 ? 'Add personas…' : 'Manage personas…'}</DropdownMenu.Item>
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
