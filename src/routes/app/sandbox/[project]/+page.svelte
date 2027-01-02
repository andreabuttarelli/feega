<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { newest } from '$lib/cloud/client/newest';
  import type { AppReport } from '$lib/cloud/client/sandbox-failure';
  import { BarAction, savedViewOf } from '$lib/cloud/client/saved-view';
  import { leaveOnPageHide } from '$lib/cloud/leave-beacon';
  import type { SavedSummary } from '$lib/cloud/saved-summary';
  import BootStatus from '$lib/cloud/ui/BootStatus.svelte';
  import LimitScreen from '$lib/cloud/ui/LimitScreen.svelte';
  import KeysChip from '$lib/cloud/ui/KeysChip.svelte';
  import KeysDialog from '$lib/cloud/ui/KeysDialog.svelte';
  import { Alert, keysAlertOf, type KeysAlert } from '$lib/cloud/client/keys-alert';
  import { envPathOf } from '$lib/projects/paths';
  import { NONE_SPENT, RETRY_WAIT_MS, Step, failureOf, nextStepOf, opensOnArrival, reopensAfterStop, spend, startsByItself, staysAsleep } from '$lib/cloud/client/sandbox-open';
  import { stepsOfState } from '$lib/cloud/client/opening-steps';
  import type { Step as OpeningStep } from '../../../../../packages/opening-progress/src';
  import { Action, Ask, Phase, backoffMs, bootOf, branchOf, capNoticeOf, creditsNoticeOf, enterEditor, noticeOf, pollMsOf, problemOf, viewOf, type Reply, type View } from '$lib/cloud/client/sandbox-view';

  let { data } = $props();

  type Status = { state: string | null; sid: string | null; warnInMs: number | null; creditsOutUntilMs?: number | null; capStopsAtMs?: number | null; stoppedByCap?: boolean; saved?: SavedSummary | null; failedStage?: string | null; failedReason?: string | null; app?: AppReport; opening?: { steps: OpeningStep[] } };

  const TICK_MS = 1000;
  const STATUS_GIVE_UP_MS = 10_000;
  const RUNNING = 'running';
  const JOINED = 'joined';
  const post = (path: string, project: string = data.project, extra: Record<string, unknown> = {}) => fetch(`/api/cloud/sandbox/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project, ...extra }) });

  async function replyOf(response: Response): Promise<Reply> {
    const body = await response.json().catch(() => ({}));

    return { status: response.status, body: body && typeof body === 'object' ? body : {} };
  }

  let status = $state<Status>({ state: null, sid: null, warnInMs: null });
  let problem = $state<View | null>(null);
  let opening = $state(false);
  let notice = $state<string | null>(null);
  let failures = $state(0);
  let retryAt = $state(0);
  let now = $state(Date.now());
  let settled = $state(false);
  let tryingAgain = $state(false);
  let spent = $state(NONE_SPENT);
  let startedHere = $state(false);
  let reopens = $state(0);
  let phaseSince = $state(Date.now());
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const waitsToReopen = $derived(settled && !opening && !problem && staysAsleep({ state: status.state, member: data.member, reopens }));
  const gaveUp = $derived(settled && !waitsToReopen && startsByItself({ state: status.state, member: data.member }));

  const view = $derived(problem && !opening ? problem : viewOf({ state: status.state, warnInMs: status.warnInMs, member: data.member, opening, settled, tryingAgain: tryingAgain || waitsToReopen, gaveUp, phaseMs: now - phaseSince, failure: { stage: status.failedStage ?? null, reason: status.failedReason ?? null }, app: status.app ?? null, sid: status.sid }));
  const savedView = $derived(savedViewOf(status.saved ?? null, { nowMs: now, member: data.member }));
  const BAR_PATHS: Record<BarAction, string> = { [BarAction.Connect]: `/api/cloud/github?next=${encodeURIComponent(location.pathname)}`, [BarAction.Allow]: status.saved?.allowUrl ?? 'https://github.com/settings/installations', [BarAction.Retry]: '', [BarAction.Download]: '', [BarAction.Meant]: '' };

  async function barClick(action: BarAction) {
    if (action === BarAction.Download) {
      const reply = await (await post('copy')).json().catch(() => null);
      if (reply?.url) {
        location.assign(reply.url);
      }
      return;
    }
    if (action === BarAction.Allow) {
      await post('asked').catch(() => null);
    }
    if (action === BarAction.Retry || action === BarAction.Meant) {
      await post('save', data.project, { [action]: true });
      await poll();
      return;
    }

    location.assign(BAR_PATHS[action]);
  }
  const waitMs = $derived(Math.max(0, retryAt - now));
  const boot = $derived(bootOf(view, waitMs));
  const capNotice = $derived(capNoticeOf({ state: status.state, capStopsAtMs: status.capStopsAtMs ?? null, stoppedByCap: status.stoppedByCap ?? false, nowMs: now }));
  const creditsNotice = $derived(creditsNoticeOf({ state: status.state, creditsOutUntilMs: status.creditsOutUntilMs ?? null, nowMs: now, savedBranch: branchOf(status.saved?.linkUrl) }));
  const toast = $derived(view.phase === Phase.Warning ? view : null);

  const RESTART_LIMIT_MS = 120_000;
  const ASKED_KEY = `feega-keys-asked:${data.project}`;
  const rememberedNames = (): string[] => {
    try {
      return JSON.parse(localStorage.getItem(ASKED_KEY) ?? '[]');
    } catch {
      return [];
    }
  };
  let asked = $state<string[]>(rememberedNames());
  let later = $state(false);
  let opened = $state(false);
  let restarting = $state(false);
  let sidBeforeSave = $state<string | null>(null);
  let teamAsked = $state(false);
  let lastAlert = $state<KeysAlert | null>(null);

  const keysApp = $derived(status.app ? { state: status.app.state, reason: status.app.reason, env: status.app.env ?? [], named: status.app.named ?? [], output: status.app.output ?? '', answer: status.app.answer ?? null } : null);
  const keysAlert = $derived(view.phase === Phase.Ready || view.phase === Phase.NoApp ? keysAlertOf({ app: keysApp, canAct: data.canManage, asked }) : null);

  const dialogAlert = $derived(keysAlert ?? lastAlert);
  const stopsTheSite = $derived(Boolean(keysAlert) && keysAlert?.kind !== Alert.Notice);
  const dialogOpen = $derived(Boolean(dialogAlert) && (restarting || opened || (stopsTheSite && !later)));
  const starting = $derived(restarting || status.app?.state === 'starting');

  $effect(() => {
    if (keysAlert) {
      lastAlert = keysAlert;
    }
  });

  $effect(() => {
    if (restarting && status.app?.state === 'up' && status.sid !== sidBeforeSave) {
      untrack(() => (restarting = false));
    }
  });

  function closeDialog() {
    opened = false;
    later = true;
    asked = [...new Set([...asked, ...(keysAlert?.names ?? [])])];
    try {
      localStorage.setItem(ASKED_KEY, JSON.stringify(asked));
    } catch {
      /* the choice only lasts for this visit */
    }
    if (stopsTheSite && status.sid) {
      location.assign(`/s/${status.sid}`);
    }
  }

  async function askTeammate() {
    await navigator.clipboard?.writeText(`${location.origin}${envPathOf(data.project)}`).catch(() => undefined);
    teamAsked = true;
  }

  async function keysSaved() {
    later = false;
    opened = false;
    restarting = true;
    sidBeforeSave = status.sid;
    status = { ...status, app: { state: 'starting', reason: null } };
    setTimeout(() => (restarting = false), RESTART_LIMIT_MS);
    await poll();
  }
  const ENTER_AGAIN_MS = 30_000;
  let entered = { href: '', atMs: 0 };

  function enter(href: string) {
    if (entered.href === href && Date.now() - entered.atMs < ENTER_AGAIN_MS) {
      return;
    }

    entered = { href, atMs: Date.now() };
    location.replace(`${href}${location.hash}`);
  }

  const EDITOR_LOADER = 'opening the editor';
  const SERVER_STAGES: ReadonlySet<string | null> = new Set(['creating', 'installing', 'starting']);

  const usable = $derived(view.phase === Phase.Ready);
  const openingView = $derived({
    steps: status.opening?.steps ?? stepsOfState({ state: status.state, appState: status.app?.state ?? null, usable, sinceMs: phaseSince }),
    usable,
    leaveSafe: SERVER_STAGES.has(status.state) || status.app?.state === 'starting',
    memoryKey: `feega-opening:${data.project}`
  });

  const phaseKey = $derived(`${status.state}:${status.app?.state ?? ''}:${opening}`);

  $effect(() => {
    void phaseKey;
    untrack(() => (phaseSince = Date.now()));
  });

  $effect(() => {
    const next = nextStepOf({ view, member: data.member, retries: spent[failureOf({ problem, opening })], startedHere });
    untrack(() => {
      if (next.step !== Step.Retry || retryTimer) {
        return;
      }

      tryingAgain = true;
      retryTimer = setTimeout(retryNow, next.waitMs);
    });
  });

  $effect(() => {
    if (status.state === RUNNING && settled) {
      untrack(() => ((startedHere = false), (spent = NONE_SPENT), (reopens = 0)));
    }
  });

  $effect(() => {
    if (!waitsToReopen) {
      return;
    }

    const timer = setTimeout(() => ((reopens += 1), void open()), RETRY_WAIT_MS);

    return () => clearTimeout(timer);
  });

  let staysForProblem = $state(typeof location !== 'undefined' && new URLSearchParams(location.search).get('problem') === '1');
  let previousState: string | null = null;

  $effect(() => {
    const now = status.state;
    untrack(() => {
      if (reopensAfterStop({ was: previousState, now, member: data.member })) {
        void open();
      }
      if (previousState && previousState !== RUNNING && now === RUNNING) {
        staysForProblem = false;
      }
      previousState = now;
    });
  });

  async function retryNow() {
    retryTimer = null;
    spent = spend(spent, failureOf({ problem, opening }));
    await open();
    tryingAgain = false;
  }

  $effect(() => {
    if (dialogOpen || staysForProblem) {
      return;
    }
    if (data.member && status.sid && status.state && SERVER_STAGES.has(status.state)) {
      enter(`/s/${status.sid}`);
      return;
    }
    enterEditor({ view, sid: status.sid, replace: enter });
  });

  type Answer = { status: Status } | { refusal: Reply } | null;

  async function askStatus(): Promise<Answer> {
    const response = await fetch(`/api/cloud/sandbox/status?project=${data.project}`, { signal: AbortSignal.timeout(STATUS_GIVE_UP_MS) }).catch(() => null);
    if (!response) {
      return null;
    }
    if (!response.ok) {
      return { refusal: await replyOf(response) };
    }

    const heard = await response.json().catch(() => null);

    return heard && { status: heard };
  }

  function hearStatus(answer: Answer) {
    if (!answer) {
      return;
    }
    if ('status' in answer) {
      status = answer.status;
      return;
    }

    const found = problemOf(answer.refusal, data.project, data.name);
    if (found && found.action !== Action.Retry) {
      problem = found;
    }
  }

  const answers = newest<Answer>(hearStatus);
  const poll = () => answers.take(askStatus);

  async function open() {
    startedHere = true;
    opening = true;
    problem = null;
    const response = await post('open').catch(() => null);
    const reply = response ? await replyOf(response) : null;
    const found = problemOf(reply, data.project, data.name);
    answers.outdate();
    problem = found;
    if (found?.action === Action.Retry) {
      retryAt = Date.now() + backoffMs(failures);
      failures += 1;
    }
    if (!found && reply) {
      failures = 0;
      notice = noticeOf(reply.body, data.name) ?? notice;
      const { outcome, state, sid } = reply.body as { outcome?: string; state?: string | null; sid?: string | null };
      if (outcome === JOINED && sid) {
        enter(`/s/${sid}`);
        return;
      }
      status = { ...status, state: state ?? status.state, sid: sid ?? status.sid };
    }
    opening = false;
    await poll();
  }

  async function choose(app: string) {
    staysForProblem = false;
    const response = await post('app', data.project, { app }).catch(() => null);
    if (response?.ok) {
      status = { ...status, app: { state: 'starting', reason: null } };
    }
    await poll();
  }

  async function stopThenOpen(projectId: string) {
    staysForProblem = false;
    await post('stop', projectId);
    await open();
    await poll();
  }

  async function act(action: Action) {
    staysForProblem = false;
    if (action === Action.Swap && view.swap) {
      await post('stop', view.swap.projectId);
      await open();
    }
    if (action === Action.Stay) {
      await post('stay');
    }
    if (action === Action.Wake || action === Action.Retry) {
      spent = NONE_SPENT;
      if (view.phase === Phase.Slow) {
        await post('stop');
      }
      await open();
    }
    await poll();
  }

  onMount(() => {
    void poll().then(async () => {
      if (!problem && opensOnArrival({ state: status.state, member: data.member })) {
        await open();
      }
      settled = true;
    });
    const ticker = setInterval(() => (now = Date.now()), TICK_MS);
    const stopLeaving = leaveOnPageHide(() => data.project, (url, blob) => navigator.sendBeacon(url, blob));

    return () => (clearInterval(ticker), retryTimer && clearTimeout(retryTimer), stopLeaving());
  });

  $effect(() => {
    const timer = setInterval(() => void answers.tick(askStatus), pollMsOf(status.state, opening ? Ask.Opening : Ask.Steady));

    return () => clearInterval(timer);
  });
</script>

<svelte:head><title>{data.name} - Feega</title></svelte:head>

{#if view.limit}
  <LimitScreen payload={view.limit} onstop={stopThenOpen} />
{/if}

<BootStatus opening={openingView} repo={data.name} phase={boot?.phase ?? EDITOR_LOADER} failure="" exit={null} refused={null} crash={null} problem={boot?.problem ?? null} onretry={() => act(view.action)} onchoose={choose} log={() => ''} />

{#if dialogOpen && dialogAlert}
  <KeysDialog alert={dialogAlert} project={data.project} projectName={data.name} {starting} asked={teamAsked} onsaved={keysSaved} onclose={closeDialog} onask={askTeammate} />
{:else if keysAlert}
  <KeysChip count={keysAlert.names.length} onopen={() => ((later = false), (opened = true))} />
{/if}

{#if savedView?.kind === 'bar'}
  <aside class="bar" role="alert" data-testid="saved-bar">
    <span>{savedView.text}</span>
    {#if savedView.button}
      {@const button = savedView.button}
      <button type="button" onclick={() => barClick(button.action)} data-testid="saved-bar-button">{button.label}</button>
    {/if}
    {#if savedView.extra}
      {@const extra = savedView.extra}
      <button type="button" onclick={() => barClick(extra.action)} data-testid="saved-bar-download">{extra.label}</button>
    {/if}
  </aside>
{:else if savedView?.kind === 'saved'}
  <p class="saved" data-testid="saved-line" title={savedView.title}>
    {#if savedView.href}<a href={savedView.href} target="_blank" rel="noreferrer">{savedView.text}</a>{:else}{savedView.text}{/if}
  </p>
{/if}

{#if savedView?.notes}
  <aside class="notes" role="status" data-testid="saved-notes">
    {#each savedView.notes as note (note)}
      <p>{note}</p>
    {/each}
  </aside>
{/if}

{#if notice}
  <aside class="toast" role="status" data-testid="sandbox-swap-notice">
    <span>{notice}</span>
  </aside>
{/if}

{#if capNotice}
  <aside class="toast credits" role="alert" data-testid="sandbox-cap-notice">
    <span>{capNotice}</span>
  </aside>
{/if}

{#if creditsNotice}
  <aside class="toast credits" role="alert" data-testid="sandbox-credits-notice">
    <span>{creditsNotice}</span>
    <a class="fd-pill primary" href="/app/settings/billing" data-testid="sandbox-credits-plans">See plans</a>
  </aside>
{/if}

{#if toast}
  <aside class="toast" role="alert" data-testid="sandbox-stay-toast">
    <span>{toast.message}</span>
    {#if toast.action === Action.Stay}
      <button class="fd-pill primary" type="button" disabled={opening} onclick={() => act(Action.Stay)} data-testid="sandbox-stay">Stay</button>
    {/if}
  </aside>
{/if}

<style>
  .toast.credits {
    bottom: 96px;
  }

  .bar {
    position: fixed;
    inset: 0 0 auto;
    z-index: 40;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 8px 16px;
    background: #d92d20;
    color: #fff;
    font-size: 14px;
    white-space: nowrap;
    overflow: hidden;
  }

  .bar button {
    flex: none;
    padding: 4px 12px;
    border: 1px solid #fff;
    border-radius: 999px;
    background: transparent;
    color: #fff;
  }

  .saved {
    position: fixed;
    inset: auto 16px 16px auto;
    margin: 0;
    font-size: 13px;
    color: rgb(255 255 255 / 0.7);
  }

  .notes {
    position: fixed;
    inset: auto 16px 48px auto;
    max-width: 360px;
    font-size: 13px;
    color: rgb(255 255 255 / 0.85);
  }

  .notes p {
    margin: 0 0 6px;
  }

  .toast {
    position: fixed;
    inset: auto 16px 16px;
    z-index: 30;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    max-width: 360px;
    margin: 0 auto;
    padding: 12px 16px;
    border: 1px solid rgb(255 255 255 / 0.14);
    border-radius: 16px;
    background: rgb(30 30 30 / 0.92);
    color: #fff;
  }
</style>
