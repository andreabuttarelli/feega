<script lang="ts">
  import type { Kind } from '@feega/live-edit/import-kinds';
  import { app as inApp } from './app-mode';
  import type { ConnectAction } from '../host/ai/transcript';
  import type { SetupAsk } from '../host/welcome-host';
  import { FIRST_QUESTION, GOALS, Goal, Phase, Stage, firstTry, foundLine, WHAT_YOU_CAN_DO, WITHOUT_AN_APP, goalsFor, helloOf, madeLines, stepsFor, surpriseFor, unfinishedLine, type Facts, type StepId, type Welcome } from '../welcome/welcome';
  import { planLine, setupRefusal } from '../welcome/setup-guard';
  import ConnectCard from './ConnectCard.svelte';
  import { pagesShown } from './app-state.svelte';
  import { BUILD_WITH_THEM, Lead, ORIGINS, ORIGIN_QUESTION, Origin, Resume, arrivedLine } from '../welcome/origin';
  import WelcomeChoices from './WelcomeChoices.svelte';
  import WelcomeOrigins from './WelcomeOrigins.svelte';
  import { Cta, LINKS, cardOf } from './connect-card';
  import { connectors, openConnectors } from './connectors.svelte';
  import { SIGNIN_OFFER, SKIP_LABEL } from './signin-providers';

  type Props = {
    welcome: Welcome;
    name: string;
    facts: Facts | null;
    agent: { id: string; label: string } | null;
    signedIn: boolean;
    working: boolean;
    onstart: (ask: SetupAsk) => void;
    onlater: (ask: SetupAsk) => void;
    onfinish: () => void;
    onclose: () => void;
    ontry: (goal: Goal, made: string | undefined) => void;
    asks: string[];
    onask: (text: string) => void;
    onconnect: (app: ConnectAction) => void;
    onagent: () => void;
    onsignin: () => void;
    onfigma: () => void;
    arrived: Kind[] | null;
  };

  const LOOKING = "I'm looking at your project.";

  let { welcome, name, facts, agent, signedIn, working, onstart, onlater, onfinish, onclose, ontry, asks, onask, onconnect, onagent, onsignin, onfigma, arrived }: Props = $props();

  let stage = $state(Stage.Goals);
  let picked = $state<Goal[]>([]);
  let wish = $state('');
  let refused = $state<StepId[]>([]);
  let watched = $state(false);
  let signInOffered = $state(true);
  let asked = $state(false);
  let resume = $state<Resume>(Resume.Continue);

  const refusal = $derived(agent ? setupRefusal(agent.id, agent.label) : null);
  const lines = $derived(madeLines(welcome.made));
  const next = $derived(firstTry(welcome.goals, welcome.made));
  const goals = $derived(facts ? goalsFor(facts) : []);
  const steps = $derived(facts ? stepsFor(picked, facts, wish) : []);
  const kept = $derived(steps.filter(({ id }) => !refused.includes(id)));
  const missing = $derived(unfinishedLine(welcome.missing));
  const ask = $derived<SetupAsk | null>(facts && { goals: $state.snapshot(picked), steps: $state.snapshot(kept), facts, wish });
  const wishMissing = $derived(picked.includes(Goal.View) && wish.trim() === '');

  $effect(() => {
    if (welcome.phase === Phase.Working) {
      watched = true;
    }
  });

  function shownFromTop(node: HTMLElement) {
    const frame = requestAnimationFrame(() => node.scrollIntoView({ block: 'start' }));

    return { destroy: () => cancelAnimationFrame(frame) };
  }

  const without = <T,>(list: T[], one: T): T[] => list.filter((each) => each !== one);

  function toggle(goal: Goal) {
    picked = picked.includes(goal) ? without(picked, goal) : [...picked, goal];
  }

  function keep(id: StepId) {
    refused = refused.includes(id) ? without(refused, id) : [...refused, id];
  }

  function askOrigin(then: Resume) {
    if (!welcome.askOrigin || asked) {
      RESUMES[then]();
      return;
    }
    resume = then;
    stage = Stage.Origin;
  }

  function answer(origin: Origin) {
    asked = true;
    LEADS[ORIGINS[origin].lead]();
  }

  const LEADS: Record<Lead, () => void> = { [Lead.Import]: () => onfigma(), [Lead.Go]: () => RESUMES[resume]() };

  const RESUMES: Record<Resume, () => void> = { [Resume.Continue]: proceedNow, [Resume.Surprise]: surpriseNow };

  function byHand(goal: Goal | undefined) {
    goal && ontry(goal, undefined);
    onclose();
  }

  function proceedNow() {
    if (welcome.note) {
      byHand(picked[0]);
      return;
    }
    if (steps.length > 0) {
      stage = Stage.Consent;
      return;
    }
    start();
  }

  function surpriseNow() {
    if (!facts) {
      return;
    }
    const { goals: chosen, steps: made, why } = surpriseFor(facts);
    if (welcome.note) {
      byHand(chosen[0]);
      return;
    }
    if (!agent || refusal) {
      picked = chosen;
      stage = Stage.Consent;
      return;
    }
    watched = true;
    onstart({ goals: chosen, steps: made, facts: $state.snapshot(facts), wish: '', why });
  }

  function start() {
    watched = true;
    ask && onstart(ask);
  }

  function skip() {
    ask ? onlater(ask) : onclose();
  }
