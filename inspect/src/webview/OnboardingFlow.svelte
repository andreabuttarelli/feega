<script lang="ts">
  import { mark } from '../../../packages/home-ui/src/mark';
  import { onMount, untrack } from 'svelte';
  import { AccountState, OnboardingOutcome, OnboardingStep } from '../messages';
  import AgentAvatar from './AgentAvatar.svelte';
  import { Badge } from './agent-badge';
  import { APPS } from './onboarding-colleagues';
  import { Ending, Pace, Phase, flipOf, scriptOf, type Facts, type Plan } from './onboarding-script';
  import type { ProjectReport } from './project-report';
  import { SIGNIN_BENEFITS, SKIP_LABEL } from './signin-providers';

  type Props = {
    account: { state: AccountState };
    facts: Facts;
    report: ProjectReport | null;
    plan?: Plan;
    provider: boolean;
    pace?: Pace;
    suspended?: boolean;
    target: () => HTMLElement | null;
    onsignin: () => void;
    oncancel: () => void;
    oncontinue: () => void;
    oninstall: () => void;
    onstep: (step: OnboardingStep) => void;
    ondone: (outcome: OnboardingOutcome) => void;
  };

  const STEP_OF: Record<Phase, OnboardingStep> = { [Phase.SignIn]: OnboardingStep.SignIn, [Phase.Chat]: OnboardingStep.Chat };
  const DESIGNER = 'designer';
  const DESIGNER_PROVIDER = 'claude';
  const AVATAR_PX = 28;
  const HURRY_MS = 8000;
  const CHARS_PER_TICK = 2;
  const TICK_MS = 18;
  const LINE_PAUSE_MS = 420;
  const FLY_MS = 520;
  const FLY_EASING = 'cubic-bezier(0.87, 0, 0.13, 1)';

  let { account, facts, report, plan = [], provider, pace = Pace.Typed, suspended = false, target, onsignin, oncancel, oncontinue, onsuggest, ondesign, oninstall, onstep, ondone }: Props = $props();

  const reduced = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let phase = $state(untrack(() => (account.state === AccountState.SignedIn ? Phase.Chat : Phase.SignIn)));
  let root = $state<HTMLDivElement | null>(null);
  let shown = $state(0);
  let typed = $state('');
  let hurried = $state(false);

  const script = $derived(scriptOf({ facts, report, provider, hurried, plan }));
  const currentId = $derived(script.lines[shown]?.id ?? null);
  const finished = $derived(shown >= script.lines.length);
  const waiting = $derived(account.state === AccountState.Waiting);

  $effect(() => {
    if (phase === Phase.SignIn && account.state === AccountState.SignedIn) {
      phase = Phase.Chat;
    }
  });

  $effect(() => onstep(STEP_OF[phase]));

  $effect(() => {
    if (phase !== Phase.Chat) {
      return;
    }
    const timer = setTimeout(() => (hurried = true), HURRY_MS);

    return () => clearTimeout(timer);
  });

  $effect(() => {
    if (phase !== Phase.Chat || currentId === null) {
      return;
    }
    if (pace === Pace.Instant || reduced()) {
      shown += 1;
      return;
    }
    const text = untrack(() => script.lines[shown].text);
    let at = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      at = Math.min(at + CHARS_PER_TICK, text.length);
      typed = text.slice(0, at);
      timer = setTimeout(at < text.length ? tick : settle, at < text.length ? TICK_MS : LINE_PAUSE_MS);
    };
    const settle = () => {
      typed = '';
      shown += 1;
    };
    timer = setTimeout(tick, LINE_PAUSE_MS);

    return () => clearTimeout(timer);
  });

  function skip() {
    if (phase === Phase.SignIn) {
      phase = Phase.Chat;
      return;
    }
    ondone(OnboardingOutcome.Skipped);
  }

  function key(e: KeyboardEvent) {
    if (e.key !== 'Escape' || suspended) {
      return;
    }
    e.stopPropagation();
    skip();
  }

  async function flyThen(next: () => void) {
    const to = target();
    if (!root || !to || reduced() || typeof root.animate !== 'function') {
      next();
      return;
    }
    const move = flipOf(root.getBoundingClientRect(), to.getBoundingClientRect());
    const flight = root.animate(
      [{ transform: 'none', opacity: 1 }, { transform: `translate(${move.x}px, ${move.y}px) scale(${move.scaleX}, ${move.scaleY})`, opacity: 0 }],
      { duration: FLY_MS, easing: FLY_EASING, fill: 'forwards' }
    );
    await flight.finished.catch(() => undefined);
    next();
  }

  function proceed() {
    void flyThen(() => {
      oncontinue();
      ondone(OnboardingOutcome.Finished);
    });
  }

  onMount(() => root?.querySelector<HTMLElement>('[data-primary]')?.focus());
</script>

