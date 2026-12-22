<script lang="ts">
  import { AGENT_FLOWS_PROMPT, FLOWS_ASK_LABEL, FLOWS_EMPTY_LINE, FLOWS_EMPTY_TITLE, FLOWS_PROMPT } from './flows-ask';

  type Props = { onask: (prompt: string) => void; onrecord: () => void };

  let { onask, onrecord }: Props = $props();
</script>

<div class="empty" data-testid="flows-empty">
  <h2 class="title">{FLOWS_EMPTY_TITLE}</h2>
  <p class="line">{FLOWS_EMPTY_LINE}</p>
  <button type="button" class="find" data-testid="flows-empty-ask" onclick={() => onask(FLOWS_PROMPT)}>{FLOWS_ASK_LABEL}</button>
  <div class="quiet">
    <button type="button" class="link" data-testid="flows-empty-record" onclick={onrecord}>Record one</button>
    <button type="button" class="link" data-testid="flows-ask-agent" onclick={() => onask(AGENT_FLOWS_PROMPT)}>Flows for AI agents</button>
  </div>
</div>

<style>
  .empty {
    position: absolute;
    top: 50%;
    left: 50%;
    z-index: 5;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    width: min(360px, calc(100% - 32px));
    text-align: center;
    transform: translate(-50%, -50%);
  }

  .title {
    margin: 0;
    color: var(--ui-text);
    font-size: var(--ui-text-xl);
    font-weight: 600;
  }

  .line {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    line-height: 1.5;
  }

  .find {
    margin-top: 6px;
    padding: 7px 16px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    font-size: var(--ui-text-sm);
    font-weight: 500;
    cursor: pointer;
  }

  .find:hover {
    filter: brightness(1.1);
  }

  .quiet {
    display: flex;
    gap: 14px;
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
    text-decoration: underline;
  }
</style>
