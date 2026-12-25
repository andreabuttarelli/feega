<script lang="ts">
  import { canvasFrame } from '../page-effects';

  type Props = { generation: number; frame?: HTMLIFrameElement | null; mounted: (node: HTMLIFrameElement) => void; loaded: () => void; style: string };

  let { generation, frame = $bindable(null), mounted, loaded, style }: Props = $props();
</script>

{#key generation}
  <iframe {...canvasFrame} bind:this={frame} use:mounted title="App" data-testid="app-frame" onload={loaded} style={`transform-origin:0 0;${style}`}></iframe>
{/key}