{#snippet logo(app: keyof typeof APPS)}
  <span class="app" data-testid={`onboarding-app-${app}`}>{#if APPS[app].path}<svg viewBox="0 0 24 24" width="14" height="14" fill={APPS[app].fill} aria-hidden="true"><path d={APPS[app].path} /></svg>{/if}{APPS[app].label}</span>
{/snippet}

<svelte:window onkeydown={key} />

<div class="screen" role="alertdialog" aria-modal="true" aria-labelledby="onb-title" tabindex="-1" data-testid="onboarding" bind:this={root}>
  {#if phase === Phase.SignIn}
    <div class="center sign-in">
      <h1 id="onb-title" class="brand">{@html mark(30)}<span>feega</span></h1>
      <p class="sub">Your design team that works<br />right in your codebase</p>
      <button type="button" class="primary pill" data-primary data-testid="onboarding-sign-in" disabled={waiting} onclick={onsignin}>{waiting ? 'Waiting for the browser…' : 'Sign in →'}</button>
      <p class="benefits">{SIGNIN_BENEFITS}</p>
      {#if waiting}<button type="button" class="ghost" data-testid="onboarding-cancel" onclick={oncancel}>cancel</button>{/if}
      {#if account.state === AccountState.Cancelled}<p class="hint">Sign-in cancelled or timed out.</p>{/if}
    </div>
    <button type="button" class="skip-now" data-testid="onboarding-close" onclick={skip}>{SKIP_LABEL}</button>
  {:else}
    <button type="button" class="skip" data-testid="onboarding-close" onclick={skip}>Skip</button>
    <div class="center chat" data-testid="onboarding-chat">
      <h1 id="onb-title" class="sr">Chat with Designer</h1>
      <div class="messages" aria-live="polite">
        {#each script.lines.slice(0, shown) as line (line.id)}
          <div class="message">
            <AgentAvatar seed={line.avatar ?? DESIGNER} provider={DESIGNER_PROVIDER} label={DESIGNER_PROVIDER} size={AVATAR_PX} badge={Badge.Hidden} />
            <div class="bubble" data-testid="onboarding-message">
              <p>{#if line.parts}{#each line.parts as part, at (at)}{#if typeof part === 'string'}{part}{:else}{@render logo(part.app)}{/if}{/each}{:else}{line.text}{/if}{#if line.progress} <span class="progress" data-testid="onboarding-progress">{line.progress}</span>{/if}</p>
              {#if line.items}
                <ul>{#each line.items as item, at (at)}<li>{item}</li>{/each}</ul>
              {/if}
            </div>
          </div>
        {/each}
        {#if currentId !== null && typed}
          <div class="message">
            <AgentAvatar seed={script.lines[shown].avatar ?? DESIGNER} provider={DESIGNER_PROVIDER} label={DESIGNER_PROVIDER} size={AVATAR_PX} badge={Badge.Hidden} />
            <div class="bubble typing" data-testid="onboarding-typing"><p>{typed}</p></div>
          </div>
        {/if}
      </div>

      {#if finished && script.ending !== Ending.Scanning}
        <div class="actions">
          {#if script.ending === Ending.NoProvider}
            <button type="button" class="primary" data-testid="onboarding-install" onclick={oninstall}>Install a coding agent</button>
          {/if}
          <button type="button" class="primary" data-primary data-testid="onboarding-continue" onclick={proceed}>Continue</button>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .screen {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--ui-space-2);
    background: #000;
    color: var(--ui-text);
    outline: none;
  }

  .sign-in {
    gap: 0;
  }

  .sign-in h1 {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-size: 32px;
    font-weight: 500;
    letter-spacing: -0.04em;
  }

  .sign-in .sub {
    margin-top: 20px;
    font-size: 17px;
    line-height: 1.5;
    color: var(--ui-text-2);
  }

  .sign-in .pill {
    margin-top: 40px;
    min-width: 0;
    height: 40px;
    padding: 0 22px;
    border-radius: 999px;
    background: #fff;
    color: #000;
  }

  .sign-in .pill:focus {
    outline: none;
  }

  .sign-in .pill:focus-visible {
    outline: 1px solid rgb(255 255 255 / 40%);
    outline-offset: 4px;
  }

  .sign-in h1 {
    color: #fff;
  }

  .sign-in .benefits {
    margin-top: 14px;
    font-size: 13px;
    color: var(--ui-text-3);
  }

  .sign-in .ghost,
  .sign-in .hint {
    margin-top: 16px;
  }

  .skip-now {
    position: absolute;
    bottom: 28px;
    left: 50%;
    transform: translateX(-50%);
    padding: 4px 8px;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 15px;
    cursor: pointer;
  }

  .skip-now:hover {
    color: var(--ui-text);
  }

  .skip {
    position: absolute;
    top: 12px;
    right: 14px;
    padding: 2px 4px;
    border: 0;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-size: 11px;
    cursor: pointer;
  }

  .skip:hover {
    color: var(--ui-text);
  }

  .center {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    width: min(560px, 100%);
    max-height: 100%;
    text-align: center;
  }

  h1 {
    margin: 0;
    font-size: 32px;
    font-weight: 600;
    letter-spacing: -0.05em;
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .sub,
  .hint {
    margin: 0;
    color: var(--ui-text-2);
  }

  .primary {
    min-width: 200px;
    height: 38px;
    padding: 0 20px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-text);
    color: var(--ui-panel);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  .primary:hover:not(:disabled) {
    filter: brightness(1.12);
  }

  .primary:disabled {
    opacity: 0.7;
    cursor: default;
  }

  .ghost {
    border: 0;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    cursor: pointer;
  }

  .chat {
    align-items: stretch;
    text-align: left;
  }

  .messages {
    display: flex;
    flex-direction: column;
    gap: 14px;
    overflow-y: auto;
  }

  .message {
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }

  .bubble {
    padding: 8px 12px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-input);
  }

  .bubble p {
    margin: 0;
  }

  .bubble ul {
    margin: 6px 0 0;
    padding-left: 18px;
    color: var(--ui-text-2);
  }

  .app {
    display: inline-flex;
    align-items: baseline;
    gap: 4px;
    white-space: nowrap;
  }

  .app svg {
    align-self: center;
    flex: none;
  }

  .progress {
    margin-left: 4px;
    color: var(--ui-text-3);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }

  .actions {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    margin-top: 8px;
  }

</style>
