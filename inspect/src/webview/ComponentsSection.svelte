<script lang="ts">
  import type { ButtonReport } from '@feega/live-edit/detached-buttons';
  import type { DriftPlace, Source } from '../messages';
  import { sourceOf } from './design-drift';
  import { buttonPrompt } from './design-prompts';
  import Paged from './Paged.svelte';
  import { Section } from './design-groups';

  type Props = { report: ButtonReport | null; onopen: (at: Source) => void; onagent: (prompt: string) => void; onexcept: (at: DriftPlace) => void };

  let { report, onopen, onagent, onexcept }: Props = $props();

  const reference = $derived(report?.reference ?? null);
  const useLabel = (name: string, kind: string, variant: string | null) => (kind === 'component' ? `Use <${name}${variant ? ` variant="${variant}"` : ''}>` : `Use .${name}${variant ? ` .${variant}` : ''}`);
</script>

{#if report && reference}
  <section data-testid="components">
    <h4>Detached buttons <span class="count" data-testid="components-count">{report.detached.length}</span></h4>
    <p class="reference" data-testid="components-reference"><span class="name">{reference.kind === 'component' ? `<${reference.name}>` : `.${reference.name}`}</span> used {reference.uses} times{reference.variants.length ? `, variants ${reference.variants.join(', ')}` : ''}</p>
    <Paged items={report.detached} section={Section.Components}>
      {#snippet children(visible)}
        {#each visible as d (`${d.file}:${d.line}:${d.col}`)}
          <div class="row" data-testid="detached-button">
            <button type="button" class="place" title={`${d.file}:${d.line}`} onclick={() => onopen(sourceOf(d))}>{d.file}:{d.line}</button>
            <code class="tag">&lt;{d.tag}&gt; {d.label}</code>
            <span class="diffs">
              {#each d.differences as diff (diff.prop)}
                <span class="diff" data-testid="detached-diff"><span class="prop">{diff.prop}</span> {diff.found} <span class="prop">vs</span> {diff.expected}</span>
              {:else}
                <span class="prop">no styles to compare</span>
              {/each}
            </span>
            <button type="button" class="action" data-testid="detached-use" onclick={() => onagent(buttonPrompt(reference, d))}>{useLabel(reference.name, reference.kind, d.variant)}</button>
            <button type="button" class="action" data-testid="detached-except" onclick={() => onexcept({ file: d.file, line: d.line, col: d.col })}>Exception</button>
          </div>
        {:else}
          <p class="empty">Every button uses {reference.name}.</p>
        {/each}
      {/snippet}
    </Paged>
  </section>
{/if}

<style>
  h4 {
    margin: 0 0 12px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .count,
  .prop {
    color: var(--ui-text-3);
    font-weight: 400;
  }

  .reference,
  .empty {
    margin: 0 0 8px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .name {
    color: var(--ui-text);
    font-family: var(--ui-mono);
  }

  .row {
    display: flex;
    align-items: center;
    gap: var(--ui-space-3);
    min-height: 44px;
    padding: 0 8px;
    border-radius: var(--ui-radius-md);
    font-size: var(--ui-text-xs);
  }

  .row:hover {
    background: var(--ui-input);
  }

  .place {
    flex: none;
    max-width: 220px;
    overflow: hidden;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-family: var(--ui-mono);
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .place:hover {
    color: var(--ui-text);
    text-decoration: underline;
  }

  .tag {
    flex: none;
    max-width: 160px;
    overflow: hidden;
    color: var(--ui-text-2);
    font-family: var(--ui-mono);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .diffs {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    gap: 2px var(--ui-space-3);
    min-width: 0;
  }

  .action {
    flex: none;
    height: 24px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .action:hover {
    background: var(--ui-input-hover);
  }

  @media (max-width: 640px) {
    .row {
      flex-wrap: wrap;
      padding: 8px;
    }

    .place,
    .tag {
      max-width: 100%;
    }

    .diffs {
      flex-basis: 100%;
    }
  }
</style>
