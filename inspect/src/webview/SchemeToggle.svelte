<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import SunMoon from '@lucide/svelte/icons/sun-moon';
  import Moon from '@lucide/svelte/icons/moon';
  import Palette from '@lucide/svelte/icons/palette';
  import Sun from '@lucide/svelte/icons/sun';
  import type { Theme } from '@feega/live-edit/themes';
  import type { Component } from 'svelte';
  import { Scheme } from './focus';

  type Props = { scheme: Scheme | null; extras: Theme[]; choice: string | null; onscheme: (scheme: Scheme) => void; onchoose: (name: string) => void };

  let { scheme, extras, choice, onscheme, onchoose }: Props = $props();

  const SEGMENTS: { scheme: Scheme; label: string; icon: Component }[] = [
    { scheme: Scheme.Light, label: 'Light theme', icon: Sun },
    { scheme: Scheme.Dark, label: 'Dark theme', icon: Moon },
    { scheme: Scheme.Device, label: 'Match device', icon: SunMoon }
  ];
  const CUSTOM = { label: 'Custom theme', icon: Palette };

  const current = $derived(SEGMENTS.find((segment) => segment.scheme === scheme) ?? CUSTOM);
  const next = $derived(SEGMENTS[(SEGMENTS.findIndex((segment) => segment.scheme === scheme) + 1) % SEGMENTS.length]);
  const Current = $derived(current.icon);
</script>

<div class="schemes" data-testid="scheme-toggle">
  <div class="segments">
    <button type="button" aria-label={current.label} title={`${current.label}. Click for ${next.label}`} data-testid="scheme-button" onclick={() => onscheme(next.scheme)}><Current size={14} /></button>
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

  .segments button:hover,
  .segments :global(.more:hover) {
    color: var(--ui-text);
  }
</style>
