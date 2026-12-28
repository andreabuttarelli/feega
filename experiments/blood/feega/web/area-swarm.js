export {}

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
const bit = (v) => (v ? '1' : '0')
const num = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0)
const sayRows = (rows) => {
  if (typeof globalThis.feegaSay === 'function') globalThis.feegaSay('swarm', rows)
}

const Act = { Hover: 'hover', Click: 'click', Scroll: 'scroll', Type: 'type' }
const Screen = { Desktop: 'desktop', Phone: 'phone' }
const Severity = { Friction: 'friction', Blocker: 'blocker' }
const ActionKind = { Click: 'click', Type: 'type', Scroll: 'scroll', Go: 'go', Note: 'note', Done: 'done' }
const Role = { Link: 'link', Button: 'button', Input: 'input' }
const METERS = ['patience', 'satisfaction', 'frustration', 'confusion']
const Trait = { Neutral: 'neutral', Skeptical: 'skeptical', Hurried: 'hurried', Eager: 'eager' }
const Buy = { Yes: 'yes', Maybe: 'maybe', No: 'no' }
const Price = { Cheap: 'cheap', Fair: 'fair', Expensive: 'expensive' }
const FindingKind = { Test: 'test', Review: 'review' }
const ReviewStatus = { Open: 'open', MaybeFixed: 'maybe-fixed', Resolved: 'resolved' }

const AVATAR_FACES = ['wide', 'dot', 'wink', 'sleepy', 'squint', 'curious', 'smile', 'grin', 'happy', 'laugh', 'sad', 'visor', 'focus', 'surprise']
const AVATAR_COLORS = ['#f97316', '#2563eb', '#64748b', '#fdba74', '#1e40af', '#cbd5e1', '#c2410c', '#93c5fd', '#3f3f46']
const LOOK_COUNT = AVATAR_FACES.length * AVATAR_COLORS.length
const FNV_OFFSET = 2166136261
const FNV_PRIME = 16777619

function hashOf(seed) {
  let hash = FNV_OFFSET
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), FNV_PRIME) >>> 0
  return hash
}

const lookAt = (slot) => ({ face: AVATAR_FACES[slot % AVATAR_FACES.length], color: AVATAR_COLORS[slot % AVATAR_COLORS.length], faceIndex: slot % AVATAR_FACES.length, colorIndex: slot % AVATAR_COLORS.length })
const homeOf = (seed) => hashOf(seed) % LOOK_COUNT
const homeLookOf = (seed) => lookAt(homeOf(seed))

function assignLooks(seeds) {
  const taken = new Set()
  const faces = new Set()
  return seeds.map((seed) => {
    const wantsNewFace = faces.size < AVATAR_FACES.length
    let slot = homeOf(seed)
    while ((taken.has(slot) || (wantsNewFace && faces.has(AVATAR_FACES[slot % AVATAR_FACES.length]))) && taken.size < LOOK_COUNT) slot = (slot + 1) % LOOK_COUNT
    taken.add(slot)
    faces.add(AVATAR_FACES[slot % AVATAR_FACES.length])
    return lookAt(slot)
  })
}

const TRAIT_START = {
  [Trait.Neutral]: { patience: 70, satisfaction: 50, frustration: 10, confusion: 10 },
  [Trait.Skeptical]: { patience: 35, satisfaction: 40, frustration: 20, confusion: 15 },
  [Trait.Hurried]: { patience: 45, satisfaction: 50, frustration: 15, confusion: 10 },
  [Trait.Eager]: { patience: 85, satisfaction: 60, frustration: 5, confusion: 5 }
}

const RULES = {
  'slow page': { patience: -12 },
  'page error': { frustration: 25, satisfaction: -10 },
  'same page again': { confusion: 15 },
  'no progress': { patience: -8 },
  progress: { satisfaction: 12, frustration: -5 },
  'goal reached': { satisfaction: 30, frustration: -15 }
}

const ERROR_TEXT = /\b404\b|not found|went wrong|something broke|error|invalid|try again|failed/i
const MOOD_MAX = 100
const AGENT_STEP_LIMIT = 20
const SLOW_PAGE_MS = 2000
const ABANDON_FRUSTRATION = MOOD_MAX
const clamp = (value, low, high) => Math.min(Math.max(value, low), high)

const startMood = (trait = Trait.Neutral) => ({ ...TRAIT_START[trait] })
const applyDelta = (mood, delta) => Object.fromEntries(METERS.map((meter) => [meter, clamp(mood[meter] + (delta[meter] ?? 0), 0, MOOD_MAX)]))
const limitAgent = (delta) => Object.fromEntries(METERS.flatMap((meter) => (typeof delta[meter] === 'number' && Number.isFinite(delta[meter]) ? [[meter, clamp(delta[meter], -AGENT_STEP_LIMIT, AGENT_STEP_LIMIT)]] : [])))
const abandoned = (mood) => mood.patience <= 0 || mood.frustration >= ABANDON_FRUSTRATION
const pathOf = (url) => {
  try {
    return new URL(url, 'http://x').pathname
  } catch {
    return url
  }
}
const goalPath = (url) => String(url ?? '').split('?')[0]
const mentions = (glance, words) => {
  const hay = `${glance.url} ${glance.title}`.toLowerCase().replace(/[^a-z0-9]/g, '')
  return words.some((word) => hay.includes(word.toLowerCase().replace(/[^a-z0-9]/g, '')))
}

function signalsOf(facts) {
  const found = []
  if (facts.before === null) return found
  const changed = goalPath(facts.now.url) !== goalPath(facts.before.url)
  const seen = facts.visited.map(goalPath).includes(goalPath(facts.now.url))
  if ((facts.now.loadMs ?? 0) > SLOW_PAGE_MS) found.push('slow page')
  if (ERROR_TEXT.test(facts.now.text) && !ERROR_TEXT.test(facts.before.text)) found.push('page error')
  if (changed && seen) found.push('same page again')
  if (changed && !seen && mentions(facts.now, facts.goalWords)) found.push('progress')
  const advanced = (changed && !seen) || facts.typed || facts.now.text !== facts.before.text
  if (!advanced && !found.includes('page error')) found.push('no progress')
  return found
}

function worstDrop(timeline) {
  const score = (point) => point.mood.patience + point.mood.satisfaction - point.mood.frustration - point.mood.confusion
  let worst = null
  for (let i = 1; i < timeline.length; i++) {
    const drop = score(timeline[i - 1]) - score(timeline[i])
    if (drop > 0 && (worst === null || drop > worst.drop)) worst = { point: timeline[i], drop }
  }
  return worst?.point ?? null
}

const GOAL_WORDS = [
  { goal: /sign ?up|register|join|create (an )?account|onboard/i, words: ['sign up', 'signup', 'register', 'start free', 'create account', 'get started', 'join'] },
  { goal: /contact|reach|message|support/i, words: ['contact', 'say hello', 'message', 'support'] },
  { goal: /price|pricing|cost|plan/i, words: ['pricing', 'price', 'plans', 'plan'] }
]

function wantedWords(goal) {
  const row = GOAL_WORDS.find((one) => one.goal.test(goal))
  return row ? row.words : goal.toLowerCase().split(/\W+/).filter((word) => word.length > 3)
}

const isObject = (value) => typeof value === 'object' && value !== null
const isText = (value) => typeof value === 'string' && value !== ''
const isFraction = (value) => typeof value === 'number' && Number.isFinite(value)
const oneOf = (values, value) => Object.values(values).find((one) => one === value) ?? null
const rating = (value) => (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5 ? value : null)
const NO_OBJECTION = /^(none|no objections?|nothing|n\/a|na)(\s+(really|in particular|major|significant))?\s*([,.:;!\u2013\u2014-].*)?$/i
const hasObjection = (text) => text.trim() !== '' && !NO_OBJECTION.test(text.trim())
const mean = (values) => (values.length === 0 ? null : Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10)

function aggregateOf(verdicts) {
  const objections = new Map()
  verdicts.filter((v) => hasObjection(v.topObjection)).forEach((v) => objections.set(v.topObjection, (objections.get(v.topObjection) ?? 0) + 1))
  const top = [...objections].sort((a, b) => b[1] - a[1])[0]
  return {
    buy: { [Buy.Yes]: verdicts.filter((v) => v.wouldBuy === Buy.Yes).length, [Buy.Maybe]: verdicts.filter((v) => v.wouldBuy === Buy.Maybe).length, [Buy.No]: verdicts.filter((v) => v.wouldBuy === Buy.No).length },
    needFit: mean(verdicts.map((v) => v.needFit)),
    nps: mean(verdicts.map((v) => v.nps)),
    objection: top ? top[0] : null,
    count: verdicts.length
  }
}

function parseVerdict(raw) {
  if (!isObject(raw)) return null
  const wouldBuy = oneOf(Buy, raw.would_buy)
  const signUp = raw.would_sign_up === 'yes' || raw.would_sign_up === true ? true : raw.would_sign_up === 'no' || raw.would_sign_up === false ? false : null
  const needFit = rating(raw.need_fit)
  const trust = rating(raw.trust)
  let price = null
  if (raw.price_reaction !== undefined && raw.price_reaction !== null) {
    const reaction = isObject(raw.price_reaction) ? oneOf(Price, raw.price_reaction.reaction) : null
    if (!(reaction && isObject(raw.price_reaction) && typeof raw.price_reaction.reason === 'string' && raw.price_reaction.reason.trim() !== '')) return null
    price = { reaction, reason: raw.price_reaction.reason }
  }
  const nps = raw.nps
  if (!wouldBuy || signUp === null || !needFit || !trust || !isText(raw.top_objection) || !isText(raw.what_would_change_my_mind) || !isText(raw.quote) || typeof nps !== 'number' || !Number.isInteger(nps) || nps < 0 || nps > 10) return null
  return { wouldBuy, wouldSignUp: signUp, needFit, price, trust, topObjection: raw.top_objection, changeMyMind: raw.what_would_change_my_mind, quote: raw.quote, nps }
}

const reportPathOf = (row) => (row.timeline ?? []).map((point) => point.url.split('?')[0]).filter((url, i, all) => i === 0 || url !== all[i - 1]).join(' → ')
const moodLine = (row) => {
  const last = row.timeline?.at(-1)?.mood
  return last ? METERS.map((meter) => `${meter} ${last[meter]}`).join(', ') : ''
}

