export const OVERLAY_CHANNEL = 'feega-site-overlay'
export const OVERLAY_MSG = {
  Hello: 'hello',
  Ready: 'ready',
  Fields: 'fields',
  Draft: 'draft',
  Reset: 'reset',
  Rebase: 'rebase',
  Focus: 'focus',
  Pick: 'pick',
  Navigate: 'navigate',
  Cookie: 'cookie'
}
export const VERDICT = { Editable: 'editable', Shared: 'shared', Locked: 'locked' }

const DEFAULT_SECTION = 'Texts'
const DEFAULT_LABEL = 'Text'
const LONG_TEXT = 60
const PUBLISHED = 'published'
const PENDING = 'pending'

export const flat = (text) => String(text ?? '').replace(/\s+/g, ' ').trim()

export const overlayField = ({ id, text, verdict, note }) => ({ id, text, verdict, note })

export function overlayMessage(msg, extra = {}) {
  return { channel: OVERLAY_CHANNEL, msg, ...extra }
}

export function isOverlayMessage(data) {
  return Boolean(data && typeof data === 'object' && data.channel === OVERLAY_CHANNEL)
}

export function fieldItems(fields, drafts = {}, remote = []) {
  return (fields ?? []).map((field) => {
    const locked = field.verdict === VERDICT.Locked
    const saved = remote.find((draft) => draft.status !== PUBLISHED && draft.original === field.text)
    const template = field.template !== undefined
    const value = drafts[field.id] ?? (template ? field.template : field.text)
    return {
      id: field.id,
      label: field.label ?? DEFAULT_LABEL,
      section: field.section ?? DEFAULT_SECTION,
      kind: template ? 'template' : (field.template ?? field.text).length > LONG_TEXT ? 'long' : 'short',
      value,
      locked,
      template,
      note: field.note ?? '',
      locale: field.locale ?? '',
      verdict: field.verdict,
      savedBy: saved?.by ?? ''
    }
  })
}

export function sectionsOf(items) {
  const titles = []
  for (const item of items) if (!titles.includes(item.section)) titles.push(item.section)
  return titles.map((title) => ({ title, items: items.filter((item) => item.section === title) }))
}

export function groupOf(fields, id) {
  const field = (fields ?? []).find((candidate) => candidate.id === id)
  if (!field || field.verdict === VERDICT.Locked) return []
  if (field.verdict === VERDICT.Shared) return fields.filter((other) => other.verdict === VERDICT.Shared && other.text === field.text)
  return [field]
}

export function setDraft(fields, drafts, id, value) {
  const next = { ...drafts }
  for (const member of groupOf(fields, id)) {
    const original = member.template ?? member.text
    if (flat(value) === original) delete next[member.id]
    else next[member.id] = value
  }
  return next
}

export function remoteDrafts(fields, local, remote, busy = []) {
  const next = {}
  for (const field of fields ?? []) {
    const saved = (remote ?? []).find((draft) => draft.original === field.text && draft.status !== PUBLISHED)
    if (busy.includes(field.id)) {
      if (local[field.id] !== undefined) next[field.id] = local[field.id]
    } else if (saved && field.verdict !== VERDICT.Locked) {
      next[field.id] = saved.text
    }
  }
  return next
}

export function changesOf(fields, drafts, remote = []) {
  const seen = new Set()
  const out = []
  for (const field of fields ?? []) {
    const now = drafts[field.id]
    if (now === undefined || seen.has(field.text)) continue
    seen.add(field.text)
    const saved = (remote ?? []).find((draft) => draft.original === field.text && draft.text === now && draft.status !== PUBLISHED)
    out.push({
      label: field.label ?? DEFAULT_LABEL,
      was: field.template ?? field.text,
      now,
      by: saved?.by ?? '',
      time: saved?.at ? Date.parse(saved.at) : 0
    })
  }
  return out
}

export function publishedBy(fields, remote = []) {
  const out = []
  for (const field of fields ?? []) {
    const done = (remote ?? []).find((draft) => draft.status === PUBLISHED && draft.original === field.text && draft.text !== field.text)
    if (done) out.push({ id: field.id, text: done.text })
  }
  return out
}

export function pendingCount(remote = []) {
  return (remote ?? []).filter((draft) => draft.status === PENDING).length
}

export function scheduleFailed(schedules = []) {
  return (schedules ?? []).find((one) => one.status === 'failed')?.error ?? ''
}

export function viewColumns(rows) {
  const columns = []
  for (const row of rows ?? []) {
    for (const key of Object.keys(row ?? {})) if (!columns.includes(key)) columns.push(key)
  }
  return columns
}
