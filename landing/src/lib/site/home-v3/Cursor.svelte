<script lang="ts">
  import { onMount } from 'svelte';
  import PersonaAvatar from '../../../../../inspect/src/webview/PersonaAvatar.svelte';
  import { Idle } from '../../../../../inspect/src/webview/avatar-motion';

  let { name, color, seed = name }: { name: string; color: string; seed?: string } = $props();

  let mounted = $state(false);

  onMount(() => (mounted = true));
</script>

<span class="cursor" style="--tone: {color}">
  <svg class="arrow" width="22" height="26" viewBox="0 0 22 26" aria-hidden="true"><path d="M2 2 L2 21 L7.2 16.4 L10.6 24 L14.2 22.4 L10.8 14.9 L17.6 14.6 Z" fill={color} stroke="#fff" stroke-width="1.6" stroke-linejoin="round" /></svg>
  <span class="click"></span>
  <span class="tag">{#if mounted}<PersonaAvatar {seed} {color} label={name} size={20} idle={Idle.Alive} />{/if}{name}</span>
</span>

<style>
  .cursor {
    display: block;
    width: 22px;
    height: 26px;
  }

  .arrow {
    display: block;
    filter: drop-shadow(0 2px 4px #0006);
  }

  .click {
    position: absolute;
    left: -9px;
    top: -9px;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 2px solid var(--tone);
    opacity: 0;
    animation: click 2.4s ease-out infinite;
  }

  .tag {
    position: absolute;
    top: 24px;
    left: 14px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px 3px 3px;
    border-radius: 999px;
    background: var(--tone);
    color: #fff;
    font-family: var(--sx-font);
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    box-shadow: 0 4px 14px #0005;
  }

  @keyframes click {
    0%,
    60% {
      opacity: 0;
      transform: scale(0.4);
    }

    65% {
      opacity: 1;
    }

    100% {
      opacity: 0;
      transform: scale(2.2);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .click {
      animation: none;
    }
  }
</style>
