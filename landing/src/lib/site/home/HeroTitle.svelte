<script lang="ts">
  import { onMount } from 'svelte';
  import PersonaAvatar from '../../../../../inspect/src/webview/PersonaAvatar.svelte';
  import type { AvatarFace } from '../../../../../inspect/src/agents/avatar-look';
  import { Idle } from '../../../../../inspect/src/webview/avatar-motion';

  const AVATAR_COLOR = '#ff5100';
  const AVATAR_SEED = 'feega';
  const SAD_LOOKING: readonly AvatarFace[] = ['sad', 'squint'];

  let mounted = $state(false);

  onMount(() => (mounted = true));
</script>

<span class="line">design in your codebase.</span>
<span class="line quiet">watch it <span class="avatar">{#if mounted}<PersonaAvatar seed={AVATAR_SEED} face="happy" color={AVATAR_COLOR} idle={Idle.Alive} avoid={SAD_LOOKING} label="Feega" />{/if}</span> get better.</span>

<style>
  .line {
    --hero-gutters: 40px;
    --line-ems: 11.6;
    --desktop-scale: 0.62em;
    display: block;
    font-weight: 500;
    font-size: min(var(--desktop-scale), calc((100vw - var(--hero-gutters)) / var(--line-ems)));
    white-space: nowrap;
  }

  @media (max-width: 640px) {
    .line {
      font-size: clamp(40px, 11.5vw, 47px);
      white-space: normal;
    }
  }

  .avatar {
    display: inline-block;
    width: 0.7em;
    height: 0.7em;
    vertical-align: baseline;
  }

  .avatar :global(svg) {
    width: 100%;
    height: 100%;
  }

  .quiet {
    color: rgba(255, 255, 255, 0.8);
  }
</style>