</script>

{#snippet offers()}
  {#each welcome.apps as app (app.toolkit)}
    {@const card = cardOf(app, connectors.view)}
    <p class="why">{app.why}.</p>
    <ConnectCard {card} onact={() => (LINKS[card.link].act === Cta.Manage ? openConnectors() : onconnect({ label: app.label, toolkit: app.toolkit }))} ondetails={openConnectors} />
  {/each}
{/snippet}

{#if welcome.phase === Phase.New}
  <section class="welcome" data-testid="welcome" data-stage={stage} aria-label="Start with {name}">
    {#if stage === Stage.Goals}
      <p>{helloOf(name)}</p>
      <p data-testid="welcome-found">{facts ? foundLine(facts) : LOOKING}</p>
      <p>{pagesShown() ? WHAT_YOU_CAN_DO : WITHOUT_AN_APP}</p>
      {#if welcome.note}
        <p class="detail" data-testid="welcome-note">{welcome.note.line}</p>
        {#if welcome.note.buyUrl && inApp}
          <button type="button" class="link" data-testid="welcome-buy" onclick={inApp.purchase}>See plans</button>
        {:else if welcome.note.buyUrl}
          <a class="link" data-testid="welcome-buy" href={welcome.note.buyUrl} target="_blank" rel="noreferrer">See plans</a>
        {/if}
      {/if}
      <p class="question">{FIRST_QUESTION}</p>
      <WelcomeChoices {goals} {picked} onsurprise={() => askOrigin(Resume.Surprise)} ontoggle={toggle} />
      {#if picked.includes(Goal.View)}
        <input class="wish" type="text" placeholder="What should it show?" aria-label="What should it show?" data-testid="welcome-wish" bind:value={wish} />
      {/if}
      <div class="choices">
        <p class="hint">Pick one or more, or write to me below.</p>
        <button type="button" data-testid="welcome-skip" onclick={skip}>Not now</button>
        <button type="button" class="allow" data-testid="welcome-next" disabled={picked.length === 0 || wishMissing} onclick={() => askOrigin(Resume.Continue)}>Continue</button>
      </div>
    {:else if stage === Stage.Origin}
      {#if arrived === null}
        <p class="question" data-testid="welcome-origin-question">{ORIGIN_QUESTION}</p>
        <WelcomeOrigins onpick={answer} />
        <div class="choices">
          <button type="button" data-testid="welcome-origin-skip" onclick={() => answer(Origin.Code)}>Skip</button>
        </div>
      {:else}
        <p data-testid="welcome-arrived">{arrivedLine(arrived)}</p>
        <div class="choices">
          <button type="button" data-testid="welcome-origin-skip" onclick={() => answer(Origin.Code)}>Not now</button>
          <button type="button" class="allow" data-testid="welcome-build" onclick={RESUMES[resume]}>{BUILD_WITH_THEM}</button>
        </div>
      {/if}
    {:else}
      <p class="question">Shall I set it up?</p>
      <ul class="steps">
        {#each steps as step (step.id)}
          <li>
            <label data-testid="welcome-step-{step.id}">
              <input type="checkbox" checked={!refused.includes(step.id)} onchange={() => keep(step.id)} />
              <span class="label">{step.label}</span>
              <span class="detail">Writes in <code>{step.folder}</code></span>
            </label>
          </li>
        {/each}
      </ul>
      {#if welcome.apps.length > 0}
        <p class="detail">Optional. I can also work with these, only if you connect them.</p>
        {@render offers()}
      {/if}
      {#if !refusal}
        <p class="detail">I write only there. The code of your app stays as it is.{agent ? ` ${planLine(agent.id, agent.label)}` : ''}</p>
      {/if}
      {#if refusal}
        <p data-testid="welcome-refusal">{refusal}</p>
      {:else if !agent}
        <p data-testid="welcome-no-agent">I need a coding agent on this computer for this, and it is Claude Code. You can keep editing by hand without one.</p>
      {/if}
      <div class="choices">
        <button type="button" data-testid="welcome-back" onclick={() => (stage = Stage.Goals)}>Back</button>
        <button type="button" data-testid="welcome-later" onclick={skip}>Later</button>
        {#if agent && !refusal}
          <button type="button" class="allow" data-testid="welcome-go" disabled={kept.length === 0 && picked.length === 0} onclick={start}>Set it up</button>
        {:else}
          <button type="button" class="allow" data-testid="welcome-agent" onclick={onagent}>Get an agent</button>
        {/if}
      </div>
    {/if}
  </section>
{:else if !working && watched && (welcome.phase === Phase.Ready || welcome.phase === Phase.Partial)}
  <section class="welcome" data-testid="welcome-end" aria-label="Your turn" use:shownFromTop>
    {#if lines.length > 0}
      <ul class="made" data-testid="welcome-made">
        {#each lines as line (line.label)}
          <li>
            <span class="detail">{line.label}</span>
            {#each line.links as link (link.id)}<button type="button" class="link" onclick={() => ontry(link.goal, link.id)}>{link.name}</button>{/each}
          </li>
        {/each}
      </ul>
    {/if}
    {#if next}
      {@const { tryText, tryLabel } = GOALS[next.goal]}
      <div class="try" data-testid="welcome-try-{next.goal}">
        <p class="question">Try this</p>
        <p>{tryText}</p>
        <button type="button" onclick={() => ontry(next.goal, next.id)}>{tryLabel}</button>
        {#if next.goal === Goal.Boards}{#each asks as text (text)}<button type="button" data-testid="welcome-ask" onclick={() => onask(text)}>{text}</button>{/each}{/if}
      </div>
    {/if}
    {#if welcome.apps.length > 0 && !welcome.error}
      <p class="question">Apps I could use with you</p>
      {@render offers()}
    {/if}
    {#if !signedIn && signInOffered && !welcome.error}
      <div class="try" data-testid="welcome-sign-in">
        <p>{SIGNIN_OFFER}</p>
        <div class="choices">
          <button type="button" onclick={() => (signInOffered = false)}>{SKIP_LABEL}</button>
          <button type="button" onclick={onsignin}>Sign in</button>
        </div>
      </div>
    {/if}
    {#if missing && !welcome.error}<p data-testid="welcome-missing">{missing}</p>{/if}
    <div class="choices">
      <button type="button" data-testid="welcome-close" onclick={onclose}>Done</button>
      {#if missing}<button type="button" class="allow" data-testid="welcome-finish" onclick={onfinish}>{welcome.error ? 'Try again' : 'Finish'}</button>{/if}
    </div>
  </section>
{:else if !working && !watched && welcome.phase === Phase.Partial && missing}
  <section class="welcome line" data-testid="welcome-unfinished" aria-label="Unfinished setup">
    <p>{missing}</p>
    <div class="choices">
      <button type="button" data-testid="welcome-dismiss" onclick={onclose}>No thanks</button>
      <button type="button" class="allow" data-testid="welcome-finish" onclick={onfinish}>Finish</button>
    </div>
  </section>
{/if}

<style>
  .welcome {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    line-height: 1.5;
    scroll-margin-top: calc(var(--rail-top, 40px) + var(--header-fade, 8px));
  }

  p {
    margin: 0;
  }

  .question {
    font-weight: 600;
  }

  .steps {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .steps label {
    display: grid;
    gap: 2px;
    width: 100%;
    box-sizing: border-box;
    padding: 8px 12px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-md);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .steps label {
    grid-template-columns: auto 1fr;
    column-gap: 8px;
  }

  .steps label .detail {
    grid-column: 2;
  }

  .steps label:hover {
    background: var(--ui-input-hover);
  }

  .steps input {
    margin: 3px 0 0;
    accent-color: var(--ui-accent);
  }

  .label {
    font-weight: 500;
  }

  .detail,
  .hint,
  .why {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  code {
    font-family: var(--ui-mono, ui-monospace, monospace);
    overflow-wrap: anywhere;
  }

  .wish {
    height: 32px;
    padding: 0 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .made {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .made li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 10px;
  }

  .made .detail {
    min-width: 40px;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-accent-text, var(--ui-accent));
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .link:hover {
    text-decoration: underline;
  }

  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    justify-content: flex-end;
  }

  .choices .hint {
    flex-basis: 100%;
  }

  .choices button,
  .try > button {
    height: var(--ui-hit);
    padding: 0 12px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .choices button:hover,
  .try > button:hover {
    background: var(--ui-input-hover);
  }

  .choices button.allow {
    border-color: transparent;
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .choices button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .try {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    padding: 10px 12px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
  }

  .try .choices {
    align-self: flex-end;
  }
</style>
