<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import Clock from '@lucide/svelte/icons/clock';
  import InboxExtras from './InboxExtras.svelte';
  import { markdown, shownMedia } from './ai-markdown';
  import { agoOf } from './ai-view';
  import { InboxAct } from './inbox-item';
  import { entryId, farChatOf, fromOf, heldNote, problemOf, sending, type InboxEntry } from './inbox-entries.svelte';
  import { cardOf } from './swipes/swipe-deck.svelte';
  import InboxFace from './InboxFace.svelte';

  type Props = { entry: InboxEntry; drafts: Record<string, string>; onact: (act: InboxAct, text?: string) => void; onback?: () => void };

  let { entry, drafts, onact, onback }: Props = $props();

  const REPLY_MAX = 4000;

  const id = $derived(entryId(entry));
  const card = $derived(entry.key ? null : cardOf(entry.id));
  const html = $derived(markdown(entry.body));
  const busy = $derived(sending(entry));
  const problem = $derived(problemOf(entry));
  const held = $derived(heldNote(entry));
  const draft = $derived(drafts[id] ?? '');
  let sure = $state(false);
  let posted = $state<{ id: string; replies: number } | null>(null);

  const delivered = $derived(posted?.id === id && entry.replies > posted.replies);

  $effect(() => {
    void id;
    sure = false;
  });

  $effect(() => {
    if (delivered) {
      drafts[id] = '';
    }
  });

  function reply(text: string) {
    if (!text.trim() || busy) {
      return;
    }
    posted = { id, replies: entry.replies };
    onact(InboxAct.Reply, text);
  }

  function accept() {
    if (entry.sure && !sure) {
      sure = true;
      return;
    }
    sure = false;
    onact(InboxAct.Yes);
  }

  function onkey(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) {
      return;
    }
    event.preventDefault();
    reply(draft);
  }

  function showMedia(event: MouseEvent) {
    const button = (event.target as Element).closest<HTMLElement>('[data-remote]');
    if (button) {
      button.outerHTML = shownMedia(button.dataset.remote ?? '', button.dataset.alt ?? '');
    }
  }
</script>

