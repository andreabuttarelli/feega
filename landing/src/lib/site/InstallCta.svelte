<script lang="ts">
  import { onMount } from 'svelte';
  import { starCta } from './install';
  import { detectOs, downloadFor, Os } from './desktop-download';
  import { SIGN_IN_URL } from './links';
  import InstallMenu from './InstallMenu.svelte';
  import { eventAttrs } from './analytics/attrs';

  let { id, place }: { id: string; place: string } = $props();

  let os = $state(Os.Unknown);

  const download = $derived(downloadFor(os));

  onMount(() => {
    os = detectOs(navigator.userAgent);
  });


</script>

<div class="install" data-agent-id={id}>
  <div class="buttons">
    <div class="desktop"><InstallMenu {download} place={id} /></div>
    <a class="signin" href={SIGN_IN_URL} {...eventAttrs('sign_in_click', { place })}>sign in for free</a>
    <a class="star" href={starCta.href} {...eventAttrs('github_click', { place: id })}>{starCta.label}</a>
  </div>
</div>

<style>
  .install.install {
    z-index: var(--site-z-agents);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    color: #fff;
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
  }

  .signin {
    display: none;
    align-items: center;
    min-height: 48px;
    line-height: 1;
    padding: 0 26px;
    border-radius: 999px;
    background: #fff;
    color: #000;
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.02em;
    text-decoration: none;
  }

  @media (max-width: 809.98px) {
    .desktop {
      display: none;
    }

    .signin {
      display: flex;
    }
  }

  .star {
    display: flex;
    align-items: center;
    min-height: 48px;
    line-height: 1;
    text-box: trim-both cap alphabetic;
    padding: 0 26px;
    border-radius: 999px;
    border: 1px solid rgb(255 255 255 / 0.3);
    color: #fff;
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.02em;
    text-decoration: none;
    transition: border-color 0.15s;
  }

  .star:hover {
    border-color: #fff;
  }






</style>
