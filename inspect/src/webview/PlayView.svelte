<script lang="ts">
  import X from '@lucide/svelte/icons/x';

  type Props = { src: string; title: string; width: number; onexit: () => void };

  let { src, title, width, onexit }: Props = $props();

  let stage = $state({ w: 0, h: 0 });
  const scale = $derived(stage.w > 0 ? Math.min(1, stage.w / width) : 1);
</script>

<div class="play" data-testid="play-view" bind:clientWidth={stage.w} bind:clientHeight={stage.h}>
  <div class="device" style={`width:${width * scale}px;height:${stage.h}px`}>
    <iframe {src} {title} data-testid="play-frame" style={`width:${width}px;height:${stage.h / scale}px;transform:scale(${scale})`}></iframe>
  </div>
  <button type="button" class="exit" data-testid="play-exit" title="Back to editing (Esc)" onclick={onexit}><X size={14} strokeWidth={1.5} />Exit Play</button>
</div>

<style>
  .play {
    position: absolute;
    inset: 0;
    z-index: 30;
    display: flex;
    justify-content: center;
    background: var(--ui-backdrop);
  }

  .device {
    position: relative;
    overflow: hidden;
    background: #fff;
  }

  iframe {
    display: block;
    border: 0;
    background: #fff;
    transform-origin: 0 0;
  }

  .exit {
    position: absolute;
    top: 12px;
    right: 12px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-panel);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 12%, transparent), 0 4px 16px color-mix(in srgb, #000 30%, transparent);
    cursor: pointer;
  }
</style>
