<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Monitor from '@lucide/svelte/icons/monitor';
  import Moon from '@lucide/svelte/icons/moon';
  import Sun from '@lucide/svelte/icons/sun';
  import type { Theme } from '@feega/live-edit/themes';
  import type { Component } from 'svelte';
  import { Scheme } from './focus';

  type Props = { scheme: Scheme | null; extras: Theme[]; choice: string | null; onscheme: (scheme: Scheme) => void; onchoose: (name: string) => void };

  let { scheme, extras, choice, onscheme, onchoose }: Props = $props();

  const SEGMENTS: { scheme: Scheme; label: string; icon: Component }[] = [
    { scheme: Scheme.Light, label: 'Light theme', icon: Sun },
    { scheme: Scheme.Dark, label: 'Dark theme', icon: Moon },
    { scheme: Scheme.Device, label: 'Match device', icon: Monitor }
  ];
</script>

<div class="schemes" data-testid="scheme-toggle">
  <div class="segments" role="radiogroup" aria-label="Theme">
    {#each SEGMENTS as segment (segment.scheme)}
      {@const Icon = segment.icon}
      <button type="button" role="radio" aria-checked={scheme === segment.scheme} class:on={scheme === segment.scheme} title={segment.label} aria-label={segment.label} data-testid={`scheme-${segment.scheme}`} onclick={() => onscheme(segment.scheme)}><Icon size={14} /></button>
    {/each}
    {#if extras.length}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger class="more" aria-label="More themes" title="More themes" data-testid="theme-more"><ChevronDown size={12} /></DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content class="dropdown-menu" sideOffset={4} align="end">
            {#each extras as theme (theme.name)}
              <DropdownMenu.Item class="dropdown-item" onSelect={() => onchoose(theme.name)} data-theme-item={theme.name}>
                <span class="check">{#if theme.name === choice}<Check size={12} />{/if}</span>{theme.name}
              </DropdownMenu.Item>
            {/each}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    {/if}
  </div>
</div>

<style>
  .segments {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    height: var(--topbar-control-h);
    padding: var(--topbar-seg-pad);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .segments button,
  .segments :global(.more) {
    display: grid;
    place-items: center;
    width: 24px;
    height: calc(var(--topbar-control-h) - 2 * var(--topbar-seg-pad));
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-xs);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .segments :global(.more) {
    width: 16px;
  }

  .segments button.on {
    background: var(--ui-float);
    color: var(--ui-text);
    box-shadow: 0 0 0 1px var(--ui-divider);
  }

  .segments button:hover:not(.on),
  .segments :global(.more:hover) {
    color: var(--ui-text);
  }
</style>
