import * as cv from './cloud-view.js'

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const bit = (v) => (v ? '1' : '0')
const row = (...cells) => cells.map(clean).join('\t') + '\t~'
const PROBE_ORIGIN = 'https://route.invalid'
const DRAFT_INPUT = 'draft:'
const STACKS = new Set(['next', 'nuxt', 'sveltekit', 'astro', 'react-vite', 'vue-vite'])
const TEMPLATES = new Set(['blank', 'landing', 'portfolio', 'dashboard'])
const MAX_DRAFT_NAME = 60
const JOINED = 'joined'
const ENTER_AGAIN_MS = 30_000
const TICK_MS = 1000
const STEP_LABEL = { saving: 'saving your last changes, then opening', waking: 'waking it up', files: 'getting your files', installing: 'adding what it needs', starting: 'starting your site', ready: 'ready' }
const BROWSER_NOT_CONNECTED = 'The Feega Cloud browser editor runtime is not connected in this Blood port. Open the project through a cloud sandbox or a computer.'
const GITHUB_WEB = 'https://github.com'

const errorText = (res, fallback) => {
  if (res?.notConnected) return 'The account server did not answer: not connected here.'
  if (res?.network) return 'The account server did not answer: not connected here.'
  if (res?.error) return res.error
  return fallback
}

function draftOfParams(query) {
  const params = query instanceof URLSearchParams ? query : new URLSearchParams(String(query ?? '').replace(/^\?/, ''))
  const stack = params.get('stack') ?? ''
  const template = params.get('template') ?? ''
  const name = (params.get('name') ?? '').trim()
  return STACKS.has(stack) && TEMPLATES.has(template) && name && name.length <= MAX_DRAFT_NAME ? { stack, template, name } : null
}

function draftOfInput(input) {
  return input.startsWith(DRAFT_INPUT) ? draftOfParams(new URLSearchParams(input.slice(DRAFT_INPUT.length))) : null
}

function deepLinkOf(pathname, search) {
  const slug = pathname.replace(/\/$/, '').split('/').pop() ?? ''
  if (!slug || slug === 'new') return null
  const at = slug.indexOf('--')
  const repo = at > 0 ? `${slug.slice(0, at)}/${slug.slice(at + 2)}` : ''
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return null
  const params = new URLSearchParams(String(search ?? '').replace(/^\?/, ''))
  return { repo, ref: params.get('ref') ?? '', room: params.get('room') ?? '', path: params.get('path') ?? '' }
}

const safePath = (path) => {
  try {
    const url = new URL(path, PROBE_ORIGIN)
    return url.origin === PROBE_ORIGIN ? `${url.pathname}${url.search}${url.hash}` : '/app'
  } catch {
    return '/app'
  }
}

