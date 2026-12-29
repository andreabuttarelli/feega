<script lang="ts">
  import './web-look.css';
  import { onMount } from 'svelte';
  import type { Ask, Reply } from '../../../packages/boards/src/files';
  import { AppPresence } from '../app-presence';
  import { ServerState, ToHost, type HostMessage } from '../messages';
  import { app } from './app-state.svelte';
  import BoardCanvas from './BoardCanvas.svelte';
  import { BoardReach } from './board-reach';
  import BoardTools from './BoardTools.svelte';
  import { boardTools } from './board-tools.svelte';
  import { boardOf, boards, closeBoards, connectBoards, duplicate, heardBoards, openBoard, removeItems, writeContent } from './boards-state.svelte';
  import PhoneBoardAdd from './PhoneBoardAdd.svelte';
  import PhoneBoardItem from './PhoneBoardItem.svelte';

  type Props = { id: string; answer: (ask: Ask) => Reply | Promise<Reply>; sealed: string[]; fitFile: (file: File) => Promise<File>; onproject: () => void; onselect: (ids: string[]) => void };

  let { id, answer, sealed, fitFile, onproject, onselect }: Props = $props();

  const NARROW_PX = 700;
  const nothing = () => undefined;

  let width = $state(window.innerWidth);
  let adding = $state(false);

  const phone = $derived(width < NARROW_PX);
  const board = $derived(boards.loaded ? boardOf(id) : null);
  const chosen = $derived(board && boards.selected.length === 1 ? (board.items.find((one) => one.id === boards.selected[0] && !sealed.includes(one.id)) ?? null) : null);

  function hear(message: HostMessage) {
    if (message.kind === ToHost.External) {
      window.open(message.url, '_blank', 'noopener,noreferrer');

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

  $effect(() => onselect([...boards.selected]));

  function addAndClose(add: () => void) {
    adding = false;
    add();
  }
</script>

<svelte:window bind:innerWidth={width} />

<div class="desk web-look" class:phone data-testid="chat-stage">
  {#if board}
    <BoardCanvas {phone} {board} {sealed} {fitFile} reach={BoardReach.Files} pages={[]} components={[]} changed={null} focus={null} base={null} picked={null} app={ServerState.Stopped} onpick={nothing} onlit={nothing} onexport={nothing} onedit={onproject} />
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
