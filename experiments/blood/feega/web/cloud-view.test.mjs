import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Action,
  Alert,
  BarAction,
  Phase,
  Requested,
  Runtime,
  SLOW_PHASE_MS,
  STOPPING_SLOW_MS,
  backoffMs,
  branchOf,
  branchesMatching,
  branchChoices,
  byUpdate,
  capNoticeOf,
  creditsNoticeOf,
  enterBranch,
  enterEditor,
  failureOf,
  keysAlertOf,
  nextStepOf,
  noticeOf,
  openTarget,
  opensOnArrival,
  pollMsOf,
  problemOf,
  reopensAfterStop,
  repoOf,
  reposMatching,
  runtimeOf,
  savedViewOf,
  spend,
  startsByItself,
  staysAsleep,
  Step,
  Failure,
  NONE_SPENT,
  stepsOfState,
  stopMachine,
  StopAnswer,
  viewOf
} from './cloud-view.js'

const NOW = Date.UTC(2026, 11, 22, 14, 40)
const DAY = 86_400_000
const MEMBER = { warnInMs: null, member: true }
const summary = (over = {}) => ({ linkUrl: 'https://github.com/acme/site/tree/feega/x', pullUrl: null, savedAtMs: NOW - 2 * 60_000, failures: 0, error: null, copyUntilMs: null, hasCopy: false, allowUrl: null, ...over })

test('runtime prefers an existing relay session, then the requested one, then the default', () => {
  assert.deepEqual(runtimeOf({ existingSid: 'abcdefghij', sandboxAllowed: true, requested: Requested.None, defaultRuntime: Runtime.Sandbox }), { runtime: Runtime.Join, sid: 'abcdefghij' })
  assert.deepEqual(runtimeOf({ existingSid: null, sandboxAllowed: false, requested: Requested.Sandbox, defaultRuntime: Runtime.Sandbox }), { runtime: Runtime.BrowserVm })
  assert.deepEqual(runtimeOf({ existingSid: null, sandboxAllowed: true, requested: Requested.Browser, defaultRuntime: Runtime.Sandbox }), { runtime: Runtime.BrowserVm })
  assert.deepEqual(runtimeOf({ existingSid: null, sandboxAllowed: true, requested: Requested.Sandbox, defaultRuntime: Runtime.BrowserVm }), { runtime: Runtime.Sandbox })
  assert.deepEqual(runtimeOf({ existingSid: null, sandboxAllowed: true, requested: Requested.None, defaultRuntime: Runtime.BrowserVm }), { runtime: Runtime.BrowserVm })
  assert.deepEqual(runtimeOf({ existingSid: null, sandboxAllowed: true, requested: Requested.None, defaultRuntime: Runtime.Sandbox }), { runtime: Runtime.Sandbox })
})

test('the first render of the sandbox stays on opening until the status settles', () => {
  for (const state of [null, 'stopped', 'failed', 'deleted', 'running', 'warning']) {
    const view = viewOf({ ...MEMBER, state, settled: false })
    assert.equal(view.phase, Phase.Opening)
    assert.equal(view.message, 'creating the sandbox')
  }
  assert.equal(viewOf({ ...MEMBER, state: 'stopped', settled: true }).phase, Phase.Asleep)
})

test('a machine that stopped when the page opened goes opening, opening, ready with no paused in between', () => {
  const steps = [
    { ...MEMBER, state: null, settled: false },
    { ...MEMBER, state: 'stopped', settled: false },
    { ...MEMBER, state: 'stopped', settled: false, opening: true },
    { ...MEMBER, state: 'installing', settled: true },
    { ...MEMBER, state: 'running', settled: true }
  ].map((input) => viewOf(input).phase)
  assert.deepEqual(steps, [Phase.Opening, Phase.Opening, Phase.Opening, Phase.Opening, Phase.Ready])
})

