<script lang="ts">
  import { onMount } from 'svelte';
  import PersonaAvatar from '../../../../../inspect/src/webview/PersonaAvatar.svelte';
  import { Idle } from '../../../../../inspect/src/webview/avatar-motion';

  const AVATAR_COLOR = '#ff5100';
  const AVATAR_SEED = 'feega';

  let mounted = $state(false);

  onMount(() => (mounted = true));
</script>

<span class="meet">meet <span class="avatar">{#if mounted}<PersonaAvatar seed={AVATAR_SEED} face="happy" color={AVATAR_COLOR} idle={Idle.Alive} label="Feega" />{/if}</span> feega.</span>
<span class="tagline">the open-source framer alternative</span>

<style>
  .meet,
  .tagline {
    display: block;
  }

  .meet {
    --hero-gutters: 40px;
    --meet-line-ems: 6.4;
    font-size: min(1em, calc((100vw - var(--hero-gutters)) / var(--meet-line-ems)));
    white-space: nowrap;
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

  .tagline {
    margin-top: 0.25em;
    font-size: 0.5em;
    line-height: 1.1;
    font-weight: 500;
    letter-spacing: -0.02em;
    color: rgba(255, 255, 255, 0.8);
  }
</style>
