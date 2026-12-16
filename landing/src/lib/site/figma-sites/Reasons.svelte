<script lang="ts">
  import { LOGO_PATHS } from '$lib/site/codebase/logos';
  import { ASSISTANTS } from '$lib/site/ask-ai/assistants';
  import { EDITOR_ICONS } from '$lib/site/editor-icons';
  import Mark from '../Mark.svelte';
  import { DEPLOY_LOGOS } from './deploy-logos';
  import { FIGMA_SITES_REASONS, FIGMA_SITES_ROUTES } from './index';

  const OPENAI_LOGO = ASSISTANTS.find((a) => a.name === 'ChatGPT')?.logo ?? '';

  const ORBIT = [
    { name: 'Claude Code', svg: `<svg viewBox="0 0 24 24" width="22" height="22" fill="#d97757"><path d="${LOGO_PATHS.Claude}"/></svg>` },
    { name: 'Cursor', svg: EDITOR_ICONS['Cursor'] },
    { name: 'VS Code', svg: EDITOR_ICONS['VS Code'] },
    { name: 'Codex', svg: `<svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><path d="${OPENAI_LOGO}"/></svg>` }
  ];

  const TREE = ['src', 'pages', 'index.astro', 'work', 'about.astro', 'public'];
</script>

<ul class="reasons">
  {#each FIGMA_SITES_REASONS as reason (reason.id)}
    <li class="card">
      <div class="art" aria-hidden="true">
        {#if reason.id === 'pages'}
          <div class="routes">
            {#each FIGMA_SITES_ROUTES as route, i (route)}
              <p class:on={i === 0}><span class="doc"></span>{route}</p>
            {/each}
          </div>
        {:else if reason.id === 'responsive'}
          <div class="frames">
            <div class="fr desk"><i style="background-image:url(/img/figma-sites/responsive-1440.webp)"></i><b>1440</b></div>
            <div class="fr tab"><i style="background-image:url(/img/figma-sites/responsive-800.webp)"></i><b>800</b></div>
            <div class="fr phone"><i style="background-image:url(/img/figma-sites/responsive-390.webp)"></i><b>390</b></div>
          </div>
        {:else if reason.id === 'edit'}
          <div class="sel">
            <span class="crumb">… › +page › Hero › headline</span>
            <div class="field">
              <span class="text">designing products<em></em></span>
              <i class="dot"></i>
            </div>
          </div>
        {:else if reason.id === 'motion'}
          <svg class="motion" viewBox="0 0 220 150">
            <path d="M20 120 C 70 120, 70 30, 120 30 S 190 30, 200 30" fill="none" stroke="#2f6bff" stroke-width="2" stroke-dasharray="4 5" />
            <circle cx="20" cy="120" r="5" fill="#0a0a0a" stroke="#2f6bff" stroke-width="2" />
            <circle cx="200" cy="30" r="5" fill="#0a0a0a" stroke="#2f6bff" stroke-width="2" />
            <rect x="100" y="14" width="40" height="32" rx="6" fill="#ff5100" />
            <text x="20" y="144" fill="#8a8780" font-size="10" font-family="monospace">ease-out-expo · 600ms</text>
          </svg>
        {:else if reason.id === 'agents'}
          <div class="orbit">
            <span class="ring"></span>
            <span class="core"><Mark size={32} /></span>
            {#each ORBIT as item, i (item.name)}
              <span class="chip c{i}" title={item.name}>{@html item.svg}</span>
            {/each}
          </div>
        {:else}
          <div class="deploy">
            <ul class="tree">
              {#each TREE as name, i (name)}<li class:file={name.includes('.')} style="padding-left:{(i % 3 === 0 ? 0 : 1) * 12}px">{name}</li>{/each}
            </ul>
            <span class="arrow">→</span>
            <div class="hosts">
              {#each Object.entries(DEPLOY_LOGOS) as [name, path] (name)}
                <span class="chip" title={name}><svg viewBox="0 0 24 24" width="20" height="20" fill="#fff"><path d={path} /></svg></span>
              {/each}
            </div>
          </div>
        {/if}
      </div>
      <h3>{reason.title}</h3>
      <p>{reason.body}</p>
    </li>
  {/each}
</ul>

<style>
  .reasons {
    display: grid;
    gap: 12px;
    margin: 28px 0 0;
    padding: 0;
    list-style: none;
  }

  .card {
    display: flex;
    flex-direction: column;
    aspect-ratio: 4 / 5;
    padding: 12px 12px 22px;
    border-radius: 20px;
    background: #0d0d0d;
  }

  .art {
    flex: 1;
    display: grid;
    place-items: center;
    overflow: hidden;
    border-radius: 12px;
    background: #17181c;
  }

  h3 {
    margin: 20px 10px 6px;
    font-size: 18px;
    font-weight: 500;
    letter-spacing: -0.02em;
  }

  p {
    margin: 0;
  }

  .card > p {
    margin: 0 10px;
    color: rgb(255 255 255 / 0.55);
    font-size: 15px;
    line-height: 1.45;
  }

  .routes {
    display: grid;
    gap: 6px;
    width: 76%;
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
  }

  .routes p {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 8px;
    background: #0d0d0d;
    color: rgb(255 255 255 / 0.7);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .routes .on {
    background: rgb(47 107 255 / 0.18);
    color: #8fb0ff;
  }

  .doc {
    flex: none;
    width: 9px;
    height: 12px;
    border: 1.5px solid currentColor;
    border-radius: 2px;
  }

  .frames {
    position: relative;
    width: 86%;
    height: 62%;
  }

  .fr {
    position: absolute;
    bottom: 0;
    overflow: hidden;
    border-radius: 6px;
    background: #0d0d0d;
    outline: 1px solid rgb(255 255 255 / 0.14);
  }

  .fr i {
    display: block;
    width: 100%;
    height: 100%;
    background-size: cover;
    background-position: top left;
  }

  .fr b {
    position: absolute;
    top: -20px;
    left: 0;
    color: #8a8780;
    font: 11px 'Fragment Mono', monospace;
  }

  .desk {
    left: 0;
    width: 56%;
    aspect-ratio: 1.6;
  }

  .tab {
    left: 60%;
    width: 22%;
    aspect-ratio: 0.9;
  }

  .phone {
    left: 85%;
    width: 15%;
    aspect-ratio: 0.5;
  }

  .fr {
    overflow: visible;
  }

  .fr i {
    border-radius: 6px;
  }

  .sel {
    position: relative;
    display: grid;
    justify-items: start;
  }

  .crumb {
    padding: 2px 8px;
    border-radius: 4px 4px 0 0;
    background: #0a84ff;
    color: #fff;
    font-size: 11px;
  }

  .field {
    position: relative;
    padding: 14px 18px;
    border: 2px solid #0a84ff;
    background: #0d0d0d;
  }

  .text {
    font-family: 'Instrument Serif', serif;
    font-size: 30px;
    font-style: italic;
    line-height: 1;
    white-space: nowrap;
  }

  .text em {
    display: inline-block;
    width: 2px;
    height: 26px;
    margin-left: 2px;
    vertical-align: middle;
    background: #ff5100;
  }

  .dot {
    position: absolute;
    bottom: -5px;
    left: -3px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #0a84ff;
  }

  .motion {
    width: 84%;
  }

  .orbit {
    position: relative;
    width: 200px;
    height: 200px;
  }

  .ring {
    position: absolute;
    inset: 20px;
    border: 1px solid rgb(255 255 255 / 0.14);
    border-radius: 50%;
  }

  .core {
    position: absolute;
    top: 78px;
    left: 78px;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: #0d0d0d;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.12);
  }

  .chip {
    position: absolute;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: #0d0d0d;
    color: #fff;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.12);
  }

  .orbit .chip :global(svg) {
    width: 22px;
    height: 22px;
  }

  .c0 {
    top: 0;
    left: 78px;
  }

  .c1 {
    top: 78px;
    right: 0;
  }

  .c2 {
    bottom: 0;
    left: 78px;
  }

  .c3 {
    top: 78px;
    left: 0;
  }

  .deploy {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .tree {
    display: grid;
    gap: 4px;
    margin: 0;
    padding: 12px 14px;
    border-radius: 10px;
    background: #0d0d0d;
    list-style: none;
    font: 12px 'Fragment Mono', monospace;
    color: rgb(255 255 255 / 0.6);
  }

  .tree .file {
    color: #ffb27a;
  }

  .arrow {
    color: #ff5100;
    font-size: 20px;
  }

  .hosts {
    display: grid;
    gap: 8px;
  }

  .hosts .chip {
    position: static;
    width: 38px;
    height: 38px;
    border-radius: 10px;
  }

  @media (min-width: 810px) {
    .reasons {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 809.98px) {
    .reasons {
      display: flex;
      margin-inline: -20px;
      padding: 0 20px;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
    }

    .card {
      flex: none;
      width: 78%;
      scroll-snap-align: center;
    }
  }
</style>