test('which machines open by themselves on arrival', () => {
  for (const state of [null, 'stopped', 'failed', 'deleted']) {
    assert.equal(startsByItself({ state, member: true }), true)
    assert.equal(startsByItself({ state, member: false }), false)
  }
  for (const state of ['creating', 'installing', 'starting', 'running', 'warning']) {
    assert.equal(startsByItself({ state, member: true }), false)
  }
  assert.equal(opensOnArrival({ state: 'running', member: true }), true)
  assert.equal(opensOnArrival({ state: 'warning', member: true }), true)
  assert.equal(opensOnArrival({ state: 'running', member: false }), false)
  assert.equal(opensOnArrival({ state: 'installing', member: true }), false)
})

test('a stopping machine says it saves the last changes then opens, and reopens when it stops', () => {
  const view = viewOf({ ...MEMBER, state: 'stopping', settled: true })
  assert.deepEqual(view, { phase: Phase.Opening, message: 'saving your last changes, then opening', action: Action.None })
  assert.equal(pollMsOf('stopping'), pollMsOf('starting'))
  assert.equal(viewOf({ ...MEMBER, state: 'stopping', settled: true, phaseMs: SLOW_PHASE_MS + 1 }).phase, Phase.Opening)
  const slow = viewOf({ ...MEMBER, state: 'stopping', settled: true, phaseMs: STOPPING_SLOW_MS + 1 })
  assert.equal(slow.phase, Phase.Slow)
  assert.equal(slow.message, 'Still saving your last changes, then opening. This is taking longer than usual.')
  assert.equal(slow.action, Action.Retry)
  for (const now of ['stopped', 'failed', 'deleted', null]) {
    assert.equal(reopensAfterStop({ was: 'stopping', now, member: true }), true)
  }
  assert.equal(reopensAfterStop({ was: 'stopping', now: 'stopped', member: false }), false)
  assert.equal(reopensAfterStop({ was: 'running', now: 'stopped', member: true }), false)
  assert.equal(reopensAfterStop({ was: 'stopping', now: 'stopping', member: true }), false)
  assert.equal(reopensAfterStop({ was: 'stopping', now: 'running', member: true }), false)
  assert.equal(staysAsleep({ state: 'stopped', member: true, reopens: 0 }), true)
  assert.equal(staysAsleep({ state: 'stopped', member: true, reopens: 2 }), false)
})

test('a machine that fails to open is tried again once, then shows the error and retry', () => {
  const failed = viewOf({ ...MEMBER, state: 'failed', settled: true })
  assert.equal(failed.phase, Phase.Failed)
  assert.equal(failed.action, Action.Retry)
  assert.deepEqual(nextStepOf({ view: failed, member: true, retries: 0, startedHere: true }), { step: Step.Retry, waitMs: 4000 })
  assert.deepEqual(nextStepOf({ view: failed, member: true, retries: 1, startedHere: true }), { step: Step.Show, waitMs: 0 })
  assert.equal(viewOf({ ...MEMBER, state: 'failed', settled: true, tryingAgain: true }).message, 'trying again')
  assert.equal(nextStepOf({ view: failed, member: true, retries: 0, startedHere: false }).step, Step.Show)
  for (const why of ['needs_plan', 'not_allowed', 'killed', 'cap_daily', 'cap_monthly', 'email_unconfirmed', 'no_commit', 'env_unreadable', 'unsaved_changes', 'too_many_starts', 'limit_concurrent']) {
    const refused = problemOf({ status: 200, body: { outcome: 'refused', why, detail: 'TOKEN' } }, 'p1', 'shop')
    assert.equal(refused.phase, Phase.Blocked)
    assert.equal(nextStepOf({ view: refused, member: true, retries: 0, startedHere: true }).step, Step.Show)
  }
  const out = problemOf({ status: 200, body: { outcome: 'refused', why: 'out_of_credits' } }, 'p1', 'shop')
  assert.equal(out.message, "You used this month's credits.")
  assert.equal(out.action, Action.BuyCredits)
  assert.equal(out.href, '/app/settings/billing')
})