function verdictLines(verdict) {
  return [
    `- Would buy: ${verdict.wouldBuy}. Would sign up: ${verdict.wouldSignUp ? 'yes' : 'no'}. Need fit ${verdict.needFit}/5. Trust ${verdict.trust}/5. NPS ${verdict.nps}/10.`,
    ...(verdict.price ? [`- Price: ${verdict.price.reaction}, ${verdict.price.reason}`] : []),
    ...(hasObjection(verdict.topObjection) ? [`- Top objection: ${verdict.topObjection}`] : []),
    `- What would change my mind: ${verdict.changeMyMind}`,
    `> ${verdict.quote}`
  ]
}

function personaLines(row) {
  const status = row.abandoned ? 'abandoned' : row.success ? 'got what they came for' : 'stuck'
  return [
    `## ${row.persona.name}: ${row.persona.goal}`,
    `- Result: ${status}. ${row.summary}`,
    ...(reportPathOf(row) ? [`- Path: ${reportPathOf(row)}`] : []),
    ...(moodLine(row) ? [`- Mood at the end: ${moodLine(row)}`] : []),
    ...(row.worst ? [`- Mood dropped most at ${row.worst.url.split('?')[0]}, step ${row.worst.step}`] : []),
    ...(row.verdict ? verdictLines(row.verdict) : []),
    ''
  ]
}

function reportMarkdown(summary) {
  const verdicts = summary.personas.flatMap((row) => (row.verdict ? [row.verdict] : []))
  const all = aggregateOf(verdicts)
  const passed = summary.personas.filter((row) => row.success).length
  const top = [
    '# UX test report',
    '',
    `${passed} of ${summary.personas.length} got what they came for.`,
    ...(all.count > 0 ? [`Buy intent: ${all.buy.yes} yes, ${all.buy.maybe} maybe, ${all.buy.no} no. Average need fit ${all.needFit}/5. Average NPS ${all.nps}/10.${all.objection ? ` Most common objection: ${all.objection}` : ''}`] : []),
    ''
  ]
  const findings = summary.findings.map((one) => `- ${one.persona.name} on ${one.route}${one.severity === Severity.Blocker ? ' (blocker)' : ''}: ${one.note}`)
  return [...top, ...summary.personas.flatMap(personaLines), '## Findings', ...(findings.length > 0 ? findings : ['- None']), ''].join('\n')
}

const MAX_RUNS = 10
const runOf = (summary, at) => ({
  at,
  names: summary.personas.map((row) => row.persona.name),
  yes: aggregateOf(summary.personas.flatMap((row) => (row.verdict ? [row.verdict] : []))).buy[Buy.Yes],
  total: summary.personas.length,
  report: reportMarkdown(summary)
})
const pushRun = (runs, run) => [run, ...runs].slice(0, MAX_RUNS)
const isRun = (raw) => {
  const run = raw
  return typeof run === 'object' && run !== null && Number.isFinite(run.at) && Array.isArray(run.names) && run.names.every((name) => typeof name === 'string') && Number.isFinite(run.yes) && Number.isFinite(run.total) && typeof run.report === 'string'
}
const parseRuns = (raw) => (Array.isArray(raw) ? raw.filter(isRun).slice(0, MAX_RUNS) : [])

const avatarSeedOf = (persona) => persona.seed || persona.slug
const MAPPING = {
  patience: { meter: 'patience', start: { 1: 20, 2: 40, 3: 60, 4: 75, 5: 90 } },
  techSavvy: { meter: 'confusion', start: { 5: 4, 4: 8, 3: 15, 2: 25, 1: 35 } },
  priceSensitivity: {
    brief: {
      1: 'Price barely matters: call anything near what you would pay cheap or fair.',
      2: 'Price matters a little: call a price fair if it is near what you would pay.',
      3: 'Price matters: cheap under what you would pay, fair near it, expensive above it.',
      4: 'Price matters a lot: call anything above what you would pay expensive.',
      5: 'Price is decisive: expect expensive, and call it fair only when it is clearly under what you would pay.'
    }
  }
}
const SCREENS = { desktop: Screen.Desktop, tablet: Screen.Desktop, phone: Screen.Phone }
const NEUTRAL = { patience: 70, satisfaction: 50, frustration: 10, confusion: 10 }
const screenOf = (device) => SCREENS[device] ?? Screen.Desktop

function moodOf(persona) {
  return {
    ...NEUTRAL,
    patience: MAPPING.patience.start[persona.patience] ?? 60,
    confusion: MAPPING.techSavvy.start[persona.techSavvy] ?? 15
  }
}

function briefOf(persona) {
  const lines = [
    `${persona.name}, ${persona.role}${persona.companyType ? ` at ${persona.companyType}` : ''}.`,
    persona.goals && `Goals: ${persona.goals}`,
    persona.frustrations && `Frustrations: ${persona.frustrations}`,
    persona.wouldPay && `Would pay: ${persona.wouldPay}.`,
    MAPPING.priceSensitivity.brief[persona.priceSensitivity] ?? MAPPING.priceSensitivity.brief[3],
    persona.notes && `Notes: ${persona.notes}`
  ]
  return lines.filter(Boolean).join('\n')
}

const specOf = (persona) => ({
  name: persona.name,
  goal: (persona.goals ?? '').split('\n')[0].trim() || `Do what a ${persona.role} came here to do`,
  device: screenOf(persona.device),
  mood: moodOf(persona),
  brief: briefOf(persona),
  seed: avatarSeedOf(persona)
})

const MAX_STEPS = 12
const MAX_PERSONAS = 6
const TRAITS = [Trait.Skeptical, Trait.Neutral, Trait.Hurried, Trait.Eager, Trait.Neutral, Trait.Skeptical]
const SUGGESTED = [
  { label: 'Sign up', goal: 'Sign up for the product from the landing page and finish onboarding', screen: Screen.Desktop },
  { label: 'Find the price', goal: 'Find out how much it costs', screen: Screen.Phone },
  { label: 'Get in touch', goal: 'Contact the team with a question', screen: Screen.Desktop }
]
const LOOKS = [
  { name: 'Ada', color: '#ff6a1a' },
  { name: 'Bo', color: '#3d7bff' },
  { name: 'Cleo', color: '#1fa971' },
  { name: 'Dev', color: '#8a8a8a' },
  { name: 'Eli', color: '#e8b400' },
  { name: 'Fay', color: '#ef476f' }
]

function personasOf(rows, start) {
  return rows
    .map((row) => ({ ...row, goal: (row.goal ?? '').trim() }))
    .filter((row) => row.goal !== '')
    .slice(0, MAX_PERSONAS)
    .map((row, index) => {
      const name = row.name ?? LOOKS[index].name
      return {
        id: name.toLowerCase(),
        name,
        goal: row.goal,
        screen: row.screen,
        color: LOOKS[index].color,
        initial: name[0],
        start: row.start ?? start,
        maxSteps: MAX_STEPS,
        trait: TRAITS[index],
        ...(row.mood ? { mood: row.mood } : {}),
        ...(row.brief ? { brief: row.brief } : {}),
        ...(row.seed ? { seed: row.seed } : {})
      }
    })
}

const EXAMPLE_PROMPT = 'Test the signup with 3 personas: a skeptical founder on desktop, a designer on phone, a PM in a hurry'
const DEMO_ROWS = SUGGESTED.map((one) => ({ goal: one.goal, screen: one.screen }))
const personaPrompt = (slugs) => `Test my app with my saved personas: call feega_swarm start with slugs ${JSON.stringify(slugs)}.`

function swarmFixPrompt(finding, file) {
  const where = file === null ? '' : ` (${file})`
  return [
    `Fix a problem on the page ${finding.route}${where}.`,
    `Problem: A test agent, ${finding.persona.name} (${finding.persona.goal}), got stuck. ${finding.note}`,
    ...(finding.size === Screen.Phone ? ['Seen on a phone screen.'] : []),
    'Find the cause in the code and fix it.'
  ].join('\n')
}

const METER_COLOR = { patience: '#3d7bff', satisfaction: '#1fa971', frustration: '#ef476f', confusion: '#e8b400' }
const moodTitle = (mood) => METERS.map((meter) => `${meter} ${Math.round(mood[meter])}`).join(' · ')

const folkOf = (personas) => Object.fromEntries(personas.map((one) => [one.slug, { name: one.name, seed: avatarSeedOf(one) }]))
const lookOf = (slug, folk) => ({ name: folk[slug]?.name ?? slug, seed: folk[slug]?.seed ?? slug })
const fromTest = (finding) => ({ id: finding.id, kind: FindingKind.Test, persona: finding.persona.id, look: { name: finding.persona.name, seed: finding.persona.seed ?? finding.persona.id }, route: finding.route, note: finding.note, severity: finding.severity })
const fromReview = (note, folk) => ({ id: note.id, kind: FindingKind.Review, persona: note.persona, look: lookOf(note.persona, folk), route: note.route, note: note.text, severity: note.severity, status: note.status, source: note.source, selector: note.selector, device: note.device })
const findingsOf = (tested, reviewed, folk = {}) => [...tested.map(fromTest), ...reviewed.filter((note) => note.status !== ReviewStatus.Resolved).map((note) => fromReview(note, folk))]
const uniqueSorted = (values) => [...new Set(values)].sort()
const optionsOf = (list) => ({ personas: uniqueSorted(list.map((one) => one.persona)), routes: uniqueSorted(list.map((one) => one.route)) })

function fixNotePrompt(note, file) {
  const device = note.device ?? 'desktop'
  return [
    `Fix a problem on the page ${note.route}${file ? ` (${file})` : ''}${note.source ? `, at ${note.source}` : ''}.`,
    `Problem, from the persona ${note.persona} (${note.severity}): ${note.text}`,
    'Find the cause in the code and fix it.',
    `Then check it again: call feega_review screen with route ${note.route}, persona ${note.persona} and device ${device}. If the problem is gone, call feega_review note with id ${note.id} and status resolved. If it is still there, call it with id ${note.id} and the updated text.`
  ].join('\n')
}

function reviewPrompt(route, persona, device, notes) {
  const mine = notes.filter((note) => note.route === route && note.persona === persona && note.status !== ReviewStatus.Resolved)
  return [
    `Review ${route} again as the persona ${persona} on ${device}: call feega_review screen with route ${route}, persona ${persona} and device ${device}.`,
    'Earlier notes, now maybe fixed. Look at the new screen and check each one:',
    ...mine.map((note) => `- ${note.id}: ${note.text}${note.source ? ` (${note.source})` : ''}`),
    'For each note that is fixed, call feega_review note with its id and status resolved. For each that is not, call it with its id and the updated text. Add new notes for new problems.'
  ].join('\n')
}

function spotOf(raw) {
  return isObject(raw) && isFraction(raw.x) && isFraction(raw.y) ? { x: raw.x, y: raw.y } : null
}

