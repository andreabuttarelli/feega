<script lang="ts">
  import PagesCanvas from './PagesCanvas.svelte';
  import { adoptCache } from './canvas-cache';
  import { sessionSnaps } from './canvas-session';
  import { ExampleKind, type PageRow } from './pages';
  import { SIZES, Size } from './sizes';
  import { FLOWS_VIEW_VERSION } from './flows-view-state';

  let { device = { w: SIZES[Size.Desktop].width!, h: SIZES[Size.Desktop].height! } }: { device?: { w: number; h: number } } = $props();

  const rows: PageRow[] = [{ route: '/', dynamic: false, current: false, kind: ExampleKind.Found, notFound: null, examples: [] }];
  const onlyDesktop = { v: FLOWS_VIEW_VERSION, view: null, devices: { '/': [Size.Desktop] }, open: [], navOpen: [] };
  let changed = $state<{ files: string[] } | null>(null);

  adoptCache(sessionSnaps, [{ key: '/::desktop', target: '/', files: [], snap: { url: 'data:image/png;base64,OLD', height: 900, capped: false, target: '/', device } }]);
</script>

<button type="button" data-testid="edit" onclick={() => (changed = { files: ['src/lib/Card.svelte'] })}>edit</button>
<PagesCanvas {rows} restored={onlyDesktop} base="http://127.0.0.1:9" onopen={() => undefined} onadd={() => undefined} oncomment={() => undefined} onclose={() => undefined} {changed} />