test('a request cut by a server restart does not spend the try kept for the machine', () => {
  const cut = failureOf({ problem: problemOf(null, 'p1'), opening: false })
  const spent = spend(NONE_SPENT, cut)
  const machine = failureOf({ problem: null, opening: false })
  assert.equal(cut, Failure.Request)
  assert.equal(machine, Failure.Machine)
  assert.equal(nextStepOf({ view: viewOf({ ...MEMBER, state: 'failed', settled: true }), member: true, retries: spent[machine], startedHere: true }).step, Step.Retry)
  const both = spend(spend(NONE_SPENT, Failure.Request), Failure.Machine)
  assert.equal(nextStepOf({ view: viewOf({ ...MEMBER, state: 'failed', settled: true }), member: true, retries: both[Failure.Machine], startedHere: true }).step, Step.Show)
})

test('slow phases keep their words and offer retry after the limit', () => {
  assert.equal(viewOf({ ...MEMBER, state: 'installing', settled: true, phaseMs: SLOW_PHASE_MS }).phase, Phase.Opening)
  for (const [state, doing] of [['creating', 'creating the sandbox'], ['installing', 'fetching the repository'], ['starting', 'installing and starting']]) {
    const view = viewOf({ ...MEMBER, state, settled: true, phaseMs: SLOW_PHASE_MS + 1000 })
    assert.equal(view.phase, Phase.Slow)
    assert.equal(view.action, Action.Retry)
    assert.match(view.message, new RegExp(doing))
    assert.match(view.message, /longer than usual/)
  }
  const app = viewOf({ ...MEMBER, state: 'running', settled: true, phaseMs: SLOW_PHASE_MS * 2, app: { state: 'starting', reason: null } })
  assert.equal(app.phase, Phase.Slow)
  assert.match(app.message, /starting the app/)
})

test('a warning offers stay, credits and caps say what is happening, a rival can be stopped', () => {
  assert.deepEqual(viewOf({ ...MEMBER, state: 'warning', settled: true, warnInMs: 9000 }), { phase: Phase.Warning, message: 'Stops in 9 s', action: Action.Stay })
  const stopped = { ...MEMBER, state: 'stopped', settled: true }
  assert.equal(viewOf(stopped).message, 'Paused to save resources. Wake it to keep editing.')
  assert.equal(viewOf(stopped).action, Action.Wake)
  assert.deepEqual(viewOf({ ...stopped, member: false }), { phase: Phase.Asleep, message: 'Host offline. Read only.', action: Action.None })
  assert.equal(capNoticeOf({ state: 'running', capStopsAtMs: NOW + 8 * 60_000, stoppedByCap: false, nowMs: NOW }).includes('Your team reached its usage limit'), true)
  assert.equal(capNoticeOf({ state: 'stopped', capStopsAtMs: null, stoppedByCap: true, nowMs: NOW }).includes('stopped because your team reached its usage limit'), true)
  assert.equal(capNoticeOf({ state: 'running', capStopsAtMs: null, stoppedByCap: false, nowMs: NOW }), null)
  assert.equal(creditsNoticeOf({ state: 'running', creditsOutUntilMs: NOW + 60_000, nowMs: NOW }).includes('Your credits are out'), true)
  assert.equal(creditsNoticeOf({ state: 'stopped', creditsOutUntilMs: NOW + 60_000, nowMs: NOW }), null)
  const swap = problemOf({ status: 200, body: { outcome: 'refused', why: 'limit_concurrent', rival: { id: 'p2', name: 'shop' } } }, 'p1', 'landing')
  assert.equal(swap.action, Action.Swap)
  assert.equal(swap.message, 'shop is running with other people in it.')
  assert.deepEqual(swap.swap, { projectId: 'p2', label: 'Stop shop and open landing' })
  assert.equal(noticeOf({ paused: { id: 'p3', name: 'other' } }, 'landing'), 'other was paused to open landing')
  assert.equal(branchOf('https://github.com/acme/site/tree/feega/x'), 'feega/x')
  assert.equal(backoffMs(0), 2000)
  assert.equal(backoffMs(10), 30000)
})

