<script lang="ts">
  import PagesCanvas from './PagesCanvas.svelte';
  import { ExampleKind, withChosen, type PageRow } from './pages';

  const example = (path: string) => ({ path, label: path, current: false, kind: ExampleKind.Found });
  const base: PageRow[] = [{ route: '/blog/[slug]', dynamic: true, current: false, kind: ExampleKind.Found, notFound: null, examples: [example('/blog/primo-post'), example('/blog/secondo-post')] }];
  let chosen = $state<Record<string, string>>({});
  const rows = $derived(withChosen(base, chosen));
</script>

<PagesCanvas {rows} base="http://127.0.0.1:9" onopen={() => undefined} onadd={() => undefined} oncomment={() => undefined} onclose={() => undefined} changed={null} onexample={(route, path) => (chosen = { ...chosen, [route]: path })} />