function stepOf(raw) {
  if (!isObject(raw) || !isObject(raw.target)) return null
  const act = oneOf(Act, raw.act)
  const at = spotOf(raw.target.at)
  if (act === null || at === null || !isText(raw.route)) return null
  return { act, route: raw.route, target: { ...(isText(raw.target.text) ? { text: raw.target.text } : {}), at }, ...(isText(raw.to) ? { to: raw.to } : {}), ...(typeof raw.value === 'string' ? { value: raw.value } : {}), ...(isFraction(raw.by) ? { by: raw.by } : {}) }
}

function findingOf(raw, steps) {
  if (!isObject(raw)) return null
  const at = spotOf(raw.at)
  const severity = oneOf(Severity, raw.severity)
  const afterStep = raw.afterStep
  if (at === null || severity === null || !isText(raw.note) || !isText(raw.route) || !Number.isInteger(afterStep) || afterStep < 0 || afterStep >= steps) return null
  return { afterStep, route: raw.route, at, note: raw.note, severity }
}

function personaOf(raw) {
  const screen = isObject(raw) ? oneOf(Screen, raw.screen) : null
  if (!isObject(raw) || screen === null || !isText(raw.id) || !isText(raw.name) || !isText(raw.goal) || !isText(raw.color)) return null
  return { id: raw.id, name: raw.name, goal: raw.goal, screen, color: raw.color, initial: isText(raw.initial) ? raw.initial : raw.name[0].toUpperCase(), ...(isText(raw.seed) ? { seed: raw.seed } : {}) }
}

function runOfScenario(raw, known) {
  if (!isObject(raw) || !isText(raw.persona) || !known.has(raw.persona) || !isFraction(raw.startMs) || !Array.isArray(raw.steps) || !isObject(raw.outcome)) return null
  const steps = raw.steps.map(stepOf)
  const findings = (Array.isArray(raw.findings) ? raw.findings : []).map((one) => findingOf(one, steps.length))
  if (steps.length === 0 || steps.includes(null) || findings.includes(null) || typeof raw.outcome.success !== 'boolean' || !isText(raw.outcome.summary)) return null
  return { persona: raw.persona, startMs: raw.startMs, steps, findings, outcome: { success: raw.outcome.success, summary: raw.outcome.summary } }
}

function parseScenario(text) {
  let raw
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(raw) || !Array.isArray(raw.personas) || !Array.isArray(raw.runs) || raw.personas.length === 0) return null
  const personas = raw.personas.map(personaOf)
  if (personas.includes(null)) return null
  const known = new Set(personas.map((p) => p.id))
  const runs = raw.runs.map((one) => runOfScenario(one, known))
  return runs.includes(null) ? null : { personas, runs }
}

const PACE = { moveMinMs: 600, moveMaxMs: 1200, crossCardMs: 1150, clickPauseMs: 700, hoverMs: 900, scrollMs: 1200, typeLeadMs: 300, typeCharMs: 80, typeMaxMs: 1800, gapMs: 350 }
const ENTRY = { x: 0.5, y: -0.1 }
const ARC_RATIO = 0.08
const JITTER_SPAN_MS = 500
const PI = Math.PI
const Phase = { Waiting: 'waiting', Moving: 'moving', Acting: 'acting', Done: 'done' }
const sizeOfScreen = (screen) => (screen === Screen.Phone ? 'phone' : 'desktop')

const engineHashOf = (text) => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7)
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2)
const refOf = (persona, step) => ({ route: step.route, size: sizeOfScreen(persona.screen), target: step.target })
const utf16Len = (text) => String(text).length

function moveMs(persona, run, index) {
  const crosses = index === 0 || run.steps[index - 1].route !== run.steps[index].route
  if (crosses) return PACE.crossCardMs
  return Math.min(PACE.moveMaxMs, PACE.moveMinMs + (engineHashOf(`${persona.id}:${index}`) % JITTER_SPAN_MS))
}

function actMs(step) {
  if (step.act === Act.Type) return PACE.typeLeadMs + Math.min(utf16Len(step.value ?? '') * PACE.typeCharMs, PACE.typeMaxMs) + PACE.clickPauseMs / 2
  const byAct = { [Act.Click]: PACE.clickPauseMs, [Act.Hover]: PACE.hoverMs, [Act.Scroll]: PACE.scrollMs }
  return byAct[step.act]
}

function compile(scenario) {
  const segments = []
  for (const run of scenario.runs) {
    const persona = scenario.personas.find((p) => p.id === run.persona)
    if (!persona) continue
    let clock = run.startMs
    run.steps.forEach((step, index) => {
      const moveEnd = clock + moveMs(persona, run, index)
      const actEnd = moveEnd + actMs(step)
      segments.push({ persona: persona.id, index, step, moveStart: clock, moveEnd, actEnd })
      clock = actEnd + PACE.gapMs
    })
  }
  return { scenario, segments, end: Math.max(0, ...segments.map((s) => s.actEnd)) }
}

const notedOf = (persona, run) => run.findings.map((finding, i) => ({ ...finding, id: `${persona.id}:${i}`, persona, size: sizeOfScreen(persona.screen) }))

function stateOf(timeline, run, t) {
  const persona = timeline.scenario.personas.find((p) => p.id === run.persona) ?? timeline.scenario.personas[0]
  const own = timeline.segments.filter((s) => s.persona === persona.id)
  if (own.length === 0) return { persona, phase: Phase.Waiting, index: 0, progress: 0, from: null, to: { route: '', size: 'desktop', target: { at: ENTRY } }, findings: [], crossed: [] }
  const started = own.filter((s) => s.moveStart <= t)
  const current = started.at(-1) ?? own[0]
  const finished = own.at(-1).actEnd <= t
  const to = refOf(persona, current.step)
  const from = current.index === 0 ? null : refOf(persona, own[current.index - 1].step)
  const settled = { findings: notedOf(persona, run).filter((f) => f.afterStep < own.length && own[f.afterStep].actEnd <= t), crossed: own.filter((s) => s.step.to && s.moveEnd <= t).map((s) => ({ from: s.step.route, to: s.step.to, persona: persona.id })) }
  const base = { persona, index: current.index, from, to, ...settled }
  if (started.length === 0) return { ...base, phase: Phase.Waiting, progress: 0 }
  if (finished) return { ...base, phase: Phase.Done, progress: 1 }
  if (t < current.moveEnd) return { ...base, phase: Phase.Moving, progress: ease((t - current.moveStart) / (current.moveEnd - current.moveStart)) }
  return { ...base, phase: Phase.Acting, progress: 1 }
}

const stateAt = (timeline, t) => timeline.scenario.runs.map((run) => stateOf(timeline, run, t))
const dueAt = (timeline, from, to) => timeline.segments.filter((s) => s.moveEnd > from && s.moveEnd <= to).map((s) => ({ persona: s.persona, index: s.index, step: s.step }))

function cursorAt(state, resolve) {
  if (state.phase === Phase.Waiting) return null
  const end = resolve(state.to)
  if (state.progress >= 1) return end
  const start = resolve(state.from ?? { ...state.to, target: { at: ENTRY } })
  const dx = end.x - start.x
  const dy = end.y - start.y
  const bend = (engineHashOf(`${state.persona.id}:${state.index}`) % 2 === 0 ? 1 : -1) * ARC_RATIO * Math.sin(PI * state.progress)
  return { x: start.x + dx * state.progress - dy * bend, y: start.y + dy * state.progress + dx * bend }
}

function summaryOf(scenario) {
  const own = scenario.runs.map((run) => ({ run, persona: scenario.personas.find((p) => p.id === run.persona) })).filter((one) => one.persona)
  return {
    personas: own.map(({ run, persona }) => ({ persona, success: run.outcome.success, steps: run.steps.length, summary: run.outcome.summary })),
    findings: own.flatMap(({ run, persona }) => notedOf(persona, run))
  }
}

const SWARM_ZOOM = 0.55
const BUBBLE_GAP = 28
const NOTE_PX = { width: 230, height: 84 }
const NOTE_SCALE = 0.72
const bubbleSize = (zoom) => ({ width: (NOTE_PX.width * NOTE_SCALE) / zoom, height: (NOTE_PX.height * NOTE_SCALE) / zoom })
const clampNum = (value, low, high) => Math.min(Math.max(value, low), Math.max(low, high))
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
const centreOf = (box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 })
const boxDistance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

function placeBubble({ anchor, size, card, taken }) {
  const right = card.x + card.width
  const below = card.y + card.height
  const alongY = clampNum(anchor.y - size.height / 2, card.y, below - size.height)
  const alongX = clampNum(anchor.x - size.width / 2, card.x, right - size.width)
  const candidates = [
    { x: right + BUBBLE_GAP, y: alongY, ...size },
    { x: card.x - BUBBLE_GAP - size.width, y: alongY, ...size },
    { x: alongX, y: card.y - BUBBLE_GAP - size.height, ...size },
    { x: alongX, y: below + BUBBLE_GAP, ...size }
  ]
  const free = candidates.filter((one) => !taken.some((other) => overlaps(one, other))).sort((a, b) => boxDistance(centreOf(a), anchor) - boxDistance(centreOf(b), anchor))
  return free[0] ?? candidates[0]
}

const FLIGHT_MIN_MS = 800
const FLIGHT_MAX_MS = 1200
const FLIGHT_PIXELS_PER_MS = 4
const BRIDGE_STEPS = 24
const BRIDGE_REACH_RATIO = 0.4
const flightMs = (distance) => Math.min(FLIGHT_MAX_MS, Math.max(FLIGHT_MIN_MS, FLIGHT_MIN_MS + distance / FLIGHT_PIXELS_PER_MS - 200))
const lengthOf = (path) => path.slice(1).reduce((sum, point, i) => sum + Math.hypot(point.x - path[i].x, point.y - path[i].y), 0)

function pointAlong(path, t) {
  const goal = lengthOf(path) * Math.min(1, Math.max(0, t))
  let walked = 0
  for (let i = 1; i < path.length; i++) {
    const leg = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y)
    if (walked + leg >= goal && leg > 0) {
      const k = (goal - walked) / leg
      return { x: path[i - 1].x + (path[i].x - path[i - 1].x) * k, y: path[i - 1].y + (path[i].y - path[i - 1].y) * k }
    }
    walked += leg
  }
  return path.at(-1)
}

