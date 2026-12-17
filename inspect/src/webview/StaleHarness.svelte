<script lang="ts">
  import PagesCanvas from './PagesCanvas.svelte';
  import { adoptCache } from './canvas-cache';
  import { sessionSnaps } from './canvas-session';
  import { ExampleKind, type PageRow } from './pages';
  import { SIZES, Size } from './sizes';

  let { stale = false }: { stale?: boolean } = $props();

  const rows: PageRow[] = [{ route: '/', dynamic: false, current: false, kind: ExampleKind.Found, notFound: null, examples: [] }];
  let changed = $state<{ files: string[] } | null>(null);

  const deviceOf = (size: Size) => (stale ? { w: 1, h: 1 } : { w: SIZES[size].width!, h: SIZES[size].height! });
  const taken = (size: Size) => ({ key: `/::${size}`, target: '/', files: [], snap: { url: `data:image/png;base64,${size}`, height: 900, capped: false, target: '/', device: deviceOf(size) } });

  adoptCache(sessionSnaps, [Size.Desktop, Size.Tablet, Size.Phone].map(taken));
</script>

<button type="button" data-testid="edit" onclick={() => (changed = { files: ['src/lib/Card.svelte'] })}>edit</button>
<PagesCanvas {rows} focus="/" base="http://127.0.0.1:9" onopen={() => undefined} onadd={() => undefined} oncomment={() => undefined} onclose={() => undefined} {changed} />
