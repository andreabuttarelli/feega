<script lang="ts">
  import type { CloudComment, CloudRevisions, CommentDraft } from '../host/cloud-api';
  import Check from '@lucide/svelte/icons/check';
  import { pageName } from './phone-element';
  import { ApprovalState, type ApprovalView } from '../host/page-approval-types';
  import { ResolveAs, type Pick, type Source } from '../messages';
  import { CommentsAccess } from './visitor-account';
  import type { PageTarget } from './comments';
  import { targetOfSelector, type SnapTarget } from './snapshot-target';
  import { draftOf, pageDraftOf, reviewLine, sourceOfComment, threadsOf, verdictLines } from './comments';

  type CommentsState = { enabled: boolean; comments: CloudComment[]; review: CloudRevisions; error: string; guestsOn?: boolean };

  const GUEST_NAME_KEY = 'feega-guest-name';

  let { cloud, picked, page = null, activeId = null, access, composing, onsubmit, oncancel, onresolve, onselect, onsnap = () => undefined, oncopy, onsend, onpublish, approvals = [], ondelete = () => undefined, onguests = () => undefined }: { approvals?: ApprovalView[]; ondelete?: (id: string) => void; onguests?: (on: boolean) => void; cloud: CommentsState; picked: Pick | null; page?: PageTarget | null; activeId?: string | null; access: CommentsAccess; composing: boolean; onsubmit: (draft: CommentDraft) => void; oncancel: () => void; onresolve: (id: string, as: ResolveAs) => void; onselect: (source: Source) => void; onsnap?: (id: string, target: SnapTarget) => void; oncopy: (comment: CloudComment, replies: CloudComment[]) => void; onsend: (comment: CloudComment, replies: CloudComment[]) => void; onpublish: (summary: string) => void } = $props();

  let showResolved = $state(false);
  let text = $state('');
  let replyingTo = $state<string | null>(null);
  let replyText = $state('');
  let roundSummary = $state('');
  let resolving = $state<string | null>(null);
  let asRule = $state(false);
  let moreFor = $state<string | null>(null);

  const isGuestViewer = $derived(access === CommentsAccess.Guest);
  let guestName = $state(typeof localStorage === 'undefined' ? '' : (localStorage.getItem(GUEST_NAME_KEY) ?? ''));
  const named = $derived(!isGuestViewer || guestName.trim().length > 0);
  const threads = $derived(threadsOf(cloud.comments, showResolved));
  const open = $derived(threadsOf(cloud.comments, false).length);
  const pageLabel = (route: string) => pageName(route).replace(/^./, (c) => c.toUpperCase());
  const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const placeOf = (c: CloudComment) => (isGuestViewer ? '' : `${c.sourceFile.split('/').pop()}:${c.sourceLine} · `);
  const whoOf = (c: CloudComment) => (c.guest ? `${c.authorName} · Guest` : c.authorName);

  function send() {
    const draft = page ? pageDraftOf(page, text) : draftOf(picked, text);
    if (!draft || !named) {
      return;
    }
    if (isGuestViewer) {
      localStorage.setItem(GUEST_NAME_KEY, guestName.trim());
    }
    onsubmit(isGuestViewer ? { ...draft, guestName: guestName.trim(), rect: picked?.rect } : draft);
    text = '';
  }

  function reply(root: CloudComment) {
    const draft = draftOf(null, replyText, root);
    if (!draft) {
      return;
    }
    onsubmit(draft);
    replyText = '';
    replyingTo = null;
  }

  function openThread(root: CloudComment) {
    const snap = targetOfSelector(root.selector);
    if (snap) {
      onsnap(root.id, snap);
      return;
    }
    onselect(sourceOfComment(root));
  }

  function resolve(id: string) {
    onresolve(id, asRule ? ResolveAs.DesignRule : ResolveAs.Plain);
    resolving = null;
    asRule = false;
  }

  function startResolve(id: string) {
    resolving = id;
    asRule = false;
  }

  function publish() {
    const summary = roundSummary.trim();
    if (!summary) {
      return;
    }
    onpublish(summary);
    roundSummary = '';
  }

  const focusOnMount = (node: HTMLElement) => node.focus();

  function submitOnEnter(e: KeyboardEvent, run: () => void) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      run();
    }
  }
</script>

