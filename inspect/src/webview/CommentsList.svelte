<script lang="ts">
  import type { CloudComment, CloudRevisions, CommentDraft } from '../host/cloud-api';
  import { ResolveAs, type Pick, type Source } from '../messages';
  import { CommentsAccess } from './visitor-account';
  import type { PageTarget } from './comments';
  import { targetOfSelector, type SnapTarget } from './snapshot-target';
  import { draftOf, pageDraftOf, reviewLine, sourceOfComment, threadsOf, verdictLines } from './comments';

  type CommentsState = { enabled: boolean; comments: CloudComment[]; review: CloudRevisions; error: string };

  let { cloud, picked, page = null, activeId = null, access, composing, onsubmit, oncancel, onresolve, onselect, onsnap = () => undefined, oncopy, onsend, onpublish }: { cloud: CommentsState; picked: Pick | null; page?: PageTarget | null; activeId?: string | null; access: CommentsAccess; composing: boolean; onsubmit: (draft: CommentDraft) => void; oncancel: () => void; onresolve: (id: string, as: ResolveAs) => void; onselect: (source: Source) => void; onsnap?: (id: string, target: SnapTarget) => void; oncopy: (comment: CloudComment, replies: CloudComment[]) => void; onsend: (comment: CloudComment, replies: CloudComment[]) => void; onpublish: (summary: string) => void } = $props();

  let showResolved = $state(false);
  let text = $state('');
  let replyingTo = $state<string | null>(null);
  let replyText = $state('');
  let roundSummary = $state('');
  let resolving = $state<string | null>(null);
  let asRule = $state(false);

  const threads = $derived(threadsOf(cloud.comments, showResolved));
  const open = $derived(threadsOf(cloud.comments, false).length);
  const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const placeOf = (c: CloudComment) => `${c.sourceFile.split('/').pop()}:${c.sourceLine}`;

  function send() {
    const draft = page ? pageDraftOf(page, text) : draftOf(picked, text);
    if (!draft) {
      return;
    }
    onsubmit(draft);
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
    <header>
      <span>{open} open</span>
      <button type="button" class="link" data-testid="comments-resolved-toggle" onclick={() => (showResolved = !showResolved)}>{showResolved ? 'Hide resolved' : 'Show resolved'}</button>
    </header>
    <section class="review" data-testid="review">
      <strong data-testid="review-line">{reviewLine(cloud.review)}</strong>
      {#each verdictLines(cloud.review) as line (line)}<span class="meta">{line}</span>{/each}
      {#if access === CommentsAccess.Host}
        <input bind:value={roundSummary} placeholder="What changed in this round" aria-label="Round summary" data-testid="round-summary" onkeydown={(e) => submitOnEnter(e, publish)} />
        <button type="button" class="send" data-testid="round-publish" disabled={!roundSummary.trim()} onclick={publish}>Publish new round</button>
      {/if}
    </section>
    {#if cloud.error}<p class="error" role="alert" data-testid="comments-error">{cloud.error}</p>{/if}
    {#if composing && (page || picked)}
      <div class="composer" data-testid="comment-composer">
        <span class="target">{#if page}Page {page.route}{:else if picked}&lt;{picked.tag}&gt; {picked.source.file.split('/').pop()}:{picked.source.line}{/if}</span>
        <!-- svelte-ignore a11y_autofocus -->
        <textarea bind:value={text} rows="3" placeholder="Leave a comment" aria-label="Comment" data-testid="comment-input" autofocus onkeydown={(e) => submitOnEnter(e, send)}></textarea>
        <div class="actions">
          <button type="button" class="link" onclick={oncancel}>Cancel</button>
          <button type="button" class="send" data-testid="comment-send" disabled={!text.trim()} onclick={send}>Comment</button>
        </div>
      </div>
    {/if}
    {#if !threads.length && !composing}<p class="empty" data-testid="comments-empty">{access === CommentsAccess.Guest ? 'No open comments. Sign in to leave one.' : 'No open comments. Select an element and press C to leave one.'}</p>{/if}
    {#each threads as thread (thread.root.id)}
      <div class="thread" class:resolved={thread.root.resolvedAt !== null} class:active={thread.root.id === activeId} data-testid="comment-thread" data-id={thread.root.id}>
        <button type="button" class="what" onclick={() => openThread(thread.root)}>
          <strong>{thread.root.authorName}</strong>
          <span class="meta">{placeOf(thread.root)} · {timeOf(thread.root.createdAt)}</span>
          <span class="body">{thread.root.body}</span>
        </button>
        {#each thread.replies as r (r.id)}
          <div class="reply"><strong>{r.authorName}</strong> <span class="meta">{timeOf(r.createdAt)}</span><span class="body">{r.body}</span></div>
        {/each}
        {#if resolving === thread.root.id}
          <label class="rule"><input type="checkbox" bind:checked={asRule} data-testid="comment-rule" />Save as design rule</label>
          <div class="actions">
            <button type="button" class="link" onclick={() => (resolving = null)}>Cancel</button>
            <button type="button" class="send" data-testid="comment-resolve-confirm" onclick={() => resolve(thread.root.id)}>Resolve</button>
          </div>
        {:else if replyingTo === thread.root.id}
          <textarea bind:value={replyText} rows="2" placeholder="Reply" aria-label="Reply" data-testid="reply-input" onkeydown={(e) => submitOnEnter(e, () => reply(thread.root))}></textarea>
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
            {#if access === CommentsAccess.Host}<button type="button" class="link" data-testid="comment-send-agent" title="Give the comment, its file and line and its element to your coding agent" onclick={() => onsend(thread.root, thread.replies)}>Send to agent</button>{/if}
            <button type="button" class="link" data-testid="comment-copy" title="Copy the comment and its source for your coding agent" onclick={() => oncopy(thread.root, thread.replies)}>Copy for agent</button>
          </div>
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
    border-left: 2px solid var(--ui-divider);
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
    color: var(--ui-accent);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .send {
    height: 24px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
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
  .thread.active {
    outline: 2px solid var(--ui-orange);
  }
</style>