function bridgeBetween(from, to) {
  const rightward = to.x >= from.x
  const start = { x: rightward ? from.x + from.width : from.x, y: from.y + from.height / 3 }
  const end = { x: rightward ? to.x : to.x + to.width, y: to.y + to.height / 3 }
  const reach = Math.abs(end.x - start.x) * BRIDGE_REACH_RATIO * (rightward ? 1 : -1)
  const c1 = { x: start.x + reach, y: start.y }
  const c2 = { x: end.x - reach, y: end.y }
  return Array.from({ length: BRIDGE_STEPS + 1 }, (_, i) => {
    const t = i / BRIDGE_STEPS
    const u = 1 - t
    return { x: u ** 3 * start.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t ** 3 * end.x, y: u ** 3 * start.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t ** 3 * end.y }
  })
}

const crumbsOf = (routes) => routes.filter((route, i) => i === 0 || route !== routes[i - 1])

const CameraMode = { Off: 'off', Follow: 'follow', Once: 'once' }
const CameraEvent = { Toggle: 'toggle', Gesture: 'gesture', Focus: 'focus', Focused: 'focused' }
const CAMERA_NEXT = {
  [CameraEvent.Toggle]: { off: CameraMode.Follow, follow: CameraMode.Off, once: CameraMode.Follow },
  [CameraEvent.Gesture]: { off: CameraMode.Off, follow: CameraMode.Off, once: CameraMode.Off },
  [CameraEvent.Focus]: { off: CameraMode.Once, follow: CameraMode.Follow, once: CameraMode.Once },
  [CameraEvent.Focused]: { off: CameraMode.Off, follow: CameraMode.Follow, once: CameraMode.Off }
}
const nextMode = (mode, event) => CAMERA_NEXT[event][mode]
const movesCamera = (mode) => mode === CameraMode.Follow

const HOLD_MS = 3500
function spotlight() {
  let holder = null
  let since = 0
  return {
    claim(id, now, active) {
      if (holder === id) return true
      const free = holder === null || !active.includes(holder) || now - since >= HOLD_MS
      if (!free) return false
      holder = id
      since = now
      return true
    }
  }
}

const allowedOrigin = (url, current) => {
  let target
  try {
    target = new URL(url, current)
  } catch {
    return false
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return false
  return target.origin === new URL(current).origin
}

function mcpPilot(offer) {
  const waiting = new Map()
  return {
    decide: (turn, say) => new Promise((resolve) => {
      waiting.set(turn.persona.id, { resolve, say })
      offer(turn)
    }),
    deliver(persona, action) {
      const asked = waiting.get(persona)
      if (!asked) return
      if (action.kind === ActionKind.Note) {
        void asked.say(action.text, action.severity)
        return
      }
      waiting.delete(persona)
      asked.resolve(action)
    },
    release() {
      for (const [, asked] of waiting) asked.resolve({ kind: ActionKind.Done, success: false, summary: 'The agent stopped answering' })
      waiting.clear()
    }
  }
}

const SCROLL_DY = 600
const MIN_TAP_PX = 32
const MIN_SCORE = 1
const SUMMARY_CHARS = 90
const STUB_ERROR_TEXT = /went wrong|error|invalid|try again|failed|could not|not valid/i
const SUBMIT_WORDS = ['create', 'sign up', 'send', 'submit', 'continue', 'start', 'register', 'save', 'next']
const FAKE_BY_HINT = [
  [/e-?mail/i, 'test@example.com'],
  [/pass/i, 'test-password-123'],
  [/name/i, 'Test Persona'],
  [/phone|tel/i, '555 0100'],
  [/message|comment|note/i, 'Hello, this is a test message.']
]
const FALLBACK_TEXT = 'test'
const PRICE_TEXT = /\d+\s*(a|per|\/)\s*(month|year)|[$€£]\s?\d+/i
const RATING_STEP = 25
const NPS_SATISFACTION_DIVISOR = 10
const NPS_FRUSTRATION_DIVISOR = 20
const BUY_SATISFACTION = 60
const applyWin = (mood) => applyDelta(mood, RULES['goal reached'])
const rate = (value) => Math.min(5, Math.max(1, Math.round(value)))

function stubVerdict(goal, success, mood, reason, sawPrice) {
  const wouldBuy = !success ? Buy.No : mood.satisfaction >= BUY_SATISFACTION ? Buy.Yes : Buy.Maybe
  return {
    wouldBuy,
    wouldSignUp: success,
    needFit: rate(1 + mood.satisfaction / RATING_STEP),
    price: sawPrice ? { reaction: Price.Fair, reason: 'A price was shown and nothing about it was alarming' } : null,
    trust: rate(5 - mood.frustration / RATING_STEP),
    topObjection: success ? 'None, it did what I came for' : reason,
    changeMyMind: success ? 'Nothing, I would carry on' : 'A page where I can do this without trouble',
    quote: success ? `I got what I came for: ${goal.toLowerCase()}.` : `Looks nice but I couldn't ${goal.toLowerCase()}, so I left.`,
    nps: Math.min(10, Math.max(0, Math.round(mood.satisfaction / NPS_SATISFACTION_DIVISOR - mood.frustration / NPS_FRUSTRATION_DIVISOR)))
  }
}

const squash = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '')
const scoreOf = (element, words) => {
  const label = squash(`${element.text} ${element.href ?? ''}`)
  return words.reduce((sum, word) => sum + (label.includes(squash(word)) ? 1 : 0), 0)
}
const best = (elements, words, roles) =>
  elements
    .filter((element) => roles.includes(element.role))
    .map((element) => ({ element, score: scoreOf(element, words) }))
    .filter(({ score }) => score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)[0]?.element ?? null
const fakeFor = (element) => FAKE_BY_HINT.find(([hint]) => hint.test(`${element.text} ${element.type ?? ''}`))?.[1] ?? FALLBACK_TEXT

function stubPilot() {
  const memory = new Map()
  const of = (id) => {
    if (!memory.has(id)) memory.set(id, { clicked: new Set(), filled: new Set(), submitted: false, scrolled: new Set(), sawPrice: false })
    return memory.get(id)
  }
  async function afterSubmit(turn, say) {
    const error = STUB_ERROR_TEXT.exec(turn.text)
    if (!error) return { kind: ActionKind.Done, success: true, summary: `Finished: ${turn.persona.goal} (on ${turn.url})`, verdict: stubVerdict(turn.persona.goal, true, applyWin(turn.mood), '', of(turn.persona.id).sawPrice) }
    const shown = turn.text.split('\n').find((line) => STUB_ERROR_TEXT.test(line))?.trim().slice(0, SUMMARY_CHARS) ?? error[0]
    await say(`The page showed an error after the form was sent: ${shown}`, Severity.Blocker)
    return { kind: ActionKind.Done, success: false, summary: shown, verdict: stubVerdict(turn.persona.goal, false, turn.mood, shown, of(turn.persona.id).sawPrice) }
  }
  async function click(turn, element, say) {
    const mine = of(turn.persona.id)
    mine.clicked.add(`${turn.url}|${element.ref}|${element.text}`)
    if (turn.persona.screen === Screen.Phone && element.rect.h < MIN_TAP_PX) await say(`"${element.text}" is small to tap on a phone`, Severity.Friction)
    return { kind: ActionKind.Click, ref: element.ref }
  }
  return {
    async decide(turn, say) {
      const mine = of(turn.persona.id)
      mine.sawPrice ||= PRICE_TEXT.test(turn.text)
      if (turn.abandoned) return { kind: ActionKind.Done, success: false, summary: turn.abandoned, verdict: stubVerdict(turn.persona.goal, false, turn.mood, turn.abandoned, mine.sawPrice) }
      if (mine.submitted) return afterSubmit(turn, say)
      const empty = turn.elements.find((element) => element.role === Role.Input && !mine.filled.has(`${turn.url}|${element.ref}`))
      if (empty) {
        mine.filled.add(`${turn.url}|${empty.ref}`)
        return { kind: ActionKind.Type, ref: empty.ref, text: fakeFor(empty) }
      }
      const inputs = turn.elements.some((element) => element.role === Role.Input)
      const submit = inputs ? best(turn.elements, SUBMIT_WORDS, [Role.Button]) : null
      if (submit) {
        mine.submitted = true
        return click(turn, submit, say)
      }
      const fresh = turn.elements.filter((element) => !mine.clicked.has(`${turn.url}|${element.ref}|${element.text}`))
      const target = best(fresh, wantedWords(turn.persona.goal), [Role.Link, Role.Button])
      if (target) return click(turn, target, say)
      if (!mine.scrolled.has(turn.url)) {
        mine.scrolled.add(turn.url)
        return { kind: ActionKind.Scroll, dy: SCROLL_DY }
      }
      const summary = `Could not find a way to ${turn.persona.goal}`
      await say(summary, Severity.Blocker)
      return { kind: ActionKind.Done, success: false, summary, verdict: stubVerdict(turn.persona.goal, false, turn.mood, summary, mine.sawPrice) }
    }
  }
}

const OK = 'ok'
const FAILED = 'failed'
const REFUSED = 'go refused: that address is not allowed'
const STOPPED = 'Stopped before finishing'
const NO_REASON = 'lost patience'
const outOfSteps = (steps) => `Ran out of ${steps} steps without finishing`

class Journey {
  constructor(persona) {
    this.persona = persona
    this.mood = persona.mood ?? startMood(persona.trait)
    this.timeline = []
    this.visited = []
    this.before = null
    this.moved = null
    this.outcomeOk = true
  }
  point(step, url) {
    const found = this.timeline.find((one) => one.step === step)
    if (found) return found
    const made = { step, url, mood: this.mood, reasons: step === 1 ? [{ source: 'start', reason: `starts ${this.persona.trait ?? 'neutral'}` }] : [] }
    this.timeline.push(made)
    return made
  }
  apply(step, url, delta, source, reason, card) {
    this.mood = applyDelta(this.mood, delta)
    const point = this.point(step, url)
    point.mood = this.mood
    point.reasons.push({ source, reason })
    card.mood(this.persona, point)
  }
  lastReason() {
    return this.timeline.at(-1)?.reasons.filter((r) => r.source !== 'start').at(-1)?.reason ?? NO_REASON
  }
}

