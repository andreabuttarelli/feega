<script lang="ts">
  import { Fix, Severity, type Finding } from '../audit';

  let { findings, onfix }: { findings: Finding[]; onfix: (fix: Fix) => void } = $props();

  const HEADING: Record<Severity, string> = {
    [Severity.Error]: 'Errors',
    [Severity.Warning]: 'Warnings',
    [Severity.Suggestion]: 'Suggestions'
  };

  const groups = $derived(Object.values(Severity).map((severity) => ({ severity, items: findings.filter((finding) => finding.severity === severity) })).filter((group) => group.items.length));

  const summary = $derived(findings.length ? `${findings.length} ${findings.length === 1 ? 'thing' : 'things'} to improve` : 'Nothing to improve');
</script>

<section class="checks" data-testid="checks-panel">
  <p class="summary" data-testid="checks-summary">{summary}</p>

  {#each groups as group (group.severity)}
    <div class="group" data-testid="checks-group" data-severity={group.severity}>
      <h3 class={group.severity}>{HEADING[group.severity]}</h3>
      <ul>
        {#each group.items as finding (finding.check)}
          <li>
            <span class="dot {finding.severity}"></span>
            <span class="label">{finding.label}</span>
            {#if finding.fix !== Fix.None}<button type="button" class="fix" data-testid="checks-fix" onclick={() => onfix(finding.fix)}>Fix</button>{/if}
          </li>
        {/each}
      </ul>
    </div>
  {/each}
</section>

<style>
  .checks {
    padding: 10px 12px;
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .summary {
    margin: 0 0 10px;
    font-weight: 600;
  }

  .group + .group {
    margin-top: 12px;
  }

  h3 {
    margin: 0 0 6px;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ui-text-2);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 28px;
  }

  .dot {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--ui-text-2);
  }

  .dot.error,
  .dot.warning {
    background: var(--ui-orange);
  }

  .dot.suggestion {
    background: var(--ui-accent);
  }

  .label {
    flex: 1;
  }

  .fix {
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }
</style>
