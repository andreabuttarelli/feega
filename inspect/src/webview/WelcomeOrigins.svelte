<script lang="ts">
  import CodeXml from '@lucide/svelte/icons/code-xml';
    import { ORIGINS, Origin } from '../welcome/origin';
  import Frame from '@lucide/svelte/icons/frame';
  import WelcomeTile from './WelcomeTile.svelte';

  type Props = { onpick: (origin: Origin) => void };

  let { onpick }: Props = $props();

  const ICONS = { [Origin.Figma]: Frame, [Origin.Code]: CodeXml };
</script>

<div class="choices">
  {#each Object.values(Origin) as origin, at (origin)}
    <WelcomeTile icon={ICONS[origin]} label={ORIGINS[origin].label} detail={ORIGINS[origin].detail} key={at + 1} testid="welcome-origin-{origin}" onpick={() => onpick(origin)} />
  {/each}
</div>

<style>
  .choices {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
</style>