async function walk(persona, { card, pilot, allowed, signal }, journey) {
  let last = null
  const end = (steps, success, summary, extra = {}) => ({ persona: persona.id, success, summary, steps, timeline: journey.timeline, ...extra })
  async function giveUp(step, seen, say) {
    const reason = journey.lastReason()
    const closing = await pilot.decide({ ...seen, persona, step, stepsLeft: 0, last, mood: journey.mood, abandoned: reason }, say).catch(() => null)
    const verdict = closing?.kind === ActionKind.Done ? closing.verdict : undefined
    return end(step, false, `Abandoned at ${goalPath(seen.url)}, step ${step}: ${reason}`, { abandoned: true, ...(verdict ? { verdict } : {}) })
  }
  for (let step = 1; step <= persona.maxSteps; step++) {
    if (signal?.aborted) return end(step - 1, false, STOPPED)
    const seen = await card.observe(persona, step)
    const glance = { url: seen.url, loadMs: seen.loadMs, text: seen.text, title: seen.title }
    const point = journey.point(step, seen.url)
    card.mood(persona, point)
    const facts = { before: journey.before, now: glance, visited: journey.visited, moved: journey.moved !== null, typed: journey.moved?.kind === ActionKind.Type && journey.outcomeOk, outcomeOk: journey.outcomeOk, goalWords: wantedWords(persona.goal) }
    for (const found of signalsOf(facts)) journey.apply(step, seen.url, RULES[found], 'rule', found, card)
    journey.visited.push(seen.url)
    journey.before = glance
    const say = (text, severity) => card.note(persona, text, severity, step)
    if (abandoned(journey.mood)) return giveUp(step, seen, say)
    const move = await pilot.decide({ ...seen, persona, step, stepsLeft: persona.maxSteps - step, last, mood: journey.mood }, say)
    if (move.mood) journey.apply(step, seen.url, limitAgent(move.mood.delta), 'agent', move.mood.reason || 'agent judgement', card)
    if (move.kind === ActionKind.Done) {
      if (move.success) journey.apply(step, seen.url, RULES['goal reached'], 'rule', 'goal reached', card)
      return end(step, move.success, move.summary, move.verdict ? { verdict: move.verdict } : {})
    }
    if (abandoned(journey.mood)) return giveUp(step, seen, say)
    journey.moved = move
    if (move.kind === ActionKind.Go && !allowed(move.url)) {
      last = REFUSED
      journey.outcomeOk = false
      continue
    }
    const outcome = await card.perform(persona, move)
    journey.outcomeOk = outcome.ok
    last = outcome.ok ? OK : (outcome.error ?? FAILED)
  }
  return end(persona.maxSteps, false, outOfSteps(persona.maxSteps))
}

async function guarded(persona, swarm) {
  const journey = new Journey(persona)
  const result = await walk(persona, swarm, journey).catch((error) => ({ persona: persona.id, success: false, summary: error instanceof Error ? error.message : String(error), steps: 0, timeline: journey.timeline }))
  await swarm.card.finish(persona, result)
  return result
}

const runSwarm = (swarm) => Promise.all(swarm.personas.map((persona) => guarded(persona, swarm)))

const store = {
  linked: false,
  personas: [],
  unreadable: [],
  notes: [],
  scenario: null,
  runs: [],
  panel: false,
  asked: 0,
  recorded: 0
}

const sourceState = { liveOn: false, cameraMode: CameraMode.Off, recordedRef: null }
let liveEngine = null
let scriptedEngine = null
let link = null
let lookBook = new Map()

const engineInfo = () => globalThis.feegaEngine ?? { linked: false, url: '', route: '/', routes: [] }
const hasSource = () => Boolean(engineInfo().linked && engineInfo().url)
const baseUrl = () => engineInfo().url || (typeof location !== 'undefined' ? location.origin + '/' : 'http://127.0.0.1/')
const routesOf = () => {
  const list = Array.isArray(engineInfo().routes) ? engineInfo().routes.filter((r) => typeof r === 'string') : []
  const sorted = [...list].sort((a, b) => Number(b === '/') - Number(a === '/'))
  return sorted.length > 0 ? sorted : [engineInfo().route || '/']
}
const urlOf = (route) => {
  try {
    return new URL(route, baseUrl()).href
  } catch {
    return baseUrl()
  }
}

const W_SIZE = { desktop: 1440, phone: 390 }
const H_SIZE = { desktop: 900, phone: 844 }
const framesMap = new Map()
const visibleOwner = new Map()
let ownedCount = 0
let replaySeq = 0
let captureSeq = 0

const keyOfRoute = (route, size) => `${pathOf(route || '/')}|${size}`
const keyOfCard = (card) => keyOfRoute(card.route, card.size)
const keyOfRef = (ref) => `${ref.route}|${ref.size}|${ref.target.text ?? ''}`

function visibleFrameFor(size) {
  const want = W_SIZE[size]
  if (!want || typeof document === 'undefined') return null
  for (const frame of document.querySelectorAll('iframe[title="Live page"]')) {
    const parent = frame.parentElement
    if (!parent) continue
    const w = parseFloat(parent.style.width || '') || parent.offsetWidth
    if (Math.abs(w - want) <= 2) return frame
  }
  return null
}

function watchLoad(frame, timeoutMs) {
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      frame.removeEventListener('load', on)
      resolve()
    }
    const on = () => finish()
    frame.addEventListener('load', on)
    setTimeout(finish, timeoutMs)
  })
}

async function ensureFrame(card) {
  const route = pathOf(card.route || '/')
  const key = keyOfRoute(route, card.size)
  const existing = framesMap.get(key)
  if (existing) {
    if (existing.loading) await existing.loading
    return existing
  }
  const size = card.size
  const baseRoute = pathOf(engineInfo().route || '/')
  let frame = null
  let owned = false
  let wrap = null
  const vis = visibleFrameFor(size)
  if (vis && route === baseRoute && (!visibleOwner.has(vis) || visibleOwner.get(vis) === key)) {
    frame = vis
    visibleOwner.set(vis, key)
  } else {
    wrap = document.createElement('div')
    wrap.style.cssText = `position:fixed;left:0;top:0;width:${W_SIZE[size]}px;height:${H_SIZE[size]}px;overflow:hidden;opacity:0;pointer-events:none;z-index:-1;background:#fff`
    frame = document.createElement('iframe')
    frame.title = 'Swarm page'
    frame.tabIndex = -1
    frame.style.cssText = `display:block;border:0;width:${W_SIZE[size]}px;height:${H_SIZE[size]}px;background:#fff`
    wrap.append(frame)
    document.body.append(wrap)
    owned = true
  }
  const x = owned ? 2400 + ownedCount * 1600 : (size === 'phone' ? 1600 : 0)
  if (owned) ownedCount += 1
  const entry = { route, size, frame, owned, wrap, box: { x, y: 0, width: W_SIZE[size], height: H_SIZE[size] }, loading: null }
  framesMap.set(key, entry)
  const url = urlOf(route)
  if (owned) {
    entry.loading = watchLoad(frame, 2500)
    frame.src = url
  } else if (!frame.src) {
    frame.src = url
  }
  if (entry.loading) await entry.loading
  return entry
}

function restoreCard(card) {
  const entry = framesMap.get(keyOfRoute(card.route, card.size))
  if (!entry) return
  const frame = entry.frame
  const url = urlOf(pathOf(card.route || '/'))
  entry.loading = watchLoad(frame, 1500)
  frame.src = 'about:blank'
  setTimeout(() => {
    if (frame.isConnected) frame.src = url
  }, 10)
}

function cleanupOwned() {
  for (const [key, entry] of [...framesMap]) {
    if (!entry.owned) continue
    entry.wrap?.remove()
    framesMap.delete(key)
  }
}

function replayOnFrame(frame, step, timeoutMs) {
  return new Promise((resolve) => {
    const win = frame?.contentWindow
    if (!win || !frame.src) {
      resolve(null)
      return
    }
    const id = ++replaySeq
    let done = false
    const finish = (answer) => {
      if (done) return
      done = true
      clearTimeout(timer)
      removeEventListener('message', heard)
      resolve(answer)
    }
    const heard = (event) => {
      const data = event.data
      if (!data || data.type !== 'feega:replayed' || data.id !== id) return
      if (event.source && event.source !== win) return
      finish({ ...data, ok: data.ok !== false })
    }
    addEventListener('message', heard)
    const timer = setTimeout(() => finish({ ok: false, error: 'the page did not answer' }), timeoutMs)
    win.postMessage({ type: 'feega:replay', id, step }, '*')
  })
}

function shotOf(frame, timeoutMs = 4000) {
  return new Promise((resolve) => {
    const win = frame?.contentWindow
    if (!win || !frame.src) {
      resolve(null)
      return
    }
    const id = ++captureSeq
    let done = false
    const finish = (shot) => {
      if (done) return
      done = true
      clearTimeout(timer)
      removeEventListener('message', heard)
      resolve(shot)
    }
    const heard = (event) => {
      const data = event.data
      if (!data || data.type !== 'feega:captured' || data.id !== id) return
      if (event.source && event.source !== win) return
      finish(data.png ? `data:image/png;base64,${data.png}` : null)
    }
    addEventListener('message', heard)
    const timer = setTimeout(() => finish(null), timeoutMs)
    win.postMessage({ type: 'feega:capture', id }, '*')
  })
}

const KIND_STEP = { [Act.Click]: 'click', [Act.Hover]: 'hover', [Act.Type]: 'input', [Act.Scroll]: 'scroll' }
const replayOf = (step) => ({ kind: KIND_STEP[step.act], src: null, text: step.target?.text, ...(step.value === undefined ? {} : { value: step.value }), ...(step.by === undefined ? {} : { by: step.by }) })
const OBSERVE_STEP = { kind: 'observe', src: null }

function moveStep(move) {
  if (move.kind === ActionKind.Click) return { kind: 'click', src: null, ref: move.ref }
  if (move.kind === ActionKind.Type) return { kind: 'input', src: null, ref: move.ref, value: move.text }
  if (move.kind === ActionKind.Scroll) return { kind: 'scroll', src: null, by: move.dy }
  return { kind: 'go', url: move.url }
}

function cardsOfScenario(scenario) {
  const used = new Set()
  for (const run of scenario.runs) {
    const persona = scenario.personas.find((p) => p.id === run.persona)
    const size = sizeOfScreen(persona?.screen)
    for (const step of run.steps) used.add(`${pathOf(step.route)}|${size}`)
  }
  return [...used].map((one) => ({ route: one.split('|')[0], size: one.split('|')[1] }))
}

async function prepareCards(cards) {
  const seen = new Set()
  for (const card of cards) {
    const key = keyOfCard(card)
    if (seen.has(key)) continue
    seen.add(key)
    await ensureFrame(card)
  }
  if (seen.size > 0) await new Promise((resolve) => setTimeout(resolve, 400))
}

