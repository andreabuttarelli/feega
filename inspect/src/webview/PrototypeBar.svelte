<script lang="ts">
  import type { Prototype } from '../../../packages/boards/src/prototype';
  import { SourceKind } from '../../../packages/boards/src/prototype';
  import { openBeforeAfter, Tone, type BeforeAfterAction } from './before-after/before-after.svelte';
  import { SourceKind as Compared, type Source } from './before-after/source';
  import { Asking, STANDING_LABEL, Standing, buildPrompt, mixPrompt, redrawPrompt, type Judged } from './prototype-view';

  type Props = {
    prototype: Prototype;
    directions: Judged[];
    picked: string | null;
    stale: Record<string, string[] | undefined>;
    refused: string | null;
    onpick: (id: string) => void;
    onbring: (proposal: string) => void;
    onundo: (proposal: string) => void;
    onload: (variant: string) => void;
    onopen: (variant: string, route: string) => void;
    onask: (prompt: string) => void;
  };

  let { prototype, directions, picked, stale, refused, onpick, onbring, onundo, onload, onopen, onask }: Props = $props();

  const COMPARED: Record<SourceKind, Compared> = { [SourceKind.Page]: Compared.Page, [SourceKind.Variant]: Compared.Variant, [SourceKind.Frame]: Compared.Frame };

  const MIXABLE = new Set([Standing.Ready, Standing.InProject]);

  let asking = $state<{ of: string; what: Asking } | null>(null);
  let other = $state('');
  let wish = $state('');
  let working = $state(false);

  const one = $derived(directions.find((each) => each.id === picked) ?? null);
  const now = $derived(directions.find((each) => each.isNow) ?? null);
  const settled = $derived(directions.find((each) => each.standing === Standing.InProject) ?? null);
  const partners = $derived(directions.filter((each) => each.id !== picked && MIXABLE.has(each.standing)));
  const clash = $derived(one?.standing === Standing.Ready && one.proposal ? (stale[one.proposal.id] ?? null) : null);
  const bringable = $derived(one?.standing === Standing.Ready && one.proposal !== null && !clash);
  const undoable = $derived(one?.standing === Standing.InProject || one?.standing === Standing.Discarded);

  const note = $derived.by(() => {
    if (refused) {
      return refused;
    }
    if (clash) {
      return settled ? `It changes the same lines as ${settled.name}. Undo ${settled.name} first.` : `${clash.join(', ')} changed since it was drawn. Ask for it again.`;
    }

    return settled && one?.standing === Standing.Ready ? `${settled.name} is in the project, so this shows ${one.name} on top of it.` : null;
  });

  $effect(() => {
    void directions;
    working = false;
  });

  function settle(act: (proposal: string) => void) {
    if (!one?.proposal || working) {
      return;
    }
    working = true;
    act(one.proposal.id);
  }

  const sourceOf = ({ source, standing }: Judged): Source => (standing === Standing.InProject ? { kind: Compared.Page, ref: '' } : { kind: COMPARED[source.kind], ref: source.ref });

  const chosen = (each: Judged): BeforeAfterAction => ({ label: `choose ${each.name}`, tone: Tone.Quiet, run: () => onpick(each.id) });

  function compare(first: Judged, second: Judged) {
    const bring = second.id === one?.id && bringable ? [{ label: 'bring into the project', tone: Tone.Primary, run: () => settle(onbring) }] : [];
    const choices = [first, second].filter((each) => each.standing !== Standing.Now);

    openBeforeAfter({ from: sourceOf(first), to: sourceOf(second), route: second.proposal?.route ?? first.proposal?.route ?? now?.source.ref ?? '/', title: `${first.name} and ${second.name}`, actions: [...choices.map(chosen), ...bring] });
  }

  function start(what: Asking) {
    asking = picked ? { of: picked, what } : null;
    other = partners[0]?.id ?? '';
    wish = '';
  }

  function submit(e: SubmitEvent) {
    e.preventDefault();
    const second = partners.find((each) => each.id === other);
    if (!one || !second) {
      return;
    }
    if (asking?.what === Asking.Compare) {
      compare(second, one);
    } else {
      onask(mixPrompt(prototype, one, second, wish));
    }
    asking = null;
  }

  const closeOnEscape = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), (asking = null));

  const focused = (field: HTMLElement) => field.focus();
</script>

