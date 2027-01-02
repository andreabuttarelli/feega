<script lang="ts">
  import type { Snippet } from 'svelte';
  import ContextPill from './ContextPill.svelte';
  import { PublishMark } from './publish-button';

  type Props = { shell: boolean; atHome: boolean; project: string; branch: string | null; open: boolean; onopen: (open: boolean) => void; menu: Snippet; publishMark?: PublishMark; publish?: Snippet };

  let { shell, atHome, project, branch, open, onopen, menu, publishMark = PublishMark.None, publish }: Props = $props();
</script>

{#if !shell || atHome}
  <span class="pill-publish">
    <ContextPill {project} {branch} {open} {onopen} {menu} {publishMark} />
    {@render publish?.()}
  </span>
{:else}
  {@render publish?.()}
{/if}

<style>
  .pill-publish {
    position: relative;
    display: inline-flex;
    align-items: center;
  }
</style>