const scriptedPort = {
  now: () => performance.now(),
  frames(next) {
    let id = 0
    const loop = (at) => {
      next(at)
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  },
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  box: (route, size) => {
    const entry = framesMap.get(keyOfRoute(route, size))
    return entry ? entry.box : null
  },
  async locate(ref) {
    const entry = await ensureFrame({ route: pathOf(ref.route), size: ref.size })
    if (!entry) return null
    const answer = await replayOnFrame(entry.frame, { kind: 'locate', src: null, text: ref.target?.text ?? '' }, 4000)
    return answer && answer.ok && answer.rect ? answer.rect : null
  },
  async prepare(scenario) {
    await prepareCards(cardsOfScenario(scenario))
    await new Promise((resolve) => setTimeout(resolve, 500))
  },
  async act(ref, step) {
    const route = pathOf(ref.route)
    const entry = await ensureFrame({ route, size: ref.size })
    if (!entry) return
    await replayOnFrame(entry.frame, replayOf(step), 6000)
    if (step.act === Act.Click && step.to) {
      const card = { route, size: ref.size }
      setTimeout(() => restoreCard(card), 1500)
    }
  }
}

function swarmRun(port, notify) {
  let phase = 'idle'
  let cursors = []
  let notes = []
  let lit = {}
  let summary = null
  let timeline = null
  let located = new Map()
  let startedAt = 0
  let last = 0
  let cancel = null
  let cursorKey = ''

  function resolve(ref) {
    const box = port.box(ref.route, ref.size) ?? { x: 0, y: 0, width: 0, height: 0 }
    const rect = located.get(keyOfRef(ref))
    if (rect) return { x: box.x + rect.x + rect.w / 2, y: box.y + rect.y + rect.h / 2 }
    return { x: box.x + (ref.target.at?.x ?? 0) * box.width, y: box.y + (ref.target.at?.y ?? 0) * box.height }
  }

  async function type(ref, step) {
    const value = step.value ?? ''
    for (let i = 1; i <= value.length; i++) {
      await port.act(ref, { ...step, value: value.slice(0, i) })
      await port.sleep(PACE.typeCharMs)
    }
  }

  async function perform(personaId, step) {
    const persona = timeline.scenario.personas.find((p) => p.id === personaId)
    if (!persona) return
    const ref = refOf(persona, step)
    await (step.act === Act.Type ? type(ref, step) : port.act(ref, step)).catch(() => undefined)
  }

  function litOf(crossings, colors) {
    const edges = {}
    crossings.forEach((c, i) => (edges[`${c.from}>${c.to}`] = [...(edges[`${c.from}>${c.to}`] ?? []), colors[i]]))
    return edges
  }

  function show(at) {
    const states = stateAt(timeline, at)
    const crossed = states.flatMap((s) => s.crossed.map((c) => ({ ...c, color: s.persona.color })))
    cursors = states.flatMap((state) => {
      const point = cursorAt(state, resolve)
      return point === null ? [] : [{ persona: state.persona, point, phase: state.phase }]
    })
    notes = states.flatMap((s) => s.findings)
    lit = litOf(crossed, crossed.map((c) => c.color))
    const key = cursors.map((c) => c.persona.id).join('|')
    if (key !== cursorKey) {
      cursorKey = key
      notify()
    }
  }

  function finish() {
    cancel?.()
    cancel = null
    phase = 'done'
    cursors = []
    summary = summaryOf(timeline.scenario)
    notify()
  }

  function frame(now) {
    const at = now - startedAt
    show(at)
    for (const due of dueAt(timeline, last, at)) void perform(due.persona, due.step)
    last = at
    if (at >= timeline.end + 2500) finish()
  }

  function clear() {
    cancel?.()
    cancel = null
    phase = 'idle'
    cursors = []
    notes = []
    lit = {}
    summary = null
    located = new Map()
    cursorKey = ''
    timeline = null
  }

  return {
    get phase() {
      return phase
    },
    get cursors() {
      return cursors
    },
    get notes() {
      return notes
    },
    get lit() {
      return lit
    },
    get summary() {
      return summary
    },
    async start(scenario) {
      clear()
      cleanupOwned()
      phase = 'preparing'
      notify()
      timeline = compile(scenario)
      await port.prepare(scenario)
      const refs = timeline.segments.flatMap((s) => {
        if (!s.step.target?.text) return []
        const persona = scenario.personas.find((p) => p.id === s.persona)
        return persona ? [refOf(persona, s.step)] : []
      })
      await Promise.all(refs.map(async (ref) => {
        const rect = await port.locate(ref)
        if (rect) located.set(keyOfRef(ref), rect)
      }))
      startedAt = port.now()
      last = 0
      phase = 'running'
      notify()
      cancel = port.frames(frame)
    },
    stop() {
      clear()
      notify()
    }
  }
}

function rankFindings(findings, worstUrls) {
  const hot = (note) => (worstUrls.some((url) => goalPath(url) === note.route) ? 0 : 1)
  return [...findings].sort((a, b) => hot(a) - hot(b))
}

const SIZE_OF_SCREEN = { [Screen.Desktop]: 'desktop', [Screen.Phone]: 'phone' }
const LIVE_ENTRY = { x: 0.5, y: 0.04 }
const LIVE_PIXELS_PER_MS = 1.6
const MOVE_MAX_MS = 1500
const SETTLE_MS = 900
const HIDDEN_SHOT = { url: '', title: '', text: '', elements: [], screenshot: null }
const cardOf = (persona) => ({ route: pathOf(persona.start), size: SIZE_OF_SCREEN[persona.screen] ?? 'desktop' })
const centreOfRect = (box, rect) => ({ x: box.x + rect.x + rect.w / 2, y: box.y + rect.y + rect.h / 2 })

function swarmLive(port, notify) {
  let phase = 'idle'
  let cursors = []
  let notes = []
  let lit = {}
  let trails = []
  let summary = null
  let aborter = null
  const points = new Map()
  const phases = new Map()
  const seen = new Map()
  const paths = new Map()
  const personas = new Map()
  const cards = new Map()
  const visited = new Map()
  const touched = new Map()
  const light = spotlight()
  const moods = new Map()
  let results = []
  let cursorKey = ''

  const show = () => {
    cursors = [...points].flatMap(([id, point]) => (personas.has(id) ? [{ persona: personas.get(id), point, phase: phases.get(id) ?? Phase.Acting, mood: moods.get(id), crumbs: crumbsOf(visited.get(id) ?? []) }] : []))
    const key = cursors.map((c) => `${c.persona.id}|${(c.crumbs ?? []).join('>')}|${c.mood ? METERS.map((m) => c.mood[m]).join(',') : ''}`).join(';')
    if (key !== cursorKey) {
      cursorKey = key
      notify()
    }
  }

  const cardNow = (persona) => cards.get(persona.id) ?? cardOf(persona)
  const boxOf = (persona) => port.box(cardNow(persona).route, cardNow(persona).size) ?? { x: 0, y: 0, width: 0, height: 0 }
  const keyOf = (card) => `${card.route}|${card.size}`
  const pinAll = () => port.pin([...cards.values()])
  const holdsCamera = (persona) => movesCamera(port.camera()) && light.claim(persona.id, port.now(), [...personas.keys()].filter((id) => phases.get(id) !== Phase.Done))

  function watch(persona, point) {
    if (holdsCamera(persona)) port.follow(point)
  }

  const entryOf = (persona) => {
    const box = boxOf(persona)
    return { x: box.x + LIVE_ENTRY.x * box.width, y: box.y + LIVE_ENTRY.y * box.height }
  }

  function glide(persona, to) {
    const from = points.get(persona.id) ?? entryOf(persona)
    const ms = Math.min(MOVE_MAX_MS, PACE.moveMinMs + Math.hypot(to.x - from.x, to.y - from.y) / LIVE_PIXELS_PER_MS)
    phases.set(persona.id, Phase.Moving)
    return new Promise((resolve) => {
      const start = port.now()
      const stop = port.frames((at) => {
        const t = Math.min(1, (at - start) / ms)
        const k = ease(t)
        points.set(persona.id, { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k })
        show()
        if (t >= 1) {
          stop()
          phases.set(persona.id, Phase.Acting)
          resolve()
        }
      })
    })
  }

  function fly(persona, path, filmed) {
    const ms = flightMs(lengthOf(path))
    phases.set(persona.id, Phase.Moving)
    const id = `${persona.id}:${trails.length}`
    trails = [...trails, { id, color: persona.color, points: [path[0]], landed: false }]
    return new Promise((resolve) => {
      const start = port.now()
      const stop = port.frames((at) => {
        const t = Math.min(1, (at - start) / ms)
        const here = pointAlong(path, ease(t))
        points.set(persona.id, here)
        trails = trails.map((one) => (one.id === id ? { ...one, points: [...one.points, here], landed: t >= 1 } : one))
        if (filmed) port.track(here)
        show()
        if (t >= 1) {
          stop()
          phases.set(persona.id, Phase.Acting)
          resolve()
        }
      })
    })
  }

  async function travel(persona, to) {
    const from = cardNow(persona)
    const landing = await port.ensure(to, from)
    const leaving = port.box(from.route, from.size)
    if (!landing || !leaving) return false
    const along = port.edge(from.route, to.route) ?? bridgeBetween(leaving, landing)
    const here = points.get(persona.id) ?? entryOf(persona)
    const arrival = { x: landing.x + LIVE_ENTRY.x * landing.width, y: landing.y + LIVE_ENTRY.y * landing.height }
    const edge = `${from.route}>${to.route}`
    lit = { ...lit, [edge]: [...(lit[edge] ?? []), persona.color] }
    cards.set(persona.id, to)
    pinAll()
    touched.set(keyOf(to), to)
    paths.set(persona.id, to.route)
    visited.set(persona.id, [...(visited.get(persona.id) ?? [from.route]), to.route])
    const filmed = holdsCamera(persona)
    await fly(persona, [here, ...along, arrival], filmed)
    if (filmed) port.follow(arrival)
    await port.ready(to)
    port.restore(from)
    return true
  }

  function crossed(persona, url) {
    const now = pathOf(url)
    const before = paths.get(persona.id)
    paths.set(persona.id, now)
    if (before && before !== now) lit = { ...lit, [`${before}>${now}`]: [...(lit[`${before}>${now}`] ?? []), persona.color] }
  }

  async function typeInto(persona, move) {
    let outcome = { ok: true }
    for (let i = 1; i <= move.text.length; i++) {
      outcome = await port.act(cardNow(persona), { ...move, text: move.text.slice(0, i) })
      await port.sleep(PACE.typeCharMs)
    }
    return outcome
  }

  async function perform(persona, move) {
    const card = cardNow(persona)
    if (move.kind === ActionKind.Click || move.kind === ActionKind.Type) {
      const element = seen.get(persona.id)?.find((one) => one.ref === move.ref)
      if (!element) return { ok: false, error: `There is no element ${move.ref} on the page. Use a ref from the last turn.` }
      const point = centreOfRect(boxOf(persona), element.rect)
      watch(persona, point)
      await glide(persona, point)
    }
    const outcome = move.kind === ActionKind.Type ? await typeInto(persona, move) : await port.act(card, move)
    await port.sleep(move.kind === ActionKind.Scroll ? PACE.scrollMs : SETTLE_MS)
    return outcome
  }

  async function observe(persona) {
    if (!cards.has(persona.id)) {
      const card = cardOf(persona)
      cards.set(persona.id, card)
      pinAll()
      touched.set(keyOf(card), card)
      visited.set(persona.id, [card.route])
    }
    let found = (await port.observe(cardNow(persona))) ?? HIDDEN_SHOT
    const landed = found.url === '' ? null : pathOf(found.url)
    if (landed !== null && landed !== cardNow(persona).route && (await travel(persona, { route: landed, size: cardNow(persona).size }))) {
      found = (await port.observe(cardNow(persona))) ?? found
    } else {
      crossed(persona, found.url)
    }
    seen.set(persona.id, found.elements)
    if (!points.has(persona.id)) {
      points.set(persona.id, entryOf(persona))
      phases.set(persona.id, Phase.Waiting)
      show()
    }
    return found
  }

  async function note(persona, text, severity, step) {
    const box = boxOf(persona)
    const anchor = points.get(persona.id) ?? entryOf(persona)
    const bubble = placeBubble({ anchor, size: bubbleSize(SWARM_ZOOM), card: box, taken: [...port.boxes(), ...notes.map((one) => one.bubble)] })
    const spot = { x: box.width === 0 ? 0 : (anchor.x - box.x) / box.width, y: box.height === 0 ? 0 : (anchor.y - box.y) / box.height }
    const route = pathOf(paths.get(persona.id) ?? persona.start)
    notes = [...notes, { heat: (moods.get(persona.id)?.frustration ?? 0) / 100, afterStep: step, route, at: spot, note: text, severity, id: `${persona.id}:${notes.length}`, persona, size: cardNow(persona).size, frame: cardNow(persona).route, anchor, bubble }]
  }

  async function finish(persona, result) {
    results = [...results, result]
    port.done(result)
    phases.set(persona.id, Phase.Done)
    show()
  }

  function mood(persona, point) {
    moods.set(persona.id, point.mood)
    show()
  }

  const card = { observe: (persona) => observe(persona), perform, note, mood, finish }

  function wrapUp() {
    const rows = [...personas.values()].map((persona) => {
      const result = results.find((one) => one.persona === persona.id)
      const timeline = result?.timeline ?? []
      return { persona, success: result?.success ?? false, steps: result?.steps ?? 0, summary: result?.summary ?? '', abandoned: result?.abandoned, verdict: result?.verdict, timeline, worst: worstDrop(timeline) }
    })
    summary = { personas: rows, findings: rankFindings(notes, rows.flatMap((row) => (row.worst ? [row.worst.url] : []))) }
    cursors = []
    phase = 'done'
  }

  function clear() {
    aborter?.abort()
    aborter = null
    phase = 'idle'
    cursors = []
    notes = []
    lit = {}
    trails = []
    summary = null
    points.clear()
    phases.clear()
    seen.clear()
    paths.clear()
    personas.clear()
    cards.clear()
    pinAll()
    visited.clear()
    touched.clear()
    moods.clear()
    results = []
    cursorKey = ''
  }

  return {
    get phase() {
      return phase
    },
    get cursors() {
      return cursors
    },
    get notes() {
      return notes
    },
    get lit() {
      return lit
    },
    get trails() {
      return trails
    },
    get summary() {
      return summary
    },
    startOf: (id) => {
      const persona = personas.get(id)
      return persona ? cardOf(persona) : null
    },
    async start(list, pilot, allowed) {
      clear()
      cleanupOwned()
      phase = 'preparing'
      notify()
      list.forEach((persona) => (personas.set(persona.id, persona), moods.set(persona.id, persona.mood ?? startMood(persona.trait))))
      const mine = new AbortController()
      aborter = mine
      await port.prepare(list)
      if (mine.signal.aborted) return
      phase = 'running'
      notify()
      await runSwarm({ personas: list, card, pilot, allowed, signal: mine.signal })
      if (mine.signal.aborted) return
      ;[...touched.values()].forEach((one) => port.restore(one))
      cleanupOwned()
      wrapUp()
      notify()
    },
    stop() {
      const wasRunning = aborter !== null
      ;[...touched.values()].forEach((one) => port.restore(one))
      cleanupOwned()
      clear()
      notify()
      return wasRunning
    }
  }
}

const livePort = {
  now: () => performance.now(),
  frames: scriptedPort.frames,
  sleep: scriptedPort.sleep,
  box: scriptedPort.box,
  boxes: () => [...framesMap.values()].map((entry) => entry.box),
  camera: () => sourceState.cameraMode,
  async prepare(personas) {
    await prepareCards(personas.map((persona) => ({ route: pathOf(persona.start), size: sizeOfScreen(persona.screen) })))
    await new Promise((resolve) => setTimeout(resolve, 300))
  },
  async observe(card) {
    const entry = await ensureFrame(card)
    if (!entry) return null
    const began = performance.now()
    let seen = await replayOnFrame(entry.frame, OBSERVE_STEP, 4000)
    for (let tries = 1; !seen?.ok && tries < 4; tries++) {
      await new Promise((resolve) => setTimeout(resolve, 1200))
      seen = await replayOnFrame(entry.frame, OBSERVE_STEP, 4000)
    }
    const shot = await shotOf(entry.frame)
    return { loadMs: Math.round(performance.now() - began), url: seen?.url ?? '', title: seen?.title ?? '', text: seen?.text ?? '', elements: Array.isArray(seen?.elements) ? seen.elements : [], screenshot: shot }
  },
  async act(card, move) {
    const entry = await ensureFrame(card)
    if (!entry) return { ok: false, error: 'That did nothing on the page. The element may be hidden or not clickable.' }
    const answer = await replayOnFrame(entry.frame, moveStep(move), 6000)
    return answer && answer.ok ? { ok: true } : { ok: false, error: answer?.error ?? 'That did nothing on the page. The element may be hidden or not clickable.' }
  },
  follow() {},
  restore: (card) => restoreCard(card),
  async ensure(card) {
    const entry = await ensureFrame(card)
    return entry ? entry.box : null
  },
  pin() {},
  async ready(card) {
    const entry = await ensureFrame(card)
    return Boolean(entry?.frame)
  },
  edge() {
    return null
  },
  track() {},
  done: (result) => link?.finish(result)
}

const source = {
  get routes() {
    return routesOf()
  },
  get canReplay() {
    return store.scenario !== null
  },
  get phase() {
    return currentRun().phase
  },
  get summary() {
    return currentRun().summary
  },
  get cursors() {
    return currentRun().cursors
  },
  start(rows, start, pilot) {
    startLive(rows, start, pilot)
  },
  stop() {
    stopSwarm()
  },
  replay() {
    replaySaved()
  },
  focus(id) {
    focusPersona(id)
  },
  fix(finding) {
    ask(swarmFixPrompt(finding, null))
  }
}

function currentRun() {
  return sourceState.liveOn ? liveEngine : scriptedEngine
}

function rebuildLooks() {
  const seeds = store.personas.map((one) => avatarSeedOf(one))
  const looks = assignLooks(seeds)
  const map = new Map()
  for (let i = seeds.length - 1; i >= 0; i--) map.set(seeds[i], looks[i])
  lookBook = map
}

function lookFor(seed) {
  return lookBook.get(seed) ?? homeLookOf(seed)
}

const savedRows = () =>
  store.personas
    .slice(0, MAX_PERSONAS)
    .map(specOf)
    .map((spec) => ({ goal: spec.goal, screen: spec.device ?? Screen.Desktop, name: spec.name, mood: spec.mood, brief: spec.brief, seed: spec.seed }))
const demoRows = () => (savedRows().length > 0 ? savedRows() : DEMO_ROWS)
const demoLabel = () => (savedRows().length > 0 ? 'Try with my personas' : 'Try without agent')
const copyPrompt = () => (store.personas.length > 0 ? personaPrompt(store.personas.map((one) => one.slug)) : EXAMPLE_PROMPT)

function focusPersona(id) {
  sourceState.cameraMode = nextMode(sourceState.cameraMode, CameraEvent.Focus)
  const point = currentRun()?.cursors.find((cursor) => cursor.persona.id === id)?.point
  if (point) sourceState.cameraMode = nextMode(sourceState.cameraMode, CameraEvent.Focused)
}

function startLive(rows, start, pilot) {
  const personas = personasOf(rows, start)
  if (personas.length === 0) return
  sourceState.liveOn = true
  scriptedEngine.stop()
  const base = baseUrl()
  const allowed = (url) => allowedOrigin(url, new URL(start, base).href)
  if (pilot === 'agent' && link) link.begin(personas)
  void liveEngine.start(personas, pilot === 'agent' && link ? link.pilot : stubPilot(), allowed)
}

function stopSwarm() {
  sourceState.cameraMode = CameraMode.Off
  link?.stop()
  currentRun().stop()
}

function replaySaved() {
  if (!store.scenario) return
  sourceState.liveOn = false
  void scriptedEngine.start(store.scenario)
}

function record(run) {
  store.runs = pushRun(store.runs, run)
  store.recorded += 1
  try {
    localStorage.setItem('feega.swarm.runs', JSON.stringify(store.runs))
  } catch {}
}

function maybeRecord() {
  const current = currentRun()
  const done = current && current.phase === 'done' && current.summary
  if (!done) {
    if (current && current.phase !== 'done') sourceState.recordedRef = null
    return
  }
  if (sourceState.recordedRef === current.summary) return
  sourceState.recordedRef = current.summary
  record(runOf(current.summary, Date.now()))
}

const when = (at) => new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

function emit() {
  if (typeof globalThis.feegaSay !== 'function') return
  maybeRecord()
  const current = currentRun()
  const active = hasSource() ? current : null
  const phase = active ? active.phase : 'idle'
  const working = Boolean(active && (phase === 'preparing' || phase === 'running'))
  const summary = active && phase === 'done' ? active.summary : null
  const verdicts = (summary?.personas ?? []).flatMap((row) => (row.verdict ? [row.verdict] : []))
  const agg = aggregateOf(verdicts)
  const passed = (summary?.personas ?? []).filter((row) => row.success).length
  const rows = []
  rows.push(['panel', bit(store.panel)].join('\t'))
  rows.push([
    'info',
    phase,
    bit(hasSource()),
    bit(Boolean(hasSource() && store.scenario !== null)),
    bit(working),
    bit(Boolean(summary)),
    clean(demoLabel()),
    clean(copyPrompt()),
    String(passed),
    String(summary?.personas.length ?? 0),
    String(agg.count),
    String(agg.buy.yes),
    String(agg.buy.maybe),
    String(agg.buy.no),
    agg.needFit === null ? '' : String(agg.needFit),
    agg.nps === null ? '' : String(agg.nps),
    clean(agg.objection ?? '')
  ].join('\t'))
  rows.push('cursorsreset')
  const cursors = active && working ? active.cursors : []
  for (const cursor of cursors) {
    const look = lookFor(cursor.persona.seed ?? cursor.persona.id)
    const mood = cursor.mood
    rows.push([
      'cursor',
      clean(cursor.persona.name),
      clean(cursor.persona.goal),
      String(look.faceIndex),
      String(look.colorIndex),
      clean((cursor.crumbs ?? []).join(' › ')),
      bit(Boolean(mood)),
      mood ? String(mood.patience) : '',
      mood ? String(mood.satisfaction) : '',
      mood ? String(mood.frustration) : '',
      mood ? String(mood.confusion) : ''
    ].join('\t'))
  }
  rows.push('peoplereset')
  if (summary) {
    for (const row of summary.personas) {
      const persona = row.persona
      const look = lookFor(persona.seed ?? persona.id)
      const label = row.success ? 'Done' : row.abandoned ? 'Gave up' : 'Stuck'
      const worst = row.worst ? `${goalPath(row.worst.url)}, step ${row.worst.step}` : ''
      rows.push([
        'person',
        clean(persona.id),
        clean(persona.name),
        clean(persona.goal),
        String(look.faceIndex),
        String(look.colorIndex),
        bit(Boolean(row.success)),
        bit(Boolean(row.abandoned)),
        label,
        clean(row.summary ?? ''),
        bit(Boolean(row.verdict)),
        clean(row.verdict?.quote ?? ''),
        clean(worst)
      ].join('\t'))
      for (const point of row.timeline ?? []) rows.push(['mood', String(point.mood.patience), String(point.mood.satisfaction), String(point.mood.frustration), String(point.mood.confusion)].join('\t'))
      if (row.verdict) {
        const badges = [
          `buy ${row.verdict.wouldBuy}`,
          row.verdict.wouldSignUp ? 'would sign up' : 'would not sign up',
          `fit ${row.verdict.needFit}/5`,
          `trust ${row.verdict.trust}/5`,
          ...(row.verdict.price ? [row.verdict.price.reaction] : []),
          `NPS ${row.verdict.nps}`
        ]
        for (const badge of badges) rows.push(['badge', clean(badge)].join('\t'))
      }
    }
  }
  const tested = summary?.findings ?? []
  const folk = folkOf(store.personas)
  const found = findingsOf(tested, store.notes, folk)
  const options = optionsOf(found)
  const nameOf = (slug) => found.find((one) => one.persona === slug)?.look.name ?? slug
  rows.push('findingsreset')
  for (const slug of options.personas) rows.push(['fpersona', clean(slug), clean(nameOf(slug))].join('\t'))
  for (const route of options.routes) rows.push(['froute', clean(route)].join('\t'))
  for (const one of found) {
    const look = lookFor(one.look.seed)
    rows.push([
      'finding',
      clean(one.id),
      one.kind,
      clean(one.persona),
      clean(one.look.name),
      String(look.faceIndex),
      String(look.colorIndex),
      clean(one.route),
      clean(one.note),
      one.severity,
      clean(one.status ?? ''),
      clean(one.device ?? ''),
      clean(one.source ?? '')
    ].join('\t'))
  }
  rows.push('runsreset')
  for (const run of store.runs) {
    rows.push(['run', clean(when(run.at)), clean(run.names.join(', ')), String(run.yes), String(run.total)].join('\t'))
    for (const line of run.report.split('\n')) rows.push(`runline\t${String(line).replace(/\t/g, ' ')}`)
  }
  sayRows(rows)
}

function ask(text) {
  if (!text) return
  const rows = ['ask']
  for (const line of text.split('\n')) rows.push(`askline\t${String(line).replace(/\t/g, ' ')}`)
  sayRows(rows)
}

function currentFound() {
  const current = currentRun()
  const active = hasSource() ? current : null
  const summary = active && active.phase === 'done' ? active.summary : null
  const found = findingsOf(summary?.findings ?? [], store.notes, folkOf(store.personas))
  return { found, tested: summary?.findings ?? [] }
}

function fixPrompt(id) {
  const { found, tested } = currentFound()
  const one = found.find((entry) => entry.id === id)
  if (!one) return ''
  if (one.kind === FindingKind.Test) {
    const finding = tested.find((candidate) => candidate.id === one.id)
    return finding ? swarmFixPrompt(finding, null) : ''
  }
  const note = store.notes.find((candidate) => candidate.id === one.id)
  return note ? fixNotePrompt(note, null) : ''
}

function rereview(id) {
  const { found } = currentFound()
  const one = found.find((entry) => entry.id === id)
  if (!one) return
  ask(reviewPrompt(one.route, one.persona, one.device ?? 'desktop', store.notes))
}

function copyText(text) {
  try {
    void navigator.clipboard?.writeText(text)
  } catch {}
}

let copyTimer = 0
function copyReport() {
  const reply = report()
  if (reply.ok && reply.report) copyText(reply.report)
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => sayRows(['copyoff']), 1800)
}

