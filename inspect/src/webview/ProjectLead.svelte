<script lang="ts">
  import type { Snippet } from 'svelte';
  import { LogoPlace } from './logo-menu';

  type Props = { project: string; logo?: Snippet<[LogoPlace]>; phone?: Snippet; branch?: Snippet; apps?: Snippet };

  let { project, logo, phone, branch, apps }: Props = $props();
</script>

<div class="lead">
  {#if logo}<span class="mark-slot" data-testid="header-logo">{@render logo(LogoPlace.Header)}</span>{/if}
  {#if phone}{@render phone()}{/if}
  {#if apps}{@render apps()}{:else}<h1 class="name" data-testid="project-name">{project}</h1>{/if}
  <span class="branch-slot">{@render branch?.()}</span>
</div>

<style>
  .lead,
  .branch-slot {
    display: contents;
  }

  .lead > :global(*),
  .branch-slot > :global(*) {
    flex-shrink: 0;
    -webkit-app-region: no-drag;
  }

  .lead > .name {
    flex-shrink: 1;
  }

  .lead :global(.project-trigger) {
    width: auto;
    height: var(--sh-h32);
    margin: 0;
    padding: 0 10px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--ui-text-2);
    font-size: var(--sh-t15);
    font-weight: 500;
  }

  .lead :global(.project-trigger:hover),
  .lead :global(.project-trigger[data-state='open']) {
    background: var(--sh-card);
  }

  .lead :global(.project-trigger .project-name) {
    max-width: 180px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mark-slot {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--sh-h32);
    height: var(--sh-h32);
  }

  .name {
    flex: 0 1 auto;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t15);
    font-weight: 500;
    line-height: 1.2;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
