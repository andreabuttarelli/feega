<script lang="ts">
  import { FindingKind, filterFindings, optionsOf, type Filter, type Found } from '../personas/findings';
  import { ReviewStatus } from '../personas/reviews';
  import { Severity } from './swarm-scenario';
  import { inkOf } from './swarm-look';

  type Props = { findings: Found[]; onfix: (found: Found) => void; onreview: (found: Found) => void; onshow?: (found: Found) => void };

  let { findings, onfix, onreview, onshow = () => undefined }: Props = $props();

  let filter = $state<Filter>({});

  const options = $derived(optionsOf(findings));
  const shown = $derived(filterFindings(findings, filter));
  const nameOf = (slug: string) => findings.find((one) => one.persona === slug)?.look.name ?? slug;
  const pick = (key: keyof Filter, value: string) => (filter = { ...filter, [key]: value === '' ? undefined : value });
</script>

<section class="findings" data-testid="findings">
  <header>
    <h4>Findings</h4>
    <select aria-label="Filter by persona" data-testid="findings-persona" value={filter.persona ?? ''} onchange={(e) => pick('persona', e.currentTarget.value)}>
      <option value="">All personas</option>
      {#each options.personas as slug (slug)}<option value={slug}>{nameOf(slug)}</option>{/each}
    </select>
    <select aria-label="Filter by page" data-testid="findings-route" value={filter.route ?? ''} onchange={(e) => pick('route', e.currentTarget.value)}>
      <option value="">All pages</option>
      {#each options.routes as route (route)}<option value={route}>{route}</option>{/each}
    </select>
  </header>
  <ul>
    {#each shown as found (found.id)}
      <li data-testid="finding" data-kind={found.kind} data-status={found.status ?? ''}>
        <button type="button" class="avatar" title={found.look.name} aria-label={`Show ${found.look.name}`} style={`background:${found.look.color};color:${inkOf(found.look.color)}`} onclick={() => onshow(found)}>{found.look.initial}</button>
        <span class="what">
          <span>{found.note}</span>
          <small>{found.route}{found.severity === Severity.Blocker ? ' · blocker' : ''}{found.kind === FindingKind.Review ? ' · review' : ' · test'}{found.status === ReviewStatus.MaybeFixed ? ' · maybe fixed' : ''}</small>
        </span>
        <span class="acts">
        {#if found.status === ReviewStatus.MaybeFixed}
          <button type="button" class="act" data-testid="finding-rereview" title="Review this page again as the same persona" onclick={() => onreview(found)}>Re-review</button>
        {/if}
        <button type="button" class="act" data-testid="finding-fix" title="Write a prompt for the agent. It checks the note again after the fix." onclick={() => onfix(found)}>Fix with agent</button>
        </span>
      </li>
    {/each}
  </ul>
  {#if shown.length === 0}<p class="none" data-testid="findings-none">Nothing here.</p>{/if}
</section>

<style>
  .findings {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    font-size: var(--ui-text-sm);
  }

  header {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
  }

  h4 {
    flex: 1;
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  select {
    max-width: 110px;
    height: 24px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
  }

  ul {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 22px 1fr auto;
    align-items: start;
    gap: 4px var(--ui-space-2);
    padding: var(--ui-space-2) 0;
    border-top: 1px solid var(--ui-divider);
  }

  .avatar {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
  }

  .what {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  small,
  .none {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .none {
    margin: 0;
  }

  .act {
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .act:hover {
    background: var(--ui-input-hover);
  }

  .acts {
    display: flex;
    gap: 4px;
  }
</style>
