<script lang="ts">
  import { untrack } from 'svelte';
  import InboxIcon from '@lucide/svelte/icons/inbox';
  import X from '@lucide/svelte/icons/x';
  import Dialog from './Dialog.svelte';
  import InboxFace from './InboxFace.svelte';
  import InboxMessage from './InboxMessage.svelte';
  import { agoOf } from './ai-view';
  import { DialogSize } from './dialog';
  import { InboxAct, UndoStep, previewLine } from './inbox-item';
  import { askInbox, entries, entryId, farChatOf, fromOf, unsentNotes, type InboxEntry } from './inbox-entries.svelte';
  import { closeInbox, swipe } from './swipe-state.svelte';

  let { onfar }: { onfar: (chat: string) => void } = $props();

  const NARROW_PX = 600;
  const UNDO_MS = 6000;
  const DONE: Partial<Record<InboxAct, string>> = { [InboxAct.Yes]: 'Done', [InboxAct.No]: 'Rejected', [InboxAct.Never]: 'Rejected', [InboxAct.Reply]: 'Sent' };

  let winW = $state(globalThis.innerWidth);
  const asked = untrack(() => entries().find((entry) => entry.id === swipe.picked));
  let chosen = $state<string | null>(asked ? entryId(asked) : null);
  let place = $state(0);
  let last = $state<{ entry: InboxEntry; act: InboxAct; undo: UndoStep } | null>(null);
  const drafts = $state<Record<string, string>>({});

  const list = $derived(entries());
  const narrow = $derived(winW <= NARROW_PX);
  const held = $derived(list.find((entry) => entryId(entry) === chosen) ?? null);
  const shown = $derived(held ?? (narrow ? null : (list[Math.min(place, list.length - 1)] ?? null)));
  const firstLater = $derived(list.findIndex((entry) => entry.later));
  const settled = $derived(last !== null && !list.some((entry) => entryId(entry) === entryId(last!.entry)));

  $effect(() => {
    const entry = shown;
    if (!entry) {
      return;
    }
    untrack(() => {
      chosen = entryId(entry);
      place = list.indexOf(entry);
      entry.seen || askInbox(entry, InboxAct.Seen);
    });
  });

  function choose(entry: InboxEntry) {
    chosen = entryId(entry);
  }

  function act(entry: InboxEntry, next: InboxAct, text?: string) {
    if (next === InboxAct.Talk) {
      closeInbox();
    }
    const far = next === InboxAct.Talk && entry.away ? farChatOf(entry) : null;
    if (far) {
      onfar(far);
      return;
    }
    if (next === InboxAct.Later) {
      chosen = null;
    }
    if (DONE[next]) {
      last = { entry: $state.snapshot(entry) as InboxEntry, act: next, undo: entry.undoes.includes(next) ? UndoStep.Ready : UndoStep.None };
    }
    askInbox(entry, next, text);
  }

  function undo() {
    if (!last) {
      return;
    }
    const now = last;
    now.undo = UndoStep.Running;
    askInbox(now.entry, InboxAct.Undo);
    setTimeout(() => (now.undo = UndoStep.Failed), UNDO_MS);
  }

  $effect(() => {
    if (last && last.undo === UndoStep.Running && !settled) {
      chosen = entryId(last.entry);
      last = null;
    }
  });

  function step(event: KeyboardEvent) {
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!move) {
      return;
    }
    event.preventDefault();
    const rows = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-row]')];
    const next = rows[rows.indexOf(document.activeElement as HTMLElement) + move];
    next?.focus();
    narrow || next?.click();
  }
</script>

<svelte:window bind:innerWidth={winW} />