const NO_CANVAS = 'Open Flows in Feega first: the test runs on its canvas.'
const NO_GOAL = 'Every person needs a goal.'
const NO_REPORT = 'There is no finished test to report yet.'

function report() {
  const current = currentRun()
  const summary = hasSource() && current.phase === 'done' ? current.summary : null
  return summary ? { ok: true, report: reportMarkdown(summary) } : { ok: false, error: NO_REPORT }
}

function dockStart(rows, from, pilot) {
  if (!hasSource()) return { ok: false, error: NO_CANVAS }
  if (personasOf(rows, from).length === 0) return { ok: false, error: NO_GOAL }
  source.start(rows, from, pilot)
  store.panel = true
  store.asked += 1
  emit()
  return { ok: true }
}

function dockStop() {
  if (hasSource()) source.stop()
  return { ok: true }
}

function runCmd(cmd) {
  if (!cmd || typeof cmd !== 'object') return { ok: false, error: NO_CANVAS }
  if (cmd.kind === 'stop') return dockStop()
  if (cmd.kind === 'report') return report()
  const rows = (Array.isArray(cmd.personas) ? cmd.personas : []).map((one) => ({ goal: one.goal, screen: one.device ?? Screen.Desktop, name: one.name, start: one.start, mood: one.mood, brief: one.brief, seed: one.seed }))
  return dockStart(rows, routesOf()[0] ?? '/', cmd.pilot ?? 'agent')
}

