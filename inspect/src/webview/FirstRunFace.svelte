<script lang="ts">
  import PixelFeego from './PixelFeego.svelte';
  import type { FaceProps } from './chat-registry.svelte';
  import { Decide, OPENS_BY_WANT, Step, SKIP_WORD, Want, finishFirstRun, findingsOf, firstRun, knownHow, newAppRequest, ownViewRequest, rememberHow } from './first-run.svelte';

  let { def }: FaceProps = $props();

  const ctx = $derived(firstRun.context);
  const wants = $derived(Object.values(Want).filter((one) => one !== Want.NewApp || ctx?.newProjectOn));
  const findings = $derived(findingsOf(ctx?.findings ?? []));
  const examples = $derived(ctx?.examples ?? []);

  let step = $state<Step>(Step.Ask);
  let text = $state('');
  let what = $state('');

  function leave(want: Want | null) {
    if (!ctx) {
      return;
    }
    finishFirstRun(ctx.project);
    want && ctx.open(OPENS_BY_WANT[want]);
    ctx.leave();
  }

  function choose(want: Want) {
    step = { [Want.NewApp]: Step.AppWhat, [Want.ThisProject]: Step.Findings, [Want.Mine]: Step.Mine }[want];
  }

  function sendWhat() {
    what = text.trim();
    text = '';
    const how = knownHow();
    if (!what || !how) {
      step = Step.AppHow;
      return;
    }
    decide(how);
  }

  function decide(how: Decide) {
    rememberHow(how);
    ctx?.ask(newAppRequest(what, how));
    leave(Want.NewApp);
  }

  function sendMine() {
    const wish = text.trim();
    wish && ctx?.ask(ownViewRequest(wish));
    leave(Want.Mine);
  }

  function pickExample(example: string) {
    text = example;
  }

  const skipped = (value: string) => value.trim().toLowerCase() === SKIP_WORD;
</script>

<div class="face" data-testid="face-first-run" aria-label="First run with {def.name}">
  <div class="feego"><PixelFeego width={300} /></div>

  {#if step === Step.Ask}
    <h2>what do you want to do?</h2>
    <div class="choices">
      {#each wants as want (want)}
        <button type="button" data-testid="first-run-want" onclick={() => choose(want)}>{want}</button>
      {/each}
    </div>
  {:else if step === Step.AppWhat}
    <h2>what is it?</h2>
    <p>In your words.</p>
    <form onsubmit={(event) => (event.preventDefault(), skipped(text) ? leave(null) : sendWhat())}>
      <input bind:value={text} placeholder="a place where..." aria-label="What the app is" data-testid="first-run-input" />
      <button type="submit" class="go" aria-label="Next">next</button>
    </form>
  {:else if step === Step.AppHow}
    <h2>how do you want to decide?</h2>
    <div class="choices">
      {#each Object.values(Decide) as how (how)}
        <button type="button" data-testid="first-run-how" onclick={() => decide(how)}>{how}</button>
      {/each}
    </div>
  {:else if step === Step.Findings}
    {#if findings.length}
      <h2>I read your pages.</h2>
      <div class="choices">
        {#each findings as line (line)}
          <button type="button" data-testid="first-run-finding" onclick={() => (ctx?.ask(line), leave(Want.ThisProject))}>{line}</button>
        {/each}
      </div>
    {:else}
      <h2>nothing to fix yet.</h2>
      <p>Tell me what to change.</p>
    {/if}
    <button type="button" class="quiet" data-testid="first-run-on" onclick={() => leave(Want.ThisProject)}>go on</button>
  {:else}
    <h2>what do you want to see every day?</h2>
    {#if examples.length}
      <div class="choices">
        {#each examples as example (example)}
          <button type="button" data-testid="first-run-example" onclick={() => pickExample(example)}>{example}</button>
        {/each}
      </div>
    {/if}
    <form onsubmit={(event) => (event.preventDefault(), skipped(text) ? leave(null) : sendMine())}>
      <input bind:value={text} placeholder="in your words" aria-label="What you want to see" data-testid="first-run-input" />
      <button type="submit" class="go">ok</button>
    </form>
  {/if}

  <button type="button" class="skip" data-testid="first-run-skip" onclick={() => leave(null)}>skip</button>
</div>

<style>
  .face {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    min-height: 0;
    padding: 24px;
    text-align: center;
    overflow: auto;
  }

  h2 {
    margin: 0;
    font-size: 38px;
    font-weight: 500;
    letter-spacing: -0.045em;
    line-height: 1;
  }

  p {
    margin: 0;
    color: var(--ui-text-3);
  }

  .choices {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 8px;
  }

  button {
    padding: 12px 20px;
    border: 0;
    border-radius: 24px;
    background: #1c1c1c;
    color: var(--ui-text);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  button:hover {
    background: #272727;
  }

  form {
    display: flex;
    gap: 8px;
    align-items: center;
    width: 100%;
    max-width: 420px;
    padding: 6px;
    border-radius: 30px;
    background: #1f1f1f;
  }

  input {
    flex: 1;
    min-width: 0;
    height: 42px;
    padding: 0 12px;
    border: 0;
    outline: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
  }

  .go {
    background: #ff5100;
    color: #fff;
  }

  .quiet,
  .skip {
    background: none;
    color: var(--ui-text-3);
  }
</style>
