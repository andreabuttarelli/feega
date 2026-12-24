<script lang="ts">
  import type { CanvasFrame } from './canvas-layout';
  import { alertsOf, gathered, sentenceOf, type Alert } from './canvas-alerts';
  import { issueKey } from './check-markers';
  import { holdOpen } from './open-panels';
  import { siteChecks } from './site-checks.svelte';
  import { fixPrompt } from './site-fix';
  import type { Issue } from './site-issues';

  type Props = { frames: CanvasFrame[]; far: boolean; fileOf: (route: string) => string | null; onask: (prompt: string) => void };

  let { frames, far, fileOf, onask }: Props = $props();

  let open = $state<string | null>(null);
  let card = $state<HTMLElement | null>(null);

  const layers = $derived(
    frames.flatMap((frame) => {
      const found = siteChecks.marksFor(frame.key);
      if (!found || Math.round(found.width) !== Math.round(frame.width)) {
        return [];
      }
      const alerts = alertsOf(found.marks, frame.width);

      return alerts.length === 0 ? [] : [{ frame, alerts: far ? gathered(alerts, frame.width) : alerts }];
    })
  );

  const idOf = (frame: CanvasFrame, alert: Alert) => `${frame.key}#${alert.key}`;

  function fix(frame: CanvasFrame, issue: Issue) {
    open = null;
    onask(fixPrompt({ route: frame.route, path: frame.target ?? frame.route, issues: [issue], count: 1, worst: issue.severity, checked: true, changed: false }, fileOf(frame.route), issue));
  }

  function leave(alert: Alert, issue: Issue) {
    alert.issues.length === 1 && (open = null);
    siteChecks.leave(issue);
  }

  $effect(() => {
    if (open === null) {
      return;
    }

    return holdOpen({ close: () => (open = null), inside: () => card });
  });
</script>

{#each layers as { frame, alerts } (frame.key)}
  <div class="sheet" style={`transform:translate(${frame.x}px,${frame.y}px)`} data-testid="canvas-alerts">
    {#each alerts as alert (alert.key)}
      {@const id = idOf(frame, alert)}
      <div class="spot" class:front={open === id} style={`left:${alert.x}px;top:${alert.y}px`}>
        <button type="button" class="mark" data-over-page data-tone={alert.tone} data-testid="canvas-alert" aria-label={sentenceOf(alert.issues[0], frame.size)} aria-expanded={open === id} onpointerdown={(event) => event.stopPropagation()} onclick={() => (open = open === id ? null : id)}>{alert.issues.length > 1 ? alert.issues.length : ''}</button>
        {#if open === id}
          <div class="card" data-over-page role="dialog" tabindex="-1" aria-label="What is wrong here" data-testid="alert-card" bind:this={card} onpointerdown={(event) => event.stopPropagation()}>
            {#each alert.issues as issue (issueKey(issue))}
              <div class="one">
                <p>{sentenceOf(issue, frame.size)}</p>
                <div class="row">
                  <button type="button" class="fix" data-testid="alert-fix" onclick={() => fix(frame, issue)}>fix it</button>
                  <button type="button" class="leave" data-testid="alert-leave" onclick={() => leave(alert, issue)}>leave it</button>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    {/each}
  </div>
{/each}

<style>
  .sheet {
    position: absolute;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
  }

  .spot {
    position: absolute;
    width: 0;
    height: 0;
    transform: scale(calc(1 / var(--zoom)));
  }

  .spot.front {
    z-index: 2;
  }

  .mark {
    position: absolute;
    top: -10px;
    left: -10px;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 3px solid #fff;
    border-radius: 50%;
    background: #77736b;
    color: #fff;
    font-size: var(--sh-t10);
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
    pointer-events: auto;
  }

  .mark::after {
    content: '';
    position: absolute;
    inset: calc((14px - var(--sh-h28)) / 2);
  }

  .mark[data-tone='breaks'] {
    background: var(--sh-warm);
  }

  .card {
    position: absolute;
    top: 16px;
    right: -10px;
    display: grid;
    gap: 16px;
    box-sizing: border-box;
    width: 260px;
    max-height: 320px;
    padding: 16px;
    overflow: auto;
    border-radius: var(--sh-r-card);
    background: var(--sh-card);
    color: var(--ui-text);
    font-size: var(--sh-text);
    box-shadow: var(--sh-shadow);
    pointer-events: auto;
  }

  p {
    margin: 0 0 12px;
    line-height: 1.35;
  }

  .row {
    display: flex;
    gap: var(--sh-gap);
  }

  .row button {
    height: var(--sh-h36);
    padding: 0 16px;
    border: 0;
    border-radius: 18px;
    font: inherit;
    font-size: var(--sh-small);
    cursor: pointer;
  }

  .fix {
    background: var(--sh-warm);
    color: #fff;
  }

  .leave {
    background: var(--sh-hover);
    color: var(--ui-text);
  }
</style>
