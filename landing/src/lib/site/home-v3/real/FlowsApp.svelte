<script lang="ts">
  import { onMount } from 'svelte';
  import AppShell from './AppShell.svelte';
  import BranchChip from './BranchChip.svelte';
  import { PROJECT } from './project';
  import Cursor from '../Cursor.svelte';
  import ChatColumn from '../../../../../../inspect/src/webview/ChatColumn.svelte';
  import FlowMap from '../../../../../../inspect/src/webview/FlowMap.svelte';
  import { SideTab } from '../../../../../../inspect/src/webview/chat-layout';
  import { ai, chatState } from '../../../../../../inspect/src/webview/ai-state.svelte';
  import { AiState } from '../../../../../../inspect/src/messages';
  import { ItemKind } from '../../../../../../inspect/src/host/ai/transcript';
  import { layoutMap } from '../../../../../../inspect/src/flow-map/layout';
  import { EdgeKind, MapFramework, Mark, type FlowMapData, type MapEdge, type MapScreen } from '../../../../../../inspect/src/flow-map/types';

  const NOOP = () => undefined;
  const CHAT_PX = 280;
  const FIT_AFTER_MS = 400;
  const UX = { slug: 'ux-agent', name: 'UX', role: 'ux', provider: 'agent', instructions: '' };
  const SIZE = { width: 1440, height: 900 };
  const PAGES = [
    { route: '/', from: null, depth: 0, title: 'home', heading: 'Plan your week', button: 'Start free' },
    { route: '/pricing', from: '/', depth: 1, title: 'pricing', heading: 'Simple team plans', button: 'Choose Pro' },
    { route: '/download', from: '/', depth: 1, title: 'download', heading: 'Install desktop', button: 'Download' },
    { route: '/thanks', from: '/download', depth: 2, title: 'thanks', heading: 'Downloading', button: 'Open the app' }
  ];
  const DROP_OFF_PATH = ['/', '/download', '/thanks'];

  const picture = (heading: string, button: string) =>
    `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE.width}" height="${SIZE.height}" font-family="system-ui,sans-serif"><rect width="100%" height="100%" fill="#fafaf8"/><rect x="72" y="52" width="40" height="40" rx="10" fill="#111214"/><text x="128" y="84" font-size="34" font-weight="600" fill="#111214">Lumen</text><text x="72" y="300" font-size="104" font-weight="600" fill="#111214">${heading}</text><rect x="72" y="380" width="760" height="24" rx="12" fill="#dcd6ca"/><rect x="72" y="428" width="580" height="24" rx="12" fill="#dcd6ca"/><rect x="72" y="520" width="380" height="96" rx="48" fill="#2f6bff"/><text x="262" y="580" text-anchor="middle" font-size="36" fill="#fff">${button}</text><rect x="72" y="700" width="400" height="200" rx="24" fill="#eeeae2"/><rect x="520" y="700" width="400" height="200" rx="24" fill="#eeeae2"/><rect x="968" y="700" width="400" height="200" rx="24" fill="#eeeae2"/></svg>`)}`;

  const screens: MapScreen[] = PAGES.map((one) => ({ route: one.route, title: one.title, folder: '', file: `src/routes${one.route === '/' ? '' : one.route}/+page.svelte`, dynamic: false, states: [], moreStates: 0, marks: one.route === '/download' ? [Mark.Changed] : [], depth: one.depth, sources: [], gated: false, cards: [] }));

  const edges: MapEdge[] = PAGES.flatMap((one) => (one.from === null ? [] : [{ id: one.route, from: one.from, to: one.route, kind: EdgeKind.Link, file: screens.find((screen) => screen.route === one.from)!.file, line: 12, path: one.route, text: one.title, count: 1, shared: 0 }]));

  const map: FlowMapData = { project: PROJECT, framework: MapFramework.SvelteKit, note: null, entries: [], screens, edges, layout: layoutMap([], screens, edges), recorded: [] };

  const snaps = Object.fromEntries(PAGES.map((one) => [one.route, { url: picture(one.heading, one.button), height: SIZE.height, ways: [], width: SIZE.width, viewport: SIZE.height }]));

  let box = $state<HTMLElement>();

  onMount(() => {
    const timer = setTimeout(() => box?.querySelector<HTMLButtonElement>('[aria-label="Fit the map"]')?.click(), FIT_AFTER_MS);

    return () => clearTimeout(timer);
  });

  const store = chatState();

  ai.listed = true;
  store.state = AiState.Ready;
  store.items = [
    { kind: ItemKind.User, text: 'where do people drop off on download and install?', context: null },
    { kind: ItemKind.Agent, text: 'On /download. The button is below the fold and 42% leave there.' }
  ];
</script>

{#snippet branch()}
  <BranchChip />
{/snippet}

{#snippet column()}
  <ChatColumn def={UX} {store} project={PROJECT} {branch} folders={[]} context={null} tohost={NOOP} capture={async () => null} />
{/snippet}

{#snippet page()}
  <div class="map" bind:this={box}>
    <FlowMap {map} {snaps} onopen={NOOP} onask={NOOP} path={DROP_OFF_PATH} />
    <span class="agent"><Cursor name="ux agent" seed="feega" color="#ff5100" label="ux agent" /></span>
  </div>
{/snippet}

<AppShell {column} {page} tab="flows" kind={SideTab.Map} chatPx={CHAT_PX} />

<style>
  .map {
    position: relative;
    min-width: 0;
    min-height: 0;
  }

  .agent {
    position: absolute;
    top: 52%;
    left: 56%;
    pointer-events: none;
  }
</style>