<section class="prototype" aria-label={`Directions of ${prototype.title}`} data-testid="prototype-bar">
  <div class="row" role="group" aria-label="Directions">
    {#each directions as each (each.id)}
      <button type="button" class="chip" class:on={each.id === picked} aria-pressed={each.id === picked} title={each.idea} data-testid="direction-chip" data-direction={each.id} data-standing={each.standing} onclick={() => onpick(each.id)}>
        <span class="name">{each.name}</span><span class="standing">{STANDING_LABEL[each.standing]}</span>
      </button>
    {/each}
  </div>
  {#if one && asking?.of === one.id}
    <form class="row" data-testid="direction-form" onsubmit={submit} onkeydown={closeOnEscape}>
      <label>{asking.what === Asking.Mix ? 'Mix' : 'Compare'} {one.name} with
        <select data-testid="direction-other" bind:value={other} use:focused>
          {#each partners as each (each.id)}<option value={each.id}>{each.name}</option>{/each}
        </select>
      </label>
      {#if asking.what === Asking.Mix}<input type="text" aria-label="What to take from each" placeholder={`e.g. the header of ${one.name}`} data-testid="direction-mix-wish" bind:value={wish} />{/if}
      <button type="submit" class="go" data-testid="direction-form-go">{asking.what === Asking.Mix ? 'Write the request' : 'Compare'}</button>
      <button type="button" data-testid="direction-form-cancel" onclick={() => (asking = null)}>Cancel</button>
    </form>
  {:else if one && one.standing !== Standing.Now}
    <div class="row" role="group" aria-label={one.name}>
      {#if one.source.kind === SourceKind.Frame && one.standing === Standing.Ready}
        <button type="button" class="go" data-testid="direction-build" onclick={() => onask(buildPrompt(prototype, one))}>Ask to build it</button>
      {:else if one.standing === Standing.Ready}
        <button type="button" class="go" disabled={!bringable || working} data-testid="direction-bring" onclick={() => settle(onbring)}>{working ? 'Bringing in…' : 'Bring into the project'}</button>
      {/if}
      {#if undoable}<button type="button" class="go" disabled={working} data-testid="direction-undo" onclick={() => settle(onundo)}>{working ? 'Undoing…' : 'Undo'}</button>{/if}
      {#if MIXABLE.has(one.standing)}<button type="button" disabled={partners.length === 0} title={partners.length === 0 ? 'Needs another finished direction' : undefined} data-testid="direction-mix" onclick={() => start(Asking.Mix)}>Mix…</button>{/if}
      {#if one.standing === Standing.Ready && now}<button type="button" data-testid="direction-before-after" onclick={() => compare(now, one)}>Before and after</button>{/if}
      {#if MIXABLE.has(one.standing) && partners.length > 0}<button type="button" data-testid="direction-compare" onclick={() => start(Asking.Compare)}>Compare with…</button>{/if}
      {#if one.source.kind === SourceKind.Variant && one.standing === Standing.Ready && one.live}<button type="button" data-testid="direction-open" onclick={() => onopen(one.source.ref, one.proposal?.route ?? '/')}>Open in the editor</button>{/if}
      {#if !one.live && one.standing !== Standing.Gone && one.standing !== Standing.Discarded}<button type="button" data-testid="direction-load" onclick={() => onload(one.source.ref)}>Load it</button>{/if}
      {#if one.standing === Standing.Broken || clash}<button type="button" data-testid="direction-redraw" onclick={() => onask(redrawPrompt(prototype, one))}>Ask again</button>{/if}
    </div>
  {/if}
  {#if note}<p role="status" data-testid="direction-note">{note}</p>{/if}
</section>

<style>
  .prototype {
    position: absolute;
    top: 12px;
    left: 50%;
    z-index: 6;
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: max-content;
    max-width: calc(100% - 24px);
    padding: 4px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 10%, transparent), 0 4px 18px color-mix(in srgb, #000 20%, transparent);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    transform: translateX(-50%);
    pointer-events: auto;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
  }

  button {
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    white-space: nowrap;
    cursor: pointer;
  }

  button:hover:not(:disabled),
  .chip.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  button:focus-visible,
  select:focus-visible,
  input:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 1px;
  }

  button:disabled {
    opacity: 0.45;
    cursor: default;
  }

  button.go,
  button.go:hover:not(:disabled) {
    background: var(--ui-accent);
    color: #fff;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 260px;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .standing {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .chip[data-standing='broken'] .standing {
    color: var(--ui-danger, #d33);
  }

  .chip[data-standing='in-project'] .standing {
    color: var(--ui-accent);
  }

  label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding-left: 8px;
  }

  select,
  input {
    height: 28px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  input {
    flex: 1 1 200px;
    min-width: 0;
  }

  p {
    max-width: 560px;
    margin: 0;
    padding: 2px 10px 6px;
    color: var(--ui-text-2);
  }
</style>