export function createCloudApp(deps) {
  const { api, emit, navigate, assign, now = () => Date.now(), timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) }, beacon = null } = deps
  let editor = null
  let sandbox = null

  function say(rows) {
    emit(rows.filter(Boolean))
  }

  function stopTimers() {
    if (sandbox?.pollTimer) timers.clear(sandbox.pollTimer)
    if (sandbox?.tickTimer) timers.clear(sandbox.tickTimer)
    if (sandbox?.retryTimer) timers.clear(sandbox.retryTimer)
    if (sandbox?.reopenTimer) timers.clear(sandbox.reopenTimer)
  }

  function leaveNow() {
    if (!sandbox) return
    const project = sandbox.projectId
    if (beacon) {
      try { beacon(project) } catch { return }
    }
  }

  function stop() {
    stopTimers()
    if (sandbox) leaveNow()
    sandbox = null
    editor = null
  }

  function editorRows() {
    const e = editor
    const main = row(
      'editorpage', e.state, e.error, e.slug, e.projectName, e.access, e.editors, e.freeDays, e.bannerEditors, e.email, e.detail,
      bit(e.live), e.screen, e.signIn, e.login, e.avatar, e.installUrl, bit(e.needsInstall),
      e.repoQuery, bit(e.reposLoading), e.chosen?.name ?? '', e.branch, e.branchQuery, e.typedRepo,
      e.bootPhase, e.problem?.title ?? '', e.problem?.cause ?? '', e.problem?.action?.kind ?? 'none', e.problem?.action?.label ?? '', e.problem?.action?.href ?? '',
      e.problem?.errorId ?? '', e.problem?.offer?.upgradeHref ?? '', e.problem?.offer?.computerHref ?? '',
      e.branches.join(',')
    )
    const rows = [main]
    for (const repo of e.repos ?? []) rows.push(row('edrepo', repo.name, bit(repo.private), repo.branch, repo.updated ?? ''))
    for (const name of e.branches ?? []) rows.push(row('edbranch', name, bit(name === (e.branch === '' ? e.chosen?.branch ?? '' : e.branch))))
    for (const choice of e.problem?.choices ?? []) rows.push(row('edchoice', choice.dir || '.', choice.framework ?? ''))
    return rows
  }

  function renderEditor() {
    if (!editor) return
    say(editorRows())
  }

  async function loadEditorAccount() {
    const [me] = await Promise.all([api('/api/cloud/me')])
    if (!editor) return
    if (!me.ok || me.html) {
      editor.signIn = 'unavailable'
      editor.installUrl = ''
      editor.repos = []
      editor.reposLoading = false
      renderEditor()
      return
    }
    editor.signIn = String(me.body?.signIn ?? 'unavailable')
    editor.login = String(me.body?.login ?? '')
    editor.avatar = String(me.body?.avatar ?? '')
    editor.installUrl = String(me.body?.installUrl ?? '')
    editor.clientPreview = Boolean(me.body?.clientPreview)
    if (editor.signIn !== 'signed-in') {
      editor.repos = null
      editor.reposLoading = false
      renderEditor()
      return
    }
    const access = await api('/api/cloud/access')
    if (!editor) return
    await loadRepos(access)
  }

  async function loadRepos(response) {
    if (!editor) return
    editor.reposLoading = false
    if (!response || !response.ok || response.html) {
      editor.repos = []
      editor.needsInstall = false
      renderEditor()
      return
    }
    editor.repos = Array.isArray(response.body?.repos) ? response.body.repos : []
    editor.needsInstall = Boolean(response.body?.needsInstall)
    if (response.body?.installUrl) editor.installUrl = String(response.body.installUrl)
    renderEditor()
  }

  async function chooseRepo(name, defaultBranch, ref = '') {
    if (!editor) return
    editor.chosen = { name, branch: defaultBranch }
    editor.branch = ref || defaultBranch
    editor.branchQuery = ''
    editor.branches = cv.branchChoices(ref ? [ref] : [], defaultBranch)
    editor.screen = 'branch'
    renderEditor()
    const response = await api(`/api/cloud/branches?repo=${encodeURIComponent(name)}`)
    if (!editor || editor.chosen?.name !== name) return
    if (response.ok && !response.html) {
      const list = Array.isArray(response.body) ? response.body : []
      editor.branches = cv.branchChoices(list, defaultBranch)
      renderEditor()
    }
  }

  function pickRepo(index) {
    if (!editor || index >= (editor.repos?.length ?? 0)) return
    const repo = cv.byUpdate(cv.reposMatching(editor.repos ?? [], editor.repoQuery))[index]
    if (repo) void chooseRepo(repo.name, repo.branch)
  }

  function openTyped() {
    if (!editor || !editor.typedRepo.trim()) return
    const { repo, ref } = cv.repoOf(editor.typedRepo)
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return
    void chooseRepo(repo, '', ref)
  }

  function openBranch() {
    if (!editor?.chosen) return
    const name = cv.enterBranch(cv.branchesMatching(editor.branches, editor.branchQuery), editor.branch === '' ? editor.chosen.branch : editor.branch)
    editor.branch = name ?? editor.chosen.branch ?? ''
    const target = cv.repoOf(cv.openTarget(editor.chosen.name, editor.branch, editor.chosen.branch))
    const slug = target.repo.replace('/', '--')
    const query = target.ref ? `?ref=${encodeURIComponent(target.ref)}` : ''
    navigate(`/app/p/${slug}${query}`, true)
  }

  function startEditorBoot() {
    if (!editor) return
    editor.screen = 'boot'
    editor.bootPhase = editor.draft ? 'fetching the template' : 'fetching the repository'
    editor.problem = null
    renderEditor()
    editor.bootPhase = 'failed'
    editor.problem = {
      title: 'Could not open this project',
      cause: BROWSER_NOT_CONNECTED,
      action: { kind: 'link', label: 'Back to projects', href: '/app' }
    }
    renderEditor()
  }

  function openEditor({ path, query, data }) {
    const params = query instanceof URLSearchParams ? query : new URLSearchParams(String(query ?? '').replace(/^\?/, ''))
    const slug = path.replace(/\/$/, '').split('/')[3] || 'new'
    const draft = slug === 'new' ? draftOfParams(params) : null
    const deep = slug === 'new' ? null : deepLinkOf(path, params.toString())
    const detail = draft ? `New project draft: ${draft.name} (${draft.stack}, ${draft.template})` : ''
    editor = {
      state: 'ready',
      error: '',
      slug,
      draft,
      projectName: draft ? draft.name : slug.replace('--', '/'),
      access: String(data?.access ?? 'open'),
      editors: Number(data?.editors ?? 0),
      freeDays: data?.freeDaysLeft !== null && data?.freeDaysLeft !== undefined ? String(data.freeDaysLeft) : '',
      bannerEditors: Number(data?.teamBanner?.editors ?? 0),
      email: String(data?.profile?.email ?? data?.email ?? ''),
      detail,
      live: false,
      screen: deep ? 'boot' : 'picker',
      signIn: 'loading',
      login: '',
      avatar: '',
      clientPreview: false,
      installUrl: '',
      needsInstall: false,
      repoQuery: '',
      reposLoading: false,
      repos: null,
      chosen: null,
      branches: [],
      branch: '',
      branchQuery: '',
      typedRepo: '',
      bootPhase: deep ? 'fetching the repository' : '',
      problem: null,
      deep,
      draftInput: draft ? `${DRAFT_INPUT}${new URLSearchParams(draft)}` : ''
    }
    renderEditor()
    if (editor.access === 'seats_required') return
    if (deep || draft) {
      startEditorBoot()
      return
    }
    void loadEditorAccount()
  }

  function editorAct(m) {
    if (!editor) return
    const op = String(m.op ?? '')
    if (op === 'retry') { openEditor({ path: `/app/p/${editor.slug}`, query: new URLSearchParams(), data: { access: editor.access, editors: editor.editors } }); return }
    if (op === 'repo-query') { editor.repoQuery = String(m.value ?? ''); renderEditor(); return }
    if (op === 'repo-typed') { editor.typedRepo = String(m.value ?? ''); return }
    if (op === 'open-typed') { openTyped(); return }
    if (op === 'pick-repo') { pickRepo(Number(m.index) || 0); return }
    if (op === 'branch-query') { editor.branchQuery = String(m.value ?? ''); renderEditor(); return }
    if (op === 'pick-branch') {
      const matches = cv.branchesMatching(editor.branches, editor.branchQuery)
      const names = editor.chosen?.branch || editor.branchQuery.trim() ? matches : ['', ...matches]
      editor.branch = names[Number(m.index) || 0] ?? ''
      renderEditor()
      return
    }
    if (op === 'branch-back') { editor.screen = 'picker'; editor.chosen = null; renderEditor(); return }
    if (op === 'branch-open') { openBranch(); return }
  }

  function sandboxView() {
    const s = sandbox
    const state = s.statusState
    const waitsToReopen = s.settled && !s.opening && !s.problem && cv.staysAsleep({ state, member: s.member, reopens: s.reopens })
    const gaveUp = s.settled && !waitsToReopen && cv.startsByItself({ state, member: s.member })
    return s.problem && !s.opening ? s.problem : cv.viewOf({
      state,
      warnInMs: s.warnInMs,
      member: s.member,
      opening: s.opening,
      settled: s.settled,
      tryingAgain: s.tryingAgain || waitsToReopen,
      gaveUp,
      phaseMs: now() - s.phaseSince,
      failure: { stage: s.failedStage, reason: s.failedReason },
      app: s.app,
      sid: s.sid
    })
  }

  function openingStepOf() {
    const s = sandbox
    const steps = cv.stepsOfState({ state: s.statusState, appState: s.app?.state ?? null, usable: s.statusState === 'running' || s.statusState === 'warning', sinceMs: s.phaseSince })
    const active = steps.find((step) => step.state === 'active') ?? steps[steps.length - 1]
    return active ? STEP_LABEL[active.id] ?? '' : ''
  }

  function sandboxRows() {
    const s = sandbox
    if (!s) return []
    const view = sandboxView()
    const saved = cv.savedViewOf(s.saved, { nowMs: now(), member: s.member })
    const credits = cv.creditsNoticeOf({ state: s.statusState, creditsOutUntilMs: s.creditsOutUntilMs, nowMs: now(), savedBranch: cv.branchOf(s.saved?.linkUrl) })
    const cap = cv.capNoticeOf({ state: s.statusState, capStopsAtMs: s.capStopsAtMs, stoppedByCap: s.stoppedByCap, nowMs: now() })
    const apps = (view.apps ?? []).map((choice) => choice.dir || '.')
    const canStop = s.member && s.statusState !== null && !['stopped', 'stopping', 'deleted'].includes(s.statusState)
    const main = row(
      'sandbox', 'ready', '', s.projectId, s.name, bit(s.member), bit(s.canManage),
      view.phase, view.message, view.action, view.href ?? '', apps.join(','),
      s.notice ?? '', saved?.text ?? '', saved?.kind === 'saved' ? saved.href ?? '' : '',
      credits ?? '', cap ?? '', s.statusState ?? '', s.sid ?? '',
      saved?.kind ?? '', saved?.button?.label ?? '', saved?.button?.action ?? '',
      saved?.extra?.label ?? '', saved?.extra?.action ?? '', saved?.title ?? '',
      (saved?.notes ?? []).join(' • '), openingStepOf(), String(s.warnInMs ?? ''),
      bit(canStop), s.stopUnsaved?.message ?? '', String(s.stopUnsaved?.files ?? 0)
    )
    return [main]
  }

  function renderSandbox() {
    if (!sandbox) return
    say(sandboxRows())
  }

  function schedulePoll() {
    const s = sandbox
    if (!s) return
    if (s.pollTimer) timers.clear(s.pollTimer)
    s.pollTimer = timers.set(() => { s.pollTimer = null; void poll() }, cv.pollMsOf(s.statusState))
  }

  function scheduleTick() {
    const s = sandbox
    if (!s) return
    if (s.tickTimer) timers.clear(s.tickTimer)
    s.tickTimer = timers.set(() => {
      s.tickTimer = null
      if (sandbox !== s) return
      renderSandbox()
      scheduleTick()
    }, TICK_MS)
  }

  function enter(href) {
    if (!href || !sandbox) return false
    const at = now()
    if (sandbox.entered.href === href && at - sandbox.entered.atMs < ENTER_AGAIN_MS) return false
    sandbox.entered = { href, atMs: at }
    assign(href)
    return true
  }

  async function poll() {
    const s = sandbox
    if (!s) return
    const res = await api(`/api/cloud/sandbox/status?project=${encodeURIComponent(s.projectId)}`)
    if (!sandbox || sandbox !== s) return
    if (!res.ok || res.html) {
      const reply = { status: res.status ?? 0, body: res.html ? {} : res.body ?? {} }
      const found = cv.problemOf(res.network ? null : reply, s.projectId, s.name) ?? { phase: cv.Phase.Failed, message: 'That did not work.', action: cv.Action.Retry }
      s.problem = found
      renderSandbox()
      schedulePoll()
      return
    }
    const status = res.body ?? {}
    const was = s.statusState
    s.statusState = status.state ?? null
    s.sid = status.sid ?? null
    s.warnInMs = status.warnInMs ?? null
    s.failedStage = status.failedStage ?? null
    s.failedReason = status.failedReason ?? null
    s.app = status.app ?? null
    s.saved = status.saved ?? null
    s.capStopsAtMs = status.capStopsAtMs ?? null
    s.stoppedByCap = Boolean(status.stoppedByCap)
    s.creditsOutUntilMs = status.creditsOutUntilMs ?? null
    if (status.notice) s.notice = String(status.notice)
    if (s.statusState === 'running' && s.settled) {
      s.startedHere = false
      s.spent = cv.NONE_SPENT
      s.reopens = 0
    }
    if (!s.problem && cv.reopensAfterStop({ was, now: s.statusState, member: s.member })) void openSandbox()
    s.prevState = s.statusState
    if (s.statusState && s.statusState !== 'stopping') s.stopUnsaved = { files: 0, message: '' }
    const view = sandboxView()
    renderSandbox()
    const entered = cv.enterEditor({ view, sid: s.sid })
    if (entered && enter(entered)) return
    if (!s.opening && !s.problem) {
      const next = cv.nextStepOf({ view, member: s.member, retries: s.spent[cv.failureOf({ problem: s.problem, opening: s.opening })], startedHere: s.startedHere })
      if (next.step === cv.Step.Retry && !s.retryTimer) {
        s.tryingAgain = true
        renderSandbox()
        s.retryTimer = timers.set(() => { s.retryTimer = null; s.spent = cv.spend(s.spent, cv.failureOf({ problem: s.problem, opening: s.opening })); s.tryingAgain = false; void openSandbox() }, next.waitMs)
      }
    }
    if (!s.problem && cv.staysAsleep({ state: s.statusState, member: s.member, reopens: s.reopens }) && !s.opening && s.settled && !s.reopenTimer) {
      s.reopenTimer = timers.set(() => { s.reopenTimer = null; s.reopens += 1; void openSandbox() }, cv.RETRY_WAIT_MS)
    }
    schedulePoll()
  }

  async function openSandbox() {
    const s = sandbox
    if (!s || s.opening) return
    s.startedHere = true
    s.opening = true
    s.problem = null
    s.stopUnsaved = { files: 0, message: '' }
    s.phaseSince = now()
    renderSandbox()
    const res = await api('/api/cloud/sandbox/open', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: s.projectId }) })
    if (!sandbox || sandbox !== s) return
    const reply = res ? { status: res.status, body: res.html ? {} : res.body ?? {} } : null
    const found = cv.problemOf(reply, s.projectId, s.name)
    s.problem = found
    s.rival = found?.swap ? { id: found.swap.projectId, name: String(reply?.body?.rival?.name ?? '') } : null
    if (found?.action === cv.Action.Retry) {
      s.retryAt = now() + cv.backoffMs(s.failures)
      s.failures += 1
    }
    if (!found && reply) {
      s.failures = 0
      const text = cv.noticeOf(reply.body, s.name)
      if (text) s.notice = text
      if (reply.body?.outcome === JOINED && reply.body?.sid) {
        s.sid = reply.body.sid
        if (reply.body?.state) s.statusState = reply.body.state
        s.opening = false
        renderSandbox()
        enter(`/s/${reply.body.sid}`)
        return
      }
      if (reply.body?.state !== undefined) s.statusState = reply.body.state ?? s.statusState
      if (reply.body?.sid !== undefined) s.sid = reply.body.sid ?? s.sid
    }
    s.opening = false
    await poll()
  }

  function sandboxUnsavedView(files, message) {
    return { ...cv.viewOf({ state: sandbox.statusState, warnInMs: sandbox.warnInMs, member: sandbox.member, settled: true, app: sandbox.app, sid: sandbox.sid }), message: message || `Stopping now loses ${files} ${files === 1 ? 'file' : 'files'} changed since the last save.`, action: cv.Action.Stop }
  }

  async function stopCurrent(discard) {
    const s = sandbox
    if (!s) return
    const result = await cv.stopMachine(s.projectId, { discard }, (url, init) => api(url, init).then((res) => {
      const text = res.ok ? JSON.stringify(res.body ?? {}) : typeof res.body === 'object' ? JSON.stringify(res.body ?? {}) : String(res.body ?? '')
      return new Response(text, { status: res.status || (res.ok ? 200 : 502), headers: { 'content-type': 'application/json' } })
    }))
    if (!sandbox || sandbox !== s) return
    if (result.answer === cv.StopAnswer.Unsaved) {
      s.stopUnsaved = { files: result.files, message: result.message }
      s.problem = sandboxUnsavedView(result.files, result.message)
      renderSandbox()
      return
    }
    if (result.answer === cv.StopAnswer.Failed) {
      s.problem = { phase: cv.Phase.Failed, message: 'The machine could not stop.', action: cv.Action.Retry }
      renderSandbox()
      return
    }
    s.stopUnsaved = { files: 0, message: '' }
    s.problem = null
    await poll()
  }

  async function barClick(action) {
    const s = sandbox
    if (!s) return
    if (action === cv.BarAction.Download) {
      const res = await api('/api/cloud/sandbox/copy', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: s.projectId }) })
      if (res.ok && typeof res.body?.url === 'string') assign(res.body.url)
      return
    }
    if (action === cv.BarAction.Connect) { assign(`/api/cloud/github?next=${encodeURIComponent(s.path)}`); return }
    if (action === cv.BarAction.Allow) {
      await api('/api/cloud/sandbox/asked', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: s.projectId }) })
      assign(s.saved?.allowUrl || 'https://github.com/settings/installations')
      return
    }
    if (action === cv.BarAction.Retry || action === cv.BarAction.Meant) {
      const extra = action === cv.BarAction.Meant ? { meant: true } : { retry: true }
      await api('/api/cloud/sandbox/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: s.projectId, ...extra }) })
      await poll()
    }
  }

  async function sandboxAct(m) {
    const s = sandbox
    if (!s) return
    const op = String(m.op ?? '')
    if (op === 'reload') { await openSandbox(); return }
    if (op === 'open' || op === 'retry' || op === 'wake') {
      if (op !== 'open' && sandboxView().phase === cv.Phase.Slow) {
        await api('/api/cloud/sandbox/stop', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: s.projectId }) })
      }
      s.spent = cv.NONE_SPENT
      await openSandbox()
      return
    }
    if (op === 'bar-connect') { await barClick(cv.BarAction.Connect); return }
    if (op === 'bar-allow') { await barClick(cv.BarAction.Allow); return }
    if (op === 'bar-retry') { await barClick(cv.BarAction.Retry); return }
    if (op === 'bar-download') { await barClick(cv.BarAction.Download); return }
    if (op === 'bar-meant') { await barClick(cv.BarAction.Meant); return }
    if (op === 'stay') {
      await api('/api/cloud/sandbox/stay', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: s.projectId }) })
      await poll()
      return
    }
    if (op === 'app') {
      const res = await api('/api/cloud/sandbox/app', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: s.projectId, app: String(m.app ?? '') }) })
      if (!res.ok) {
        s.problem = { phase: cv.Phase.Failed, message: 'Could not choose that app.', action: cv.Action.Retry }
        renderSandbox()
      } else {
        s.app = { state: 'starting', reason: null }
      }
      await poll()
      return
    }
    if (op === 'swap') {
      const rival = s.rival
      if (rival?.id) {
        await api('/api/cloud/sandbox/stop', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: rival.id }) })
        s.rival = null
        await openSandbox()
      }
      return
    }
    if (op === 'stop') { await stopCurrent(false); return }
    if (op === 'stop_discard') { await stopCurrent(true); return }
  }

  function loadSandbox({ path, query, data }) {
    stopTimers()
    const id = path.replace(/\/$/, '').split('/')[3] || ''
    const projectId = String(data?.project ?? id)
    sandbox = {
      path,
      query: query instanceof URLSearchParams ? query : new URLSearchParams(String(query ?? '').replace(/^\?/, '')),
      projectId,
      name: String(data?.name ?? projectId),
      member: Boolean(data?.member),
      canManage: Boolean(data?.canManage),
      started: false,
      opening: false,
      settled: false,
      statusState: null,
      sid: null,
      warnInMs: null,
      failedStage: null,
      failedReason: null,
      app: null,
      saved: null,
      capStopsAtMs: null,
      stoppedByCap: false,
      creditsOutUntilMs: null,
      notice: null,
      problem: null,
      failures: 0,
      retryAt: 0,
      tryingAgain: false,
      spent: cv.NONE_SPENT,
      startedHere: false,
      reopens: 0,
      phaseSince: now(),
      entered: { href: '', atMs: 0 },
      stopUnsaved: { files: 0, message: '' },
      rival: null,
      pollTimer: null,
      tickTimer: null,
      retryTimer: null,
      reopenTimer: null,
      prevState: null
    }
    renderSandbox()
    scheduleTick()
    void (async () => {
      await poll()
      if (!sandbox || sandbox.opening) return
      if (!sandbox.problem && cv.opensOnArrival({ state: sandbox.statusState, member: sandbox.member })) await openSandbox()
      if (!sandbox) return
      sandbox.settled = true
      renderSandbox()
      schedulePoll()
    })()
  }

  function showSandboxError(path, error) {
    const id = path.replace(/\/$/, '').split('/')[3] || ''
    sandbox = null
    say([row('sandbox', 'error', error, id, '', '0', '0', 'failed', '', 'none', '', '', '', '', '', '', '', '', '')])
  }

  return { openEditor, editorAct, loadSandbox, sandboxAct, showSandboxError, stop, leaveNow, _state: () => ({ editor, sandbox }) }
}

export { draftOfParams, draftOfInput, deepLinkOf, safePath, errorText, GITHUB_WEB }
