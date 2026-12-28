export const PLATFORMS = [
  ['youtube', 'YouTube'],
  ['newsletter', 'Newsletter'],
  ['podcast', 'Podcast'],
  ['x', 'X'],
  ['linkedin', 'LinkedIn'],
  ['tiktok', 'TikTok'],
  ['instagram', 'Instagram'],
  ['marketplace', 'Marketplace']
]

export const COST_STATUSES = [
  ['public', 'Public'],
  ['estimated', 'Estimated'],
  ['unknown', 'Unknown'],
  ['asked', 'Asked']
]

export const INFLUENCER_STAGES = [
  ['to_contact', 'To contact'],
  ['asked_price', 'Asked price'],
  ['quoted', 'Quoted'],
  ['negotiating', 'Negotiating'],
  ['booked', 'Booked'],
  ['published', 'Published'],
  ['declined', 'Declined']
]

export const INFLUENCER_EVENT_LABELS = {
  email_sent: 'Email sent',
  reply: 'Reply',
  note: 'Note'
}

const labelIn = (entries, id) => entries.find((entry) => entry[0] === id)?.[1] ?? id

export const platformLabel = (id) => labelIn(PLATFORMS, id)
export const costStatusLabel = (id) => labelIn(COST_STATUSES, id)
export const influencerStageLabel = (id) => labelIn(INFLUENCER_STAGES, id)