<div class="comments" data-testid="comments">
  {#if !cloud.enabled}
    <p class="empty" data-testid="comments-hint">Comments need a shared session. Share this project from your coding agent (feega_session share) to turn them on.</p>
  {:else}
    {#if !isGuestViewer}<header>
      <span>{open} open</span>
      {#if access === CommentsAccess.Host}<label class="meta guests switch"><input type="checkbox" role="switch" checked={cloud.guestsOn !== false} data-testid="guests-toggle" onchange={(e) => onguests(e.currentTarget.checked)} /><span class="track"></span>Guests can comment</label>{/if}
      <button type="button" class="link" data-testid="comments-resolved-toggle" onclick={() => (showResolved = !showResolved)}>{showResolved ? 'Hide resolved' : 'Show resolved'}</button>
    </header>{/if}
    {#if access === CommentsAccess.Host && approvals.length}
      <div data-testid="page-approvals">
        {#each approvals as a (a.route)}
          {@const done = a.state === ApprovalState.Approved}
          <div class="thread" data-testid="page-approval" data-state={a.state}>
            <div class="what">
              <strong>{#if done}<Check size={13} /> {/if}{pageLabel(a.route)}</strong>
              <span class="meta">{done ? `Approved by ${a.by} · ${timeOf(a.at)}` : `To review · ${a.by} approved ${timeOf(a.at)}`}</span>
              {#if !done}<span class="body">Changed: {a.changed.map((f) => f.split('/').pop()).join(', ')}</span>{/if}
            </div>
          </div>
        {/each}
      </div>
    {/if}
    {#if !isGuestViewer}<section class="review" data-testid="review">
      <strong data-testid="review-line">{reviewLine(cloud.review)}</strong>
      {#each verdictLines(cloud.review) as line (line)}<span class="meta">{line}</span>{/each}
      {#if access === CommentsAccess.Host}
        <input class="name" bind:value={roundSummary} placeholder="What changed in this round" aria-label="Round summary" data-testid="round-summary" onkeydown={(e) => submitOnEnter(e, publish)} />
        <button type="button" class="send" data-testid="round-publish" disabled={!roundSummary.trim()} onclick={publish}>Publish new round</button>
      {/if}
    </section>{/if}
    {#if cloud.error}<p class="error" role="alert" data-testid="comments-error">{cloud.error}</p>{/if}
    {#if composing && (page || picked)}
      <div class="composer" data-testid="comment-composer">
        <span class="target">{#if page}Page {page.route}{:else if picked}{isGuestViewer ? 'This part of the page' : `<${picked.tag}> ${picked.source.file.split('/').pop()}:${picked.source.line}`}{/if}</span>
        {#if isGuestViewer}<input class="name" bind:value={guestName} maxlength="40" placeholder="Your name" aria-label="Your name" data-testid="guest-name" />{/if}
        <textarea use:focusOnMount bind:value={text} rows="3" placeholder="Leave a comment" aria-label="Comment" data-testid="comment-input" onkeydown={(e) => submitOnEnter(e, send)}></textarea>
        <div class="actions">
          <button type="button" class="link" onclick={oncancel}>Cancel</button>
          <button type="button" class="send" data-testid="comment-send" disabled={!text.trim() || !named} onclick={send}>Comment</button>
        </div>
      </div>
    {/if}
    {#if !threads.length && !composing}<p class="empty" data-testid="comments-empty">{access === CommentsAccess.Guest ? 'No comments yet. Tap something on the page to leave one.' : 'No open comments. Select an element and press C to leave one.'}</p>{/if}
    {#each threads as thread (thread.root.id)}
      <div class="thread" class:resolved={thread.root.resolvedAt !== null} class:active={thread.root.id === activeId} data-testid="comment-thread" data-id={thread.root.id}>
        <button type="button" class="what" onclick={() => openThread(thread.root)}>
          <strong>{whoOf(thread.root)}</strong>
          <span class="meta">{placeOf(thread.root)}{timeOf(thread.root.createdAt)}</span>
          <span class="body">{thread.root.body}</span>
        </button>
        {#each thread.replies as r (r.id)}
          <div class="reply"><strong>{whoOf(r)}</strong> <span class="meta">{timeOf(r.createdAt)}</span><span class="body">{r.body}</span></div>
        {/each}
        {#if resolving === thread.root.id}
          {#if !thread.root.guest}<label class="rule"><input type="checkbox" bind:checked={asRule} data-testid="comment-rule" />Save as design rule</label>{/if}
          <div class="actions">
            <button type="button" class="link" onclick={() => (resolving = null)}>Cancel</button>
            <button type="button" class="send" data-testid="comment-resolve-confirm" onclick={() => resolve(thread.root.id)}>Resolve</button>
          </div>
        {:else if replyingTo === thread.root.id}
          <textarea use:focusOnMount bind:value={replyText} rows="2" placeholder="Reply" aria-label="Reply" data-testid="reply-input" onkeydown={(e) => submitOnEnter(e, () => reply(thread.root))}></textarea>
          <div class="actions">
            <button type="button" class="link" onclick={() => (replyingTo = null)}>Cancel</button>
            <button type="button" class="send" data-testid="reply-send" disabled={!replyText.trim()} onclick={() => reply(thread.root)}>Reply</button>
          </div>
        {:else}
          <div class="actions">
            {#if thread.root.resolvedAt === null}
              {#if access !== CommentsAccess.Guest}<button type="button" class="link" data-testid="comment-reply" onclick={() => (replyingTo = thread.root.id)}>Reply</button>{/if}
              {#if access === CommentsAccess.Host}<button type="button" class="link" data-testid="comment-resolve" onclick={() => startResolve(thread.root.id)}>Resolve</button>{/if}
            {:else}
              <span class="meta">Resolved</span>
            {/if}
            {#if access === CommentsAccess.Host}<button type="button" class="link" data-testid="comment-more" aria-label="More" aria-expanded={moreFor === thread.root.id} onclick={() => (moreFor = moreFor === thread.root.id ? null : thread.root.id)}>...</button>{/if}
          </div>
          {#if moreFor === thread.root.id}
            <div class="actions more" data-testid="comment-more-menu">
              <button type="button" class="link" data-testid="comment-send-agent" title="Give the comment, its file and line and its element to your coding agent" onclick={() => onsend(thread.root, thread.replies)}>Send to agent</button>
              <button type="button" class="link" data-testid="comment-copy" title="Copy the comment and its source for your coding agent" onclick={() => oncopy(thread.root, thread.replies)}>Copy for agent</button>
              {#if thread.root.guest}<button type="button" class="link" data-testid="comment-delete" onclick={() => ((moreFor = null), ondelete(thread.root.id))}>Delete</button>{/if}
            </div>
          {/if}
        {/if}
      </div>
    {/each}
  {/if}
</div>

<style>
  .comments {
    display: flex;
    flex-direction: column;
    font-size: var(--ui-text-sm);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    border-bottom: 1px solid var(--ui-divider);
    color: var(--ui-text-2);
  }

  .thread,
  .composer {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .review {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .thread.resolved {
    opacity: 0.6;
  }

  .what {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .body {
    width: 100%;
    overflow-wrap: anywhere;
    color: var(--ui-text);
  }

  .reply {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
    padding-left: 10px;
  }

  .meta,
  .target {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  textarea {
    box-sizing: border-box;
    width: 100%;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    box-shadow: 0 0 0 1px var(--ui-divider);
    color: inherit;
    font: inherit;
    font-size: var(--ui-text-sm);
    resize: vertical;
  }

  textarea:focus-visible,
  .name:focus-visible {
    outline: 1px solid var(--sh-warm, #ff5100);
  }

  .actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 12px;
  }

  .actions .meta {
    margin-right: auto;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .link:hover {
    color: var(--ui-text);
  }

  .send {
    height: 24px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--sh-warm, #ff5100);
    color: #fff;
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .rule {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .send:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .error {
    margin: 0;
    padding: 8px 12px;
    color: #ff453a;
  }

  .empty {
    padding: 12px;
    color: var(--ui-text-2);
  }
  .switch input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .track {
    position: relative;
    flex: none;
    width: 30px;
    height: 18px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-line-strong);
  }

  .track::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 14px;
    height: 14px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-thumb);
    transition: transform var(--ui-dur-fast);
  }

  .switch input:checked + .track {
    background: var(--sh-warm, #ff5100);
  }

  .switch input:checked + .track::after {
    transform: translateX(12px);
  }

  .switch input:focus-visible + .track {
    outline: 1px solid var(--sh-warm, #ff5100);
  }

  .guests {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .name {
    box-sizing: border-box;
    width: 100%;
    height: 28px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    box-shadow: 0 0 0 1px var(--ui-divider);
    color: inherit;
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .thread.active {
    outline: 2px solid var(--sh-warm, #ff5100);
  }
</style>
