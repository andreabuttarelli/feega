<script lang="ts">
  import { snapDraftOf, type SnapAsk } from './snapshot-comments';
  import type { CommentDraft } from '../host/cloud-api';

  type Props = { ask: SnapAsk; enabled: boolean; onsend: (draft: CommentDraft) => void; oncancel: () => void };

  let { ask, enabled, onsend, oncancel }: Props = $props();

  let text = $state('');

  function send() {
    const draft = snapDraftOf(text, ask.target, ask.found, ask.fallback);
    if (draft) {
      onsend(draft);
    }
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      send();
    }
    if (e.key === 'Escape') {
      oncancel();
    }
  }
</script>

<div class="composer" data-testid="comment-composer" role="dialog" aria-label="Comment on a snapshot">
  <span class="target">Snapshot · {ask.target.label}</span>
  {#if enabled}
    <!-- svelte-ignore a11y_autofocus -->
    <textarea bind:value={text} rows="3" placeholder="Leave a comment" aria-label="Comment" data-testid="comment-input" autofocus {onkeydown}></textarea>
  {:else}
    <p class="hint" data-testid="comments-hint">Comments need a shared session. Share this project from your coding agent (feega_session share) to turn them on.</p>
  {/if}
  <div class="actions">
    <button type="button" class="link" onclick={oncancel}>Cancel</button>
    {#if enabled}<button type="button" class="send" data-testid="comment-send" disabled={!text.trim()} onclick={send}>Comment</button>{/if}
  </div>
</div>

<style>
  .composer {
    position: fixed;
    bottom: 72px;
    left: 50%;
    z-index: 30;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 340px;
    padding: 12px;
    transform: translateX(-50%);
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius);
    background: var(--ui-panel, #1e1e1e);
    color: var(--ui-text);
    font-size: 13px;
  }

  .target,
  .hint {
    margin: 0;
    color: var(--ui-text-2);
  }

  textarea {
    resize: none;
    padding: 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input, transparent);
    color: inherit;
    font: inherit;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }

  button {
    padding: 4px 12px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .send {
    background: var(--ui-accent);
    border-color: var(--ui-accent);
    color: #fff;
  }

  .send:disabled {
    opacity: 0.5;
  }
</style>
