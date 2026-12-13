export enum Platform {
  Youtube = 'youtube',
  Newsletter = 'newsletter',
  Podcast = 'podcast',
  X = 'x',
  Linkedin = 'linkedin',
  Tiktok = 'tiktok',
  Instagram = 'instagram',
  Marketplace = 'marketplace'
}

export enum CostStatus {
  Public = 'public',
  Estimated = 'estimated',
  Unknown = 'unknown',
  Asked = 'asked'
}

export enum InfluencerStage {
  ToContact = 'to_contact',
  AskedPrice = 'asked_price',
  Quoted = 'quoted',
  Negotiating = 'negotiating',
  Booked = 'booked',
  Published = 'published',
  Declined = 'declined'
}

export enum InfluencerEventKind {
  EmailSent = 'email_sent',
  Reply = 'reply',
  Note = 'note'
}

type Entry<Id> = { id: Id; label: string };

export const PLATFORMS: readonly Entry<Platform>[] = [
  { id: Platform.Youtube, label: 'YouTube' },
  { id: Platform.Newsletter, label: 'Newsletter' },
  { id: Platform.Podcast, label: 'Podcast' },
  { id: Platform.X, label: 'X' },
  { id: Platform.Linkedin, label: 'LinkedIn' },
  { id: Platform.Tiktok, label: 'TikTok' },
  { id: Platform.Instagram, label: 'Instagram' },
  { id: Platform.Marketplace, label: 'Marketplace' }
];

type CostStatusEntry = Entry<CostStatus> & { priced: boolean };

export const COST_STATUSES: readonly CostStatusEntry[] = [
  { id: CostStatus.Public, label: 'Public', priced: true },
  { id: CostStatus.Estimated, label: 'Estimated', priced: true },
  { id: CostStatus.Unknown, label: 'Unknown', priced: false },
  { id: CostStatus.Asked, label: 'Asked', priced: false }
];

type StageEntry = Entry<InfluencerStage> & { committed: boolean };

export const INFLUENCER_STAGES: readonly StageEntry[] = [
  { id: InfluencerStage.ToContact, label: 'To contact', committed: false },
  { id: InfluencerStage.AskedPrice, label: 'Asked price', committed: false },
  { id: InfluencerStage.Quoted, label: 'Quoted', committed: false },
  { id: InfluencerStage.Negotiating, label: 'Negotiating', committed: false },
  { id: InfluencerStage.Booked, label: 'Booked', committed: true },
  { id: InfluencerStage.Published, label: 'Published', committed: true },
  { id: InfluencerStage.Declined, label: 'Declined', committed: false }
];

export const INFLUENCER_EVENT_LABELS: Record<InfluencerEventKind, string> = {
  [InfluencerEventKind.EmailSent]: 'Email sent',
  [InfluencerEventKind.Reply]: 'Reply',
  [InfluencerEventKind.Note]: 'Note'
};

const labelIn = <Id extends string>(entries: readonly Entry<Id>[], id: Id) => entries.find((entry) => entry.id === id)?.label ?? id;

export const platformLabel = (platform: Platform) => labelIn(PLATFORMS, platform);

export const costStatusLabel = (status: CostStatus) => labelIn(COST_STATUSES, status);

export const influencerStageLabel = (stage: InfluencerStage) => labelIn(INFLUENCER_STAGES, stage);

export const isCommitted = (stage: InfluencerStage) => INFLUENCER_STAGES.find((entry) => entry.id === stage)?.committed ?? false;

export const isPriced = (status: CostStatus) => COST_STATUSES.find((entry) => entry.id === status)?.priced ?? false;

const isIn = <Id extends string>(entries: readonly Entry<Id>[], value: string): value is Id => entries.some((entry) => entry.id === value);

export const isPlatform = (value: string): value is Platform => isIn(PLATFORMS, value);

export const isCostStatus = (value: string): value is CostStatus => isIn(COST_STATUSES, value);

export const isInfluencerStage = (value: string): value is InfluencerStage => isIn(INFLUENCER_STAGES, value);

export type Influencer = {
  id: string;
  name: string;
  platform: Platform;
  url: string | null;
  audience: string | null;
  topic: string | null;
  costEur: number | null;
  costNote: string | null;
  costStatus: CostStatus;
  costSourceUrl: string | null;
  contactEmail: string | null;
  contactUrl: string | null;
  country: string | null;
  fitScore: number | null;
  avgViews: number | null;
  reach: number | null;
  avgComments: number | null;
  engagementRate: number | null;
  metricsSourceUrl: string | null;
  metricsNote: string | null;
  why: string;
  notes: string;
  stage: InfluencerStage;
  createdAt: string;
  updatedAt: string;
  lastContactedAt: string | null;
};

export type InfluencerDraft = Omit<Influencer, 'id' | 'stage' | 'createdAt' | 'updatedAt' | 'lastContactedAt'> & { stage?: InfluencerStage };

export type InfluencerPatch = Partial<InfluencerDraft> & { lastContactedAt?: string };

export type InfluencerEvent = { id: string; influencerId: string; kind: InfluencerEventKind; body: string; at: string };

export type NewInfluencerEvent = Omit<InfluencerEvent, 'id'>;
