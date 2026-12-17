<script lang="ts">
  import Dither from '../home/Dither.svelte';
  import type { Scene } from '../home/dither';
  import { LOGOS, type LogoId } from './logos';

  let { name, line, logo, scene, href }: { name: string; line: string; logo?: LogoId; scene: Scene; href?: string } = $props();

  const initial = $derived(name.charAt(0));
</script>

<svelte:element this={href ? 'a' : 'div'} class="card" {href}>
  <span class="glow" aria-hidden="true">
    <Dither {scene} />
    <span class="disc">
      {#if logo}
        {@html LOGOS[logo]}
      {:else}
        {initial}
      {/if}
    </span>
  </span>
  <span class="name">{name}{#if href}<i aria-hidden="true">→</i>{/if}</span>
  <span class="line">{line}</span>
</svelte:element>

<style>
  .card {
    display: grid;
    grid-template-rows: 110px auto 1fr;
    min-width: 0;
    overflow: hidden;
    border-radius: 16px;
    background: #111;
    color: inherit;
    text-decoration: none;
  }

  a.card:focus-visible {
    outline: 2px solid #ff5100;
    outline-offset: 3px;
  }

  .glow {
    position: relative;
    display: grid;
    place-items: center;
    overflow: hidden;
    background: #0b0b0b;
  }

  .disc {
    position: relative;
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: #fff;
    color: #111;
    font-size: 22px;
    font-weight: 600;
  }

  .disc :global(svg) {
    width: 28px;
    height: 28px;
  }

  .name {
    display: flex;
    justify-content: space-between;
    padding: 16px 20px 0;
    font-size: 18px;
    letter-spacing: -0.02em;
  }

  .name i {
    font-style: normal;
    transition: transform 160ms ease;
  }

  a.card:hover .name i {
    transform: translateX(4px);
  }

  .line {
    padding: 6px 20px 20px;
    color: rgb(255 255 255 / 0.55);
    font-size: 15px;
    line-height: 1.45;
  }
</style>