<Dialog label="Inbox" testid="inbox-dialog" size={DialogSize.Inbox} onescape={closeInbox} onclose={closeInbox}>
  <div class="panel" class:narrow>
    {#if !narrow || !shown}
      <div class="side">
        <h1>Inbox</h1>
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="rows" data-testid="inbox-list" onkeydown={step}>
          {#each list as entry, at (entryId(entry))}
            {#if at === firstLater}<h2>Later</h2>{/if}
            <button type="button" class="row" class:on={!narrow && entry === shown} data-row aria-current={!narrow && entry === shown ? 'true' : undefined} data-testid="inbox-row" data-id={entry.id} onclick={() => choose(entry)}>
              <InboxFace {entry} />
              <span class="words">
                <span class="meta"><span>{fromOf(entry)}</span><time>{agoOf(Date.now(), entry.at)}</time></span>
                <strong>{entry.title}</strong>
                <span class="line">{previewLine(entry.body)}</span>
              </span>
              {#if !entry.seen}<i class="dot" role="img" aria-label="Not opened yet" data-testid="inbox-new"></i>{/if}
            </button>
          {/each}
          {#each unsentNotes() as note (note)}<p class="more" data-testid="inbox-more">{note}</p>{/each}
        </div>
        {#if last && settled}
          <div class="undo" role="status" data-testid="inbox-undo-bar">
            <span>{last.undo === UndoStep.Failed ? 'Could not undo this' : DONE[last.act]}</span>
            {#if last.undo === UndoStep.Ready}<button type="button" data-testid="inbox-undo" onclick={undo}>Undo</button>{:else if last.undo === UndoStep.Running}<span>Undoing…</span>{/if}
          </div>
        {/if}
      </div>
    {/if}
    {#if shown}
      {#key entryId(shown)}<InboxMessage entry={shown} {drafts} onact={(next, text) => act(shown, next, text)} onback={narrow ? () => (chosen = null) : undefined} />{/key}
    {:else if !list.length && !unsentNotes().length}
      <div class="empty" data-testid="inbox-empty">
        <InboxIcon size={28} />
        <strong>Nothing waiting for you</strong>
        <p>Requests from your agents show up here.</p>
      </div>
    {/if}
    <button type="button" class="close" aria-label="Close" data-testid="inbox-close" onclick={closeInbox}><X size={18} /></button>
  </div>
</Dialog>

<style>
  .panel {
    position: relative;
    display: grid;
    grid-template-columns: 320px minmax(0, 1fr);
    height: min(640px, calc(100vh - 64px));
    min-height: 0;
  }

  .panel.narrow {
    grid-template-columns: minmax(0, 1fr);
    height: calc(100dvh - 32px);
  }

  .side {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    border-right: 1px solid var(--ui-divider);
  }

  .narrow .side {
    border-right: 0;
  }

  h1 {
    flex: none;
    margin: 0;
    padding: 12px 20px;
    font-size: 16px;
    font-weight: 600;
    line-height: 32px;
  }

  h2 {
    margin: 0;
    padding: 12px 10px 4px;
    color: var(--ui-text-2);
    font-size: 12px;
    font-weight: 400;
    line-height: 16px;
  }

  .rows {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-height: 0;
    padding: 0 10px 10px;
    overflow-y: auto;
  }

  button {
    border: 0;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  button:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: -2px;
  }

  .row {
    position: relative;
    display: flex;
    flex: none;
    gap: 12px;
    width: 100%;
    padding: 12px 10px;
    border-radius: 12px;
    background: none;
    text-align: left;
  }

  .row:hover {
    background: color-mix(in srgb, var(--ui-input) 50%, transparent);
  }

  .row.on {
    background: var(--ui-input);
  }

  .words {
    display: block;
    flex: 1;
    min-width: 0;
  }

  .meta {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    color: var(--ui-text-2);
    font-size: 12px;
    line-height: 16px;
  }

  .meta > span,
  .line,
  strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row strong {
    display: block;
    font-size: 14px;
    font-weight: 600;
    line-height: 20px;
  }

  .line {
    display: block;
    min-height: 18px;
    padding-right: 16px;
    color: var(--ui-text-2);
    font-size: 13px;
    line-height: 18px;
  }

  .more {
    margin: 0;
    padding: 12px 10px;
    color: var(--ui-text-2);
    font-size: 13px;
    line-height: 18px;
  }

  .dot {
    position: absolute;
    right: 10px;
    bottom: 17px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #1f5eff;
  }

  .undo {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    min-height: 44px;
    margin: 0 10px 10px;
    padding: 0 6px 0 14px;
    border-radius: 12px;
    background: var(--ui-input);
    font-size: 13px;
  }

  .undo button {
    height: 32px;
    padding: 0 10px;
    border-radius: 8px;
    background: none;
    font-weight: 600;
  }

  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 24px;
    color: var(--ui-text-2);
    text-align: center;
  }

  .empty strong {
    margin-top: 8px;
    color: var(--ui-text);
    font-size: 16px;
    font-weight: 600;
    line-height: 22px;
  }

  .empty p {
    margin: 0;
    font-size: 13px;
    line-height: 18px;
  }

  .close {
    position: absolute;
    top: 12px;
    right: 16px;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border-radius: 8px;
    background: none;
    color: var(--ui-text-2);
  }

  .close:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  @media (max-width: 600px) {
    .close {
      top: 6px;
      right: 6px;
      width: 44px;
      height: 44px;
    }
  }
</style>