function localOp(message) {
  const op = String(message.op ?? '')
  if (op === 'open') {
    store.panel = true
    store.asked += 1
    emit()
  } else if (op === 'close') {
    store.panel = false
    emit()
  } else if (op === 'start-demo') {
    dockStart(demoRows(), routesOf()[0] ?? '/', 'demo')
  } else if (op === 'stop') {
    dockStop()
  } else if (op === 'replay') {
    replaySaved()
  } else if (op === 'copy-prompt') {
    copyText(copyPrompt())
  } else if (op === 'copy-report') {
    copyReport()
  } else if (op === 'copy-run') {
    const run = store.runs[num(message.index)]
    if (run) copyText(run.report)
  } else if (op === 'fix-finding') {
    ask(fixPrompt(String(message.id ?? '')))
  } else if (op === 'rereview') {
    rereview(String(message.id ?? ''))
  } else if (op === 'focus') {
    focusPersona(String(message.id ?? ''))
  }
}

function populateSaved() {
  try {
    const raw = localStorage.getItem('feega.swarm.runs')
    if (raw) store.runs = parseRuns(JSON.parse(raw))
  } catch {}
}

let rawSend = null
let wrapped = false
function install() {
  if (wrapped || typeof globalThis.feegaSend !== 'function') return
  const next = globalThis.feegaSend
  rawSend = next
  wrapped = true
  globalThis.feegaSend = (json) => {
    let message = null
    try {
      message = typeof json === 'string' ? JSON.parse(json) : json
    } catch {
      message = null
    }
    if (message && message.kind === 'blood-swarm') {
      localOp(message)
      return
    }
    next(json)
  }
}

function sendEngine(message) {
  const fn = typeof globalThis.feegaSend === 'function' ? globalThis.feegaSend : rawSend
  if (typeof fn === 'function') fn(JSON.stringify(message))
}

let flowsAsked = false
function maybeRequestFlows() {
  const linked = Boolean(engineInfo().linked)
  if (linked && !flowsAsked) {
    flowsAsked = true
    sendEngine({ kind: 'flows-show' })
  }
  if (!linked) flowsAsked = false
}

const pilot = mcpPilot((turn) => sendEngine({ kind: 'swarm-turn', turn }))
link = {
  pilot,
  begin: (personas) => sendEngine({ kind: 'swarm-begin', personas }),
  finish: (result) => sendEngine({ kind: 'swarm-finish', result }),
  stop: () => {
    pilot.release()
    sendEngine({ kind: 'swarm-stop' })
  }
}

populateSaved()
const notify = () => emit()
scriptedEngine = swarmRun(scriptedPort, notify)
liveEngine = swarmLive(livePort, notify)

addEventListener('feega-message', (event) => {
  const message = event.detail
  if (!message || typeof message !== 'object') return
  if (message.kind === 'personas') {
    store.personas = Array.isArray(message.personas) ? message.personas : []
    store.unreadable = Array.isArray(message.unreadable) ? message.unreadable : []
    rebuildLooks()
    emit()
  } else if (message.kind === 'reviews') {
    store.notes = Array.isArray(message.notes) ? message.notes : []
    emit()
  } else if (message.kind === 'swarm-act') {
    if (message.persona && message.action) link.pilot.deliver(message.persona, message.action)
  } else if (message.kind === 'swarm-cmd') {
    const reply = runCmd(message.cmd)
    sendEngine({ kind: 'swarm-cmd-done', id: message.id, reply })
    emit()
  } else if (message.kind === 'flows') {
    const raw = typeof message.swarm === 'string' ? message.swarm : null
    store.scenario = raw === null ? null : parseScenario(raw)
    emit()
  }
})

addEventListener('feega-engine', () => {
  install()
  maybeRequestFlows()
  emit()
})

setTimeout(() => {
  install()
  maybeRequestFlows()
  emit()
}, 60)

setInterval(() => {
  install()
  if (globalThis.feegaCalm?.moving()) return
  maybeRequestFlows()
}, 1000)