test('a running sandbox with no app lists the apps a member may choose', () => {
  const down = viewOf({ ...MEMBER, state: 'running', settled: true, sid: 'abcdefghij', app: { state: 'down', reason: null, apps: [{ app: '.', name: 'web' }, { app: 'admin', name: 'admin' }] } })
  assert.equal(down.phase, Phase.NoApp)
  assert.equal(down.action, Action.OpenEditor)
  assert.equal(down.href, '/s/abcdefghij')
  assert.equal(down.message, 'This repository holds 2 apps. Pick the one to open.')
  assert.equal(down.apps.length, 2)
  const viewer = viewOf({ ...MEMBER, member: false, state: 'running', settled: true, sid: 'abcdefghij', app: { state: 'down', reason: 'failed', apps: [{ app: '.', name: 'web' }] } })
  assert.equal((viewer.apps ?? []).length, 0)
  assert.equal(enterEditor({ view: viewOf({ ...MEMBER, state: 'running', settled: true, sid: 'abcdefghij' }), sid: 'abcdefghij' }), '/s/abcdefghij')
  assert.equal(enterEditor({ view: down, sid: 'abcdefghij' }), '')
  assert.equal(enterEditor({ view: viewOf({ ...MEMBER, state: 'warning', settled: true }), sid: 'abcdefghij' }), '/s/abcdefghij')
  assert.equal(enterEditor({ view: viewOf({ ...MEMBER, state: 'stopped', settled: true }), sid: 'abcdefghij' }), '')
})

test('opening steps follow the sandbox state and turn done at the end', () => {
  const opening = stepsOfState({ state: 'installing', appState: null, usable: false, sinceMs: 10 })
  assert.equal(opening.length, 4)
  assert.equal(opening[1].id, 'files')
  assert.equal(opening[1].state, 'active')
  const done = stepsOfState({ state: 'running', appState: 'up', usable: true, sinceMs: 10 })
  assert.equal(done.every((step) => step.state === 'done'), true)
  const stopping = stepsOfState({ state: 'stopping', appState: null, usable: false, sinceMs: 10 })
  assert.equal(stopping[0].id, 'saving')
  assert.equal(stopping[0].state, 'active')
})

test('what the person sees about saving', () => {
  assert.equal(savedViewOf(null, { nowMs: NOW, member: true }), null)
  assert.deepEqual(savedViewOf(summary(), { nowMs: NOW, member: true }), { kind: 'saved', text: 'Saved to GitHub, 2 min ago', href: 'https://github.com/acme/site/tree/feega/x', title: null })
  assert.deepEqual(savedViewOf(summary({ error: 'github-not-connected', savedAtMs: null }), { nowMs: NOW, member: true }), { kind: 'bar', text: "GitHub isn't connected. Your work isn't saved outside this machine.", button: { label: 'Connect GitHub', action: BarAction.Connect }, extra: null })
  assert.equal(savedViewOf(summary({ error: 'no-write' }), { nowMs: NOW, member: true }).text, "GitHub won't let Feega save this project yet. Your work is only on this machine.")
  assert.equal(savedViewOf(summary({ failures: 2, error: 'boom' }), { nowMs: NOW, member: true }).kind, 'saved')
  assert.equal(savedViewOf(summary({ failures: 3, error: 'boom' }), { nowMs: NOW, member: true }).button.label, 'Try again')
  const kept = summary({ error: 'no-write', copyUntilMs: NOW + 14 * DAY, hasCopy: true })
  assert.equal(savedViewOf(kept, { nowMs: NOW, member: true }).text, "GitHub won't let Feega save this project yet. Your work is safe with us for 14 days.")
  assert.equal(savedViewOf(kept, { nowMs: NOW, member: false }).button, null)
  assert.equal(savedViewOf(kept, { nowMs: NOW, member: true }).extra.action, BarAction.Download)
  assert.equal(savedViewOf(kept, { nowMs: NOW, member: false }).extra, null)
  assert.equal(savedViewOf(summary({ privateOnly: true, hasCopy: true }), { nowMs: NOW, member: true }).title, 'Saved with Feega. This repo is public, so it goes to GitHub only when you say so.')
  assert.equal(savedViewOf(summary({ notes: ['a.txt changed on GitHub and here. Your version stays.'] }), { nowMs: NOW, member: true }).notes.length, 1)
})