<article data-testid="inbox-message" data-id={entry.id}>
  <header>
    {#if onback}<button type="button" class="icon" aria-label="Back to the inbox" data-testid="inbox-back" onclick={onback}><ArrowLeft size={18} /></button>{/if}
    <InboxFace {entry} />
    <span class="from">{fromOf(entry)} · {agoOf(Date.now(), entry.at)}</span>
    {#if !entry.away || farChatOf(entry)}<button type="button" class="open" data-testid="inbox-open-chat" onclick={() => onact(InboxAct.Talk)}>Open chat</button>{/if}
  </header>
  <div class="scroll" data-testid="inbox-scroll">
    <h2>{entry.title}</h2>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="text" data-testid="inbox-body" onclick={showMedia}>{@html html}</div>
    {#if card}{#key card.id}<InboxExtras {card} />{/key}{/if}
  </div>
  <footer>
    {#if problem}<p class="problem" role="alert" data-testid="inbox-problem">{problem}</p>{/if}
    <div class="acts" aria-busy={busy}>
      {#if sure}
        <span class="ask">This leaves your computer.</span>
        <button type="button" data-testid="inbox-cancel" onclick={() => (sure = false)}>Cancel</button>
        <button type="button" class="yes" data-testid="inbox-sure" disabled={busy} onclick={accept}>{entry.yes}</button>
      {:else}
        {#each entry.answers as answer, at (answer)}
          <button type="button" class:yes={at === 0} data-testid="inbox-answer" disabled={busy} onclick={() => reply(answer)}>{answer}</button>
        {:else}
          <button type="button" class="yes" data-testid="inbox-yes" disabled={busy} onclick={accept}>{entry.yes}</button>
        {/each}
        {#if !entry.later}<button type="button" data-testid="inbox-later" disabled={busy} onclick={() => onact(InboxAct.Later)}><Clock size={14} />Later</button>{/if}
        <button type="button" data-testid="inbox-no" disabled={busy} onclick={() => onact(InboxAct.No)}>{entry.answers.length ? 'Dismiss' : 'Reject'}</button>
        {#if !entry.answers.length}<button type="button" class="never" data-testid="inbox-never" disabled={busy} onclick={() => onact(InboxAct.Never)}>Don't suggest again</button>{/if}
      {/if}
    </div>
    <div class="reply">
      <textarea rows="1" maxlength={REPLY_MAX} aria-label="Reply to {entry.agent}" placeholder="Reply to {entry.agent}" data-testid="inbox-reply" value={draft} oninput={(event) => (drafts[id] = event.currentTarget.value)} onkeydown={onkey}></textarea>
      <button type="button" class="send" aria-label="Send" data-testid="inbox-send" disabled={busy || !draft.trim()} onclick={() => reply(draft)}><ArrowUp size={16} /></button>
    </div>
    <p class="note" role="status" data-testid="inbox-note">{held ?? (busy ? 'Sending…' : delivered ? `Sent to ${entry.agent}` : '')}</p>
  </footer>
</article>

<style>
  article {
    display: flex;
    flex-direction: column;
    min-width: 0;
    height: 100%;
    min-height: 0;
  }

  header {
    display: flex;
    flex: none;
    align-items: center;
    gap: 10px;
    height: 56px;
    padding: 0 56px 0 24px;
    color: var(--ui-text-2);
    font-size: 13px;
  }

  .from {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button {
    border: 0;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  button:focus-visible,
  textarea:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 1px;
  }

  button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    background: none;
    color: var(--ui-text);
  }

  .open {
    flex: none;
    height: 32px;
    padding: 0 8px;
    border-radius: 8px;
    background: none;
    color: var(--ui-text);
    font-size: 13px;
  }

  .open:hover {
    background: var(--ui-input);
  }

  .scroll {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 16px;
    min-height: 0;
    padding: 4px 24px 20px;
    overflow-y: auto;
  }

  .scroll > :global(*) {
    flex-shrink: 0;
  }

  h2 {
    margin: 0;
    color: var(--ui-text);
    font-size: 24px;
    font-weight: 600;
    line-height: 30px;
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
    text-wrap: balance;
  }

  .text {
    max-width: 68ch;
    color: var(--ui-text);
    font-size: 15px;
    line-height: 22px;
    overflow-wrap: anywhere;
  }

  .text :global(:is(p, ul, ol, blockquote, pre, table)) {
    margin: 0 0 12px;
  }

  .text :global(:is(h3, h4, h5, h6)) {
    margin: 16px 0 4px;
    font-size: 15px;
    font-weight: 600;
    line-height: 22px;
  }

  .text :global(:is(ul, ol)) {
    padding-left: 20px;
  }

  .text :global(blockquote) {
    padding-left: 12px;
    border-left: 2px solid var(--ui-divider);
    color: var(--ui-text-2);
  }

  .text :global(pre) {
    padding: 12px;
    border-radius: 8px;
    background: var(--ui-input);
    font-size: 13px;
    overflow-x: auto;
  }

  .text :global(a) {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .text :global(:is(img, video)) {
    display: block;
    max-width: 100%;
    max-height: 320px;
    border-radius: 12px;
  }

  .text :global(.remote-media) {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 32px;
    padding: 0 12px;
    border: 0;
    border-radius: 8px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }

  .text :global(.remote-media svg) {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
  }

  footer {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 12px;
    padding: 12px 24px 8px;
  }

  .problem {
    margin: 0;
    color: #ff8a57;
    font-size: 13px;
    line-height: 18px;
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .acts button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 34px;
    padding: 0 16px;
    border-radius: 999px;
    background: var(--ui-input);
    color: var(--ui-text);
    font-size: 13px;
    font-weight: 600;
  }

  .acts .yes {
    background: var(--ui-text);
    color: var(--ui-panel);
  }

  .acts .never {
    padding: 0 8px;
    background: none;
    color: var(--ui-text-2);
    font-weight: 400;
  }

  .acts .never:hover:enabled {
    color: var(--ui-text);
  }

  .ask {
    font-size: 13px;
  }

  .reply {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    padding: 8px 8px 8px 16px;
    border-radius: 14px;
    background: var(--ui-input);
  }

  .reply:focus-within {
    box-shadow: 0 0 0 1.5px var(--ui-accent);
  }

  textarea {
    flex: 1;
    min-width: 0;
    max-height: 120px;
    padding: 5px 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 14px;
    line-height: 20px;
    resize: none;
    field-sizing: content;
  }

  .reply textarea:focus-visible {
    outline: none;
  }

  textarea::placeholder {
    color: var(--ui-text-2);
  }

  .send {
    display: grid;
    flex: none;
    place-items: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border-radius: 50%;
    background: var(--ui-text);
    color: var(--ui-panel);
  }

  .note {
    min-height: 16px;
    margin: -4px 0 0;
    color: var(--ui-text-2);
    font-size: 12px;
    line-height: 16px;
  }

  @media (max-width: 600px) {
    header {
      padding: 0 52px 0 8px;
    }

    .scroll {
      padding-inline: 16px;
    }

    footer {
      padding-inline: 16px;
    }

    .send,
    .icon {
      width: 44px;
      height: 44px;
    }

    textarea {
      padding: 12px 0;
    }
  }
</style>
