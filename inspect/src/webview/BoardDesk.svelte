<script lang="ts">
  import './web-look.css';
  import { onMount } from 'svelte';
  import type { Point, Present } from '../../../packages/share-protocol/src/frame';
  import type { Box } from '../../../packages/boards/src/model';
  import type { Ask, Reply } from '../../../packages/boards/src/files';
  import { AppPresence } from '../app-presence';
  import { ServerState, ToHost, type HostMessage } from '../messages';
  import { app } from './app-state.svelte';
  import BoardCanvas from './BoardCanvas.svelte';
  import { BoardReach } from './board-reach';
  import BoardTools from './BoardTools.svelte';
  import type { CanvasView } from './canvas-view';
  import { boardTools } from './board-tools.svelte';
  import { boardOf, boards, closeBoards, connectBoards, duplicate, flushContents, heardBoards, openBoard, removeItems, writeContent } from './boards-state.svelte';
  import PeerLayer from './PeerLayer.svelte';
  import PhoneBoardAdd from './PhoneBoardAdd.svelte';
  import PhoneBoardItem from './PhoneBoardItem.svelte';

  type Props = { id: string; answer: (ask: Ask) => Reply | Promise<Reply>; sealed: string[]; fitFile: (file: File) => Promise<File>; onproject: () => void; onselect: (ids: string[]) => void; people: Present[]; colours: Record<string, string>; onat: (now: { cursor: Point | null; selected: string | null; moving: ({ id: string } & Box)[] }) => void };

  let { id, answer, sealed, fitFile, onproject, onselect, people, colours, onat }: Props = $props();

  const WEB_ADDRESS = /^https?:\/\//i;
  const NARROW_PX = 700;
  const TYPED_MS = 200;
  const nothing = () => undefined;

  let width = $state(window.innerWidth);
  let adding = $state(false);
  let cursor = $state<Point | null>(null);
  let isPressed = $state(false);

  const isShared = $derived(people.length > 0);
  const phone = $derived(width < NARROW_PX);
  const board = $derived(boards.loaded ? boardOf(id) : null);
  const chosen = $derived(board && boards.selected.length === 1 ? (board.items.find((one) => one.id === boards.selected[0] && !sealed.includes(one.id)) ?? null) : null);

  function hear(message: HostMessage) {
    if (message.kind === ToHost.External) {
      WEB_ADDRESS.test(message.url) && window.open(message.url, '_blank', 'noopener,noreferrer');

      return;
    }
    if (message.kind !== ToHost.Boards) {
      return;
    }
    const reply = answer(message.ask);
    reply instanceof Promise ? void reply.then((later) => heardBoards(message.id, later)) : heardBoards(message.id, reply);
  }

  onMount(() => {
    app.presence = AppPresence.None;
    openBoard(id);
    connectBoards(hear);

    return closeBoards;
  });

  const rects = $derived(Object.fromEntries(people.map((one) => [one.userId, rectOf(one.selection)])));

  function rectOf(selection: string | undefined) {
    const item = board?.items.find((one) => one.id === selection);

    return item ? { x: item.x, y: item.y, width: item.w, height: item.h } : null;
  }

  const boxesOf = (ids: string[]) => (board?.items ?? []).filter((one) => ids.includes(one.id)).map(({ id: item, x, y, w, h }) => ({ id: item, x, y, w, h }));

  const rounded = (at: Point | null) => at && { x: Math.round(at.x), y: Math.round(at.y) };

  $effect(() => onselect([...boards.selected]));

  $effect(() => onat({ cursor: rounded(cursor), selected: boards.selected[0] ?? null, moving: isPressed ? boxesOf(boards.selected) : [] }));

  $effect(() => {
    if (!isShared) {
      return;
    }
    const typing = setInterval(flushContents, TYPED_MS);

    return () => clearInterval(typing);
  });

  function addAndClose(add: () => void) {
    adding = false;
    add();
  }
</script>

<svelte:window bind:innerWidth={width} onpointerdowncapture={() => (isPressed = true)} onpointerupcapture={() => (isPressed = false)} onpointercancelcapture={() => (isPressed = false)} />

{#snippet others(view: CanvasView)}
  <div class="others" style={`transform:translate(${view.x}px,${view.y}px)`}><PeerLayer peers={people} {colours} {rects} scale={view.scale} /></div>
{/snippet}

<div class="desk web-look" class:phone data-testid="chat-stage">
  {#if board}
    <BoardCanvas {phone} {board} {sealed} {fitFile} reach={BoardReach.Files} pages={[]} components={[]} changed={null} focus={null} base={null} picked={null} app={ServerState.Stopped} onpick={nothing} onlit={nothing} onexport={nothing} onedit={onproject} onpoint={(at) => (cursor = at)} people={isShared ? others : undefined} />
    {#if !phone}
      <div class="pill" data-testid="action-pill"><BoardTools room={width} /></div>
    {:else if chosen}
      <PhoneBoardItem item={chosen} onwrite={(content) => writeContent(id, chosen.id, content)} onask={null} onduplicate={() => duplicate(id, [chosen.id])} onremove={() => removeItems(id, [chosen.id])} onclose={() => (boards.selected = [])} />
    {:else if boardTools.api}
      {@const api = boardTools.api}
      <button type="button" class="plus" aria-label="Add to board" data-testid="phone-board-plus" onclick={() => (adding = true)}>+</button>
      {#if adding}
        <PhoneBoardAdd pages={[]} onnote={() => addAndClose(api.text)} onpicture={(file) => addAndClose(() => api.imageFile(file))} onlink={(address) => addAndClose(() => api.link(address))} onpage={nothing} onclose={() => (adding = false)} />
      {/if}
    {/if}
  {/if}
</div>

<style>
  .desk {
    position: relative;
    height: 100%;
  }

  .desk :global(.card[data-state]) {
    background: var(--ui-panel);
  }

  .desk.phone :global([data-testid='board-empty'] span) {
    display: none;
  }

  .desk :global(.zoombar) {
    right: 16px;
    bottom: 18px;
    left: auto;
    transform: none;
  }

  .pill > :global(.sep:first-child) {
    display: none;
  }

  .others {
    position: absolute;
    top: 0;
    left: 0;
    pointer-events: none;
  }

  .pill {
    position: absolute;
    bottom: 18px;
    left: 50%;
    z-index: 100;
    display: flex;
    align-items: center;
    gap: 2px;
    width: max-content;
    max-width: calc(100% - 16px);
    padding: 4px;
    transform: translateX(-50%);
    border-radius: 999px;
    background: #0a0a0a;
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.45);
  }

  .plus {
    position: absolute;
    right: 20px;
    bottom: calc(24px + env(safe-area-inset-bottom));
    z-index: 30;
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    padding: 0 0 4px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--phone-pick);
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
    color: #fff;
    font-size: 32px;
    line-height: 1;
  }
</style>