test('keys alerts block for broken apps, notice for empty env, never for viewers or starting apps', () => {
  const app = (over = {}) => ({ state: 'up', reason: null, env: [], named: [], output: '', answer: null, ...over })
  assert.equal(keysAlertOf({ app: null, canAct: true, asked: [] }), null)
  assert.equal(keysAlertOf({ app: app({ state: 'starting' }), canAct: true, asked: [] }), null)
  assert.equal(keysAlertOf({ app: app({ env: ['STRIPE_KEY'] }), canAct: true, asked: [] }).kind, Alert.Notice)
  assert.equal(keysAlertOf({ app: app({ env: ['STRIPE_KEY'] }), canAct: true, asked: ['STRIPE_KEY'] }), null)
  assert.equal(keysAlertOf({ app: app({ state: 'down', reason: 'STRIPE_KEY is missing' }), canAct: true, asked: [] }).kind, Alert.Blocking)
  assert.equal(keysAlertOf({ app: app({ state: 'down', reason: 'STRIPE_KEY is missing' }), canAct: false, asked: [] }).kind, Alert.AskTeam)
})

test('picker helpers keep repos and branches in the original order', () => {
  assert.deepEqual(repoOf('https://github.com/acme/site/tree/dev'), { repo: 'acme/site', ref: 'dev' })
  assert.deepEqual(repoOf('acme/site@dev'), { repo: 'acme/site', ref: 'dev' })
  assert.equal(openTarget('acme/site', 'main', 'main'), 'acme/site')
  assert.equal(openTarget('acme/site', 'dev', 'main'), 'acme/site@dev')
  assert.deepEqual(branchChoices(['dev', 'main'], 'main'), ['main', 'dev'])
  assert.deepEqual(reposMatching([{ name: 'acme/Site' }, { name: 'acme/api' }], 'site').map((r) => r.name), ['acme/Site'])
  assert.deepEqual(branchesMatching(['main', 'dev'], 'de'), ['dev'])
  assert.equal(enterBranch(['main', 'dev'], 'gone'), 'main')
  const sorted = byUpdate([{ name: 'old', updated: '2020-01-01' }, { name: 'new', updated: '2026-01-01' }])
  assert.deepEqual(sorted.map((r) => r.name), ['new', 'old'])
})

test('stopping a machine distinguishes stopped, unsaved conflict and failure', async () => {
  const fake = (status, body = {}) => async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  assert.deepEqual(await stopMachine('p1', { discard: false }, fake(200)), { answer: StopAnswer.Stopped })
  assert.deepEqual(await stopMachine('p1', { discard: true }, async (_url, init) => {
    assert.deepEqual(JSON.parse(init.body), { project: 'p1', discard: true })
    return new Response('{}', { status: 200 })
  }), { answer: StopAnswer.Stopped })
  assert.deepEqual(await stopMachine('p1', { discard: false }, fake(409, { files: 2, message: 'Stopping now loses 2 files changed since the last save.' })), { answer: StopAnswer.Unsaved, files: 2, message: 'Stopping now loses 2 files changed since the last save.' })
  assert.deepEqual(await stopMachine('p1', { discard: false }, fake(500)), { answer: StopAnswer.Failed })
})
