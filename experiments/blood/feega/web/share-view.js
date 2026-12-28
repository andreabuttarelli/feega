export const SHARE_STATUS_LABEL = { open: 'Awaiting review', changes_requested: 'Changes requested', approved: 'Approved' }

const SESSION_TITLE = 'Session - Feega'
const SHARE_PATH = /^\/s\/[^/]+$/

export function shareStatusLabel(status) {
  return SHARE_STATUS_LABEL[status] ?? SHARE_STATUS_LABEL.open
}

export function shareTitle(projectName) {
  return projectName ? `${projectName} - Feega` : SESSION_TITLE
}

export function shareSid(data, path) {
  return String(data?.sid ?? '') || String(path ?? '').split('/')[2] || ''
}

export function shareEndedAt(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

export function shareRevisions(data) {
  return (data?.revisions ?? []).map((one) => ({
    id: one.id,
    number: one.number,
    status: one.status || 'open',
    statusLabel: shareStatusLabel(one.status),
    summary: one.summary ?? '',
    changes: (one.changes ?? []).map((change) => `${change.file} ${change.prop}: ${change.value}`),
    verdicts: (one.verdicts ?? []).map((verdict) => `${verdict.reviewerName}: ${shareStatusLabel(verdict.verdict)}${verdict.note ? ` - ${verdict.note}` : ''}`)
  }))
}

export function shareComments(data) {
  return (data?.comments ?? []).map((one) => ({
    id: one.id,
    author: one.authorName,
    body: one.body,
    source: `${one.sourceFile}:${one.sourceLine}`,
    resolved: Boolean(one.resolvedAt),
    reply: Boolean(one.parentId)
  }))
}

export function shareRoute(path) {
  return SHARE_PATH.test(String(path ?? ''))
}
