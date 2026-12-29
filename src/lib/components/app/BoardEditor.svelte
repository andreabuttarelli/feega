<script lang="ts">
  import { onMount } from 'svelte';
  import { _ } from 'svelte-i18n';
  import BoardBar from './BoardBar.svelte';
  import BoardNote from './BoardNote.svelte';
  import BoardPeople from './BoardPeople.svelte';
  import BoardsState from './BoardsState.svelte';
  import { loginPathFor } from '$lib/return-path';
  import { Notice, Saving, type State } from '$lib/web-boards/desk';
  import { coloursOf, presentOf, type LivePerson } from '$lib/web-boards/live';
  import { fitPicture } from '$lib/web-boards/fit-picture';
  import { LoadState } from '$lib/web-boards/load';
  import { loadPanel } from '$lib/web-boards/reader';
  import { Why } from '$lib/web-boards/save-wire';
  import { startSession, type Session } from '$lib/web-boards/session';
  import type { OpenBoard } from '$lib/web-boards/types';

  type Props = { project: string; user: string; open: OpenBoard };

  let { project, user, open }: Props = $props();

  const NOTICE_MS = 9_000;

  let panel = $state.raw<Awaited<ReturnType<typeof loadPanel>> | null>(null);
  let session = $state.raw<Session | null>(null);
  let failed = $state(false);
  let status = $state.raw<State>({ saving: Saving.Saved, why: null, item: null });
  let title = $state('');
  let left = $state(0);
  let notice = $state.raw<{ what: Notice | 'project'; item: string } | null>(null);
  let people = $state.raw<LivePerson[]>([]);
  let leaving = $state(false);
  let hush: ReturnType<typeof setTimeout> | undefined;

  const present = $derived(people.map(presentOf));
  const troubled = $derived(status.why !== null && status.why !== Why.Later);

  function tell(what: Notice | 'project', item = '') {
    what === Notice.NotAdded && panel?.drop(open.board.id, [item]);
    notice = { what, item };
    clearTimeout(hush);
    hush = setTimeout(() => (notice = null), NOTICE_MS);
  }

  function changed() {
    title = session?.desk.board().title ?? title;
    panel?.changed();
  }

  onMount(() => {
    let gone = false;
    title = open.board.title;
    void loadPanel().then(
      async (loaded) => {
        if (gone) {
          return;
        }
        panel = loaded;
        session = startSession(open, { user, project }, { changed, flush: loaded.flush, say: (next) => (status = next), tell, moved: (boxes) => loaded.moved(open.board.id, boxes), people: (now) => (people = now) });
        left = await session.left();
      },
      () => (failed = true)
    );

    return () => {
      gone = true;
      clearTimeout(hush);
      session?.close();
    };
  });

  function rename() {
    title = title.trim() || open.board.title;
    panel?.rename(open.board.id, title);
  }

  async function leaveFor(href: string) {
    leaving = true;
    await session?.leave();
    location.assign(href);
  }

  async function settleLeft(how: 'putBack' | 'discard') {
    left = 0;
    await session?.[how]();
  }

  const signIn = () => loginPathFor(new URL(location.href));
</script>

<BoardBar {project} open={open.project.edit} onopen={leaveFor}>
  <div class="named">
    <input class="title" aria-label={$_('app.boards.name')} data-testid="board-title" maxlength="120" bind:value={title} onblur={rename} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    <span class="state" role="status" data-testid="board-saving" data-state={status.saving}>{leaving ? $_('app.boards.saving.saving') : $_(`app.boards.saving.${status.saving}`)}</span>
  </div>
  {#if people.length}
    <BoardPeople {people} onshow={(item) => panel?.reveal(item)} />
  {/if}
</BoardBar>

{#if left > 0}
  <BoardNote testid="board-left" text={$_('app.boards.left.body')}>
    <button type="button" data-testid="board-put-back" onclick={() => settleLeft('putBack')}>{$_('app.boards.left.putBack')}</button>
    <button type="button" data-testid="board-discard" onclick={() => settleLeft('discard')}>{$_('app.boards.left.discard')}</button>
  </BoardNote>
{/if}
{#if troubled}
  <BoardNote testid="board-trouble" text={$_(`app.boards.trouble.${status.why}`)}>
    {#if status.why === Why.SignedOut}
      <a href={signIn()} target="_blank" rel="noopener">{$_('app.boards.signIn')}</a>
    {:else if status.why === Why.Refused && status.item}
      <button type="button" onclick={() => panel?.reveal(status.item!)}>{$_('app.boards.show')}</button>
    {/if}
  </BoardNote>
{:else if notice}
  <BoardNote testid="board-notice" text={$_(`app.boards.notice.${notice.what}`)}>
    {#if notice.what === Notice.KeptBoth}
      <button type="button" onclick={() => panel?.reveal(notice!.item)}>{$_('app.boards.show')}</button>
    {/if}
  </BoardNote>
{/if}

<main>
  {#if failed}
    <BoardsState state={LoadState.Failed} />
  {:else if panel && session}
    <panel.Desk id={open.board.id} answer={session.desk.ask} sealed={open.tooLarge} fitFile={fitPicture} onproject={() => tell('project')} onselect={(ids) => void session?.desk.wanted(ids)} people={present} colours={coloursOf(people)} onat={session.at} />
  {/if}
</main>

<style>
  .named {
    display: flex;
    flex: 1;
    align-items: center;
    gap: inherit;
    min-width: 0;
  }

  .title {
    flex: 0 1 auto;
    min-width: 0;
    field-sizing: content;
    max-width: 46vw;
    padding: 6px 8px;
    border: 1px solid transparent;
    border-radius: 8px;
    background: none;
    color: #fff;
    font: inherit;
    font-size: 18px;
    font-weight: 500;
    letter-spacing: -0.02em;
    text-overflow: ellipsis;
  }

  .title:hover,
  .title:focus {
    border-color: #333;
    outline: none;
  }

  .state {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: #96928a;
    font-size: 13px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  main {
    position: relative;
    flex: 1;
    min-height: 0;
  }

  @media (max-width: 767.98px) {
    .named {
      flex-direction: column;
      align-items: flex-start;
      gap: 0;
    }

    .title {
      max-width: 100%;
      padding: 0 4px;
      font-size: 16px;
    }

    .state {
      flex: none;
      max-width: 100%;
      padding: 0 5px;
      font-size: 12px;
    }
  }
</style>
