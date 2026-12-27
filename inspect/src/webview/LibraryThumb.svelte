<script lang="ts">
  import type { LibraryEntry } from '../messages';
  import { LibraryTheme, PAGE_HEIGHT_PX, PAGE_WIDTH_PX, liveFrame } from './library';
  import { ratioOf, fitOf, type Box } from './thumb-fit';

  type Props = { item: LibraryEntry; width: number };

  let { item, width }: Props = $props();

  let box = $state<Box | null>(null);

  const height = $derived(ratioOf(width));
  const fit = $derived(fitOf(box, width, height));

  function measure(event: Event) {
    const doc = (event.currentTarget as HTMLIFrameElement).contentDocument;
    const leaves = doc?.body ? Array.from(doc.body.querySelectorAll('*')).filter((node) => (node.children.length === 0 || node.tagName === 'svg') && !node.parentElement?.closest('svg') && !['SCRIPT', 'STYLE'].includes(node.tagName)) : [];
    const kids = leaves.map((node) => node.getBoundingClientRect());
    const shown = kids.filter((rect) => rect.width > 0 && rect.height > 0);
    if (shown.length === 0) {
      return;
    }
    const left = Math.min(...shown.map((rect) => rect.left));
    const top = Math.min(...shown.map((rect) => rect.top));
    box = { x: left, y: top, w: Math.max(...shown.map((rect) => rect.right)) - left, h: Math.max(...shown.map((rect) => rect.bottom)) - top };
  }
</script>

<iframe title={item.name} loading="lazy" tabindex="-1" {...liveFrame(item, LibraryTheme.Light)} onload={measure} style={`width:${PAGE_WIDTH_PX}px;height:${PAGE_HEIGHT_PX}px;left:${fit.left}px;top:${fit.top}px;transform:scale(${fit.scale})`}></iframe>

<style>
  iframe {
    position: absolute;
    border: 0;
    transform-origin: 0 0;
    pointer-events: none;
  }
</style>
