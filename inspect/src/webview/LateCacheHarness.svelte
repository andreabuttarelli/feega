<script lang="ts">
  import PagesCanvas from './PagesCanvas.svelte';
  import { adoptCache } from './canvas-cache';
  import { sessionSnaps } from './canvas-session';
  import { ExampleKind, type PageRow } from './pages';

  const rows: PageRow[] = [{ route: '/', dynamic: false, current: false, kind: ExampleKind.Found, notFound: null, examples: [] }];
  let stamp = $state(0);

  function arrive() {
    adoptCache(sessionSnaps, [{ key: '/::desktop', target: '/', files: [], snap: { url: 'data:image/png;base64,LATE', height: 900, capped: false, target: '/' } }]);
    stamp++;
  }
</script>

<button type="button" data-testid="arrive" onclick={arrive}>arrive</button>
<PagesCanvas {rows} base="http://127.0.0.1:9" cacheStamp={stamp} onopen={() => undefined} onadd={() => undefined} oncomment={() => undefined} onclose={() => undefined} changed={null} />
