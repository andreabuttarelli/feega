<script lang="ts">
  import { PublishState } from '../messages';
  import { BUTTON_LABEL, fixPrompt, type Publish } from './publish-button';

  type Props = { publish: Publish; onpublish: () => void; onagent: (prompt: string) => void; oncopy: (prompt: string) => void; onopen: (url: string) => void };

  let { publish, onpublish, onagent, oncopy, onopen }: Props = $props();

  let dismissed = $state.raw<Publish | null>(null);

  const panel = $derived(dismissed === publish ? PublishState.Idle : publish.state);
  const close = () => (dismissed = publish);
</script>

<div class="publish">
  <button type="button" class="publish-trigger" data-testid="publish-button" disabled={publish.state === PublishState.Running} title="Deploy the site" onclick={onpublish}>{BUTTON_LABEL[publish.state]}</button>

  {#if panel === PublishState.NeedsSetup}
    <div class="panel" data-testid="publish-panel">
      <p class="title">Set up Publish once</p>
      <p class="lead">An agent writes the deploy script for this site. After that, Publish deploys in one click.</p>
      <button type="button" class="primary" data-testid="publish-agent" onclick={() => (onagent(publish.prompt), close())}>Ask your agent</button>
      <button type="button" class="link" data-testid="publish-copy" onclick={() => (oncopy(publish.prompt), close())}>Copy for your external agent</button>
    </div>
  {:else if panel === PublishState.Done}
    <div class="panel" data-testid="publish-panel">
      <p class="title">Published</p>
      {#if publish.url}<button type="button" class="link url" data-testid="publish-url" onclick={() => onopen(publish.url!)}>{publish.url}</button>{/if}
      <button type="button" class="link" onclick={close}>Close</button>
    </div>
  {:else if panel === PublishState.Failed}
    <div class="panel" data-testid="publish-panel">
      <p class="title">Publish failed</p>
      <pre class="log" data-testid="publish-log">{(publish.log ?? []).join('\n')}</pre>
      <button type="button" class="primary" data-testid="publish-agent" onclick={() => (onagent(fixPrompt(publish)), close())}>Ask your agent to fix it</button>
      <button type="button" class="link" data-testid="publish-copy" onclick={() => (oncopy(fixPrompt(publish)), close())}>Copy for your external agent</button>
    </div>
  {/if}
</div>

<style>
  .publish {
    position: relative;
    flex: none;
  }

  .publish-trigger {
    height: var(--topbar-control-h);
    padding: 0 12px;
    border: 1px solid var(--ui-border, rgba(255, 255, 255, 0.14));
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }

  .publish-trigger:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .panel {
    position: absolute;
    top: calc(100% + 8px);
    right: 0;
    z-index: 50;
    width: 280px;
    padding: 14px;
    border-radius: var(--ui-radius-md, 10px);
    background: var(--ui-surface, #1c1c1c);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: 12px;
  }

  .title {
    margin: 0;
    font-weight: 600;
  }

  .lead {
    margin: 0;
    opacity: 0.7;
  }

  .primary {
    height: 30px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 11px;
    opacity: 0.7;
    text-decoration: underline;
    cursor: pointer;
    align-self: center;
  }

  .url {
    align-self: flex-start;
    opacity: 1;
    font-size: 12px;
    word-break: break-all;
  }

  .log {
    margin: 0;
    max-height: 140px;
    overflow: auto;
    padding: 8px;
    border-radius: var(--ui-radius-sm);
    background: rgba(0, 0, 0, 0.3);
    font-size: 11px;
    white-space: pre-wrap;
  }
</style>
